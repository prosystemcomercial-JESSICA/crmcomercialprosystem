import type { PrismaClient } from '@prisma/client';
import {
  escolherSemestral, elegivelPosVirada, emailPesquisa, emailValido, gerarConvite, lerConvite, linkPesquisa, normalizarEmail,
  POR_DIA_PADRAO, STATUS_CASO_ABERTO, VIRADA_ATE_DIAS, DIA_MS, type OrigemConvite,
} from '@/lib/nps-automatico';

// NPS automático (cartão #128, 23/12/2026): pesquisa semestral e de 30 dias depois da virada, por e-mail.
// Sem tabela nova: cada envio fica em ConfiguracaoIntegracao (`nps.envio.<cliente>` e `nps.virada.<implantação>`),
// como o descadastro (`nps.sair.<cliente>`). Liga/desliga e limite por dia em `nps.automatico`.

const CHAVE_CONFIG = 'nps.automatico';
const PREFIXO_ENVIO = 'nps.envio.';
const PREFIXO_VIRADA = 'nps.virada.';
const PREFIXO_SAIR = 'nps.sair.';
/** Quantos e-mails por rodada (a cada 10 min, das 9h às 18h): espalha o limite do dia em vez de mandar tudo de uma vez. */
const POR_RODADA = 4;

export const segredoNps = () => process.env.JWT_SECRET || 'dev-secret-change-in-production';
const front = () => (process.env.FRONTEND_URL || '').split(',')[0]?.trim() || 'https://comercial.prosystemnet.com';
export const convite = (clienteId: string, origem: OrigemConvite) => gerarConvite(clienteId, origem, segredoNps());
export const linkConvite = (clienteId: string | null | undefined, origem: OrigemConvite) => linkPesquisa(front(), clienteId ? convite(clienteId, origem) : null);
const linkSair = (clienteId: string, origem: OrigemConvite) => linkPesquisa(front(), convite(clienteId, origem), '&sair=1');

/** `a_partir` (AAAA-MM-DD, horário de Brasília): ligado, mas só envia desse dia em diante (a Jessica pediu 15/01/2027). */
export async function obterConfigNps(prisma: PrismaClient): Promise<{ ativo: boolean; por_dia: number; a_partir: string | null }> {
  const row = await prisma.configuracaoIntegracao.findUnique({ where: { chave: CHAVE_CONFIG } }).catch(() => null);
  try {
    const v = row?.valor ? JSON.parse(row.valor) : {};
    const aPartir = /^\d{4}-\d{2}-\d{2}$/.test(String(v.a_partir || '')) ? String(v.a_partir) : null;
    return { ativo: v.ativo === true, por_dia: Number.isFinite(Number(v.por_dia)) ? Math.max(0, Math.min(60, Number(v.por_dia))) : POR_DIA_PADRAO, a_partir: aPartir };
  } catch { return { ativo: false, por_dia: POR_DIA_PADRAO, a_partir: null }; }
}

/** Liga/desliga, muda o limite por dia e a data de início (fica em ConfiguracaoIntegracao, sem mudar o banco). */
export async function salvarConfigNps(prisma: PrismaClient, c: { ativo: boolean; por_dia?: number; a_partir?: string | null }, por: string) {
  const atual = await obterConfigNps(prisma);
  const valor = JSON.stringify({ ativo: c.ativo, por_dia: c.por_dia ?? atual.por_dia, a_partir: c.a_partir === undefined ? atual.a_partir : c.a_partir });
  await prisma.configuracaoIntegracao.upsert({ where: { chave: CHAVE_CONFIG }, create: { chave: CHAVE_CONFIG, valor, descricao: 'NPS automático por e-mail (semestral e 30 dias após a virada)', updated_by: por }, update: { valor, updated_by: por } });
}

const marcar = (prisma: PrismaClient, chave: string, valor: object) =>
  prisma.configuracaoIntegracao.upsert({
    where: { chave: chave.slice(0, 190) },
    create: { chave: chave.slice(0, 190), valor: JSON.stringify(valor), descricao: 'NPS automático (pesquisa de satisfação)', updated_by: 'nps' },
    update: { valor: JSON.stringify(valor), updated_by: 'nps' },
  });

/** "Não quero mais receber esta pesquisa" (link do e-mail). */
export async function sairDaPesquisa(prisma: PrismaClient, token: string): Promise<boolean> {
  const c = lerConvite(token, segredoNps());
  if (!c) return false;
  const cli = await prisma.cliente.findUnique({ where: { id: c.clienteId }, select: { id: true, email: true } });
  if (!cli) return false;
  await marcar(prisma, `${PREFIXO_SAIR}${cli.id}`, { email: cli.email ? normalizarEmail(cli.email) : null, em: new Date().toISOString() });
  return true;
}

async function enviar(destino: string, origem: OrigemConvite, empresa: string, clienteId: string) {
  const { assunto, html } = emailPesquisa({ origem, empresa, link: linkConvite(clienteId, origem), linkSair: linkSair(clienteId, origem) });
  const { enviarEmailInformativo } = await import('./email.service');
  return enviarEmailInformativo(destino, assunto, html, 'Prosystem Sistemas');
}

const nomeCliente = (c: { nome_fantasia?: string | null; razao_social?: string | null; nome?: string | null }) =>
  (c.nome_fantasia || c.razao_social || c.nome || 'sua empresa').trim();

/** Envios de hoje (horário de Brasília), somando semestral e pós-virada, para respeitar o limite do dia. */
async function enviadosHoje(prisma: PrismaClient, agora: Date): Promise<number> {
  const hojeSP = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora);
  const inicio = new Date(`${hojeSP}T00:00:00-03:00`);
  return prisma.configuracaoIntegracao.count({ where: { OR: [{ chave: { startsWith: PREFIXO_ENVIO } }, { chave: { startsWith: PREFIXO_VIRADA } }], updated_at: { gte: inicio } } });
}

export type ResultadoNps = { posVirada: number; semestral: number; pulados: string[] };

/**
 * Rodada do NPS automático. Chamada pelo agendador a cada 10 min, das 9h às 18h em dia útil.
 * `simular` só conta quem receberia (para conferir antes de ligar), sem enviar nem marcar nada.
 */
export async function rodarNpsAutomatico(prisma: PrismaClient, agora = new Date(), opts: { simular?: boolean; limiteRodada?: number } = {}): Promise<ResultadoNps> {
  const r: ResultadoNps = { posVirada: 0, semestral: 0, pulados: [] };
  const cfg = await obterConfigNps(prisma);
  if (!cfg.ativo && !opts.simular) return r;
  const hojeSP = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora);
  if (!opts.simular && cfg.a_partir && hojeSP < cfg.a_partir) return r;
  const feitos = opts.simular ? 0 : await enviadosHoje(prisma, agora);
  let cota = opts.simular ? (opts.limiteRodada ?? POR_RODADA) : Math.min(opts.limiteRodada ?? POR_RODADA, cfg.por_dia - feitos);
  if (cota <= 0) return r;

  // ── 1) 30 dias depois da virada (prioridade: cliente novo) ──
  const desde = new Date(agora.getTime() - (VIRADA_ATE_DIAS + 1) * DIA_MS);
  const imps = await prisma.implantacao.findMany({
    where: { modulo: 'IMPLANTACAO', status: { not: 'CANCELADA' }, OR: [{ virada_fim_em: { gte: desde } }, { virada_fim_em: null, data_instalacao: { gte: desde } }] },
    select: { id: true, cliente_id: true, cliente_cnpj: true, cliente_razao_social: true, proposta_id: true, contato_email: true, coleta: true, virada_fim_em: true, data_instalacao: true, status: true },
  });
  if (imps.length) {
    const marcas = new Set((await prisma.configuracaoIntegracao.findMany({ where: { chave: { in: imps.map(i => `${PREFIXO_VIRADA}${i.id}`) } }, select: { chave: true } })).map(m => m.chave));
    for (const imp of imps) {
      if (cota <= 0) break;
      const virada = imp.virada_fim_em || imp.data_instalacao;
      const proposta = imp.proposta_id ? await prisma.propostaComercial.findUnique({ where: { id: imp.proposta_id }, select: { wpp_boasvindas_em: true, responsavel_email: true } }).catch(() => null) : null;
      const cliente = await acharCliente(prisma, imp.cliente_id, imp.cliente_cnpj);
      const respondeu = cliente && virada ? !!(await prisma.pesquisaSatisfacao.findFirst({ where: { cliente_id: cliente.id, created_at: { gte: virada } }, select: { id: true } })) : false;
      if (!elegivelPosVirada({ virada, agora, jaEnviada: marcas.has(`${PREFIXO_VIRADA}${imp.id}`), noFluxoWhatsapp: !!proposta?.wpp_boasvindas_em, respondeuDepoisDaVirada: respondeu, cancelada: imp.status === 'CANCELADA' })) continue;
      if (!cliente) { r.pulados.push(`${imp.cliente_razao_social}: implantação sem cliente na base`); continue; }
      const coleta: any = imp.coleta || {};
      const destino = [imp.contato_email, coleta.contato_email, proposta?.responsavel_email, cliente.email].find(emailValido);
      if (!destino) { r.pulados.push(`${imp.cliente_razao_social}: sem e-mail`); continue; }
      r.posVirada++; cota--;
      if (opts.simular) continue;
      await marcar(prisma, `${PREFIXO_VIRADA}${imp.id}`, { cliente: cliente.id, email: normalizarEmail(destino), em: agora.toISOString() });
      const ok = await enviar(destino.trim(), 'V', nomeCliente(cliente), cliente.id);
      await prisma.implantacaoComunicacao.create({ data: { implantacao_id: imp.id, marco: 'PESQUISA', canal: 'EMAIL', destino: destino.trim(), status: ok ? 'ENVIADO' : 'ERRO', texto: 'Pesquisa de satisfação de 30 dias depois da virada (e-mail com link).', erro: ok ? undefined : 'falha no envio' } }).catch(() => null);
    }
  }
  if (cota <= 0) return r;

  // ── 2) Semestral: base ativa, um e-mail por endereço ──
  const [clientes, respostas, envios, saidas, casos] = await Promise.all([
    prisma.cliente.findMany({ where: { situacao: 'ATIVA', email: { not: null } }, select: { id: true, email: true, situacao: true, created_at: true, nome_fantasia: true, razao_social: true, nome: true } }),
    prisma.pesquisaSatisfacao.groupBy({ by: ['cliente_id'], where: { cliente_id: { not: null } }, _max: { created_at: true } }),
    prisma.configuracaoIntegracao.findMany({ where: { chave: { startsWith: PREFIXO_ENVIO } }, select: { chave: true, updated_at: true } }),
    prisma.configuracaoIntegracao.findMany({ where: { chave: { startsWith: PREFIXO_SAIR } }, select: { chave: true, valor: true } }),
    prisma.casoChurn.findMany({ where: { status: { in: STATUS_CASO_ABERTO } }, select: { clienteId: true } }),
  ]);
  const emailsQueSairam = new Set<string>();
  for (const s of saidas) { try { const e = JSON.parse(s.valor)?.email; if (e) emailsQueSairam.add(normalizarEmail(e)); } catch { /* ignora linha estragada */ } }
  const escolhidos = escolherSemestral({
    clientes,
    ultimaResposta: new Map(respostas.filter(x => x.cliente_id && x._max.created_at).map(x => [x.cliente_id!, x._max.created_at!])),
    ultimoEnvio: new Map(envios.map(e => [e.chave.slice(PREFIXO_ENVIO.length), e.updated_at])),
    sairam: new Set(saidas.map(s => s.chave.slice(PREFIXO_SAIR.length))),
    emailsQueSairam,
    casosAbertos: new Set(casos.map(c => c.clienteId)),
    agora, limite: cota,
  });
  for (const e of escolhidos) {
    r.semestral++;
    if (opts.simular) continue;
    // Marca antes de enviar (se cair no meio, não repete) e marca todas as lojas do mesmo e-mail.
    for (const id of e.mesmoEmail) await marcar(prisma, `${PREFIXO_ENVIO}${id}`, { email: e.email, por: e.clienteId, em: agora.toISOString() });
    const c = clientes.find(x => x.id === e.clienteId)!;
    const ok = await enviar(e.email, 'S', nomeCliente(c), c.id);
    if (!ok) r.pulados.push(`${nomeCliente(c)}: falha no envio do e-mail`);
  }
  if (!opts.simular && (r.posVirada || r.semestral)) console.log(`[NPS] pesquisa por e-mail: ${r.posVirada} pós-virada, ${r.semestral} semestral`);
  return r;
}

/** Quantos clientes a pesquisa semestral ainda tem para alcançar (sem contar o limite do dia). */
export async function filaSemestral(prisma: PrismaClient, agora = new Date()) {
  return rodarNpsAutomatico(prisma, agora, { simular: true, limiteRodada: 10000 });
}

async function acharCliente(prisma: PrismaClient, clienteId: string | null, cnpj: string | null) {
  const sel = { id: true, email: true, nome_fantasia: true, razao_social: true, nome: true } as const;
  if (clienteId) { const c = await prisma.cliente.findUnique({ where: { id: clienteId }, select: sel }).catch(() => null); if (c) return c; }
  const d = (cnpj || '').replace(/\D/g, '');
  if (d.length !== 14) return null;
  const mascara = d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  const achados = await prisma.cliente.findMany({ where: { cnpj: { in: [d, mascara] } }, select: sel, take: 2 }).catch(() => []);
  return achados.length === 1 ? achados[0] : null;
}

/** Cliente da implantação (pelo id ou CNPJ), para o link da pesquisa do fim da implantação já vir com o convite. */
export const clienteDaImplantacao = (prisma: PrismaClient, imp: { cliente_id?: string | null; cliente_cnpj?: string | null }) =>
  acharCliente(prisma, imp.cliente_id || null, imp.cliente_cnpj || null);
