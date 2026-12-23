import { contatoSemAgentes } from '@/lib/laya';
import type { PrismaClient } from '@prisma/client';
import * as evo from './evolution.service';
import { obterInstanciaEmpresa } from '@/lib/whatsapp-empresa';
import { emitirEventoConversa } from './whatsapp-eventos.service';
import { registrarAcaoAgente } from '@/lib/assistente/escritorio';
import { campanhaVigente } from '@/lib/assistente/negociacao';
import { ehPedidoDeSaida, ultimos8 } from '@/lib/assistente/campanhas';
import { ehRespostaAutomatica, ehEncerramentoAutomatico, soRoboDaLoja, fichaDoLead, sinaisDeNaoLoja, compromissoDeHorario, ehAdiamento, intervaloRetomadaAssumida, retornoDaEquipe, linhaDadosProposta } from '@/lib/assistente/sdr';
import { lerDataUrl } from '@/lib/assistente/ia-texto';
import { regraRepeticao, tentativasDeSocorro, SOCORRO_MAX, demoSemFluxo, pausaPedidaPeloCliente, DIAS_PAUSA_CLIENTE } from '@/lib/assistente/sdr';
// Cliente adiou e não disse quando: retomada daqui a 3 dias úteis (às 9h30), nunca no mesmo dia
// (pedido da Jessica, 06/10/2026: 3 a 4 dias depois, mandando a apresentação do segmento).
const DIAS_RETOMADA_ADIOU = 3;
const emDiasUteis = (dias: number, base = new Date()) => {
  const d = new Date(`${new Date(base.getTime() + dias * 864e5).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })}T09:30:00-03:00`);
  const dow = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short' }).format(d);
  return new Date(d.getTime() + (dow === 'Sat' ? 2 : dow === 'Sun' ? 1 : 0) * 864e5);
};
import { REMETENTES_AUTOMATICOS } from '@/lib/painel-tv';
import { registrarMudancaTemperatura } from '@/lib/lead-temperatura';
import {
  lerLeadsColados, horarioComercial, limiteDoDia, intervaloSorteado, tempoDigitando, deveRetomar, diasUteisEntre,
  lerRespostaCaroline, temperaturaDaNota, promptCaroline, saudacaoAgora, ABERTURA_JESSICA, TENTATIVAS_MAX, horaBoaParaRetomar,
  opcoesAgendamento, lerAgendamento, nomeDoDia, horarioVendedora, proximaJanelaVendedora,
  PERFIS_SDR, CONVITE_INSTAGRAM, mensagemSuporte, mensagemEncerramentoProposta, complementoApresentacaoEncerramento, PROPOSTA_FECHADA, motivoParaNaoChamar, janelaCampanhaAtiva, ehSoConfirmacao, semelhanca, type RespostaCaroline, type FaseCaroline, type PerfilSdr,
  apresentacaoDoSegmento, garantirLinkApresentacao, MARCA_APRESENTACAO, type Apresentacao,
} from '@/lib/assistente/sdr';
import { numeroWhatsapp } from '@/lib/assistente/campanhas';
import { ordenarParaRetomada, MAX_RETOMADAS_RODADA } from '@/lib/assistente/fila-retomadas';
import { ETAPA_SEPARADO, ordenarPorPontuacao } from '@/lib/higiene-leads';
import { prioridadePelaFala, sobePrioridade, type PrioridadeConversa } from '@/lib/assistente/prioridade-conversa';
import { calcularSlaPrazo } from './whatsapp-sla.service';

// Caroline, a SDR: recebe os leads das campanhas (colados pela Jessica), faz o
// primeiro contato pelo WhatsApp da empresa com ritmo seguro, conversa pela IA
// buscando a dor principal, dá a nota de interesse e termina em demonstração,
// vendedora ou encerramento. Uma pessoa assumiu a conversa → ela sai na hora.

export const REMETENTE_CAROLINE = 'caroline';
export const AGENTES_SDR: PerfilSdr[] = ['caroline', 'luiz_felipe', 'julio']; // ordem de prioridade no primeiro contato
export const REMETENTES_SDR = ['caroline', 'julio', 'luiz_felipe'];
const ATIVOS = ['FILA', 'AGUARDANDO', 'CONVERSANDO'];
export const agenteDe = (sdr: any): PerfilSdr => (AGENTES_SDR.includes(sdr?.agente) ? sdr.agente : 'caroline');
const nomeDe = (sdr: any) => PERFIS_SDR[agenteDe(sdr)].nome;
const chaveCfg = (a: PerfilSdr) => (a === 'caroline' ? 'assistente.caroline' : `assistente.sdr.${a}`);

// inicia_em: o agente só começa a partir desse horário (ex.: segunda 9h).
// aprovar_abertura: o primeiro contato passa pela aprovação (padrão = aprovar). A Jessica desligou só o primeiro
// contato em 14/10/2026 para a fila andar; retomadas seguem pela opção aprovar.
// pausada_ate (10/11/2026): pausa automática após falhas; vencida, o agente volta sozinho na próxima rodada.
export type ConfigCaroline = { ativa: boolean; aprovar: boolean; aprovar_abertura?: boolean; limite: number; ativada_em: string | null; pausada_motivo: string | null; inicia_em?: string | null; pausada_ate?: string | null };
const PADRAO: ConfigCaroline = { ativa: false, aprovar: true, limite: 30, ativada_em: null, pausada_motivo: null, inicia_em: null };

export async function obterConfigAgente(prisma: PrismaClient, agente: PerfilSdr): Promise<ConfigCaroline> {
  const r = await prisma.configuracaoIntegracao.findUnique({ where: { chave: chaveCfg(agente) } }).catch(() => null);
  try { return { ...PADRAO, ...(r?.valor ? JSON.parse(r.valor) : {}) }; } catch { return { ...PADRAO }; }
}
export const obterConfigCaroline = (prisma: PrismaClient) => obterConfigAgente(prisma, 'caroline');

export async function salvarConfigAgente(prisma: PrismaClient, agente: PerfilSdr, novo: Partial<ConfigCaroline>, userId: string) {
  const atual = await obterConfigAgente(prisma, agente);
  const cfg: ConfigCaroline = { ...atual, ...novo };
  if (novo.ativa && !atual.ativa) { cfg.pausada_motivo = null; cfg.pausada_ate = null; if (!cfg.ativada_em) cfg.ativada_em = new Date().toISOString(); }
  cfg.limite = Math.max(1, Math.min(30, Math.round(cfg.limite || 30)));
  const valor = JSON.stringify(cfg);
  const chave = chaveCfg(agente);
  await prisma.configuracaoIntegracao.upsert({ where: { chave }, create: { chave, valor, updated_by: userId }, update: { valor, updated_by: userId } });
  return cfg;
}
export const salvarConfigCaroline = (prisma: PrismaClient, novo: Partial<ConfigCaroline>, userId: string) => salvarConfigAgente(prisma, 'caroline', novo, userId);

/** Agente ligado e já dentro do horário de início (inicia_em). */
export const trabalhando = (cfg: ConfigCaroline, agora: Date) => cfg.ativa && (!cfg.inicia_em || agora >= new Date(cfg.inicia_em)) && !(cfg.pausada_ate && agora < new Date(cfg.pausada_ate));

// ── Entrada dos leads ───────────────────────────────────────────────────────

async function acharLead(prisma: PrismaClient, numero: string) {
  const fim = ultimos8(numero);
  const cs = await prisma.lead.findMany({ where: { deleted_at: null, OR: [{ telefone: { contains: fim.slice(-4) } }, { responsavel_telefone: { contains: fim.slice(-4) } }] }, select: { id: true, nome: true, telefone: true, responsavel_telefone: true, responsavel_id: true, vendedor_nome: true, etapa_comercial: true }, take: 50 });
  return cs.find(l => [l.telefone, l.responsavel_telefone].some(t => ultimos8((t || '').replace(/\D/g, '')) === fim)) || null;
}

export async function previaLeads(prisma: PrismaClient, texto: string) {
  const inst = await obterInstanciaEmpresa(prisma);
  const itens = lerLeadsColados(texto);
  return Promise.all(itens.map(async l => {
    const avisos: string[] = [];
    if (!l.numero) avisos.push('Telefone inválido: não dá para chamar no WhatsApp.');
    let lead = null, conversa = null, jaNaCaroline = false;
    if (l.numero) {
      lead = await acharLead(prisma, l.numero);
      if (lead) avisos.push(`Já existe o lead "${lead.nome}"${lead.vendedor_nome ? ` (com ${lead.vendedor_nome})` : ''}: será vinculado, sem duplicar.`);
      if (inst) {
        const cs = await prisma.whatsappConversa.findMany({ where: { instanciaId: inst.id, contato_numero: { endsWith: ultimos8(l.numero) } }, select: { id: true, dono_id: true, contato_numero: true, _count: { select: { mensagens: true } } } });
        conversa = cs.find(c => ultimos8(c.contato_numero) === ultimos8(l.numero!)) || null;
        if (conversa?._count.mensagens) avisos.push(`Já há conversa com ${conversa._count.mensagens} mensagem(ns) no WhatsApp da empresa: a Caroline continua de onde parou.`);
      }
      jaNaCaroline = !!(await prisma.sdrLead.findFirst({ where: { numero: { endsWith: ultimos8(l.numero) }, status: { in: ATIVOS } }, select: { id: true } }));
      if (jaNaCaroline) avisos.push('Este número já está com a Caroline: ao confirmar, só completo o cadastro dele com a empresa, o e-mail e a campanha (sem duplicar e sem mensagem nova).');
    }
    return { ...l, avisos, pode: !!l.numero && !jaNaCaroline };
  }));
}

/** Cria/vincula os leads e põe na fila da Caroline. */
export async function importarLeads(prisma: PrismaClient, texto: string, aberturaEnviada: boolean, user: { id: string; nome?: string }) {
  const inst = await obterInstanciaEmpresa(prisma);
  if (!inst) throw new Error('O WhatsApp da empresa não está configurado.');
  const prev = await previaLeads(prisma, texto);
  let criados = 0;
  for (const l of prev.filter(x => x.pode)) {
    const numero = l.numero!;
    let lead = await acharLead(prisma, numero);
    if (!lead) {
      const novo = await prisma.lead.create({
        data: {
          nome: l.empresa || l.nome || numero, empresa: l.empresa, responsavel_nome: l.nome, responsavel_telefone: numero, telefone: numero,
          responsavel_email: l.email, email: l.email, segmento: l.segmento, origem: 'CAMPANHA', temperatura: 'MORNO',
          utm_source: l.origem || 'facebook', utm_campaign: l.campanha, campanha_nome: l.campanha, plataforma: 'Facebook/Instagram Ads', link_origem: l.url,
          observacoes: `Lead de campanha${l.cadastro_em ? ` (inscrição em ${l.cadastro_em.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })})` : ''}. Primeiro contato com a Caroline (SDR).`,
          created_by: user.id,
        } as any,
        select: { id: true },
      });
      lead = { id: novo.id } as any;
    }
    // Conversa no WhatsApp da empresa (reaproveita a existente, mesmo número com/sem 9).
    const cs = await prisma.whatsappConversa.findMany({ where: { instanciaId: inst.id, contato_numero: { endsWith: ultimos8(numero) } }, select: { id: true, contato_numero: true, dono_id: true } });
    let conv = cs.find(c => ultimos8(c.contato_numero) === ultimos8(numero)) || null;
    if (!conv) {
      conv = await prisma.whatsappConversa.create({
        data: { instanciaId: inst.id, contato_numero: numero, contato_nome: l.nome, tipo_contato: 'LEAD', lead_id: lead!.id, bot_ativo: false, nao_lidas: 0 },
        select: { id: true, contato_numero: true, dono_id: true },
      });
    } else {
      // Passar para a Caroline = a conversa fica com ela (sem dono), vinculada ao lead.
      await prisma.whatsappConversa.update({ where: { id: conv.id }, data: { lead_id: lead!.id, tipo_contato: 'LEAD', contato_nome: l.nome || undefined, dono_id: null, bot_ativo: false } });
    }
    const temMsgs = await prisma.whatsappMensagem.count({ where: { conversaId: conv.id } });
    // Abertura que a Jessica mandou pelo celular antes do CRM registrar: guarda no histórico.
    if (aberturaEnviada && !temMsgs) {
      await prisma.whatsappMensagem.create({ data: { conversaId: conv.id, direcao: 'SAIDA', tipo: 'TEXTO', conteudo: ABERTURA_JESSICA(l.nome, l.segmento), status: 'ENVIADA', enviada_por: 'abertura_jessica' } });
    }
    await prisma.sdrLead.create({
      data: {
        lead_id: lead!.id, conversaId: conv.id, numero, nome: l.nome, empresa: l.empresa, email: l.email, segmento: l.segmento, campanha: l.campanha,
        cadastro_em: l.cadastro_em, abertura_enviada: aberturaEnviada, status: 'FILA', tentativas: aberturaEnviada ? 1 : 0,
        ultima_caroline_em: aberturaEnviada ? new Date() : null, criado_por: user.id,
      },
    });
    criados++;
  }
  registrarAcaoAgente('caroline', `recebeu ${criados} lead(s) para o primeiro contato`);
  // Já está com um agente: não duplica nem manda mensagem, mas completa o cadastro com os dados
  // da plataforma (empresa, e-mail, campanha), para o agente saber de onde o lead veio.
  let atualizados = 0;
  for (const l of prev.filter(x => !x.pode && x.numero)) {
    const s = await prisma.sdrLead.findFirst({ where: { numero: { endsWith: ultimos8(l.numero!) }, status: { in: ATIVOS } }, orderBy: { created_at: 'desc' } });
    if (!s) continue;
    await prisma.sdrLead.update({ where: { id: s.id }, data: { empresa: s.empresa || l.empresa, email: s.email || l.email, segmento: s.segmento || l.segmento, campanha: l.campanha || s.campanha, cadastro_em: s.cadastro_em || l.cadastro_em } });
    if (s.lead_id) {
      const lead = await prisma.lead.findUnique({ where: { id: s.lead_id }, select: { empresa: true, responsavel_email: true, segmento: true, campanha_nome: true } });
      await prisma.lead.update({ where: { id: s.lead_id }, data: {
        ...(!lead?.empresa && l.empresa ? { empresa: l.empresa } : {}), ...(!lead?.responsavel_email && l.email ? { responsavel_email: l.email } : {}),
        ...(!lead?.segmento && l.segmento ? { segmento: l.segmento } : {}), ...(l.campanha ? { campanha_nome: l.campanha, utm_campaign: l.campanha, utm_source: l.origem || 'facebook' } : {}),
      } as any }).catch(() => {});
      await prisma.leadObservacao.create({ data: { lead_id: s.lead_id, tipo: 'SISTEMA', descricao: `Também se inscreveu na campanha ${l.campanha || '—'}${l.empresa ? ` (empresa: ${l.empresa})` : ''}. Cadastro completado, sem duplicar.`, created_by: user.id, created_by_name: user.nome || 'Equipe' } }).catch(() => {});
    }
    atualizados++;
  }
  return { criados, atualizados, ignorados: prev.length - criados - atualizados };
}

/**
 * Lead do formulário de captação (site/blog), pedido da Jessica em 07/10/2026: entra na fila da Caroline
 * para o primeiro contato, como os leads de campanha (limite diário e horários continuam valendo).
 * Não chama: número bloqueado para agentes, cliente ativo, número já com um agente ou conversa com uma pessoa.
 */
export async function receberDoFormulario(prisma: PrismaClient, f: {
  leadId: string; numero: string; nome: string; empresa?: string | null; email?: string | null; segmento?: string | null; campanha: string; contexto: string;
}): Promise<'fila' | 'ja_com_agente' | 'com_pessoa' | 'cliente' | 'sem_agentes' | 'sem_whatsapp'> {
  const inst = await obterInstanciaEmpresa(prisma);
  if (!inst) return 'sem_whatsapp';
  if (await contatoSemAgentes(prisma, f.numero)) return 'sem_agentes';
  if (await ehClienteAtivo(prisma, f.numero)) return 'cliente';
  if (await prisma.sdrLead.findFirst({ where: { numero: { endsWith: ultimos8(f.numero) }, status: { in: ATIVOS } }, select: { id: true } })) return 'ja_com_agente';
  const cs = await prisma.whatsappConversa.findMany({ where: { instanciaId: inst.id, contato_numero: { endsWith: ultimos8(f.numero) } }, select: { id: true, contato_numero: true, dono_id: true } });
  let conv = cs.find(c => ultimos8(c.contato_numero) === ultimos8(f.numero)) || null;
  if (conv?.dono_id) return 'com_pessoa'; // alguém da equipe já atende este número
  if (!conv) {
    conv = await prisma.whatsappConversa.create({
      data: { instanciaId: inst.id, contato_numero: f.numero, contato_nome: f.nome, tipo_contato: 'LEAD', lead_id: f.leadId, bot_ativo: false, nao_lidas: 0 },
      select: { id: true, contato_numero: true, dono_id: true },
    });
  } else {
    await prisma.whatsappConversa.update({ where: { id: conv.id }, data: { lead_id: f.leadId, tipo_contato: 'LEAD', contato_nome: f.nome || undefined, bot_ativo: false } });
  }
  await marcarPrioridade(prisma, conv.id, 'ALTA', 'chegou por campanha/página de captação');
  await prisma.sdrLead.create({
    data: {
      agente: 'caroline', lead_id: f.leadId, conversaId: conv.id, numero: f.numero, nome: f.nome, empresa: f.empresa || null, email: f.email || null,
      segmento: f.segmento || null, campanha: f.campanha, cadastro_em: new Date(), status: 'FILA', criado_por: 'formulario',
    },
  });
  // O que a pessoa pediu no formulário chega para a Caroline como contexto da conversa.
  const { anotar } = await import('./equipe.service');
  await anotar(prisma, { de: 'equipe', para: 'caroline', tipo: 'CONTEXTO', assunto: `Lead do formulário: ${f.nome}`, texto: f.contexto, ref: conv.id }).catch(() => {});
  registrarAcaoAgente('caroline', `recebeu ${f.nome} do formulário do site para o primeiro contato`);
  return 'fila';
}

/**
 * Fim da triagem da Bia (lead qualificado): a conversa passa para a Caroline, que responde
 * na próxima rodada (1 a 3 min). É contato que chegou sozinho: não conta no limite de primeiros contatos.
 */
export async function receberDaTriagem(prisma: PrismaClient, conversaId: string) {
  if (await prisma.sdrLead.findFirst({ where: { conversaId, status: { in: ATIVOS } }, select: { id: true } })) return;
  const c = await prisma.whatsappConversa.findUnique({ where: { id: conversaId }, select: { contato_numero: true, contato_nome: true, lead_id: true, bot_dados: true, dono_id: true } });
  if (!c || c.dono_id) return;
  const d: any = c.bot_dados || {};
  const agora = new Date();
  await prisma.sdrLead.create({
    data: {
      agente: 'caroline', conversaId, lead_id: c.lead_id, numero: c.contato_numero, nome: d.nome || c.contato_nome, segmento: d.segmento || null,
      empresa: d.receita?.nome_fantasia || d.receita?.razao_social || null, campanha: 'WhatsApp (triagem da Bia)', status: 'CONVERSANDO',
      ultima_lead_em: agora, primeiro_envio_em: null, criado_por: 'bia',
    },
  });
  registrarAcaoAgente('bia', `passou ${d.nome || c.contato_nome || 'um lead'} para a Caroline`);
  registrarAcaoAgente('caroline', `recebeu ${d.nome || c.contato_nome || 'um lead'} da Bia`);
  // Passagem de bastão com contexto: o que a Bia apurou na triagem vai para a Caroline.
  const apurado = [d.segmento && `segmento ${d.segmento}`, d.cidade && `cidade ${d.cidade}`, d.sistema_atual && `usa hoje ${d.sistema_atual}`, (d.receita?.nome_fantasia || d.receita?.razao_social) && `empresa ${d.receita?.nome_fantasia || d.receita?.razao_social}`, d.cnpj && `CNPJ ${d.cnpj}`].filter(Boolean).join(', ');
  const { anotar } = await import('./equipe.service');
  await anotar(prisma, { de: 'bia', para: 'caroline', tipo: 'CONTEXTO', assunto: `Lead da triagem: ${d.nome || c.contato_nome || c.contato_numero}`, texto: `Carol, passei ${d.nome || c.contato_nome || 'esse lead'} pela triagem e já mandei o material${apurado ? `. O que apurei: ${apurado}` : ''}. Segue com ele.`, ref: conversaId });
}

// ── Regras da conversa ──────────────────────────────────────────────────────

/** Uma pessoa assumiu depois que a Caroline pegou a conversa? (dono ou mensagem humana). */
async function pessoaAssumiu(prisma: PrismaClient, sdr: { conversaId: string | null; desde: Date }): Promise<boolean> {
  if (!sdr.conversaId) return false;
  const c = await prisma.whatsappConversa.findUnique({ where: { id: sdr.conversaId }, select: { dono_id: true } });
  if (c?.dono_id) return true;
  // Mensagem de uma pessoa (ex.: mandada do celular) sem assumir no CRM só conta como "conversando"
  // nos últimos 10 minutos; depois disso o agente segue, para o cliente nunca ficar sem resposta.
  const recente = new Date(Math.max(new Date(sdr.desde).getTime(), Date.now() - 10 * 60_000));
  const humana = await prisma.whatsappMensagem.findFirst({
    where: {
      conversaId: sdr.conversaId, direcao: 'SAIDA', created_at: { gt: recente },
      OR: [{ enviada_por: null }, { enviada_por: { notIn: [...REMETENTES_AUTOMATICOS, ...REMETENTES_SDR, 'abertura_jessica', 'assistente_ia'] } }],
    },
    select: { id: true },
  });
  return !!humana;
}

/**
 * Lê as últimas 40 mensagens antes de qualquer agente escrever (pedido da Jessica, 14/10/2026). Se alguém da equipe
 * disse para não chamar, se o cliente pediu para parar ou se a conversa é de cliente da casa (suporte, técnicos,
 * banco de dados...), o agente sai da conversa para sempre, sem mensagem, e a gestão recebe o aviso.
 */
async function sairSeContextoImpede(prisma: PrismaClient, sdr: any): Promise<boolean> {
  if (!sdr?.conversaId) return false;
  const ms = await prisma.whatsappMensagem.findMany({ where: { conversaId: sdr.conversaId }, orderBy: { created_at: 'desc' }, take: 40, select: { direcao: true, enviada_por: true, conteudo: true, transcricao: true } }).catch(() => []);
  const automaticos = new Set<string>([...REMETENTES_AUTOMATICOS, ...REMETENTES_SDR, 'abertura_jessica', 'assistente_ia', 'bot', 'cadencia_automatica', 'campanha']);
  const r = motivoParaNaoChamar(ms.map(m => ({ direcao: m.direcao, enviada_por: m.enviada_por, texto: m.transcricao || m.conteudo || '' })), por => !!por && automaticos.has(por));
  if (!r) return false;
  const d: any = sdr.dados || {};
  await prisma.sdrLead.update({ where: { id: sdr.id }, data: { status: 'HUMANO', dados: { ...d, retomar_em: null, parado_contexto: r.motivo, ...(r.motivo === 'ja_cliente' ? { ja_cliente: true } : {}) } } });
  await prisma.sdrMensagem.updateMany({ where: { sdrId: sdr.id, status: 'PENDENTE' }, data: { status: 'DESCARTADA' } }).catch(() => {});
  const porque = r.motivo === 'equipe_pediu' ? 'a equipe avisou que ele não deve mais ser chamado' : r.motivo === 'cliente_pediu' ? 'o cliente pediu para não ser mais chamado' : 'pela conversa ele já é cliente (assunto de suporte/pós-venda)';
  const { enviarAvisoGestao } = await import('./assistente-gestao.service');
  await enviarAvisoGestao(prisma, 'lead_qualificado', `🛑 *${nomeDe(sdr)} saiu da conversa de ${sdr.nome || sdr.numero}${sdr.empresa ? ` (${sdr.empresa})` : ''}*: ${porque}.\nTrecho: "${r.trecho}"\nNenhum agente escreve mais para esse contato.`).catch(() => {});
  if (sdr.lead_id) await prisma.leadObservacao.create({ data: { lead_id: sdr.lead_id, tipo: 'SISTEMA', descricao: `🛑 ${nomeDe(sdr)} saiu da conversa: ${porque}.`, created_by: 'bot', created_by_name: nomeDe(sdr) } }).catch(() => {});
  registrarAcaoAgente(agenteDe(sdr), `saiu da conversa de ${sdr.nome || 'um contato'}: ${porque}`);
  return true;
}

/** Grava em SdrLead.dados os sinais de que o contato não é loja e avisa a gestão uma vez por lead. Muta sdr.dados. */
async function marcarSinaisDeNaoLoja(prisma: PrismaClient, sdr: any) {
  const d: any = sdr.dados || {};
  if (d.loja_confirmada || d.perfil === 'loja') return;
  const conv = sdr.conversaId ? await prisma.whatsappConversa.findUnique({ where: { id: sdr.conversaId }, select: { contato_nome: true } }) : null;
  const robo = sdr.conversaId ? await prisma.whatsappMensagem.findMany({ where: { conversaId: sdr.conversaId, direcao: 'ENTRADA', tipo: 'TEXTO' }, orderBy: { created_at: 'asc' }, take: 5, select: { conteudo: true } }) : [];
  const sinais = sinaisDeNaoLoja({ perfil: conv?.contato_nome, empresa: sdr.empresa, textos: robo.filter(m => ehRespostaAutomatica(m.conteudo)).map(m => m.conteudo) });
  if (!sinais.length || JSON.stringify(d.sinais_nao_loja || []) === JSON.stringify(sinais)) { if (sinais.length) sdr.dados = { ...d, sinais_nao_loja: sinais }; return; }
  sdr.dados = { ...d, sinais_nao_loja: sinais };
  await prisma.sdrLead.update({ where: { id: sdr.id }, data: { dados: sdr.dados } });
  const { enviarAvisoGestao } = await import('./assistente-gestao.service');
  await enviarAvisoGestao(prisma, 'lead_qualificado', `🕵️ *Possível concorrente ou consultor*: ${sdr.nome || sdr.numero}${conv?.contato_nome ? ` (WhatsApp: "${conv.contato_nome}")` : ''}.\nSinais: ${sinais.join('; ')}.\n${nomeDe(sdr)} vai confirmar qual é a loja e a cidade antes de marcar qualquer coisa.`).catch(() => {});
  registrarAcaoAgente(agenteDe(sdr), `desconfiou de ${sdr.nome || 'um contato'}: ${sinais.join('; ')}`);
}

// Conversa inteira para o agente (14/10/2026): as últimas 40 mensagens (antes eram 14, e o começo da conversa,
// onde está por que o lead se inscreveu, se perdia) e, se a conversa for maior, as 4 primeiras.
async function historico(prisma: PrismaClient, conversaId: string) {
  const sel = { id: true, direcao: true, tipo: true, conteudo: true, transcricao: true, enviada_por: true, midia_url: true } as const;
  const ms = (await prisma.whatsappMensagem.findMany({ where: { conversaId }, orderBy: { created_at: 'desc' }, take: 40, select: sel })).reverse();
  const inicio = ms.length === 40 ? (await prisma.whatsappMensagem.findMany({ where: { conversaId }, orderBy: { created_at: 'asc' }, take: 4, select: sel })).filter(m => !ms.some(x => x.id === m.id)) : [];
  const linha = (m: typeof ms[number]) => {
    // Robô da loja não é o cliente: marcado para o agente não tratar como resposta dele.
    const quem = m.direcao === 'ENTRADA' ? (m.tipo === 'TEXTO' && ehRespostaAutomatica(m.conteudo) ? 'Robô da loja (mensagem automática)' : 'Cliente') : REMETENTES_SDR.includes(m.enviada_por || '') ? PERFIS_SDR[m.enviada_por as PerfilSdr].nome : m.enviada_por === 'abertura_jessica' || !m.enviada_por ? 'Jessica' : 'Empresa';
    const txt = m.tipo === 'AUDIO' ? `[áudio] ${m.transcricao || '(sem transcrição)'}` : m.tipo === 'IMAGEM' ? `[foto] ${m.conteudo || ''}` : (m.conteudo || '');
    return `${quem}: ${txt.replace(/\s+/g, ' ').trim().slice(0, 500)}`;
  };
  const linhas = [...(inicio.length ? [...inicio.map(linha), '(… mensagens do meio da conversa …)'] : []), ...ms.map(linha)];
  const ultimaFoto = ms.filter(m => m.direcao === 'ENTRADA' && m.tipo === 'IMAGEM' && (m.midia_url || '').startsWith('data:')).pop();
  return { texto: linhas.join('\n'), foto: ultimaFoto?.midia_url || null };
}

async function exemplosEditados(prisma: PrismaClient) {
  const xs = await prisma.sdrMensagem.findMany({ where: { status: 'EDITADA' }, orderBy: { decidido_em: 'desc' }, take: 6, select: { texto: true, texto_final: true } });
  return xs.filter(x => x.texto_final).map(x => ({ antes: x.texto.slice(0, 400), depois: x.texto_final!.slice(0, 400) }));
}

/**
 * Aprendizado com as conversas que a equipe assume: pares "cliente disse → pessoa respondeu"
 * dos últimos 30 dias (texto ou áudio transcrito), para os agentes fazerem igual ou melhor.
 * Cache de 30 min (a consulta varre mensagens).
 */
let cacheAprendizado: { em: number; pares: { cliente: string; equipe: string }[] } | null = null;
export async function aprendizadoDaEquipe(prisma: PrismaClient): Promise<{ cliente: string; equipe: string }[]> {
  if (cacheAprendizado && Date.now() - cacheAprendizado.em < 30 * 60_000) return cacheAprendizado.pares;
  const automaticos = [...REMETENTES_AUTOMATICOS, ...REMETENTES_SDR, 'bot', 'abertura_jessica', 'assistente_ia', 'campanha', 'cadencia_automatica'];
  const humanas = await prisma.whatsappMensagem.findMany({
    where: {
      direcao: 'SAIDA', created_at: { gte: new Date(Date.now() - 30 * 86400000) },
      OR: [{ enviada_por: null }, { enviada_por: { notIn: automaticos } }],
    },
    orderBy: { created_at: 'desc' }, take: 120,
    select: { conversaId: true, conteudo: true, transcricao: true, tipo: true, created_at: true },
  }).catch(() => []);
  const pares: { cliente: string; equipe: string }[] = [];
  const vistas = new Set<string>();
  for (const h of humanas) {
    if (pares.length >= 6) break;
    const resposta = (h.tipo === 'AUDIO' ? h.transcricao : h.conteudo) || '';
    if (resposta.trim().length < 25 || /^\[(áudio|imagem|vídeo|documento)\]$/i.test(resposta.trim()) || vistas.has(h.conversaId)) continue;
    const antes = await prisma.whatsappMensagem.findFirst({
      where: { conversaId: h.conversaId, direcao: 'ENTRADA', created_at: { lt: h.created_at } }, orderBy: { created_at: 'desc' },
      select: { conteudo: true, transcricao: true, tipo: true },
    }).catch(() => null);
    const cliente = (antes?.tipo === 'AUDIO' ? antes.transcricao : antes?.conteudo) || '';
    if (cliente.trim().length < 2) continue;
    vistas.add(h.conversaId);
    pares.push({ cliente: cliente.trim().slice(0, 300), equipe: resposta.trim().slice(0, 500) });
  }
  cacheAprendizado = { em: Date.now(), pares };
  return pares;
}

// Resumo da proposta do cliente (para o agente relembrar). Guarda os valores citados, que ficam liberados no filtro de preço.
const brl = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
function resumoProposta(x: any, valores: string[]): string | null {
  const plano = String(x.plano_selecionado || '').toUpperCase();
  const mensal = plano === 'BASIC' ? x.mensalidade_basic : plano === 'PRO' ? x.mensalidade_pro : plano === 'PLUS' ? x.mensalidade_plus : null;
  const partes: string[] = [];
  const v = (n: number) => { const t = brl(n); valores.push(t); return t; };
  if (plano) partes.push(`plano ${plano === 'PLUS' ? 'Plus' : plano === 'PRO' ? 'Pro' : plano === 'BASIC' ? 'Basic' : plano}`);
  if (mensal) partes.push(`mensalidade ${v(mensal)}`);
  const impl = x.valor_final || x.valor_implantacao;
  if (impl) partes.push(`implantação ${v(impl)}`);
  if (x.parcelas && x.valor_parcela) partes.push(`${x.entrada ? `entrada de ${v(x.entrada)} + ` : ''}${x.parcelas}x de ${v(x.valor_parcela)}`);
  return partes.length ? partes.join(', ') : null;
}

const ASSUNTO_COMERCIAL = /(cobr|valor|r\$|\d+\s*reais|pag(ar|amento|uei)|boleto|servico|contrat|jessica|thiago|farmacia popular|banco de dados|troca de cnpj|cnpj|unidade nova|loja nova|filial|orcamento|nota fiscal)/;
// Contexto do cliente (cadastro e serviços contratados) pelo telefone, para o agente não responder no escuro.
async function contextoDoCliente(prisma: PrismaClient, numero: string | null | undefined): Promise<string> {
  const fim = ultimos8(numero || '');
  if (fim.length < 8) return '';
  const cli: any = await prisma.cliente.findFirst({ where: { OR: [{ telefone: { endsWith: fim } }, { telefone1: { endsWith: fim } }, { telefone2: { endsWith: fim } }] } as any, select: { id: true, razao_social: true, status: true } as any }).catch(() => null);
  if (!cli) return '';
  const vendas: any[] = await prisma.vendaAdicional.findMany({ where: { cliente_id: cli.id, status: { not: 'CANCELADO' } }, orderBy: { created_at: 'desc' }, take: 5, select: { descricao_servico: true, valor_venda: true, etapa: true, status: true, created_at: true, parceiro: { select: { nome: true } } } as any }).catch(() => []);
  const linhas = vendas.map(v => `- ${v.parceiro?.nome || 'Serviço'}${v.descricao_servico ? ` (${String(v.descricao_servico).slice(0, 120)})` : ''}${v.valor_venda ? `, ${brl(v.valor_venda)}` : ''}, fase ${v.etapa || v.status}, lançado em ${new Date(v.created_at).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`);
  return `CONTEXTO DO CLIENTE: este contato JÁ É CLIENTE da Prosystem (${cli.razao_social || 'cadastro'}${cli.status ? `, ${cli.status}` : ''}).${linhas.length ? ` Serviços contratados com a equipe:
${linhas.join('\n')}` : ''}
Não trate como lead novo. Se ele falar de um desses serviços (prazo, valor, andamento), responda com esses dados, sem inventar, e diga que vai confirmar o andamento com a responsável (use acao "duvida_fora_material" com a dúvida dele).`;
}

async function ehClienteAtivo(prisma: PrismaClient, numero: string | null | undefined): Promise<boolean> {
  const fim = ultimos8(numero || '');
  if (fim.length < 8) return false;
  const c: any = await prisma.cliente.findFirst({ where: { OR: [{ telefone: { endsWith: fim } }, { telefone1: { endsWith: fim } }, { telefone2: { endsWith: fim } }] } as any, select: { status: true } as any }).catch(() => null);
  return !!c && !/inativ|cancel/i.test(String(c.status || ''));
}
// Contato que já usa o Prosystem não é lead: sai da lista do agente (não apaga nada, só encerra o follow-up).
const JA_CLIENTE = /(ja (usa|usamos|utiliza|utilizamos|tem|temos|e|somos) (o )?(sistema )?(da )?prosystem|ja (e|somos) cliente|ja usa(mos)? o sistema de voces|cliente prosystem|ja usa o prosystem)/;
async function tirarDaListaJaCliente(prisma: PrismaClient, sdr: any, motivo: string) {
  const d: any = sdr.dados || {};
  await prisma.sdrLead.update({ where: { id: sdr.id }, data: { status: 'SEM_INTERESSE', dados: { ...d, ja_cliente: true, ja_cliente_motivo: motivo, ja_cliente_em: new Date().toISOString(), retomar_em: null } } });
  registrarAcaoAgente(agenteDe(sdr), `tirou ${sdr.nome || sdr.empresa || 'um contato'} da lista: já é cliente Prosystem`);
}

/**
 * Quem respondeu passou o WhatsApp do decisor (dono/gerente): vira lead novo, ligado à mesma empresa,
 * e entra na fila da Caroline para a captação do zero (a fila respeita limite, intervalo e horário do número).
 * Não duplica: número já em conversa com agente, cliente ativo ou marcado sem agente fica de fora.
 */
export async function registrarDecisorIndicado(prisma: PrismaClient, sdr: any, nc: NonNullable<RespostaCaroline['novo_contato']>) {
  const numero = nc.numero;
  // Mesma pessoa pedindo para ser chamada em outro número dela (12/11/2026): prioridade máxima, chamada na hora.
  const mesma = !!nc.mesma_pessoa;
  const quem = mesma ? (sdr.nome || 'a mesma pessoa') : [nc.nome, nc.cargo].filter(Boolean).join(', ') || 'o responsável';
  const anotar = (descricao: string) => sdr.lead_id
    ? prisma.leadObservacao.create({ data: { lead_id: sdr.lead_id, tipo: 'SISTEMA', descricao, created_by: 'bot', created_by_name: nomeDe(sdr) } }).catch(() => {})
    : Promise.resolve();
  if (ultimos8(numero) === ultimos8(sdr.numero || '')) return;
  if (await prisma.sdrLead.findFirst({ where: { numero: { endsWith: ultimos8(numero) }, status: { in: ATIVOS } }, select: { id: true } })) {
    await anotar(`📇 A loja passou o contato de ${quem}: ${numero}. Esse número já está em conversa com um agente.`);
    return;
  }
  if (await ehClienteAtivo(prisma, numero) || await contatoSemAgentes(prisma, numero)) {
    await anotar(`📇 A loja passou o contato de ${quem}: ${numero}. Não entra na captação (já é cliente ou está marcado para não falar com agentes).`);
    return;
  }
  const inst = await obterInstanciaEmpresa(prisma);
  if (!inst) return;
  const d: any = sdr.dados || {};
  const origem = sdr.lead_id ? await prisma.lead.findUnique({ where: { id: sdr.lead_id }, select: { empresa: true, nome_fantasia: true, razao_social: true, cnpj: true, segmento: true, cidade: true, estado: true } }).catch(() => null) : null;
  const empresa = sdr.empresa || origem?.nome_fantasia || origem?.empresa || null;
  const obs = mesma
    ? `O cliente pediu, na conversa com ${nomeDe(sdr)} (número ${sdr.numero}), para ser chamado neste número. Já demonstrou interesse: a conversa continua aqui.`
    : `Decisor indicado pela própria loja na conversa com ${nomeDe(sdr)} (número da loja: ${sdr.numero}). ${quem}${empresa ? `, da ${empresa}` : ''}. Captação do zero.`;
  let lead = await acharLead(prisma, numero);
  // Mesma pessoa, mesma empresa: o outro número entra no lead que já existe, sem duplicar.
  if (!lead && mesma && sdr.lead_id) lead = { id: sdr.lead_id } as any;
  if (!lead) {
    const novo = await prisma.lead.create({
      data: {
        nome: empresa || nc.nome || numero, nome_fantasia: origem?.nome_fantasia || null, razao_social: origem?.razao_social || null, empresa, cnpj: origem?.cnpj || null,
        segmento: sdr.segmento || origem?.segmento || null, cidade: d.cidade || origem?.cidade || null, estado: origem?.estado || null,
        responsavel_nome: nc.nome, telefone: numero, responsavel_telefone: numero, origem: 'INDICACAO', temperatura: 'FRIO', etapa_sdr: 'NOVO_LEAD',
        campanha_nome: 'Decisor indicado pela loja', observacoes: obs, created_by: agenteDe(sdr),
      } as any,
      select: { id: true },
    });
    lead = { id: novo.id } as any;
  }
  await prisma.leadObservacao.create({ data: { lead_id: lead!.id, tipo: 'SISTEMA', descricao: obs, created_by: 'bot', created_by_name: nomeDe(sdr) } }).catch(() => {});
  const conv = await garantirConversaLead(prisma, inst.id, numero, mesma ? sdr.nome : nc.nome, lead!.id);
  const novoSdr = await prisma.sdrLead.create({
    data: {
      agente: 'caroline', lead_id: lead!.id, conversaId: conv.id, numero, nome: mesma ? sdr.nome : nc.nome, empresa, segmento: sdr.segmento, campanha: mesma ? 'Outro número passado pelo cliente' : 'Decisor indicado pela loja',
      cadastro_em: new Date(), status: 'FILA', criado_por: agenteDe(sdr),
      dados: { indicacao: { por: sdr.nome || null, cargo: nc.cargo, sdr_origem: sdr.id, numero_loja: sdr.numero }, ...(d.cidade ? { cidade: d.cidade } : {}), ...(d.sistema_atual ? { sistema_atual: d.sistema_atual } : {}) },
    },
  });
  if (mesma) {
    await prisma.sdrLead.update({ where: { id: sdr.id }, data: { dados: { ...d, outro_numero_passado: numero } } }).catch(() => {});
    await marcarPrioridade(prisma, conv.id, 'CRITICA', 'o cliente pediu para ser chamado neste número');
    // Chamada na hora, com texto fixo (sem IA: nada pode atrasar nem sair do contexto). Conta no limite do dia como
    // primeiro contato. Se o envio falhar, o lead fica na fila da Caroline e a gestão é avisada.
    const tipoLoja = /padar|confeit/i.test(sdr.segmento || '') ? 'da padaria' : /farm|drog|manipula/i.test(sdr.segmento || '') ? 'da farmácia' : 'da loja';
    const texto = `Oi! Aqui é a Caroline, da Prosystem Sistemas. Você pediu agora há pouco, no outro número, para eu te chamar por aqui. 😊 Para eu te falar só do que interessa: o que mais toma o seu tempo hoje na rotina ${tipoLoja}?`;
    try {
      await enviarMensagens(prisma, inst.instance_token!, novoSdr, [texto]);
      const agora = new Date();
      const { indicacao: _i, ...dadosNovo } = (novoSdr.dados as any) || {};
      await prisma.sdrLead.update({ where: { id: novoSdr.id }, data: { status: 'AGUARDANDO', tentativas: 1, primeiro_envio_em: agora, ultima_caroline_em: agora, dados: { ...dadosNovo, outro_numero: { sdr_origem: sdr.id, numero_anterior: sdr.numero } } } });
      await prisma.sdrMensagem.create({ data: { sdrId: novoSdr.id, conversaId: conv.id, texto, status: 'ENVIADA_AUTO', acao: 'continuar', decidido_em: agora } });
      await anotar(`📞 O cliente pediu para ser chamado no número ${numero}. A Caroline chamou na hora; a conversa continua lá.`);
      registrarAcaoAgente(agenteDe(sdr), `chamou ${sdr.nome || sdr.empresa || 'um lead'} no outro número que ele passou (prioridade máxima)`);
    } catch (e: any) {
      console.warn('[CAROLINE] outro número:', e?.message);
      await anotar(`📞 O cliente pediu para ser chamado no número ${numero}. O envio na hora falhou (${String(e?.message || e).slice(0, 120)}); ficou na fila da Caroline.`);
      const { enviarAvisoGestao } = await import('./assistente-gestao.service');
      await enviarAvisoGestao(prisma, 'lead_qualificado', `🚨 *Prioridade máxima: ${sdr.nome || sdr.empresa || sdr.numero} pediu para ser chamado no número ${numero}* e a Caroline não conseguiu chamar na hora. Chame você: https://comercial.prosystemnet.com/whatsapp?conversa=${conv.id}`).catch(() => {});
    }
    return;
  }
  await prisma.sdrLead.update({ where: { id: sdr.id }, data: { dados: { ...d, decisor: quem, decisor_numero: numero } } }).catch(() => {});
  await anotar(`📇 A loja passou o contato de ${quem}: ${numero}. Cadastrado como lead novo; a Caroline começa a captação com ele.`);
  registrarAcaoAgente(agenteDe(sdr), `conseguiu o contato do decisor de ${empresa || 'uma loja'} (${quem}): virou lead novo`);
}

/**
 * Indicação premiada (parte 3 do plano, 14/10/2026): o cliente indicou alguém no contato de ativo. Vira lead novo
 * (origem INDICACAO), fica registrada em Indicacao (prêmio da Meta 2026: 50% na próxima mensalidade se fechar) e
 * entra na fila da Caroline, que abre a conversa citando o cliente que indicou. Não duplica número em conversa com
 * agente, cliente ativo nem contato marcado sem agentes.
 */
export async function cadastrarIndicacaoDeCliente(prisma: PrismaClient, p: { clienteId: string; clienteNome: string | null; nome: string; telefone: string; empresa?: string | null; segmento?: string | null; userId: string; userNome?: string | null }) {
  const numero = (p.telefone || '').replace(/\D/g, '').replace(/^(?!55)(\d{10,11})$/, '55$1');
  if (numero.length < 12) throw new Error('Telefone do indicado inválido: use DDD + número.');
  const quemIndicou = p.clienteNome || 'um cliente Prosystem';
  if (await prisma.sdrLead.findFirst({ where: { numero: { endsWith: ultimos8(numero) }, status: { in: ATIVOS } }, select: { id: true } })) throw new Error('Esse número já está em conversa com um agente.');
  if (await ehClienteAtivo(prisma, numero)) throw new Error('Esse número já é de um cliente Prosystem.');
  if (await contatoSemAgentes(prisma, numero)) throw new Error('Esse contato está marcado para não falar com agentes (equipe, parceiro ou fornecedor).');
  const inst = await obterInstanciaEmpresa(prisma);
  if (!inst) throw new Error('O WhatsApp da empresa não está conectado.');
  const obs = `Indicação de cliente: ${quemIndicou} indicou ${p.nome}${p.empresa ? ` (${p.empresa})` : ''}, registrada no Programa de Ativos por ${p.userNome || 'a equipe'}. Prêmio: 50% de desconto na próxima mensalidade do cliente se a indicação fechar contrato.`;
  let lead = await acharLead(prisma, numero);
  if (!lead) {
    const novo = await prisma.lead.create({
      data: { nome: p.empresa || p.nome, empresa: p.empresa || null, segmento: p.segmento || null, responsavel_nome: p.nome, telefone: numero, responsavel_telefone: numero, origem: 'INDICACAO', temperatura: 'MORNO', etapa_sdr: 'NOVO_LEAD', campanha_nome: 'Indicação de cliente', observacoes: obs, created_by: p.userId } as any,
      select: { id: true },
    });
    lead = { id: novo.id } as any;
  }
  await prisma.leadObservacao.create({ data: { lead_id: lead!.id, tipo: 'SISTEMA', descricao: `🤝 ${obs}`, created_by: p.userId, created_by_name: p.userNome || 'Equipe' } }).catch(() => {});
  const indicacao = await prisma.indicacao.create({ data: { cliente_indicador_id: p.clienteId, lead_id: lead!.id, nome_indicado: p.nome, telefone_indicado: numero, empresa_indicado: p.empresa || null, status: 'PENDENTE', observacoes: 'Prêmio: 50% na próxima mensalidade se fechar (Meta Comercial 2026).' } });
  const conv = await garantirConversaLead(prisma, inst.id, numero, p.nome, lead!.id);
  await prisma.sdrLead.create({
    data: {
      agente: 'caroline', lead_id: lead!.id, conversaId: conv.id, numero, nome: p.nome, empresa: p.empresa || null, segmento: p.segmento || null, campanha: 'Indicação de cliente',
      cadastro_em: new Date(), status: 'FILA', criado_por: 'indicacao',
      dados: { indicacao: { por: quemIndicou, cargo: null, cliente: true, indicacao_id: indicacao.id } },
    },
  });
  registrarAcaoAgente('caroline', `recebeu uma indicação de ${quemIndicou}: ${p.nome}${p.empresa ? ` (${p.empresa})` : ''}`);
  return { lead_id: lead!.id, indicacao_id: indicacao.id };
}

async function garantirConversaLead(prisma: PrismaClient, instanciaId: string, numero: string, nome: string | null, leadId: string) {
  const cs = await prisma.whatsappConversa.findMany({ where: { instanciaId, contato_numero: { endsWith: ultimos8(numero) } }, select: { id: true, contato_numero: true } });
  const achou = cs.find(c => ultimos8(c.contato_numero) === ultimos8(numero));
  if (achou) {
    await prisma.whatsappConversa.update({ where: { id: achou.id }, data: { lead_id: leadId, tipo_contato: 'LEAD', contato_nome: nome || undefined, dono_id: null, bot_ativo: false } });
    return achou;
  }
  return prisma.whatsappConversa.create({ data: { instanciaId, contato_numero: numero, contato_nome: nome, tipo_contato: 'LEAD', lead_id: leadId, bot_ativo: false, nao_lidas: 0 }, select: { id: true, contato_numero: true } });
}

/**
 * Apresentação do segmento para esta mensagem (padaria → padaria, farmácia → farmácia), com a marca de já enviada
 * se o link já está na conversa. null quando não se aplica: segmento desconhecido, Luiz Felipe (já tem proposta),
 * recuperação de proposta e o primeiro contato ativo (prospecção do Heitor ou indicação), que vai sem link para
 * proteger o número; nesses o link sai na primeira resposta.
 */
async function apresentacaoPara(prisma: PrismaClient, sdr: any, fase: FaseCaroline): Promise<Apresentacao | null> {
  const d: any = sdr.dados || {};
  if (agenteDe(sdr) === 'luiz_felipe' || sdr.proposta_id || recuperacaoAtiva(sdr) || !sdr.conversaId) return null;
  if (fase === 'abertura' && (d.prospeccao || d.indicacao)) return null;
  // Ramo real pela conversa vale mais que o cadastro (Breno, material de construção, recebeu a de padaria em 14/10/2026).
  const ap = d.segmento_real ? apresentacaoDoSegmento(d.segmento_real) : apresentacaoDoSegmento(sdr.segmento, sdr.empresa);
  if (!ap) return null;
  const enviada = !!(await prisma.whatsappMensagem.findFirst({ where: { conversaId: sdr.conversaId, direcao: 'SAIDA', conteudo: { contains: MARCA_APRESENTACAO } }, select: { id: true } }).catch(() => null));
  return { ...ap, enviada };
}

/** Link da apresentação pendente garantido na mensagem (só quando a conversa segue; nunca em despedida). */
function comApresentacao(r: RespostaCaroline, ap: Apresentacao | null): RespostaCaroline {
  if (!ap || ap.enviada || !['continuar', 'oferecer_demo'].includes(r.acao)) return r;
  return { ...r, mensagens: garantirLinkApresentacao(r.mensagens, ap.url) };
}

async function gerarResposta(prisma: PrismaClient, sdr: any, fase: FaseCaroline, dica = ''): Promise<RespostaCaroline | null> {
  const valoresProposta: string[] = [];
  const { guiaComercial } = await import('./assistente-ia.service');
  const { instrucoesPara } = await import('./agentes-conversa.service');
  const { chamarGemini } = await import('./ia-gemini.service');
  const h = await historico(prisma, sdr.conversaId);
  // Quem é de verdade (14/10/2026): nome do WhatsApp, empresa e robô com cara de concorrente/consultor ("Prosyst Mentorias").
  // Vai para a ficha (o agente confirma a loja antes de avançar) e a gestão é avisada uma vez.
  await marcarSinaisDeNaoLoja(prisma, sdr).catch(() => {});
  // Observações da equipe (ex.: ligação por telefone): contexto que não está no WhatsApp.
  const notas = await prisma.whatsappNota.findMany({ where: { conversaId: sdr.conversaId }, orderBy: { created_at: 'desc' }, take: 5, select: { texto: true, created_at: true } }).catch(() => []);
  if (notas.length) h.texto = `[Observações da equipe sobre este cliente, use como contexto e não repita literalmente:\n${notas.reverse().map(n => `- ${n.created_at.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}: ${n.texto.slice(0, 400)}`).join('\n')}]\n\n${h.texto}`;
  // Assuntos da semana da Sofia (últimos 14 dias): só do segmento exato do lead e de gestão
  // (farmácia não recebe assunto de manipulação; assunto clínico/de produto fica de fora).
  const pesquisas = await prisma.pesquisaSetor.findMany({ where: { created_at: { gte: new Date(Date.now() - 60 * 864e5) } }, orderBy: { created_at: 'desc' }, take: 10, select: { itens: true, created_at: true } }).catch(() => []);
  const norm = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const seg = norm(sdr.segmento || '');
  const atualidades = pesquisas.flatMap(x => ((Array.isArray(x.itens) ? x.itens : []) as any[]).map(i => ({ ...i, _em: x.created_at })))
    .filter(i => {
      const s = norm(String(i?.segmento || ''));
      return i?.titulo && (s === seg || s.startsWith('gest'));
    })
    .slice(0, 8).map(i => ({ segmento: String(i.segmento || ''), titulo: `${String(i.titulo)} (pesquisado em ${new Date(i._em).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })})`, resumo: String(i.resumo || '').slice(0, 300), por_que_importa: String(i.por_que_importa || '').slice(0, 200) }));
  // Versões que a Jessica descartou desde a última mensagem enviada: refazer diferente, seguindo o pedido dela.
  const desde = sdr.ultima_caroline_em && !sdr.abertura_enviada ? sdr.ultima_caroline_em : sdr.desde;
  const descartadas = await prisma.sdrMensagem.findMany({ where: { sdrId: sdr.id, status: 'DESCARTADA', created_at: { gte: desde } }, orderBy: { created_at: 'desc' }, take: 4, select: { texto: true, texto_final: true, acao: true } });
  // Mostra também o motivo da Laya (23/11/2026): a versão descartada por repetição precisa dizer isso.
  const motivoLaya = (a: string | null) => { try { return String(JSON.parse(a || '{}')?.laya_motivo || ''); } catch { return ''; } };
  const refazer = descartadas.length
    ? '\n=== ESTAS VERSÕES SUAS FORAM DESCARTADAS E NÃO SAÍRAM (pense diferente: outro gancho, outra estrutura, outras palavras; nunca repita) ===\n' +
      descartadas.map(d => `- "${d.texto.slice(0, 400)}"${motivoLaya(d.acao) ? `\n  A Laya segurou: ${motivoLaya(d.acao).slice(0, 200)}` : ''}${d.texto_final ? `\n  Motivo: ${d.texto_final.slice(0, 300)}` : ''}`).join('\n')
    : '';
  const ap = await apresentacaoPara(prisma, sdr, fase);
  const { contextoDaEquipe } = await import('./equipe.service');
  const daEquipe = await contextoDaEquipe(prisma, sdr.conversaId);
  const p = promptCaroline({
    guia: await guiaComercial(prisma), instrucoes: (await instrucoesPara(prisma, agenteDe(sdr))) + (await import('@/lib/assistente/conversas-agentes').then(m => { const x = m.memoriaDoAgente(agenteDe(sdr)); return x.length ? `\n### O que você aprendeu com os colegas (use se ajudar)\n${x.slice(0, 5).map(y => `- ${y.texto}`).join('\n')}` : ''; })) + daEquipe + refazer + (dica ? `\n=== ATENÇÃO NESTA RESPOSTA ===\n${dica}` : ''), exemplos: await exemplosEditados(prisma), aprendizado: await aprendizadoDaEquipe(prisma),
    historico: h.texto, fase, saudacao: saudacaoAgora(new Date()),
    perfil: agenteDe(sdr),
    apresentacao: ap,
    // Campanha: só dias 20+, e uma vez por mês por cliente (depois de autorizada ou recusada não pede de novo).
    janelaCampanha: janelaCampanhaAtiva(new Date()) && (sdr.dados as any)?.campanha_mes !== new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 7),
    // Condição autorizada vale 5 dias corridos a partir da autorização; depois some da conversa.
    descontoAutorizado: campanhaVigente((sdr.dados as any)?.desconto_autorizado) ? (sdr.dados as any).desconto_autorizado : null,
    followup: {
      cadastro_em: sdr.cadastro_em ? new Date(sdr.cadastro_em).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', month: 'long', year: 'numeric' }) : null,
      proposta: sdr.proposta_id ? await prisma.propostaComercial.findUnique({ where: { id: sdr.proposta_id }, select: { plano_selecionado: true, wpp_enviada_em: true, created_at: true, status: true, mensalidade_basic: true, mensalidade_pro: true, mensalidade_plus: true, valor_implantacao: true, valor_final: true, entrada: true, parcelas: true, valor_parcela: true } })
        .then(x => x && { plano: x.plano_selecionado, status: x.status, enviada_em: (x.wpp_enviada_em || x.created_at).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }), resumo: resumoProposta(x, valoresProposta) }).catch(() => null) : null,
    },
    // Assuntos da atualidade só no follow-up de quem já conversou (1ª e 2ª retomadas usam o dia a dia).
    atualidades: fase === 'retomada' && sdr.ultima_lead_em ? atualidades : [],
    lead: { nome: agenteDe(sdr) === 'caroline' ? sdr.nome : await nomeParaChamar(prisma, sdr.numero, sdr.nome), empresa: sdr.empresa, segmento: sdr.segmento, campanha: sdr.campanha, abertura_jessica: sdr.abertura_enviada, tentativa: sdr.tentativas, ja_conversou: !!sdr.ultima_lead_em, combinado: fase === 'retomada' && (sdr.dados as any)?.chamar_combinado ? String((sdr.dados as any).chamar_combinado) : null,
      indicacao: (sdr.dados as any)?.indicacao ? { por: (sdr.dados as any).indicacao.por || null, cargo: (sdr.dados as any).indicacao.cargo || null, cliente: !!(sdr.dados as any).indicacao.cliente } : null,
      prospeccao: (sdr.dados as any)?.prospeccao ? { cidade: (sdr.dados as any).cidade || null, bairro: (sdr.dados as any).bairro || null } : null,
      recuperacao: recuperacaoAtiva(sdr) ? { motivo_informado: recuperacaoAtiva(sdr).motivo_informado || null, pergunta_feita: !!recuperacaoAtiva(sdr).pergunta_feita_em } : null,
      ficha: fichaDoLead(sdr) },
  });
  const partes: any[] = [{ text: p.usuario }];
  const dm = lerDataUrl(h.foto); // aceita parâmetros no data URL (15/10/2026)
  if (fase === 'resposta' && dm && dm.base64.length < 6_000_000) partes.push({ inline_data: { mime_type: dm.mime, data: dm.base64 } });
  for (let i = 0; i < 2; i++) {
    try {
      const bruto = await chamarGemini(prisma, { sistema: p.sistema, partes, json: true, temperatura: 0.5, timeoutMs: 90_000, agente: agenteDe(sdr) });
      const r = lerRespostaCaroline(JSON.parse(bruto.replace(/^```(json)?|```$/g, '').trim()), valoresProposta);
      if (r) return comApresentacao(r, ap);
    } catch (e: any) { console.warn('[CAROLINE] IA:', e?.message); motivoFalha.set(sdr.id, `a IA não respondeu (${String(e?.message || e).slice(0, 160)})`); continue; }
    motivoFalha.set(sdr.id, 'a IA devolveu uma resposta fora do formato');
  }
  return null;
}

// Por que a última fala de cada lead falhou (vai no aviso à gestão e no lead).
const motivoFalha = new Map<string, string>();
const SEM_WHATSAPP = /not on whatsapp|não tem whatsapp|nao tem whatsapp|not exists|não existe no whatsapp/i;

/** Número sem WhatsApp: o lead sai da fila (status SEM_WHATSAPP) com o motivo, sem contar como falha do número. */
async function tirarDaFilaSemWhatsapp(prisma: PrismaClient, sdr: any, motivo: string) {
  const d: any = sdr.dados || {};
  await prisma.sdrLead.update({ where: { id: sdr.id }, data: { status: 'SEM_WHATSAPP', dados: { ...d, motivo_saida: motivo, saiu_em: new Date().toISOString() } } }).catch(() => {});
  if (sdr.lead_id) await prisma.leadObservacao.create({ data: { lead_id: sdr.lead_id, tipo: 'SISTEMA', descricao: `📵 ${nomeDe(sdr)} não conseguiu chamar: ${motivo}. Confira o telefone do lead.`, created_by: 'bot', created_by_name: nomeDe(sdr) } }).catch(() => {});
  registrarAcaoAgente(agenteDe(sdr), `tirou ${sdr.nome || sdr.numero} da fila: ${motivo}`);
}

async function enviarMensagens(prisma: PrismaClient, token: string, sdr: any, mensagens: string[]) {
  const conv = await prisma.whatsappConversa.findUnique({ where: { id: sdr.conversaId }, select: { contato_numero: true, dono_id: true } });
  if (!conv) throw new Error('Conversa não encontrada.');
  for (const m of mensagens) {
    const r = await evo.enviarTexto(token, conv.contato_numero, m, tempoDigitando(m));
    await prisma.whatsappMensagem.create({ data: { conversaId: sdr.conversaId, externo_id: r.externo_id, direcao: 'SAIDA', tipo: 'TEXTO', conteudo: m, status: 'ENVIADA', enviada_por: agenteDe(sdr) } });
  }
  await prisma.whatsappConversa.update({ where: { id: sdr.conversaId }, data: { ultima_mensagem: mensagens[mensagens.length - 1].slice(0, 200), ultima_em: new Date() } });
  emitirEventoConversa(conv.dono_id, 'conversa_atualizada', { conversaId: sdr.conversaId });
  // Central de Leads acompanha: o agente falou com o lead (com proposta = Luiz Felipe retomando a proposta).
  const { avancarEtapaLead } = await import('@/lib/etapa-lead');
  await avancarEtapaLead(prisma, sdr.lead_id, sdr.proposta_id ? 'PROPOSTA_ENVIADA' : 'PRIMEIRO_CONTATO',
    sdr.proposta_id ? `${nomeDe(sdr)} está acompanhando a proposta enviada` : `${nomeDe(sdr)} fez o primeiro contato pelo WhatsApp`, nomeDe(sdr));
}

/**
 * Prioridade de atendimento definida pela Laya (pedido da Jessica, 12/11/2026). Só sobe: quem baixa é uma pessoa,
 * pelo menu da conversa. Máxima = respondeu com interesse ou passou outro contato; alta = veio de campanha/página.
 */
export async function marcarPrioridade(prisma: PrismaClient, conversaId: string | null | undefined, nivel: PrioridadeConversa, motivo: string) {
  if (!conversaId) return;
  const c = await prisma.whatsappConversa.findUnique({ where: { id: conversaId }, select: { prioridade: true, sla_prazo_em: true, contato_nome: true, dono_id: true } }).catch(() => null);
  if (!c || !sobePrioridade(c.prioridade, nivel)) return;
  await prisma.whatsappConversa.update({ where: { id: conversaId }, data: { prioridade: nivel, ...(c.sla_prazo_em ? { sla_prazo_em: calcularSlaPrazo(nivel) } : {}) } }).catch(() => {});
  registrarAcaoAgente('laya', `marcou prioridade ${nivel === 'CRITICA' ? 'máxima' : 'alta'} na conversa de ${c.contato_nome || 'um lead'}: ${motivo}`);
  emitirEventoConversa(c.dono_id, 'conversa_atualizada', { conversaId });
}

/**
 * Cliente escreveu e ninguém respondeu em 2 minutos (resposta presa, IA falhando, mensagem segurada): prioridade
 * máxima e aviso à gestão com o link, uma vez por fala do cliente. Nenhum interessado espera calado (12/11/2026).
 */
async function avisarSemResposta(prisma: PrismaClient, s: any, porque: string) {
  if (!s.conversaId || !s.ultima_lead_em) return;
  const { podeEnviarUmaVez } = await import('./envio-unico.service');
  if (!await podeEnviarUmaVez(prisma, `sem_resposta.${s.id}.${new Date(s.ultima_lead_em).getTime()}`, 24 * 30)) return;
  await marcarPrioridade(prisma, s.conversaId, 'CRITICA', 'cliente esperando resposta há mais de 2 minutos');
  const ult = await prisma.whatsappMensagem.findFirst({ where: { conversaId: s.conversaId, direcao: 'ENTRADA' }, orderBy: { created_at: 'desc' }, select: { conteudo: true, transcricao: true } });
  const { enviarAvisoGestao } = await import('./assistente-gestao.service');
  await enviarAvisoGestao(prisma, 'lead_qualificado', `🚨 *Prioridade máxima: ${s.nome || s.empresa || s.numero} está sem resposta*\nO cliente escreveu: "${((ult?.transcricao || ult?.conteudo) || '').replace(/\s+/g, ' ').slice(0, 200)}"\n${nomeDe(s)} não respondeu em 2 minutos (${porque}). Responda você: https://comercial.prosystemnet.com/whatsapp?conversa=${s.conversaId}`).catch(() => {});
}

/** Vídeos, treinamento e suporte técnico são do setor de suporte: avisa que o agente é do comercial e manda o botão. */
async function encaminharSuporte(prisma: PrismaClient, token: string, sdr: any) {
  const conv = await prisma.whatsappConversa.findUnique({ where: { id: sdr.conversaId }, select: { contato_numero: true, dono_id: true } });
  if (!conv) return;
  const { LINK_CONTATO_GERAL } = await import('@/lib/triagem/fluxo');
  const texto = mensagemSuporte(nomeDe(sdr));
  const r = await evo.enviarMenu(token, conv.contato_numero, { modo: 'button', texto, opcoes: [{ id: LINK_CONTATO_GERAL, texto: '💬 Falar com o suporte' }] } as any);
  await prisma.whatsappMensagem.create({ data: { conversaId: sdr.conversaId, externo_id: r.externo_id, direcao: 'SAIDA', tipo: 'TEXTO', conteudo: `${texto}\n\n▫️ 💬 Falar com o suporte`, status: 'ENVIADA', enviada_por: agenteDe(sdr) } });
  await prisma.whatsappConversa.update({ where: { id: sdr.conversaId }, data: { ultima_mensagem: texto.slice(0, 200), ultima_em: new Date() } });
  emitirEventoConversa(conv.dono_id, 'conversa_atualizada', { conversaId: sdr.conversaId });
  registrarAcaoAgente(agenteDe(sdr), `encaminhou ${sdr.nome || 'um cliente'} para o suporte (vídeos/treinamento)`);
}

/**
 * Chamariz para quem não respondeu: botões de resposta com um toque (responder é mais fácil
 * que digitar) e, na última tentativa, a imagem do material do segmento.
 */
export const BOTOES_RETOMADA = [
  { id: 'sdr_quero', texto: 'Quero saber mais' },
  { id: 'sdr_depois', texto: 'Me chama depois' },
  { id: 'sdr_nao', texto: 'Agora não' },
];
async function enviarChamariz(prisma: PrismaClient, token: string, sdr: any, ultima: boolean) {
  const conv = await prisma.whatsappConversa.findUnique({ where: { id: sdr.conversaId }, select: { contato_numero: true } });
  if (!conv) return;
  if (ultima) {
    const { obterConfigTriagem } = await import('./triagem-config.service');
    const cfg = await obterConfigTriagem(prisma);
    const m = /padar|confeit/i.test(sdr.segmento || '') ? cfg.material.padaria : cfg.material.farmacia;
    if (m.imagem) {
      const r: any = await evo.enviarArquivo(token, conv.contato_numero, m.imagem, 'prosystem.jpg').catch(() => ({}));
      await prisma.whatsappMensagem.create({ data: { conversaId: sdr.conversaId, externo_id: r.externo_id, direcao: 'SAIDA', tipo: r.tipo || 'IMAGEM', conteudo: '🖼️ Imagem', midia_url: m.imagem, status: 'ENVIADA', enviada_por: agenteDe(sdr) } }).catch(() => {});
    }
  }
  const menu = { modo: 'button' as const, texto: 'Se preferir, é só tocar numa opção 👇', rodape: `${nomeDe(sdr)} · Prosystem`, opcoes: BOTOES_RETOMADA };
  const r: any = await evo.enviarMenu(token, conv.contato_numero, menu).catch(() => ({}));
  await prisma.whatsappMensagem.create({ data: { conversaId: sdr.conversaId, externo_id: r.externo_id, direcao: 'SAIDA', tipo: 'TEXTO', conteudo: `${menu.texto}\n\n${menu.opcoes.map(o => `▫️ ${o.texto}`).join('\n')}`, status: 'ENVIADA', enviada_por: agenteDe(sdr) } }).catch(() => {});
}

/** Sinal de interesse (clique em botão): sobe a nota até um mínimo, sem nunca baixar. */
export async function registrarInteresse(prisma: PrismaClient, sdr: any, notaMinima: number, motivo: string) {
  const atual = await prisma.sdrLead.findUnique({ where: { id: sdr.id }, select: { nota: true, nota_motivo: true, dados: true, lead_id: true, conversaId: true, temperatura: true } });
  if (!atual) return;
  if ((atual.nota ?? 0) < notaMinima) {
    const temperatura = temperaturaDaNota(notaMinima);
    await prisma.sdrLead.update({ where: { id: sdr.id }, data: { nota: notaMinima, nota_motivo: motivo, temperatura, dados: { ...((atual.dados as any) || {}), intencao: 'comprar' } } });
    if (atual.lead_id) {
      const lead = await prisma.lead.findUnique({ where: { id: atual.lead_id }, select: { temperatura: true } }).catch(() => null);
      if (lead && lead.temperatura !== temperatura && !['QUENTE', 'MUITO_QUENTE'].includes(lead.temperatura)) {
        await prisma.lead.update({ where: { id: atual.lead_id }, data: { temperatura } }).catch(() => {});
        await registrarMudancaTemperatura(prisma, { leadId: atual.lead_id, temperaturaAnterior: lead.temperatura, temperaturaNova: temperatura, autorNome: `${nomeDe(sdr)} (nota ${notaMinima})` }).catch(() => {});
      }
      await prisma.leadObservacao.create({ data: { lead_id: atual.lead_id, tipo: 'SISTEMA', descricao: `🤖 ${nomeDe(sdr)}: ${motivo}. Termômetro ${notaMinima}/100.`, created_by: 'bot', created_by_name: nomeDe(sdr) } }).catch(() => {});
    }
  }
  // Intenção na conversa (o que a Laya mostra no painel): quer comprar.
  if (atual.conversaId) {
    const c = await prisma.whatsappConversa.findUnique({ where: { id: atual.conversaId }, select: { ia_sugestao: true } });
    await prisma.whatsappConversa.update({ where: { id: atual.conversaId }, data: { ia_sugestao: { ...((c?.ia_sugestao as any) || { segmento: 'nao_sei', cancelar: 0, urgencia: 0 }), intencao: 'comprar' } } }).catch(() => {});
  }
  registrarAcaoAgente(agenteDe(sdr), `registrou interesse de ${sdr.nome || 'um lead'}: ${motivo}`);
  await passarParaCaroline(prisma, sdr, motivo);
}

/** Julio achou interesse: a conversa passa para a Caroline, que aprofunda a dor e marca a demonstração. */
export async function passarParaCaroline(prisma: PrismaClient, sdr: any, motivo: string) {
  if (agenteDe(sdr) !== 'julio') return;
  const r = await prisma.sdrLead.updateMany({ where: { id: sdr.id, agente: 'julio' }, data: { agente: 'caroline' } });
  if (!r.count) return;
  if (sdr.lead_id) {
    await prisma.leadObservacao.create({ data: { lead_id: sdr.lead_id, tipo: 'SISTEMA', descricao: `🤖 Julio passou para a Caroline: ${motivo}`, created_by: 'bot', created_by_name: 'Julio' } }).catch(() => {});
  }
  registrarAcaoAgente('julio', `passou ${sdr.nome || 'um lead'} para a Caroline (${motivo})`);
  registrarAcaoAgente('caroline', `recebeu ${sdr.nome || 'um lead'} do Julio`);
  // Passagem de bastão com contexto: o que o Julio sabe desse cliente vai para a Caroline.
  const dJ: any = sdr.dados || {};
  const sabido = [dJ.dor_principal && `dor: ${dJ.dor_principal}`, dJ.sistema_atual && `usa hoje ${dJ.sistema_atual}`, dJ.cidade && `cidade ${dJ.cidade}`, dJ.decisor && `decisor: ${dJ.decisor}`, dJ.momento && `momento: ${dJ.momento}`, sdr.nota != null && `termômetro ${sdr.nota}`].filter(Boolean).join('; ');
  import('./equipe.service').then(m => m.anotar(prisma, { de: 'julio', para: 'caroline', tipo: 'CONTEXTO', assunto: `Lead ${sdr.empresa || sdr.nome || ''}`.trim(), texto: `Carol, retomei ${sdr.nome || 'esse lead'}${sdr.empresa ? ` da ${sdr.empresa}` : ''} e ele mostrou interesse (${motivo}).${sabido ? ` O que já sei: ${sabido}.` : ''} É contigo.`, ref: sdr.conversaId })).catch(() => {});
  import('@/lib/assistente/conversas-agentes').then(m => m.registrarConversaAgentes('julio', 'caroline', `Lead ${sdr.empresa || sdr.nome || ''}`.trim(), [
    { quem: 'julio', texto: `Carol, ${sdr.nome || 'esse lead'}${sdr.empresa ? ` da ${sdr.empresa}` : ''} mostrou interesse. É contigo!` },
    { quem: 'caroline', texto: 'Oba! Deixa comigo: vou entender a dor e marcar a demonstração.' },
    { quem: 'julio', texto: `Anotei: ${String(motivo).slice(0, 80)}` },
  ])).catch(() => {});
}

async function atualizarTermometro(prisma: PrismaClient, sdr: any, r: RespostaCaroline) {
  const temperatura = temperaturaDaNota(r.nota);
  const pediuDecisor = r.dados.interlocutor === 'atendente' && r.acao === 'continuar' && !(sdr.dados as any)?.pediu_decisor_em;
  // Parte 2 do plano (14/10/2026): quando o lead mostrou interesse pela primeira vez (conta as 48 h até a demonstração).
  const virouInteressado = r.nota >= 35 && !(sdr.dados as any)?.interessado_em;
  const dados = { ...(sdr.dados || {}), ...Object.fromEntries(Object.entries(r.dados).filter(([, v]) => v)), ...(r.dor_principal ? { dor_principal: r.dor_principal } : {}), ...(pediuDecisor ? { pediu_decisor_em: new Date().toISOString() } : {}), ...(virouInteressado ? { interessado_em: new Date().toISOString() } : {}) };
  await prisma.sdrLead.update({ where: { id: sdr.id }, data: { nota: r.nota, nota_motivo: r.nota_motivo, temperatura, dados } });
  // Dados para a proposta (15/10/2026): o que o cliente mandou vai para o lead (só preenche o que está vazio),
  // para a consultora montar a proposta sem perguntar de novo.
  if (sdr.lead_id && (r.dados.cnpj || r.dados.email || r.dados.computadores)) {
    const l = await prisma.lead.findUnique({ where: { id: sdr.lead_id }, select: { cnpj: true, responsavel_email: true, qtd_caixas: true } }).catch(() => null);
    const qtd = Number(String(r.dados.computadores || '').match(/\d+/)?.[0]);
    const up: any = {
      ...(r.dados.cnpj && !l?.cnpj ? { cnpj: r.dados.cnpj } : {}),
      ...(r.dados.email && !l?.responsavel_email ? { responsavel_email: r.dados.email } : {}),
      ...(qtd > 0 && qtd < 100 && !l?.qtd_caixas ? { qtd_caixas: qtd } : {}),
    };
    if (l && Object.keys(up).length) await prisma.lead.update({ where: { id: sdr.lead_id }, data: up }).catch(() => {});
  }
  if (sdr.lead_id) {
    const lead = await prisma.lead.findUnique({ where: { id: sdr.lead_id }, select: { temperatura: true } }).catch(() => null);
    if (lead && lead.temperatura !== temperatura) {
      await prisma.lead.update({ where: { id: sdr.lead_id }, data: { temperatura, ...(dados.cidade ? { cidade: String(dados.cidade).slice(0, 100) } : {}), ...(dados.sistema_atual ? { sistema_atual: String(dados.sistema_atual).slice(0, 100) } : {}) } as any }).catch(() => {});
      await registrarMudancaTemperatura(prisma, { leadId: sdr.lead_id, temperaturaAnterior: lead.temperatura, temperaturaNova: temperatura, autorNome: `${nomeDe(sdr)} (nota ${r.nota})` }).catch(() => {});
    }
  }
  return dados;
}

function resumoLead(sdr: any, dados: any, r: { nota: number; nota_motivo: string }) {
  return [
    `🤖 ${nomeDe(sdr)}: ${sdr.nome || ''}${sdr.empresa ? ` · ${sdr.empresa}` : ''}`,
    `Termômetro: ${r.nota}/100 (${temperaturaDaNota(r.nota).replace('_', ' ').toLowerCase()}): ${r.nota_motivo || '—'}`,
    `Dor principal: ${dados.dor_principal || 'não identificada'}`,
    dados.cidade ? `Cidade: ${dados.cidade}` : null, dados.sistema_atual ? `Sistema atual: ${dados.sistema_atual}` : null,
    dados.lojas ? `Lojas/caixas: ${dados.lojas}` : null, dados.momento ? `Momento: ${dados.momento}` : null, dados.decisor ? `Decisor: ${dados.decisor}` : null,
    sdr.campanha ? `Campanha: ${sdr.campanha}` : null,
    // Dados para a proposta (CNPJ, e-mail, computadores, loja nova ou troca) e o que ainda falta.
    linhaDadosProposta(dados)?.replace(/^- /, '📋 ') || null,
  ].filter(Boolean).join('\n');
}

/** Entrega o lead à vendedora: entra em "Leads para Distribuir" e a gestão é avisada (só no expediente). */
export async function entregarParaVendedora(prisma: PrismaClient, sdrId: string) {
  const s = await prisma.sdrLead.findUnique({ where: { id: sdrId } });
  if (!s) return;
  const d: any = s.dados || {};
  // Alguém já assumiu a conversa: o lead é dessa pessoa, não volta para a distribuição.
  const conv = s.conversaId ? await prisma.whatsappConversa.findUnique({ where: { id: s.conversaId }, select: { dono_id: true } }) : null;
  if (conv?.dono_id) { await prisma.sdrLead.update({ where: { id: sdrId }, data: { dados: { ...d, entregar_em: null } } }); return; }
  if (s.lead_id) await prisma.lead.update({ where: { id: s.lead_id }, data: { etapa_sdr: 'QUALIFICADO' } }).catch(() => {});
  await prisma.sdrLead.update({ where: { id: sdrId }, data: { dados: { ...d, entregar_em: null, entregue_em: new Date().toISOString() } } });
  if (s.lead_id) await prisma.leadObservacao.create({ data: { lead_id: s.lead_id, tipo: 'SISTEMA', descricao: `${s.resumo || ''}\n\nPassado para a vendedora (Leads para Distribuir).`.trim(), created_by: 'bot', created_by_name: nomeDe(s) } }).catch(() => {});
  const { enviarAvisoGestao } = await import('./assistente-gestao.service');
  await enviarAvisoGestao(prisma, 'lead_qualificado', `🔔 *Lead pronto para a vendedora* (${nomeDe(s)})\n${s.resumo || s.nome || s.numero}`);
  registrarAcaoAgente(agenteDe(s), `passou ${s.nome || 'um lead'} para a vendedora`);
}

// Lista do Informativo Prosystem (jornal): quem não tem mais interesse só recebe informativos e novidades do blog.
export const ETIQUETA_NEWS = 'Informativo Prosystem';
const ETIQUETA_NEWS_ANTIGA = 'News';

/** Etiqueta do sistema que marca quem só recebe informativos da Prosystem (público "News" das campanhas). */
export async function etiquetaNews(prisma: PrismaClient) {
  const ja = await prisma.etiqueta.findFirst({ where: { nome: ETIQUETA_NEWS, tipo: 'LEAD' } });
  if (ja) return ja;
  // Etiqueta antiga "News" vira "Informativo Prosystem" (mesma lista, nome novo).
  const antiga = await prisma.etiqueta.findFirst({ where: { nome: ETIQUETA_NEWS_ANTIGA, tipo: 'LEAD' } });
  if (antiga) return prisma.etiqueta.update({ where: { id: antiga.id }, data: { nome: ETIQUETA_NEWS, descricao: 'Informativo Prosystem: só recebe o jornal e as novidades do blog (sem interesse agora, porta aberta).' } });
  return prisma.etiqueta.create({ data: { nome: ETIQUETA_NEWS, cor: '#7c3aed', tipo: 'LEAD', sistema: true, descricao: 'Informativo Prosystem: só recebe o jornal e as novidades do blog (sem interesse agora, porta aberta).', created_by: 'sistema' } });
}

/** Negócio perdido com o motivo do cliente (lead no funil + proposta) e contato na lista News. */
export async function marcarPerdidoNews(prisma: PrismaClient, sdr: any, motivo: string, texto: string, agente: string) {
  const descricao = texto.trim().slice(0, 300);
  const motivoCompleto = descricao ? `${motivo}: ${descricao}` : motivo;
  // Proposta sem lead vinculado (Luiz Felipe): acha o lead pelo celular; se não houver, cria um já
  // perdido, para o contato ficar no funil com o motivo e entrar na lista News.
  if (!sdr.lead_id && sdr.proposta_id) {
    const u8 = ultimos8(sdr.numero || '');
    const achado = u8 ? await prisma.lead.findFirst({ where: { deleted_at: null, OR: [{ responsavel_telefone: { endsWith: u8 } }, { telefone: { endsWith: u8 } }] }, select: { id: true } }) : null;
    let leadId = achado?.id;
    if (!leadId) {
      const pr = await prisma.propostaComercial.findUnique({ where: { id: sdr.proposta_id }, select: { created_by: true, vendedor_id: true, razao_social: true, nome_fantasia: true, responsavel_nome: true, responsavel_email: true, segmento: true, cidade: true, estado: true, cnpj: true } });
      const nome = pr?.nome_fantasia || pr?.razao_social || sdr.empresa || sdr.nome || sdr.numero;
      const novo = await prisma.lead.create({ data: { nome, empresa: nome, razao_social: pr?.razao_social, nome_fantasia: pr?.nome_fantasia, cnpj: pr?.cnpj, responsavel_nome: pr?.responsavel_nome || sdr.nome, responsavel_email: pr?.responsavel_email, email: pr?.responsavel_email, responsavel_telefone: sdr.numero, telefone: sdr.numero, segmento: pr?.segmento, cidade: pr?.cidade, estado: pr?.estado, origem: 'PROPOSTA', temperatura: 'FRIO', created_by: pr?.vendedor_id || pr?.created_by || 'sistema' } as any, select: { id: true } });
      leadId = novo.id;
    }
    await prisma.sdrLead.update({ where: { id: sdr.id }, data: { lead_id: leadId } });
    sdr = { ...sdr, lead_id: leadId };
  }
  if (sdr.lead_id) {
    const lead = await prisma.lead.findUnique({ where: { id: sdr.lead_id } });
    if (lead && lead.status !== 'PERDIDO') {
      await prisma.lead.update({ where: { id: lead.id }, data: { etapa_funil: 'PERDIDO', etapa_comercial: 'PERDIDO', status: 'PERDIDO' as any, motivo_perda: motivoCompleto } });
      const { randomUUID } = await import('crypto');
      await prisma.$executeRawUnsafe(
        `INSERT INTO LeadPerda (id, lead_id, lead_nome, etapa_anterior, etapa_destino, motivo, motivo_outro, observacoes, valor_oportunidade, vendedor_id, vendedor_nome) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        randomUUID(), lead.id, lead.nome, lead.etapa_funil, 'PERDIDO', motivo, descricao || null, `Registrado por ${agente} pela conversa do WhatsApp.`, lead.valor_estimado || 0, lead.responsavel_id || null, agente,
      );
    }
    const et = await etiquetaNews(prisma);
    await prisma.leadEtiquetaAplicada.upsert({ where: { lead_id_etiqueta_id: { lead_id: sdr.lead_id, etiqueta_id: et.id } }, create: { lead_id: sdr.lead_id, etiqueta_id: et.id }, update: {} });
  }
  if (sdr.proposta_id) {
    const p = await prisma.propostaComercial.findUnique({ where: { id: sdr.proposta_id }, select: { id: true, status: true } });
    if (p && p.status !== 'PERDIDA' && !PROPOSTA_FECHADA.includes(p.status)) {
      await prisma.propostaComercial.update({ where: { id: p.id }, data: { status: 'PERDIDA' } });
      await prisma.propostaHistorico.create({ data: { proposta_id: p.id, tipo: 'STATUS', campo_alterado: 'status', valor_anterior: p.status, valor_novo: 'PERDIDA', motivo: motivoCompleto, observacao: 'Cliente informou pelo WhatsApp. Contato passou para o Informativo Prosystem.', feito_por_nome: agente } });
      if (sdr.lead_id) await prisma.leadObservacao.create({ data: { lead_id: sdr.lead_id, tipo: 'STATUS', descricao: `📄 Proposta RECUSADA pelo cliente (${motivoCompleto}). Contato passou para o Informativo Prosystem.`, created_by: 'bot', created_by_name: agente } }).catch(() => {});
    }
  }
  registrarAcaoAgente(agenteDe(sdr), `marcou ${sdr.nome || 'um lead'} como perdido (${motivo}) e passou para o Informativo Prosystem`);
}

// ── Recuperação de proposta recusada (Luiz Felipe entende o motivo; conversa natural, sem botões) ──
const DIAS_SEM_RESPOSTA_RECUPERACAO = 3;
export function recuperacaoAtiva(sdr: any): any | null {
  const r = (sdr?.dados as any)?.recuperacao;
  return r && !r.desfecho ? r : null;
}

/** Marca o início da recuperação: proposta RECUSADA (histórico) e o SdrLead aguardando a resposta do cliente. */
export async function iniciarRecuperacao(prisma: PrismaClient, sdr: any, o: { origem: 'conversa' | 'vendedora'; motivo: string | null; texto: string; perguntou: boolean; por: string }) {
  const agora = new Date();
  const dados: any = sdr.dados || {};
  await prisma.sdrLead.update({
    where: { id: sdr.id },
    data: {
      status: o.perguntou ? 'AGUARDANDO' : 'FILA', tentativas: o.perguntou ? 1 : 0, ...(o.perguntou ? { ultima_caroline_em: agora } : {}),
      dados: { ...dados, retomar_em: null, ciclo_em: null, recuperacao: { origem: o.origem, iniciada_em: agora.toISOString(), pergunta_feita_em: o.perguntou ? agora.toISOString() : null, motivo_informado: [o.motivo, o.texto].filter(Boolean).join(': ') || null, desfecho: null } },
    },
  });
  if (sdr.proposta_id) {
    const p = await prisma.propostaComercial.findUnique({ where: { id: sdr.proposta_id }, select: { id: true, status: true } });
    if (p && !['RECUSADA', 'PERDIDA', 'ACEITA', 'CONTRATO_ASSINADO'].includes(p.status)) {
      await prisma.propostaComercial.update({ where: { id: p.id }, data: { status: 'RECUSADA' } });
      await prisma.propostaHistorico.create({ data: { proposta_id: p.id, tipo: 'STATUS', campo_alterado: 'status', valor_anterior: p.status, valor_novo: 'RECUSADA', motivo: o.motivo || null, observacao: 'Cliente recusou pelo WhatsApp. Luiz Felipe está entendendo o motivo para tentar recuperar.', feito_por_nome: o.por } }).catch(() => {});
    }
  }
  registrarAcaoAgente('luiz_felipe', `${sdr.nome || 'um cliente'} recusou a proposta: entendendo o motivo`);
}

/**
 * Vendedora marcou a proposta como RECUSADA e pediu a recuperação: a conversa volta para o Luiz Felipe
 * (entrega explícita da vendedora), que manda a 1ª mensagem no próximo ciclo do horário comercial.
 * Devolve o motivo de não ter iniciado, ou null quando iniciou.
 */
export async function recuperarPelaVendedora(prisma: PrismaClient, propostaId: string, motivo: string, por: string): Promise<string | null> {
  const pr = await prisma.propostaComercial.findUnique({ where: { id: propostaId }, select: { id: true, responsavel_nome: true, responsavel_telefone: true, nome_fantasia: true, razao_social: true, segmento: true, created_at: true } });
  if (!pr) return 'proposta não encontrada';
  const numero = numeroWhatsapp(pr.responsavel_telefone);
  if (!numero) return 'proposta sem celular do responsável';
  const inst = await obterInstanciaEmpresa(prisma);
  if (!inst) return 'WhatsApp da empresa não está conectado';
  const ja = await prisma.sdrLead.findFirst({ where: { proposta_id: pr.id }, orderBy: { created_at: 'desc' } });
  if ((ja?.dados as any)?.recuperacao) return 'esta proposta já passou por recuperação';
  const lead = await acharLead(prisma, numero);
  const conv = await conversaPara(prisma, inst.id, numero, { nome: pr.responsavel_nome, lead_id: lead?.id || null });
  if (conv.optout_campanhas) return 'o cliente pediu para não receber mensagens';
  // A vendedora entrega a conversa ao agente.
  await prisma.whatsappConversa.update({ where: { id: conv.id }, data: { dono_id: null, bot_ativo: false } }).catch(() => {});
  const sdr = ja
    ? await prisma.sdrLead.update({ where: { id: ja.id }, data: { agente: 'luiz_felipe', conversaId: conv.id } })
    : await prisma.sdrLead.create({ data: { agente: 'luiz_felipe', proposta_id: pr.id, lead_id: lead?.id || null, conversaId: conv.id, numero, nome: pr.responsavel_nome, empresa: (pr.nome_fantasia || pr.razao_social || '').trim() || null, segmento: pr.segmento, cadastro_em: pr.created_at, status: 'FILA', criado_por: 'luiz_felipe' } });
  await iniciarRecuperacao(prisma, sdr, { origem: 'vendedora', motivo, texto: '', perguntou: false, por });
  if (sdr.lead_id) await prisma.leadObservacao.create({ data: { lead_id: sdr.lead_id, tipo: 'STATUS', descricao: `📄 Proposta RECUSADA (${motivo}), marcada por ${por}. Luiz Felipe vai entender o motivo e tentar recuperar.`, created_by: 'bot', created_by_name: 'Luiz Felipe' } }).catch(() => {});
  return null;
}

async function voltouANegociar(prisma: PrismaClient, sdr: any) {
  if (!sdr.proposta_id) return;
  const p = await prisma.propostaComercial.findUnique({ where: { id: sdr.proposta_id }, select: { id: true, status: true } });
  if (p?.status !== 'RECUSADA') return;
  await prisma.propostaComercial.update({ where: { id: p.id }, data: { status: 'EM_NEGOCIACAO' } });
  await prisma.propostaHistorico.create({ data: { proposta_id: p.id, tipo: 'STATUS', campo_alterado: 'status', valor_anterior: 'RECUSADA', valor_novo: 'EM_NEGOCIACAO', observacao: 'Cliente voltou a negociar na conversa de recuperação com o Luiz Felipe.', feito_por_nome: 'Luiz Felipe' } }).catch(() => {});
  const atual = await prisma.sdrLead.findUnique({ where: { id: sdr.id }, select: { dados: true } });
  const d: any = atual?.dados || {};
  if (d.recuperacao) await prisma.sdrLead.update({ where: { id: sdr.id }, data: { dados: { ...d, recuperacao: { ...d.recuperacao, desfecho: 'recuperada', desfecho_em: new Date().toISOString() } } } });
  registrarAcaoAgente('luiz_felipe', `recuperou a conversa com ${sdr.nome || 'um cliente'}: proposta voltou para negociação`);
}

/** Sem resposta à pergunta em 3 dias: proposta PERDIDA e contato no Informativo, sem mandar mensagem. */
async function fecharRecuperacaoSemResposta(prisma: PrismaClient, s: any, agora: Date): Promise<boolean> {
  const rec = recuperacaoAtiva(s);
  const inicio = rec?.pergunta_feita_em || s.ultima_caroline_em;
  if (!inicio) return false;
  const desde = new Date(Math.max(new Date(inicio).getTime(), s.ultima_caroline_em ? new Date(s.ultima_caroline_em).getTime() : 0));
  if (s.ultima_lead_em && new Date(s.ultima_lead_em) > desde) return false; // o cliente respondeu: a conversa segue
  if (agora.getTime() - desde.getTime() < DIAS_SEM_RESPOSTA_RECUPERACAO * 864e5) return true; // esperando: nada de retomada
  await marcarPerdidoNews(prisma, s, 'OUTRO', `não informou o motivo da recusa (sem resposta em ${DIAS_SEM_RESPOSTA_RECUPERACAO} dias)`, 'Luiz Felipe').catch((e: any) => console.warn('[RECUPERACAO] fechar:', e?.message));
  await prisma.sdrLead.update({ where: { id: s.id }, data: { status: 'SEM_RESPOSTA', dados: { ...(s.dados || {}), recuperacao: { ...rec, desfecho: 'sem_resposta', desfecho_em: agora.toISOString() } } } });
  registrarAcaoAgente('luiz_felipe', `${s.nome || 'um cliente'} não respondeu em ${DIAS_SEM_RESPOSTA_RECUPERACAO} dias: proposta perdida, contato no Informativo`);
  return true;
}

// A decisão do agente (IA externa) vira comparação para a Laya: assunto e ramo da conversa.
async function aprenderLaya(prisma: PrismaClient, sdr: any, acao: string, nota?: number | null) {
  const intencao = acao === 'encaminhar_suporte' ? 'suporte' : ['oferecer_demo', 'passar_vendedora', 'recusou', 'aceitar_condicao', 'continuar', 'duvida_fora_material'].includes(acao) ? 'comprar' : null;
  const segmento = SEG_LAYA[sdr.segmento || ''] || (/padar|panif|confeit/i.test(sdr.segmento || '') ? 'padaria' : /manipula/i.test(sdr.segmento || '') ? 'manipulacao' : /farm|drog/i.test(sdr.segmento || '') ? 'farmacia' : undefined);
  // Nota de interesse do agente (0-100) → temperatura: até 34 Frio, 35-59 Morno, 60-79 Quente, 80+ Muito quente.
  const temperatura = typeof nota === 'number' && intencao === 'comprar' ? (nota >= 80 ? 'MUITO_QUENTE' : nota >= 60 ? 'QUENTE' : nota >= 35 ? 'MORNO' : 'FRIO') : undefined;
  if (!intencao && !segmento && !temperatura) return;
  const { aprenderComDecisao } = await import('./laya-cerebro.service');
  await aprenderComDecisao(prisma, sdr.conversaId, { ...(intencao ? { intencao } : {}), ...(segmento ? { segmento } : {}), ...(temperatura ? { temperatura } : {}) }, agenteDe(sdr)).catch(() => {});
}

async function aplicarAcao(prisma: PrismaClient, token: string, sdr: any, acaoIa: string, r: { nota: number; nota_motivo: string; duvida?: string | null; motivo_perda?: string | null }) {
  let acao = acaoIa;
  const { enviarAvisoGestao } = await import('./assistente-gestao.service');
  const atual = await prisma.sdrLead.findUnique({ where: { id: sdr.id } });
  const dados: any = atual?.dados || {};
  const resumo = resumoLead(atual, dados, r);
  const obs = (descricao: string) => atual?.lead_id && prisma.leadObservacao.create({ data: { lead_id: atual.lead_id, tipo: 'SISTEMA', descricao, created_by: 'bot', created_by_name: nomeDe(sdr) } }).catch(() => {});
  // Contato disse que já usa o Prosystem: sai da lista (sem marcar perda, sem lista News/Instagram).
  {
    const ultimas = sdr.conversaId ? await prisma.whatsappMensagem.findMany({ where: { conversaId: sdr.conversaId }, orderBy: { created_at: 'desc' }, take: 4, select: { conteudo: true } }).catch(() => []) : [];
    const texto = [r.nota_motivo || '', ...ultimas.map(m => m.conteudo || '')].join(' ').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    if (JA_CLIENTE.test(texto)) {
      await tirarDaListaJaCliente(prisma, atual || sdr, 'disse na conversa que já usa o Prosystem');
      await obs(`${resumo}\n\nJá é cliente Prosystem: retirado da lista de follow-up.`);
      return;
    }
  }
  const rec = recuperacaoAtiva(atual);
  if (acao === 'recusou' && (agenteDe(sdr) !== 'luiz_felipe' || !atual?.proposta_id || rec || dados.recuperacao)) acao = 'sem_interesse';
  if (acao === 'recusou') {
    // Primeira recusa: o Luiz Felipe já acolheu e perguntou o motivo. Nada de encerrar nem de botões.
    await iniciarRecuperacao(prisma, atual!, { origem: 'conversa', motivo: r.motivo_perda || null, texto: r.nota_motivo || '', perguntou: true, por: nomeDe(sdr) });
    await obs(`${resumo}\n\nCliente recusou a proposta pelo WhatsApp. ${nomeDe(sdr)} perguntou o motivo para tentar recuperar.`);
    return;
  }
  if (acao === 'oferecer_demo') {
    const { oferecerDemo } = await import('./assistente-demo.service');
    await oferecerDemo(prisma, token, sdr.conversaId, { aPartirDe: r.demo_a_partir || null }).catch((e: any) => console.warn('[CAROLINE] demo:', e?.message));
    await prisma.sdrLead.update({ where: { id: sdr.id }, data: { status: 'DEMO', resumo } });
    await obs(`${resumo}\n\nDemonstração oferecida.`);
    await enviarAvisoGestao(prisma, 'lead_qualificado', `🔥 *${nomeDe(sdr)} ofereceu demonstração*\n${resumo}`);
    registrarAcaoAgente(agenteDe(sdr), `ofereceu demonstração para ${atual?.nome || 'um lead'}`);
  } else if (acao === 'passar_vendedora') {
    await prisma.sdrLead.update({ where: { id: sdr.id }, data: { status: 'VENDEDORA', resumo } });
    const agora = new Date();
    if (horarioVendedora(agora)) {
      await entregarParaVendedora(prisma, sdr.id);
    } else {
      // Fora do expediente (seg–sex 8h30–17h): o lead fica guardado e entra às 8h30 do próximo dia útil.
      const quando = proximaJanelaVendedora(agora);
      const diaQ = quando.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
      const dia = diaQ === agora.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }) ? 'hoje' : nomeDoDia(diaQ, agora).replace(/ \(.*\)/, '');
      await prisma.sdrLead.update({ where: { id: sdr.id }, data: { dados: { ...dados, entregar_em: quando.toISOString() } } });
      await enviarMensagens(prisma, token, atual, [`A nossa consultora fala com você ${dia} a partir das 8h30. 😊`]).catch(() => {});
      await obs(`${resumo}\n\nFora do horário da vendedora: entra em Leads para Distribuir ${quando.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}.`);
      registrarAcaoAgente(agenteDe(sdr), `guardou ${atual?.nome || 'um lead'} para a vendedora (${dia} 8h30)`);
    }
  } else if (acao === 'sem_interesse') {
    await prisma.sdrLead.update({ where: { id: sdr.id }, data: { status: 'SEM_INTERESSE', resumo, ...(rec ? { dados: { ...dados, recuperacao: { ...rec, desfecho: 'perdida', desfecho_em: new Date().toISOString() } } } : {}) } });
    await obs(`${resumo}\n\nSem interesse no momento (encerrado com gentileza).`);
    registrarAcaoAgente(agenteDe(sdr), `encerrou: ${atual?.nome || 'lead'} sem interesse agora`);
    // Proposta recusada (Luiz Felipe) ou já fechou com outro sistema: negócio perdido com o motivo
    // que o cliente deu, e o contato passa para a lista News (só informativos) com o nosso Instagram.
    const motivo = r.motivo_perda || 'SEM_INTERESSE';
    if (atual && (atual.proposta_id || motivo === 'JA_TEM_FORNECEDOR')) {
      await marcarPerdidoNews(prisma, atual, motivo, r.nota_motivo || '', nomeDe(sdr)).catch((e: any) => console.warn('[CAROLINE] perda/news:', e?.message));
      await enviarMensagens(prisma, token, atual, [CONVITE_INSTAGRAM]).catch(() => {});
    } else if (atual?.lead_id) {
      // Sem interesse agora (ex.: "já resolvi"): só entra no Informativo Prosystem (jornal), sem virar perdido.
      const et = await etiquetaNews(prisma).catch(() => null);
      if (et) await prisma.leadEtiquetaAplicada.upsert({ where: { lead_id_etiqueta_id: { lead_id: atual.lead_id, etiqueta_id: et.id } }, create: { lead_id: atual.lead_id, etiqueta_id: et.id }, update: {} }).catch(() => {});
      await obs('📰 Sem interesse agora: passou para o Informativo Prosystem (recebe só o jornal e as novidades do blog).');
    }
  } else if (acao === 'aceitar_condicao') {
    // Cliente topou a condição autorizada: proposta atualizada e reenviada com os botões de aceite.
    const { aplicarCondicaoNaProposta } = await import('./assistente-negociacao.service');
    const ok = await aplicarCondicaoNaProposta(prisma, atual || sdr, nomeDe(sdr)).catch((e: any) => { console.warn('[CAROLINE] condição:', e?.message); return false; });
    await obs(`${resumo}\n\n${ok ? 'Cliente aceitou a condição da campanha: proposta atualizada e reenviada com os botões de aceite.' : 'Cliente quer a condição, mas não deu para atualizar a proposta sozinho.'}`);
    await enviarAvisoGestao(prisma, 'lead_qualificado', `🔥 *${atual?.nome || 'Cliente'} topou a condição da campanha* (${nomeDe(sdr)})\n${ok ? 'Proposta atualizada e reenviada com os botões de aceite.' : '⚠️ Não consegui atualizar a proposta: finalize manualmente.'}`);
    registrarAcaoAgente(agenteDe(sdr), `mandou a proposta com a condição da campanha para ${atual?.nome || 'um cliente'}`);
  } else if (acao === 'encaminhar_suporte') {
    // O texto do suporte sai no máximo uma vez a cada 7 dias na conversa; repetir irrita o cliente. Na repetição, avisa a gestão.
    const jaMandou = await prisma.whatsappMensagem.findFirst({ where: { conversaId: sdr.conversaId, direcao: 'SAIDA', conteudo: { contains: 'setor de suporte' }, created_at: { gte: new Date(Date.now() - 7 * 864e5) } }, select: { id: true } });
    if (jaMandou) {
      await prisma.sdrLead.update({ where: { id: sdr.id }, data: { status: 'HUMANO' } });
      await enviarAvisoGestao(prisma, 'lead_qualificado', `💬 *${atual?.nome || 'Cliente'}* escreveu de novo na conversa do ${nomeDe(sdr)} e o assunto não é comercial (o botão do suporte já tinha sido enviado). O agente saiu da conversa: dê uma olhada.`).catch(() => {});
      return;
    }
    await encaminharSuporte(prisma, token, atual || sdr).catch((e: any) => console.warn('[CAROLINE] suporte:', e?.message));
    await prisma.sdrLead.update({ where: { id: sdr.id }, data: { status: 'CONVERSANDO' } });
  } else if (acao === 'duvida_fora_material') {
    await enviarAvisoGestao(prisma, 'lead_qualificado', `❓ *Dúvida que ${nomeDe(sdr)} não sabe responder*\n${atual?.nome || ''}${atual?.empresa ? ` · ${atual.empresa}` : ''}: "${r.duvida || 'ver conversa'}"\nResponda na conversa do WhatsApp (ao responder, você assume e ela sai).`);
    await prisma.sdrLead.update({ where: { id: sdr.id }, data: { status: 'CONVERSANDO' } });
    // O Rafael não sabia: vai atrás da resposta (pesquisa e escreve para a Jessica aprovar; aprovada, vale para todos).
    // A dúvida sobe para o Rafael (o chefe) no mural da equipe; a resposta dele vale para todos.
    if (r.duvida) await import('./equipe.service').then(m => m.anotar(prisma, { de: agenteDe(sdr), para: 'rafael', tipo: 'DUVIDA', assunto: `Dúvida de ${atual?.nome || sdr.nome || 'cliente'}${atual?.empresa ? ` (${atual.empresa})` : ''}`, texto: r.duvida!, ref: sdr.conversaId })).catch(() => {});
    if (r.duvida) import('./especialista.service').then(m => m.pesquisarDuvida(prisma, r.duvida!, nomeDe(sdr), sdr.conversaId)).catch((e: any) => console.warn('[RAFAEL] dúvida:', e?.message));
  }
}

/**
 * Gera a próxima fala da Caroline e envia (ou deixa para aprovação).
 * Nunca lança; na dúvida não envia.
 */
/**
 * O agente não conseguiu responder quem acabou de escrever (16/10/2026: conversas abandonadas são gravíssimas).
 * A conversa continua "conversando" (a rodada tenta de novo em 10 min), a dúvida vai para o Rafael e os colegas
 * no mural e, na 2ª tentativa sem sucesso para a mesma mensagem, a gestão recebe o aviso com o link.
 */
async function pedirSocorro(prisma: PrismaClient, sdr: any, motivo: string) {
  try {
    const atual = await prisma.sdrLead.findUnique({ where: { id: sdr.id }, select: { dados: true, ultima_lead_em: true, conversaId: true } });
    const d: any = atual?.dados || {};
    const n = tentativasDeSocorro(d.socorro, atual?.ultima_lead_em) + 1;
    await prisma.sdrLead.update({ where: { id: sdr.id }, data: { status: 'CONVERSANDO', dados: { ...d, socorro: { n, em: new Date().toISOString(), motivo, ultima_lead_em: atual?.ultima_lead_em ? new Date(atual.ultima_lead_em).toISOString() : null } } } });
    const ult = sdr.conversaId ? await prisma.whatsappMensagem.findFirst({ where: { conversaId: sdr.conversaId, direcao: 'ENTRADA' }, orderBy: { created_at: 'desc' }, select: { conteudo: true, transcricao: true } }) : null;
    const fala = ((ult?.transcricao || ult?.conteudo) || '').replace(/\s+/g, ' ').slice(0, 200);
    if (n === 1) {
      const { anotar } = await import('./equipe.service');
      await anotar(prisma, { de: agenteDe(sdr), para: 'rafael', tipo: 'DUVIDA', assunto: `Socorro: ${sdr.nome || sdr.numero}`, texto: `O cliente escreveu "${fala}" e eu ${motivo}. Como continuo a conversa sem repetir e sem deixar ele sem resposta?`, ref: sdr.conversaId }).catch(() => {});
    }
    registrarAcaoAgente(agenteDe(sdr), `pediu socorro ao Rafael na conversa de ${sdr.nome || 'um lead'} (${n}ª tentativa): ${motivo}`);
    if (n === 2) {
      const { enviarAvisoGestao } = await import('./assistente-gestao.service');
      await enviarAvisoGestao(prisma, 'lead_qualificado', `🆘 *${nomeDe(sdr)} travou na conversa de ${sdr.nome || sdr.numero}*\nO cliente escreveu: "${fala}"\nO agente ${motivo} e já pediu ajuda ao Rafael. Ele tenta de novo a cada 10 min; se puder, responda você: https://comercial.prosystemnet.com/whatsapp?conversa=${sdr.conversaId}`).catch(() => {});
    }
  } catch (e: any) { console.warn('[AGENTES] socorro:', e?.message); }
}

async function falar(prisma: PrismaClient, token: string, sdrId: string, fase: FaseCaroline, dicaExtra = ''): Promise<'enviado' | 'aprovacao' | 'nada' | 'falha'> {
  const sdr = await prisma.sdrLead.findUnique({ where: { id: sdrId } });
  if (!sdr || !sdr.conversaId || !ATIVOS.includes(sdr.status)) return 'nada';
  // Contato marcado como equipe/parceiro/fornecedor/outro: nenhum agente escreve.
  if (await contatoSemAgentes(prisma, sdr.numero)) {
    await prisma.sdrLead.update({ where: { id: sdr.id }, data: { status: 'HUMANO', dados: { ...((sdr.dados as any) || {}), bloqueado_etiqueta: true } } });
    registrarAcaoAgente(agenteDe(sdr), `parou de falar com ${sdr.nome || 'um contato'}: está marcado como não lead/cliente`);
    return 'nada';
  }
  // Contexto da conversa antes de escrever: equipe pediu para não chamar, cliente pediu para parar ou é cliente da casa.
  if (await sairSeContextoImpede(prisma, sdr)) return 'nada';
  if (await pessoaAssumiu(prisma, sdr)) {
    await prisma.sdrLead.update({ where: { id: sdr.id }, data: { status: 'HUMANO' } });
    registrarAcaoAgente(agenteDe(sdr), `saiu da conversa de ${sdr.nome || 'um lead'}: uma pessoa assumiu`);
    return 'nada';
  }
  {
    const pend = await prisma.sdrMensagem.findFirst({ where: { sdrId, status: { in: ['PENDENTE', 'ENVIANDO'] } }, select: { id: true, status: true, created_at: true } });
    // O cliente escreveu de novo depois da mensagem que esperava aprovação: ela ficou velha. Sai da fila e o agente
    // responde ao que ele disse agora (12/11/2026: resposta a cliente nunca fica presa atrás de aprovação antiga).
    const velha = !!pend && fase === 'resposta' && pend.status === 'PENDENTE' && !!sdr.ultima_lead_em && pend.created_at < sdr.ultima_lead_em;
    if (velha) await prisma.sdrMensagem.update({ where: { id: pend!.id }, data: { status: 'DESCARTADA', texto_final: 'o cliente escreveu de novo antes da aprovação', decidido_em: new Date() } });
    else if (pend) return 'aprovacao';
  }
  // Trava do laço de repetição (23/11/2026): 2 mensagens seguradas pela Laya por repetição depois da última fala
  // do cliente = o agente não tem nada novo a dizer. Para de escrever nesta conversa (sem gastar IA) até o cliente
  // mandar uma mensagem nova, e a gestão recebe um aviso único com o link para responder.
  {
    const { travadaPorRepeticao, seguradasPorRepeticao } = await import('@/lib/laya-guardia');
    const seguradas = await prisma.sdrMensagem.findMany({ where: { conversaId: sdr.conversaId, acao: { contains: 'laya_motivo' }, ...(sdr.ultima_lead_em ? { created_at: { gt: sdr.ultima_lead_em } } : {}) }, select: { acao: true, created_at: true }, take: 20 });
    if (travadaPorRepeticao(seguradas, sdr.ultima_lead_em)) {
      const d: any = sdr.dados || {};
      const marca = sdr.ultima_lead_em ? new Date(sdr.ultima_lead_em).toISOString() : 'sem_resposta';
      if (d.parou_repeticao?.ultima_lead_em !== marca) {
        await prisma.sdrLead.update({ where: { id: sdr.id }, data: {
          ...(fase === 'resposta' ? { ultima_caroline_em: new Date() } : { status: 'AGUARDANDO', ultima_caroline_em: new Date() }),
          dados: { ...d, parou_repeticao: { em: new Date().toISOString(), ultima_lead_em: marca, seguradas: seguradasPorRepeticao(seguradas, sdr.ultima_lead_em) } },
        } });
        registrarAcaoAgente(agenteDe(sdr), `parou de escrever para ${sdr.nome || 'um lead'}: a Laya segurou 2 mensagens repetidas; só volta quando o cliente escrever`);
        registrarAcaoAgente('laya', `travou a conversa de ${sdr.nome || 'um lead'} com o ${nomeDe(sdr)}: 2 repetições seguidas, sem mensagem nova do cliente`);
        const { anotar } = await import('./equipe.service');
        await anotar(prisma, { de: 'laya', para: agenteDe(sdr), tipo: 'ORIENTACAO', assunto: `Pare de insistir com ${sdr.nome || sdr.numero}`, texto: 'Segurei 2 mensagens suas seguidas nesta conversa porque repetiam o que você já tinha dito. Você não escreve mais aqui até o cliente mandar uma mensagem nova. Quando ele escrever, responda ao que ele disse agora, com outras palavras, sem retomar a pergunta ou a oferta que já fez.', ref: sdr.conversaId }).catch(() => {});
        if (fase === 'resposta') {
          const { podeEnviarUmaVez } = await import('./envio-unico.service');
          if (await podeEnviarUmaVez(prisma, `repeticao.${sdr.id}.${marca}`, 24 * 30)) {
            const { enviarAvisoGestao } = await import('./assistente-gestao.service');
            await enviarAvisoGestao(prisma, 'lead_qualificado', `🔁 *${nomeDe(sdr)} parou na conversa de ${sdr.nome || sdr.numero}*\nA Laya segurou 2 mensagens seguidas que repetiam o que já tinha sido dito. Nada saiu para o cliente, e o agente só volta quando ele escrever de novo. Se quiser responder você: https://comercial.prosystemnet.com/whatsapp?conversa=${sdr.conversaId}`).catch(() => {});
          }
        }
      }
      return 'nada';
    }
  }
  // Últimas mensagens do agente: base da trava contra repetição e do "só confirmou".
  const ultimasDoAgente = await prisma.whatsappMensagem.findMany({ where: { conversaId: sdr.conversaId, direcao: 'SAIDA', enviada_por: agenteDe(sdr) }, orderBy: { created_at: 'desc' }, take: 4, select: { conteudo: true, created_at: true } });
  // Cliente só confirmou/agradeceu ("👍", "ok", "obrigado") depois da fala do agente: não responde.
  // A conversa fica em espera (retomada leve em 7 dias, ou na data que o cliente combinou).
  let dicaDecisor = '';
  if (fase === 'resposta') {
    const desdeAgente = ultimasDoAgente[0]?.created_at || sdr.desde;
    const novas = await prisma.whatsappMensagem.findMany({ where: { conversaId: sdr.conversaId, direcao: 'ENTRADA', created_at: { gt: desdeAgente } }, select: { conteudo: true, tipo: true } });
    // Sinal de vez (Laya, 10/11/2026): sem mensagem nova do cliente depois da última fala do agente, ninguém escreve.
    if (ultimasDoAgente.length && !novas.length) return 'nada';
    // Porteira de robô: quando as regras não pegam a saudação automática, a Laya decide (só com interlocutor ainda desconhecido).
    const dR: any = sdr.dados || {};
    const pessoaConhecida = dR.interlocutor === 'decisor' || dR.interlocutor === 'atendente';
    const roboPelaLaya = !soRoboDaLoja(novas) && !pessoaConhecida && novas.length <= 3
      && await import('./laya-cerebro.service').then(m => m.layaEhRobo(prisma, novas.filter(m => m.tipo === 'TEXTO').map(m => m.conteudo || ''))).catch(() => false);
    if (soRoboDaLoja(novas) || roboPelaLaya) {
      // Só respondeu o robô da loja (boas-vindas, horários, catálogo, folheto, encerramento ou pesquisa de nota).
      // Nenhum agente responde a robô (pedido da Jessica, 14/10/2026: o Julio agradeceu o robô da Nevespan um minuto
      // depois). O lead fica marcado como "só o robô respondeu" e segue o ritmo normal de retomada; na retomada o agente
      // escreve para a pessoa que vai ler e pede o contato de quem decide (regra QUEM ESTÁ FALANDO + ficha do lead).
      const dA: any = sdr.dados || {};
      const encerrou = novas.filter(m => m.tipo === 'TEXTO').every(m => ehEncerramentoAutomatico(m.conteudo));
      await prisma.sdrLead.update({ where: { id: sdr.id }, data: { status: 'AGUARDANDO', ultima_caroline_em: new Date(), dados: { ...dA, interlocutor: dA.interlocutor === 'decisor' || dA.interlocutor === 'atendente' ? dA.interlocutor : 'robo', robo_respondeu_em: new Date().toISOString() } } });
      registrarAcaoAgente(agenteDe(sdr), `recebeu a mensagem automática da loja de ${sdr.nome || 'um lead'}: ${encerrou ? 'o robô encerrou o atendimento' : roboPelaLaya ? 'a Laya identificou o robô' : 'só o robô respondeu'}, não respondeu ao robô`);
      return 'nada';
    }
    if (ultimasDoAgente.length && novas.length && novas.every(m => m.tipo === 'TEXTO' && ehSoConfirmacao(m.conteudo))) {
      const d: any = sdr.dados || {};
      const retomar = d.retomar_em && new Date(d.retomar_em) > new Date() ? d.retomar_em : new Date(`${new Date(Date.now() + 7 * 864e5).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })}T09:30:00-03:00`).toISOString();
      await prisma.sdrLead.update({ where: { id: sdr.id }, data: { status: 'AGUARDANDO', tentativas: 1, ultima_caroline_em: new Date(), dados: { ...d, retomar_em: retomar, combinado: d.combinado || null } } });
      registrarAcaoAgente(agenteDe(sdr), `${sdr.nome || 'o lead'} só confirmou: sem resposta, volta a falar em ${new Date(retomar).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`);
      return 'nada';
    }
  }
  // Trava contra saturação: retomada não sai se o agente já escreveu nas últimas 20 h e o cliente não respondeu.
  if (fase !== 'resposta' && ultimasDoAgente[0] && Date.now() - ultimasDoAgente[0].created_at.getTime() < 20 * 3600_000
      && !(sdr.ultima_lead_em && sdr.ultima_lead_em > ultimasDoAgente[0].created_at)) {
    const dT: any = sdr.dados || {};
    await prisma.sdrLead.update({ where: { id: sdr.id }, data: { status: 'AGUARDANDO', dados: { ...dT, retomar_em: emDiasUteis(dT.adiou_em ? DIAS_RETOMADA_ADIOU : 1).toISOString() } } });
    registrarAcaoAgente(agenteDe(sdr), `segurou uma retomada para ${sdr.nome || 'um lead'}: já tinha escrito há pouco, sem resposta`);
    return 'nada';
  }
  // Trava da pausa pedida pelo cliente (auditoria 22/12/2026, #107): "vendi a loja", "estou viajando", "eu te chamo".
  // Só nas retomadas: a resposta a uma mensagem nova do cliente segue normal. Combinado com data (dados.combinado)
  // tem prioridade: o agente cumpre o que combinou.
  if (fase !== 'resposta' && !(sdr.dados as any)?.combinado) {
    const ultE = await prisma.whatsappMensagem.findFirst({ where: { conversaId: sdr.conversaId, direcao: 'ENTRADA' }, orderBy: { created_at: 'desc' }, select: { conteudo: true, transcricao: true, created_at: true } });
    const pausa = pausaPedidaPeloCliente(ultE?.transcricao || ultE?.conteudo);
    if (pausa && ultE) {
      const dP: any = sdr.dados || {};
      const dias = DIAS_PAUSA_CLIENTE[pausa.motivo];
      const liberaEm = dias == null ? null : new Date(ultE.created_at.getTime() + dias * 864e5);
      if (!liberaEm || liberaEm > new Date()) {
        const porque = pausa.motivo === 'vendeu_loja' ? 'disse que vendeu ou fechou a loja' : pausa.motivo === 'ausente' ? 'avisou que está ausente (viagem/férias)' : 'disse que ele mesmo vai chamar quando precisar';
        await prisma.sdrLead.update({ where: { id: sdr.id }, data: liberaEm
          ? { status: 'AGUARDANDO', dados: { ...dP, retomar_em: liberaEm.toISOString(), pausa_cliente: { motivo: pausa.motivo, trecho: pausa.trecho, em: new Date().toISOString() } } }
          : { status: 'SEM_INTERESSE', dados: { ...dP, retomar_em: null, parado_contexto: 'vendeu_loja', pausa_cliente: { motivo: pausa.motivo, trecho: pausa.trecho, em: new Date().toISOString() } } } });
        await prisma.sdrMensagem.updateMany({ where: { sdrId: sdr.id, status: 'PENDENTE' }, data: { status: 'DESCARTADA', texto_final: `pausa pedida pelo cliente: ${porque}`, decidido_em: new Date() } }).catch(() => {});
        if (sdr.lead_id) await prisma.leadObservacao.create({ data: { lead_id: sdr.lead_id, tipo: 'SISTEMA', descricao: `⏸️ ${nomeDe(sdr)} não retoma: o cliente ${porque}${liberaEm ? ` (volta a falar a partir de ${liberaEm.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}, ou antes se ele escrever)` : ''}. Trecho: "${pausa.trecho}"`, created_by: 'bot', created_by_name: nomeDe(sdr) } }).catch(() => {});
        registrarAcaoAgente(agenteDe(sdr), `não retomou ${sdr.nome || 'um lead'}: o cliente ${porque}`);
        return 'nada';
      }
    }
  }
  // Já é cliente da Prosystem (pelo telefone): sai da lista de prospecção/follow-up, sem nova mensagem.
  if (fase !== 'resposta' && await ehClienteAtivo(prisma, sdr.numero)) {
    await tirarDaListaJaCliente(prisma, sdr, 'telefone cadastrado como cliente');
    return 'nada';
  }
  // Quem já é cliente (cadastro ativo ou proposta aceita) é atendido por pessoas: o agente não responde,
  // sai da conversa e avisa a gestão com o que o cliente disse.
  if (fase === 'resposta') {
    const pr = sdr.proposta_id ? await prisma.propostaComercial.findUnique({ where: { id: sdr.proposta_id }, select: { status: true } }).catch(() => null) : null;
    const virouCliente = !!pr && ['ACEITA', 'CONTRATO_EM_GERACAO', 'CONTRATO_ENVIADO', 'CONTRATO_ASSINADO'].includes(pr.status);
    if (virouCliente || await ehClienteAtivo(prisma, sdr.numero)) {
      const ult = await prisma.whatsappMensagem.findFirst({ where: { conversaId: sdr.conversaId, direcao: 'ENTRADA' }, orderBy: { created_at: 'desc' }, select: { conteudo: true, transcricao: true } });
      await prisma.sdrLead.update({ where: { id: sdr.id }, data: { status: 'HUMANO' } });
      const { enviarAvisoGestao } = await import('./assistente-gestao.service');
      await enviarAvisoGestao(prisma, 'lead_qualificado', `💬 *${sdr.nome || 'Cliente'}* (já é cliente) escreveu na conversa do ${nomeDe(sdr)}:\n"${((ult?.transcricao || ult?.conteudo) || '').slice(0, 300)}"\nO agente não respondeu e saiu da conversa: o atendimento é seu.`).catch(() => {});
      registrarAcaoAgente(agenteDe(sdr), `${sdr.nome || 'um cliente'} já é cliente: passou a conversa para a equipe`);
      return 'nada';
    }
  }
  if (fase === 'resposta') dicaDecisor = [dicaDecisor, await contextoDoCliente(prisma, sdr.numero)].filter(Boolean).join('\n');
  let r = await gerarResposta(prisma, sdr, fase, [dicaDecisor, dicaExtra].filter(Boolean).join('\n'));
  // Trava: cliente falando de implantação/treinamento/combinados com a equipe → é com uma pessoa: o agente sai, sem mensagem.
  if (r && fase === 'resposta') {
    const ultM = await prisma.whatsappMensagem.findFirst({ where: { conversaId: sdr.conversaId, direcao: 'ENTRADA' }, orderBy: { created_at: 'desc' }, select: { conteudo: true, transcricao: true } });
    const txt = ((ultM?.transcricao || ultM?.conteudo) || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    if (/(treinament|implanta|videochamada|video chamada|ensinar|ensinando|orientar as|orientando|virada do sistema|agendar com voce|passar pra elas|passar para elas)/.test(txt)) {
      await prisma.sdrLead.update({ where: { id: sdr.id }, data: { status: 'HUMANO' } });
      const { enviarAvisoGestao } = await import('./assistente-gestao.service');
      await enviarAvisoGestao(prisma, 'lead_qualificado', `💬 *${sdr.nome || 'Cliente'}* falou de implantação/treinamento na conversa do ${nomeDe(sdr)}:\n"${((ultM?.transcricao || ultM?.conteudo) || '').slice(0, 300)}"\nO agente não respondeu e saiu da conversa: o atendimento é seu.`).catch(() => {});
      registrarAcaoAgente(agenteDe(sdr), `${sdr.nome || 'um cliente'} falou de implantação/treinamento: passou para a equipe`);
      return 'nada';
    }
  }
  // Trava: cliente falando de serviço contratado, valor ou alguém da equipe não vai para o suporte.
  if (r && r.acao === 'encaminhar_suporte' && fase === 'resposta') {
    const ult = (await prisma.whatsappMensagem.findFirst({ where: { conversaId: sdr.conversaId, direcao: 'ENTRADA' }, orderBy: { created_at: 'desc' }, select: { conteudo: true } }))?.conteudo || '';
    if (ASSUNTO_COMERCIAL.test(ult.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase())) {
      r = { ...r, acao: 'duvida_fora_material', duvida: ult.slice(0, 300), mensagens: r.mensagens.length ? r.mensagens : ['Entendi! Isso é com a nossa equipe comercial: vou verificar agora com a responsável pelo seu serviço e já te retorno por aqui.'] };
    }
  }
  // Atendente dizendo "não temos interesse" não é a loja recusando: não joga o lead fora, pede o contato de
  // quem decide (proprietário, farmacêutico responsável, gerente). Pedido da Jessica, 14/10/2026.
  if (r && r.acao === 'sem_interesse' && r.dados.interlocutor === 'atendente' && !(sdr.dados as any)?.pediu_decisor_em) {
    const nova = await gerarResposta(prisma, sdr, fase, 'Quem respondeu é atendente ou balconista, não quem decide. NÃO encerre e NÃO use "sem_interesse": agradeça com gentileza e peça o nome e o WhatsApp do proprietário, do farmacêutico responsável ou do gerente (ou o melhor horário para falar com ele). acao "continuar", dados.interlocutor "atendente".');
    if (nova && nova.acao !== 'sem_interesse') { r = nova; registrarAcaoAgente(agenteDe(sdr), `não desistiu de ${sdr.nome || 'um lead'}: quem recusou foi o atendente, pediu o contato de quem decide`); }
  }
  // Trava: no contato ativo, demonstração só depois de uma dor ou de a pessoa pedir/aceitar ver o sistema
  // (caso Farmácia Preço Baixo, 26/10/2026: "sim, é a loja" virou lista de horários).
  if (r && r.acao === 'oferecer_demo') {
    const dS: any = sdr.dados || {};
    const contatoAtivo = !!(dS.prospeccao || dS.indicacao);
    const falas = contatoAtivo ? (await prisma.whatsappMensagem.findMany({ where: { conversaId: sdr.conversaId, direcao: 'ENTRADA' }, orderBy: { created_at: 'desc' }, take: 8, select: { conteudo: true, transcricao: true } })).map(m => m.transcricao || m.conteudo || '') : [];
    if (demoSemFluxo({ contatoAtivo, acao: r.acao, dor: r.dor_principal || dS.dor_principal, falasCliente: falas })) {
      const nova = await gerarResposta(prisma, sdr, fase, 'Fomos nós que chamamos esta loja e a pessoa ainda NÃO contou nenhuma dor nem pediu para ver o sistema. NÃO ofereça demonstração, NÃO fale em horários e NÃO liste recursos. Responda ao que ela acabou de escrever e siga o fluxo: se ela perguntou quem é você, apresente-se de novo por inteiro e diga por que chamou a loja; depois faça UMA pergunta fácil sobre a loja (ex.: qual sistema usam hoje ou o que mais toma tempo no dia a dia). acao "continuar".');
      if (nova && nova.acao !== 'oferecer_demo') { r = nova; registrarAcaoAgente(agenteDe(sdr), `segurou a demonstração para ${sdr.nome || 'um lead'}: ainda não sabia a dor`); }
      else r = null;
    }
  }
  if (!r) {
    console.warn(`[CAROLINE] sem resposta utilizável para ${sdr.numero}`); if (!motivoFalha.has(sdr.id)) motivoFalha.set(sdr.id, 'a IA não gerou uma resposta utilizável');
    if (fase === 'resposta') await pedirSocorro(prisma, sdr, 'não consegui montar uma resposta');
    else if (fase !== 'abertura') { // a abertura já tem a sua trava (3 falhas pausam o agente 1 h)
      // Retomada/abertura/encerramento que não saiu: a próxima tentativa espera 1 h, 3 h, 24 h (23/11/2026; antes
      // repetia a cada rodada de 2 min, sem fim). O retomar_em é respeitado pela fila de retomadas.
      const { proximaFalhaRetomada } = await import('@/lib/assistente/falha-retomada');
      const dF: any = sdr.dados || {};
      const f = proximaFalhaRetomada(dF.falha_retomada, new Date());
      await prisma.sdrLead.update({ where: { id: sdr.id }, data: { dados: { ...dF, falha_retomada: { n: f.n, em: f.em }, retomar_em: f.tentar_em } } }).catch(() => {});
      registrarAcaoAgente(agenteDe(sdr), `não conseguiu montar a ${fase} para ${sdr.nome || 'um lead'} (${f.n}ª vez seguida): tenta de novo em ${new Date(f.tentar_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`);
    }
    return 'falha';
  }
  // Trava contra repetição: mensagem muito parecida com uma das últimas do agente não sai (na resposta, só quase-cópia).
  const rep = regraRepeticao(fase);
  const parecida = (x: RespostaCaroline) => x.mensagens.some(m => ultimasDoAgente.slice(0, rep.falas).some(u => semelhanca(m, u.conteudo || '') >= rep.limiar));
  if (parecida(r) && r.acao === 'continuar') {
    // 1) Nova tentativa, com outra abordagem.
    const nova = await gerarResposta(prisma, sdr, fase, 'Sua resposta anterior repetia o que você já tinha dito. Responda ao que o cliente acabou de escrever, de forma natural e curta (ex.: se ele só cumprimentou, cumprimente de volta e retome com leveza, sem repetir a pergunta anterior palavra por palavra). Nunca repita frases suas.');
    if (nova && !parecida(nova)) r = nova;
    else {
      // 2) Pede orientação ao Rafael (especialista), que lê a conversa e diz a próxima mensagem.
      const { orientarAgente } = await import('./especialista.service');
      const o = await orientarAgente(prisma, agenteDe(sdr), sdr.conversaId).catch(() => null);
      if (o?.mensagem) {
        const guiada = await gerarResposta(prisma, sdr, fase, `Orientação do Rafael (especialista): ${o.orientacao}\nMensagem sugerida por ele (adapte ao seu jeito, sem repetir frases suas): "${o.mensagem}"`);
        if (guiada && !parecida(guiada)) r = guiada;
        // 3) A própria mensagem do Rafael, quando ela não repete o que já foi dito (nunca deixar o cliente sem resposta).
        else if (fase === 'resposta' && !parecida({ ...r, mensagens: [o.mensagem] })) { r = { ...r, mensagens: [o.mensagem] }; registrarAcaoAgente(agenteDe(sdr), `respondeu ${sdr.nome || 'um lead'} com a mensagem que o Rafael orientou`); }
      }
    }
  }
  const repetida = parecida(r);
  if (repetida && r.acao === 'continuar') {
    console.warn(`[CAROLINE] mensagem repetida bloqueada para ${sdr.numero}`);
    registrarAcaoAgente(agenteDe(sdr), `ia repetir a mesma mensagem para ${sdr.nome || 'um lead'}: bloqueada`);
    // O cliente escreveu e esperaria até amanhã: a conversa NUNCA fica sem continuidade (Jessica, 16/10/2026).
    // Pede socorro ao Rafael e aos colegas (mural) e tenta de novo em 10 min; na 2ª vez a gestão é avisada com o link.
    if (fase === 'resposta') { await pedirSocorro(prisma, sdr, 'só conseguia repetir o que já tinha dito'); return 'falha'; }
    const d: any = sdr.dados || {};
    const amanha = new Date(`${new Date(Date.now() + 864e5).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })}T09:30:00-03:00`);
    await prisma.sdrLead.update({ where: { id: sdr.id }, data: { status: 'AGUARDANDO', ultima_caroline_em: new Date(), dados: { ...d, retomar_em: d.retomar_em && new Date(d.retomar_em) > amanha ? d.retomar_em : amanha.toISOString() } } });
    return 'nada';
  }
  // Conferência de saída da Laya (10/11/2026): link quebrado, texto cortado, repetição ou nota baixa contra as
  // lições do Rafael não saem. Uma reescrita; se continuar ruim, a mensagem espera a Jessica (fila de aprovação).
  {
    const { layaConfereSaida } = await import('./laya-cerebro.service');
    const base = { agente: agenteDe(sdr), conversaId: sdr.conversaId, ultimasDoAgente: ultimasDoAgente.map(u => u.conteudo || ''), fase };
    const c = await layaConfereSaida(prisma, { ...base, mensagens: r.mensagens });
    if (!c.ok) {
      // A Laya mostra quais falas foram repetidas (23/11/2026): sem isso a reescrita voltava com o mesmo texto.
      const { falasRepetidas } = await import('@/lib/laya-guardia');
      const ja = falasRepetidas(r.mensagens, base.ultimasDoAgente);
      const jaDisse = ja.length ? `\nVocê JÁ MANDOU nesta conversa (não repita nem reformule estas ideias; se não houver nada novo a dizer, só responda curto ao que a pessoa escreveu por último):\n${ja.map(t => `- "${t.replace(/\s+/g, ' ').slice(0, 300)}"`).join('\n')}` : '';
      const nova = await gerarResposta(prisma, sdr, fase, `REVISÃO DA LAYA (siga à risca): ${c.motivo}. Reescreva curta e completa, sem repetir o que você já disse, com o link inteiro ou sem link, respondendo ao que a pessoa disse por último.${jaDisse}`);
      const c2 = nova ? await layaConfereSaida(prisma, { ...base, mensagens: nova.mensagens }) : c;
      if (nova && c2.ok) { r = nova; registrarAcaoAgente('laya', `corrigiu uma mensagem do ${nomeDe(sdr)} para ${sdr.nome || 'um lead'}: ${c.motivo.slice(0, 90)}`); }
      // Resposta a quem escreveu não espera aprovação por causa de nota (12/11/2026, caso Amor e Açúcar: o cliente
      // interessado ficou um dia sem retorno). A reescrita já levou a correção da Laya e sai. Defeito objetivo
      // (link quebrado, texto cortado, repetição) continua segurando, e a gestão é avisada em 2 minutos.
      else if (fase === 'resposta' && nova && !c2.ok && /^nota /.test(c2.motivo)) { r = nova; registrarAcaoAgente('laya', `liberou a resposta reescrita do ${nomeDe(sdr)} para ${sdr.nome || 'um lead'} (cliente esperando): ${c2.motivo.slice(0, 90)}`); }
      else {
        registrarAcaoAgente('laya', `segurou uma mensagem do ${nomeDe(sdr)} para ${sdr.nome || 'um lead'}: ${c.motivo.slice(0, 90)}`);
        const final = nova || r;
        const segurada = await prisma.sdrMensagem.create({ data: { sdrId, conversaId: sdr.conversaId, texto: final.mensagens.join('\n\n'), acao: JSON.stringify({ acao: final.acao, nota: final.nota, nota_motivo: final.nota_motivo, duvida: final.duvida, motivo_perda: final.motivo_perda, laya_motivo: c.motivo.slice(0, 300), fase, novo_contato: final.novo_contato || null }) } });
        chamarRafael(prisma, segurada.id);
        if (fase === 'abertura' && !sdr.primeiro_envio_em) await prisma.sdrLead.update({ where: { id: sdrId }, data: { primeiro_envio_em: new Date() } });
        const { anotar } = await import('./equipe.service');
        await anotar(prisma, { de: 'laya', para: 'rafael', tipo: 'DUVIDA', assunto: `Segurei uma mensagem do ${nomeDe(sdr)} para ${sdr.nome || sdr.numero}`, texto: `${c.motivo}. O Rafael decide a mensagem em até 2 minutos.`, ref: sdr.conversaId }).catch(() => {});
        emitirEventoConversa(null, 'conversa_atualizada', { conversaId: sdr.conversaId });
        return 'aprovacao';
      }
    }
  }
  await atualizarTermometro(prisma, sdr, r);
  // Prioridade pela conversa (Laya): nota de interesse, outro contato ou o cliente contando o sistema que usa.
  if (fase === 'resposta' && r.acao !== 'sem_interesse' && (r.nota >= 35 || r.novo_contato || (r.dados.sistema_atual && !(sdr.dados as any)?.sistema_atual)))
    await marcarPrioridade(prisma, sdr.conversaId, 'CRITICA', r.novo_contato ? 'o cliente passou outro contato' : r.nota >= 35 ? `interesse na conversa (nota ${r.nota})` : 'o cliente contou o sistema que usa');
  if (r.dados.perfil === 'concorrente' || r.dados.perfil === 'consultor') {
    const { podeEnviarUmaVez } = await import('./envio-unico.service');
    if (await podeEnviarUmaVez(prisma, `perfil.nao_loja.${sdr.id}`, 24 * 365)) {
      const { enviarAvisoGestao } = await import('./assistente-gestao.service');
      await enviarAvisoGestao(prisma, 'lead_qualificado', `🕵️ *${sdr.nome || sdr.numero} parece ${r.dados.perfil === 'concorrente' ? 'um concorrente' : 'um consultor'}*, não uma loja.\n${nomeDe(sdr)} não marca demonstração nem manda material e encerra com cordialidade. Se for engano, assuma a conversa.`).catch(() => {});
    }
  }
  const cfg = await obterConfigAgente(prisma, agenteDe(sdr));
  const agora = new Date();
  // Retomada de quem ainda não respondeu: vai com botões (e imagem na última tentativa).
  const chamariz = fase !== 'resposta' && (fase === 'retomada' || fase === 'encerramento' || sdr.abertura_enviada) && !sdr.ultima_lead_em;
  const ultima = sdr.tentativas + 1 >= TENTATIVAS_MAX;
  const base = {
    ultima_caroline_em: agora,
    ...(fase === 'resposta' ? { status: 'CONVERSANDO' } : { status: 'AGUARDANDO', tentativas: { increment: 1 } as any }),
    ...(fase === 'abertura' && !sdr.primeiro_envio_em ? { primeiro_envio_em: agora } : {}),
  };
  // Fora do horário comercial a conversa não para: respostas a quem está conversando saem sem aprovação
  // (a Jessica confere depois na agenda). Primeiro contato e retomada continuam passando por ela.
  // Aprovação só de segunda a sexta, 8h–18h; sábado e domingo ela responde direto.
  const sabado = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short' }).format(agora) === 'Sat';
  // Resposta a quem escreveu sai SEMPRE na hora (prioridade: até 1 minuto). Aprovação só no que o agente
  // puxa sozinho (primeiro contato e retomadas), e nas retomadas de quem já conversou fora do comercial.
  void sabado;
  const semAprovacao = fase === 'resposta' || (fase === 'abertura' && cfg.aprovar_abertura === false)
    || (fase === 'retomada' && !!sdr.ultima_lead_em && (!horarioComercial(agora) || sabado));
  // Oferta de campanha / revisão de proposta: sempre passa pela autorização da Jessica, com aviso no WhatsApp dela.
  const pedeAutorizacao = !!r.revisar_proposta && janelaCampanhaAtiva(agora);
  if (r.revisar_proposta && !pedeAutorizacao) { motivoFalha.set(sdrId, 'a mensagem oferecia revisar a proposta fora da janela da campanha'); return 'falha'; } // fora da janela (dias 20 ao fim do mês) nunca sai
  if ((cfg.aprovar && !semAprovacao) || pedeAutorizacao) {
    const pendente = await prisma.sdrMensagem.create({ data: { sdrId, conversaId: sdr.conversaId, texto: r.mensagens.join('\n\n'), acao: JSON.stringify({ acao: r.acao, nota: r.nota, nota_motivo: r.nota_motivo, duvida: r.duvida, motivo_perda: r.motivo_perda, negociacao: pedeAutorizacao, fase, chamariz, ultima, novo_contato: r.novo_contato || null }) } });
    await prisma.sdrLead.update({ where: { id: sdrId }, data: fase === 'abertura' && !sdr.primeiro_envio_em ? { primeiro_envio_em: agora } : {} });
    // Campanha/revisão: a gestão recebe no WhatsApp a prévia da proposta + a mensagem, e responde nos botões.
    if (pedeAutorizacao) {
      const { pedirAutorizacaoNegociacao } = await import('./assistente-negociacao.service');
      await pedirAutorizacaoNegociacao(prisma, sdr, { id: pendente.id, texto: pendente.texto }, nomeDe(sdr)).catch((e: any) => console.warn('[CAROLINE] autorização:', e?.message));
    }
    registrarAcaoAgente(agenteDe(sdr), pedeAutorizacao ? `escreveu para ${sdr.nome || 'um lead'}: esperando sua autorização (proposta)` : `escreveu para ${sdr.nome || 'um lead'}: o Rafael aprova em até 2 minutos`);
    if (!pedeAutorizacao) chamarRafael(prisma, pendente.id);
    emitirEventoConversa(null, 'conversa_atualizada', { conversaId: sdr.conversaId });
    return 'aprovacao';
  }
  try {
    if (r.mensagens.length) await enviarMensagens(prisma, token, sdr, r.mensagens);
    if (chamariz && r.acao === 'continuar' && !recuperacaoAtiva(sdr)) await enviarChamariz(prisma, token, sdr, ultima);
  } catch (e: any) {
    const erro = String(e?.message || e).slice(0, 200);
    if (SEM_WHATSAPP.test(erro)) { await tirarDaFilaSemWhatsapp(prisma, sdr, 'o número não tem WhatsApp'); motivoFalha.set(sdrId, 'o número não tem WhatsApp'); return 'falha'; }
    motivoFalha.set(sdrId, `o WhatsApp recusou o envio (${erro})`);
    const dE: any = (await prisma.sdrLead.findUnique({ where: { id: sdrId }, select: { dados: true } }))?.dados || {};
    const n = Number(dE.falhas_envio || 0) + 1;
    await prisma.sdrLead.update({ where: { id: sdrId }, data: { ...(n >= 2 && fase === 'abertura' ? { status: 'ERRO_ENVIO' } : {}), dados: { ...dE, falhas_envio: n, ultimo_erro: erro } } }).catch(() => {});
    return 'falha';
  }
  await prisma.sdrMensagem.create({ data: { sdrId, conversaId: sdr.conversaId, texto: r.mensagens.join('\n\n'), status: 'ENVIADA_AUTO', acao: r.acao, decidido_em: agora } });
  await prisma.sdrLead.update({ where: { id: sdrId }, data: base });
  if (fase === 'resposta') void import('./laya-cerebro.service').then(m => m.layaMarcarOrientacoesAplicadas(prisma, sdr.conversaId!)).catch(() => {});
  // Cliente adiou ("estou viajando", "quando voltar eu chamo"): o agente confirmou uma vez e agora espera a data.
  // Cliente adiou (viagem, "quando voltar eu chamo"...): o agente pergunta UMA vez quando; sem data, volta em 5 dias.
  {
    const d0: any = (await prisma.sdrLead.findUnique({ where: { id: sdrId }, select: { dados: true } }))?.dados || {};
    if (d0.adiou_em && agora.getTime() - new Date(d0.adiou_em).getTime() < 3 * 864e5 && r.acao === 'continuar' && !r.retomar_em && !r.adiar_dias) r.adiar_dias = DIAS_RETOMADA_ADIOU;
  }
  // Rede de segurança: o agente prometeu um horário na mensagem e não registrou → registra.
  if (!r.retomar_em && r.acao === 'continuar') {
    const h = r.mensagens.map(m => compromissoDeHorario(m, agora)).find(Boolean) || null;
    if (h) r.retomar_em = h;
  }
  // Retorno combinado: dia e hora exatos (retomar_em) têm prioridade sobre "daqui a N dias".
  if ((r.retomar_em || r.adiar_dias) && r.acao === 'continuar') {
    const quando = r.retomar_em || new Date(`${new Date(agora.getTime() + r.adiar_dias! * 864e5).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })}T09:30:00-03:00`);
    const quandoTxt = quando.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: '2-digit', month: '2-digit', ...(r.retomar_em ? { hour: '2-digit', minute: '2-digit' } : {}) });
    const d: any = (await prisma.sdrLead.findUnique({ where: { id: sdrId }, select: { dados: true } }))?.dados || {};
    await prisma.sdrLead.update({ where: { id: sdrId }, data: { status: 'AGUARDANDO', tentativas: 1, dados: { ...d, retomar_em: quando.toISOString(), combinado: r.retomar_em ? `combinado com ele: ${quandoTxt}` : `quando ele pediu (${quandoTxt})` } } });
    if (sdr.lead_id) await prisma.leadObservacao.create({ data: { lead_id: sdr.lead_id, tipo: 'SISTEMA', descricao: `⏸ Cliente pediu para retomar depois. ${nomeDe(sdr)} volta a falar ${quandoTxt}${r.retomar_em ? ' (combinado com o cliente)' : ''}, sem mensagens até lá.`, created_by: 'bot', created_by_name: nomeDe(sdr) } }).catch(() => {});
    registrarAcaoAgente(agenteDe(sdr), `${sdr.nome || 'o lead'} combinou retorno: ${quandoTxt}`);
  }
  registrarAcaoAgente(agenteDe(sdr), `${fase === 'resposta' ? 'respondeu' : 'chamou'} ${sdr.nome || 'um lead'} (nota ${r.nota})`);
  if (r.novo_contato) await registrarDecisorIndicado(prisma, sdr, r.novo_contato).catch(e => console.error('[agente] decisor indicado:', e?.message || e));
  // Experiência para a equipe: o que levou à demonstração e por que perdemos (todos aprendem com o caso real).
  if (r.acao === 'oferecer_demo' || r.acao === 'sem_interesse') {
    const quem = `${sdr.empresa || sdr.nome || 'cliente'}${sdr.segmento ? ` (${sdr.segmento})` : ''}`;
    const { anotar } = await import('./equipe.service');
    await anotar(prisma, r.acao === 'oferecer_demo'
      ? { de: agenteDe(sdr), para: 'equipe', tipo: 'EXPERIENCIA', assunto: `Levou à demonstração: ${quem}`, texto: `${r.dor_principal ? `Dor: ${r.dor_principal}. ` : ''}O que eu escrevi: "${r.mensagens.join(' ').slice(0, 400)}"`, ref: sdr.conversaId }
      : { de: agenteDe(sdr), para: 'equipe', tipo: 'EXPERIENCIA', assunto: `Perdemos: ${quem}`, texto: `Motivo: ${r.motivo_perda || 'sem interesse'}. ${r.nota_motivo ? `O que ele disse: ${r.nota_motivo}` : ''}`.trim(), ref: sdr.conversaId });
  }
  if (r.acao !== 'continuar') await aplicarAcao(prisma, token, sdr, r.acao, r);
  if (fase === 'resposta') void aprenderLaya(prisma, sdr, r.acao, r.nota);
  if (recuperacaoAtiva(sdr) && (r.revisar_proposta || r.retomar_em || r.adiar_dias || r.acao === 'duvida_fora_material')) await voltouANegociar(prisma, sdr);
  // Julio: com interesse (nota 35+, demo ou vendedora), a conversa segue com a Caroline.
  if (r.nota >= 35 || ['oferecer_demo', 'passar_vendedora'].includes(r.acao)) await passarParaCaroline(prisma, sdr, `interesse na conversa (nota ${r.nota})`);
  return 'enviado';
}

/** Faz o agente responder agora uma conversa que está esperando (ex.: recuperação manual). */
export async function responderAgora(prisma: PrismaClient, sdrId: string, fase: FaseCaroline = 'resposta') {
  const inst = await obterInstanciaEmpresa(prisma);
  if (!inst?.instance_token) throw new Error('O WhatsApp da empresa não está conectado.');
  return falar(prisma, inst.instance_token, sdrId, fase);
}

/** Mensagem ficou pendente: o Rafael decide logo (12/11/2026). Roda depois desta fala terminar, sem travar o motor. */
function chamarRafael(prisma: PrismaClient, id: string) {
  setTimeout(() => {
    import('./rafael-aprovador.service').then(m => m.rafaelRevisarPendentes(prisma, id)).catch((e: any) => console.warn('[RAFAEL] aprovação:', e?.message));
  }, 3_000);
}

/** Aprovar (com ou sem edição) ou descartar uma mensagem da Caroline. */
export async function decidirMensagem(prisma: PrismaClient, id: string, decisao: { aprovar: boolean; texto?: string | null }, userId: string) {
  const m = await prisma.sdrMensagem.findUnique({ where: { id } });
  if (!m || m.status !== 'PENDENTE') throw new Error('Esta mensagem já foi decidida.');
  // Trava atômica: só UMA decisão passa daqui. Sem ela, cliques repetidos em "Aprovar e enviar" mandaram a mesma
  // abertura e a apresentação 3 vezes no mesmo minuto (14/10/2026). As outras chamadas recebem "já foi decidida".
  const trava = await prisma.sdrMensagem.updateMany({ where: { id, status: 'PENDENTE' }, data: { status: 'ENVIANDO', decidido_em: new Date(), decidido_por: userId } });
  if (!trava.count) throw new Error('Esta mensagem já foi decidida.');
  const devolver = () => prisma.sdrMensagem.updateMany({ where: { id, status: 'ENVIANDO' }, data: { status: 'PENDENTE', decidido_em: null, decidido_por: null } }).catch(() => {});
  const sdr = await prisma.sdrLead.findUnique({ where: { id: m.sdrId } });
  if (!sdr) { await devolver(); throw new Error('Lead da Caroline não encontrado.'); }
  if (!decisao.aprovar) {
    // Descartar = refazer: guarda o pedido da Jessica ("o que mudar?") e já escreve outra versão.
    await prisma.sdrMensagem.update({ where: { id }, data: { status: 'DESCARTADA', texto_final: (decisao.texto || '').trim().slice(0, 500) || null, decidido_em: new Date(), decidido_por: userId } });
    const meta = (() => { try { return JSON.parse(m.acao || '{}'); } catch { return {}; } })();
    const inst = await obterInstanciaEmpresa(prisma);
    if (inst?.instance_token) {
      void falar(prisma, inst.instance_token, sdr.id, (meta.fase as FaseCaroline) || 'resposta').catch((e: any) => console.warn('[CAROLINE] refazer:', e?.message));
    }
    registrarAcaoAgente(agenteDe(sdr), `está reescrevendo a mensagem para ${sdr.nome || 'um lead'}`);
    return { status: 'DESCARTADA' };
  }
  if (await pessoaAssumiu(prisma, sdr)) {
    await prisma.sdrMensagem.update({ where: { id }, data: { status: 'DESCARTADA', decidido_em: new Date(), decidido_por: userId } });
    await prisma.sdrLead.update({ where: { id: sdr.id }, data: { status: 'HUMANO' } });
    throw new Error('Uma pessoa já assumiu esta conversa; a mensagem foi descartada.');
  }
  const inst = await obterInstanciaEmpresa(prisma);
  if (!inst?.instance_token) { await devolver(); throw new Error('O WhatsApp da empresa não está conectado.'); }
  const final = (decisao.texto ?? '').trim() || m.texto;
  const editada = final !== m.texto;
  try {
    await enviarMensagens(prisma, inst.instance_token, sdr, final.split(/\n{2,}/).map(s => s.trim()).filter(Boolean).slice(0, 3));
  } catch (e: any) {
    // Número sem WhatsApp (já tentou com e sem o 9 extra): a mensagem sai da aprovação e o lead sai da fila,
    // senão ele fica "na fila" para sempre e trava os primeiros contatos (bug visto em 14/10/2026).
    if (!SEM_WHATSAPP.test(String(e?.message || e))) { await devolver(); throw e; }
    await prisma.sdrMensagem.update({ where: { id }, data: { status: 'DESCARTADA', texto_final: 'número sem WhatsApp', decidido_em: new Date(), decidido_por: userId } });
    await tirarDaFilaSemWhatsapp(prisma, sdr, 'o número não tem WhatsApp');
    throw new Error(`${e.message} O lead saiu da fila e a mensagem foi descartada.`);
  }
  await prisma.sdrMensagem.update({ where: { id }, data: { status: editada ? 'EDITADA' : 'APROVADA', texto_final: final, decidido_em: new Date(), decidido_por: userId } });
  const meta = (() => { try { return JSON.parse(m.acao || '{}'); } catch { return {}; } })();
  if (meta.chamariz && (!meta.acao || meta.acao === 'continuar') && !recuperacaoAtiva(sdr)) await enviarChamariz(prisma, inst.instance_token, sdr, !!meta.ultima);
  const agora = new Date();
  await prisma.sdrLead.update({
    where: { id: sdr.id },
    data: { ultima_caroline_em: agora, ...(meta.fase === 'resposta' ? { status: 'CONVERSANDO' } : { status: 'AGUARDANDO', tentativas: { increment: 1 } }), ...(sdr.primeiro_envio_em ? {} : { primeiro_envio_em: agora }) },
  });
  if (meta.acao && meta.acao !== 'continuar') await aplicarAcao(prisma, inst.instance_token, sdr, meta.acao, meta);
  // Outro contato passado pelo cliente: a mensagem aprovada promete chamar, então chama (12/11/2026, caso Amor e
  // Açúcar: a aprovação mandava só o texto e o novo número nunca era chamado).
  if (meta.novo_contato?.numero) await registrarDecisorIndicado(prisma, sdr, meta.novo_contato).catch(e => console.error('[agente] decisor indicado (aprovação):', e?.message || e));
  if ((meta.nota ?? 0) >= 35 || ['oferecer_demo', 'passar_vendedora'].includes(meta.acao)) await passarParaCaroline(prisma, sdr, `interesse na conversa (nota ${meta.nota ?? '—'})`);
  return { status: editada ? 'EDITADA' : 'APROVADA' };
}

// ── Mensagem do lead (webhook) ───────────────────────────────────────────────

const espera = new Map<string, NodeJS.Timeout>();
const ESPERA_MS = 20_000; // junta mensagens seguidas antes de responder (resposta em até ~1 min)

/** Chamado pelo webhook do WhatsApp da empresa. true = a conversa é da Caroline (os outros robôs ficam quietos). */
export async function aoReceberDoLead(prisma: PrismaClient, token: string, conversaId: string, tipo: string, texto: string, mensagemId: string, botaoId?: string | null): Promise<boolean> {
  const convB = await prisma.whatsappConversa.findUnique({ where: { id: conversaId }, select: { contato_numero: true } });
  if (convB && await contatoSemAgentes(prisma, convB.contato_numero)) return false;
  let sdr = await prisma.sdrLead.findFirst({ where: { conversaId, status: { in: ATIVOS } }, orderBy: { created_at: 'desc' } });
  if (!sdr) {
    // Proposta encerrada sem resposta (Luiz Felipe): se o cliente responder depois, a conversa volta para ele.
    const encerrado = await prisma.sdrLead.findFirst({ where: { conversaId, agente: 'luiz_felipe', status: 'SEM_RESPOSTA' }, orderBy: { created_at: 'desc' } });
    if (encerrado) {
      sdr = await prisma.sdrLead.update({ where: { id: encerrado.id }, data: { status: 'CONVERSANDO' } });
      registrarAcaoAgente('luiz_felipe', `${sdr.nome || 'um cliente'} respondeu depois do encerramento: voltou para a conversa`);
    }
  }
  if (!sdr) {
    // Saiu por uma mensagem mandada do celular, mas ninguém assumiu no CRM: o cliente não pode ficar sem resposta.
    // Sem dono, sem finalizar e sem pessoa conversando agora → o agente volta para a conversa.
    const orfao = await prisma.sdrLead.findFirst({ where: { conversaId, status: 'HUMANO' }, orderBy: { created_at: 'desc' } });
    const conv = orfao ? await prisma.whatsappConversa.findUnique({ where: { id: conversaId }, select: { dono_id: true, finalizada_em: true } }) : null;
    if (!orfao || !conv || conv.dono_id || conv.finalizada_em || await pessoaAssumiu(prisma, orfao)) return false;
    sdr = await prisma.sdrLead.update({ where: { id: orfao.id }, data: { status: 'CONVERSANDO' } });
    registrarAcaoAgente(agenteDe(sdr), `voltou para a conversa de ${sdr.nome || 'um lead'}: ninguém tinha assumido`);
  }
  const adiou = tipo === 'TEXTO' && ehAdiamento(texto);
  await prisma.sdrLead.update({ where: { id: sdr.id }, data: { ultima_lead_em: new Date(), ...(sdr.status !== 'FILA' ? { status: 'CONVERSANDO' } : {}), ...(adiou ? { dados: { ...((sdr.dados as any) || {}), adiou_em: new Date().toISOString() } } : {}) } });
  // O lead respondeu: está em atendimento (só avança; quem já está em proposta/negociação fica onde está).
  { const { avancarEtapaLead } = await import('@/lib/etapa-lead'); await avancarEtapaLead(prisma, sdr.lead_id, 'EM_ATENDIMENTO', `respondeu ao ${nomeDe(sdr)} no WhatsApp`, nomeDe(sdr)); }
  // A Laya define a prioridade pela fala: interesse declarado ou outro contato = máxima, na hora.
  if (tipo === 'TEXTO') { const p = prioridadePelaFala([texto]); if (p) await marcarPrioridade(prisma, conversaId, p.nivel, p.motivo); }

  // Tocar em "Me chama depois"/"Quero saber mais" já é sinal de interesse: registra no termômetro.
  if (botaoId === 'sdr_depois' || botaoId === 'sdr_quero') {
    await registrarInteresse(prisma, sdr, botaoId === 'sdr_quero' ? 45 : 35,
      botaoId === 'sdr_quero' ? 'Tocou em "Quero saber mais" (interesse declarado)' : 'Pediu para ser chamado depois, não encerrou (interesse inicial)');
  }

  // "Me chama depois": combina o próximo dia útil, de manhã ou à tarde (resposta direta, sem IA).
  const nomeChamar = agenteDe(sdr) === 'caroline' ? sdr.nome : await nomeParaChamar(prisma, sdr.numero, sdr.nome);
  const primeiro = (nomeChamar || '').trim().split(/\s+/)[0];
  if (botaoId === 'sdr_depois') {
    const { dia, opcoes } = opcoesAgendamento(new Date());
    void dia;
    await enviarMensagens(prisma, token, sdr, [`Combinado${primeiro ? `, ${primeiro}` : ''}! 😊 Qual o melhor momento pra eu te chamar?`]).catch(() => {});
    const conv = await prisma.whatsappConversa.findUnique({ where: { id: conversaId }, select: { contato_numero: true } });
    if (conv) {
      const menu = { modo: 'button' as const, texto: 'É só tocar 👇', rodape: `${nomeDe(sdr)} · Prosystem`, opcoes };
      const r: any = await evo.enviarMenu(token, conv.contato_numero, menu).catch(() => ({}));
      await prisma.whatsappMensagem.create({ data: { conversaId, externo_id: r.externo_id, direcao: 'SAIDA', tipo: 'TEXTO', conteudo: `${menu.texto}\n\n${opcoes.map(o => `▫️ ${o.texto}`).join('\n')}`, status: 'ENVIADA', enviada_por: agenteDe(sdr) } }).catch(() => {});
    }
    await prisma.sdrLead.update({ where: { id: sdr.id }, data: { ultima_caroline_em: new Date() } });
    registrarAcaoAgente(agenteDe(sdr), `${sdr.nome || 'um lead'} pediu para chamar depois: combinando o horário`);
    return true;
  }
  const ag = lerAgendamento(botaoId);
  if (ag && ag !== 'outro') {
    const quando = `${nomeDoDia(ag.dia, new Date())} ${ag.periodo === 'manhã' ? 'de manhã' : 'à tarde'}`;
    await enviarMensagens(prisma, token, sdr, [`Perfeito! Te chamo ${quando}, então. Até lá! 👋`]).catch(() => {});
    // Volta a esperar; a rodada chama no horário combinado (retomada, sem contar como tentativa perdida).
    await prisma.sdrLead.update({ where: { id: sdr.id }, data: { status: 'AGUARDANDO', ultima_caroline_em: new Date(), tentativas: 1, dados: { ...((sdr.dados as any) || {}), retomar_em: ag.quando.toISOString(), combinado: quando } } });
    registrarAcaoAgente(agenteDe(sdr), `combinou chamar ${sdr.nome || 'o lead'} ${quando}`);
    return true;
  }
  if (tipo === 'TEXTO' && ehPedidoDeSaida(texto)) {
    await prisma.whatsappConversa.update({ where: { id: conversaId }, data: { optout_campanhas: true } });
    await prisma.sdrLead.update({ where: { id: sdr.id }, data: { status: 'SAIU' } });
    const resp = 'Tudo bem! Não vou mais te mandar mensagens. Se precisar, é só chamar por aqui. 💙';
    await enviarMensagens(prisma, token, sdr, [resp]).catch(() => {});
    registrarAcaoAgente(agenteDe(sdr), `${sdr.nome || 'um lead'} pediu para sair`);
    return true;
  }
  if (tipo === 'AUDIO') {
    const { transcreverAudio } = await import('./assistente-ia.service');
    await transcreverAudio(prisma, mensagemId).catch((e: any) => console.warn('[CAROLINE] áudio:', e?.message));
  }
  const cfg = await obterConfigAgente(prisma, agenteDe(sdr));
  if (!cfg.ativa) return true; // desligada: guarda a conversa, a equipe responde
  const anterior = espera.get(conversaId);
  if (anterior) clearTimeout(anterior);
  espera.set(conversaId, setTimeout(() => {
    espera.delete(conversaId);
    // Fora do horário (7h–21h) ela espera; a rodada da manhã responde.
    const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
    if (h < 7 || h >= 21) return;
    void (async () => {
      // Cérebro: a Laya decide a rota antes da IA externa (só com nível Assistente em intenção).
      const { rotaDaLaya, layaEvitouIa } = await import('./laya-cerebro.service');
      const rota = await rotaDaLaya(prisma, conversaId).catch(() => null);
      if (rota === 'suporte') { await encaminharSuporte(prisma, token, sdr); layaEvitouIa(nomeDe(sdr), 'assunto de suporte'); return; }
      if (rota === 'financeiro') {
        await enviarMensagens(prisma, token, sdr, ['Esse assunto é com o nosso financeiro. Já avisei a equipe e eles te respondem por aqui. 😊']).catch(() => {});
        await prisma.whatsappConversa.update({ where: { id: conversaId }, data: { etiqueta: 'Financeiro', etiqueta_cor: '#0891b2' } }).catch(() => {});
        const { enviarAvisoGestao } = await import('./assistente-gestao.service');
        await enviarAvisoGestao(prisma, 'lead_qualificado', `💳 *Assunto financeiro* na conversa do ${nomeDe(sdr)} com ${sdr.nome || sdr.numero}. A Laya identificou e avisou o cliente que a equipe responde.`).catch(() => {});
        layaEvitouIa(nomeDe(sdr), 'assunto financeiro'); return;
      }
      await falar(prisma, token, sdr.id, 'resposta');
    })().catch((e: any) => console.warn('[CAROLINE] resposta:', e?.message));
  }, ESPERA_MS));
  return true;
}

/**
 * Acabaram as 3 tentativas: não desiste. O lead vai para o ciclo longo do Julio (nova rodada de
 * retomadas a cada 30 dias, até 3 ciclos). Depois disso, a vendedora recebe o lead com aviso.
 */
const CICLOS_MAX = 3;

/**
 * Apresentação do segmento que a conversa ainda não teve (pedido da Jessica, 14/10/2026). Lê o contexto: segmento
 * do cadastro e da proposta, etiqueta e empresa da conversa e o que já foi falado; se qualquer apresentação já saiu
 * (agente, Bia, pessoa ou botão), não manda de novo.
 */
async function apresentacaoPendente(prisma: PrismaClient, s: any): Promise<Omit<Apresentacao, 'enviada'> | null> {
  if (!s.conversaId) return null;
  if (await prisma.whatsappMensagem.findFirst({ where: { conversaId: s.conversaId, direcao: 'SAIDA', conteudo: { contains: MARCA_APRESENTACAO } }, select: { id: true } })) return null;
  const pr = s.proposta_id ? await prisma.propostaComercial.findUnique({ where: { id: s.proposta_id }, select: { segmento: true, nome_fantasia: true } }).catch(() => null) : null;
  const conv = await prisma.whatsappConversa.findUnique({ where: { id: s.conversaId }, select: { etiqueta: true, contato_empresa: true } }).catch(() => null);
  const falas = await prisma.whatsappMensagem.findMany({ where: { conversaId: s.conversaId }, orderBy: { created_at: 'desc' }, take: 20, select: { conteudo: true } }).catch(() => []);
  return apresentacaoDoSegmento(s.segmento, pr?.segmento, conv?.etiqueta, s.empresa, pr?.nome_fantasia, conv?.contato_empresa, falas.map(m => m.conteudo).join(' '));
}

/**
 * Quem foi encerrado antes de a apresentação entrar no encerramento recebe um complemento com o link (uma vez,
 * 30 min ou mais depois do encerramento, um por rodada, só nos horários de retomada).
 */
async function complementarEncerramentosComApresentacao(prisma: PrismaClient, token: string, agora: Date) {
  const encerrados = await prisma.sdrLead.findMany({ where: { agente: 'luiz_felipe', status: 'SEM_RESPOSTA', conversaId: { not: null }, updated_at: { gte: new Date(agora.getTime() - 15 * 864e5) } }, take: 50 });
  for (const s of encerrados) {
    const d: any = s.dados || {};
    if (!d.encerrado_em || d.apresentacao_encerramento || agora.getTime() - new Date(d.encerrado_em).getTime() < 30 * 60_000) continue;
    if (await contatoSemAgentes(prisma, s.numero) || await sairSeContextoImpede(prisma, s)) continue;
    const ap = await apresentacaoPendente(prisma, s);
    // Marca antes de mandar: nunca sai duas vezes, mesmo se o envio falhar.
    await prisma.sdrLead.update({ where: { id: s.id }, data: { dados: { ...d, apresentacao_encerramento: agora.toISOString() } } });
    if (!ap) continue;
    const nome = await nomeParaChamar(prisma, s.numero, s.nome).catch(() => s.nome);
    await enviarMensagens(prisma, token, s, [complementoApresentacaoEncerramento(nome, ap)]);
    registrarAcaoAgente('luiz_felipe', `mandou a apresentação de ${ap.tipo === 'padaria' ? 'padaria' : 'farmácia'} para ${s.nome || 'um cliente'} depois do encerramento`);
    return; // um por rodada
  }
}

/**
 * Luiz Felipe sem resposta às 3 tentativas (pedido da Jessica, 14/10/2026): manda o encerramento fixo (proposta
 * expirada, agradecimento, blog e Instagram). A proposta ainda aberta passa a EXPIRADA, o contato entra no
 * Informativo Prosystem e a conversa termina aqui, sem ciclo longo do Julio e sem marcar perda.
 * Se o cliente responder depois, aoReceberDoLead devolve a conversa ao Luiz Felipe.
 */
async function encerrarPropostaSemResposta(prisma: PrismaClient, token: string, s: any, agora: Date) {
  if (s.proposta_id) {
    const p = await prisma.propostaComercial.findUnique({ where: { id: s.proposta_id }, select: { status: true } });
    if (p && PROPOSTA_FECHADA.includes(p.status)) { await prisma.sdrLead.update({ where: { id: s.id }, data: { status: 'HUMANO' } }); return; }
  }
  if (await contatoSemAgentes(prisma, s.numero) || await sairSeContextoImpede(prisma, s)) return;
  const nome = await nomeParaChamar(prisma, s.numero, s.nome).catch(() => s.nome);
  const ap = await apresentacaoPendente(prisma, s).catch(() => null);
  const texto = mensagemEncerramentoProposta(nome, agora, ap);
  await enviarMensagens(prisma, token, s, [texto]);
  const d: any = s.dados || {};
  await prisma.sdrLead.update({ where: { id: s.id }, data: { status: 'SEM_RESPOSTA', ultima_caroline_em: agora, dados: { ...d, retomar_em: null, encerrado_em: agora.toISOString(), ...(ap ? { apresentacao_encerramento: agora.toISOString() } : {}) } } });
  await prisma.sdrMensagem.create({ data: { sdrId: s.id, conversaId: s.conversaId, texto, status: 'ENVIADA_AUTO', acao: 'encerramento_proposta', decidido_em: agora } });
  if (s.proposta_id) {
    const p = await prisma.propostaComercial.findUnique({ where: { id: s.proposta_id }, select: { id: true, status: true } });
    if (p && ['ENVIADA', 'VISUALIZADA', 'EM_NEGOCIACAO'].includes(p.status)) {
      await prisma.propostaComercial.update({ where: { id: p.id }, data: { status: 'EXPIRADA' } });
      await prisma.propostaHistorico.create({ data: { proposta_id: p.id, tipo: 'STATUS', campo_alterado: 'status', valor_anterior: p.status, valor_novo: 'EXPIRADA', motivo: 'Sem resposta às 3 tentativas do Luiz Felipe', observacao: 'Encerrada pelo Luiz Felipe com a mensagem de proposta expirada (blog e Instagram).', feito_por_nome: 'Luiz Felipe' } });
    }
  }
  if (s.lead_id) {
    const et = await etiquetaNews(prisma).catch(() => null);
    if (et) await prisma.leadEtiquetaAplicada.upsert({ where: { lead_id_etiqueta_id: { lead_id: s.lead_id, etiqueta_id: et.id } }, create: { lead_id: s.lead_id, etiqueta_id: et.id }, update: {} }).catch(() => {});
    await prisma.leadObservacao.create({ data: { lead_id: s.lead_id, tipo: 'SISTEMA', descricao: '📄 Sem resposta às 3 tentativas: Luiz Felipe encerrou a proposta (expirada), agradeceu e mandou o blog e o Instagram. Contato no Informativo Prosystem.', created_by: 'bot', created_by_name: 'Luiz Felipe' } }).catch(() => {});
  }
  registrarAcaoAgente('luiz_felipe', `encerrou a proposta de ${s.nome || 'um cliente'}: sem resposta, proposta expirada (blog e Instagram enviados)`);
}

async function naoDesistir(prisma: PrismaClient, s: any, agora: Date) {
  const d: any = s.dados || {};
  const ciclos = Number(d.ciclos || 0);
  if (ciclos >= CICLOS_MAX) {
    // Vai para a vendedora (ligação), respeitando o expediente dela (seg–sex 8h30–17h).
    const resumo = `📵 ${s.nome || s.numero}${s.empresa ? ` (${s.empresa})` : ''} não respondeu depois de ${CICLOS_MAX} ciclos de retomada: vale uma ligação da vendedora.`;
    await prisma.sdrLead.update({ where: { id: s.id }, data: { status: 'VENDEDORA', resumo, dados: { ...d, entregar_em: horarioVendedora(agora) ? null : proximaJanelaVendedora(agora).toISOString() } } });
    if (horarioVendedora(agora)) await entregarParaVendedora(prisma, s.id);
    return;
  }
  const volta = new Date(`${new Date(agora.getTime() + 30 * 864e5).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })}T09:30:00-03:00`);
  await prisma.sdrLead.update({ where: { id: s.id }, data: { agente: 'julio', status: 'AGUARDANDO', dados: { ...d, ciclos: ciclos + 1, ciclo_em: volta.toISOString(), encerramento_em: null } } });
  if (s.lead_id) await prisma.leadObservacao.create({ data: { lead_id: s.lead_id, tipo: 'SISTEMA', descricao: `🤖 Sem resposta nas 3 tentativas. O Julio volta a chamar em ${volta.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })} (ciclo ${ciclos + 1} de ${CICLOS_MAX}).`, created_by: 'bot', created_by_name: 'Julio' } }).catch(() => {});
  registrarAcaoAgente('julio', `vai voltar a chamar ${s.nome || 'um lead'} em ${volta.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`);
}

// ── Rodada (a cada 2 min) ────────────────────────────────────────────────────

let proximoPrimeiroContato = 0;
const falhouEm = new Map<string, number>();
const falhasSeguidas: Record<string, number> = {};
const ultimasFalhasAgente: Record<string, string[]> = {};
const ultimoAvisoFalha: Record<string, number> = {};
const PAUSA_FALHAS_MS = 60 * 60_000;

/** Pausa automática vencida: o agente volta sozinho e o Escritório registra. */
async function religarQuemVenceuAPausa(prisma: PrismaClient, cfgs: Record<PerfilSdr, ConfigCaroline>, agora: Date) {
  for (const a of AGENTES_SDR) {
    const c = cfgs[a];
    if (!c.pausada_ate || new Date(c.pausada_ate) > agora) continue;
    cfgs[a] = await salvarConfigAgente(prisma, a, { pausada_ate: null, pausada_motivo: null }, 'sistema');
    registrarAcaoAgente(a, 'voltou sozinho(a) depois da pausa de 1 h');
  }
}

// Conversa já existente no WhatsApp da empresa (mesmo número com/sem 9) ou uma nova, ligada ao lead.
// Nome para chamar o cliente. O cadastro (proposta/lead) às vezes traz o sócio da Receita e não
// quem conversa com a gente (ex.: proposta em nome do "Marco", mas quem fala é a Carina).
// Lê as mensagens da equipe (pessoas, não agentes) com esse número: se chamamos a pessoa por outro
// nome, usa esse; se já houve conversa e o nome do cadastro nunca apareceu, não usa nome.
const SAUDACAO_COM_NOME = /\b(?:ol[aá]|oi|bom dia|boa tarde|boa noite)[\s,!]+([A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]{2,})/g;
const NAO_E_NOME = new Set(['tudo', 'pessoal', 'equipe', 'senhor', 'senhora', 'amigo', 'amiga', 'querido', 'querida', 'prosystem', 'aqui', 'como']);
export async function nomeParaChamar(prisma: PrismaClient, numero: string, nomeCadastro: string | null): Promise<string | null> {
  const fim = ultimos8(numero);
  const msgs = await prisma.whatsappMensagem.findMany({
    where: { conversa: { contato_numero: { endsWith: fim } } }, orderBy: { created_at: 'desc' }, take: 300,
    select: { direcao: true, enviada_por: true, conteudo: true },
  }).catch(() => []);
  if (!msgs.length) return nomeCadastro;
  const contagem = new Map<string, number>();
  for (const m of msgs) {
    if (m.direcao !== 'SAIDA' || AGENTES_SDR.includes(m.enviada_por as any) || ['bot', 'assistente_ia', 'cadencia_automatica', 'campanha'].includes(m.enviada_por || '')) continue;
    for (const r of (m.conteudo || '').matchAll(SAUDACAO_COM_NOME)) {
      const n = r[1];
      if (!NAO_E_NOME.has(n.toLowerCase())) contagem.set(n, (contagem.get(n) || 0) + 1);
    }
  }
  const primeiro = (nomeCadastro || '').trim().split(/\s+/)[0];
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const usado = [...contagem.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (usado && (!primeiro || norm(usado) !== norm(primeiro))) return usado;
  if (!primeiro) return null;
  const apareceu = msgs.some(m => norm(m.conteudo || '').includes(norm(primeiro)) && !AGENTES_SDR.includes(m.enviada_por as any));
  if (apareceu) return nomeCadastro;
  // Sem confirmação no histórico: confere o nome do perfil do WhatsApp da pessoa.
  const perfil = await nomeDoPerfil(prisma, fim);
  if (perfil === undefined) return msgs.length < 3 ? nomeCadastro : null; // API não respondeu: regra do histórico
  if (!perfil) return null;                                                // perfil sem nome de pessoa (ex.: nome de loja)
  return norm(perfil) === norm(primeiro) ? nomeCadastro : perfil;
}

const NAO_E_PESSOA = /^(farm|drog|padar|panif|confeit|loja|mercad|supermerc|minimerc|distrib|comercial|empresa|atacad|varej|posto)|^(ltda|me|eireli)$/i;
/** Primeiro nome do perfil do WhatsApp (undefined = não deu para consultar; null = não parece nome de pessoa). */
async function nomeDoPerfil(prisma: PrismaClient, fim8: string): Promise<string | null | undefined> {
  const conv = await prisma.whatsappConversa.findFirst({ where: { contato_numero: { endsWith: fim8 } }, select: { contato_numero: true, instancia: { select: { instance_token: true } } } }).catch(() => null);
  if (!conv?.instancia?.instance_token) return undefined;
  const bruto = await evo.nomeDoContato(conv.instancia.instance_token, conv.contato_numero).catch(() => undefined);
  if (bruto === undefined) return undefined;
  const primeiro = (bruto || '').replace(/[^\p{L}\s'-]/gu, ' ').trim().split(/\s+/)[0] || '';
  if (primeiro.length < 3 || NAO_E_PESSOA.test(primeiro)) return null;
  return primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase();
}

async function conversaPara(prisma: PrismaClient, instanciaId: string, numero: string, d: { nome: string | null; lead_id: string | null }) {
  const cs = await prisma.whatsappConversa.findMany({ where: { instanciaId, contato_numero: { endsWith: ultimos8(numero) } }, select: { id: true, contato_numero: true, optout_campanhas: true, ultima_em: true } });
  const c = cs.find(x => ultimos8(x.contato_numero) === ultimos8(numero));
  if (c) return c;
  return prisma.whatsappConversa.create({
    data: { instanciaId, contato_numero: numero, contato_nome: d.nome, tipo_contato: 'LEAD', lead_id: d.lead_id, bot_ativo: false, nao_lidas: 0 },
    select: { id: true, contato_numero: true, optout_campanhas: true, ultima_em: true },
  });
}

// SEPARADO_LIMPEZA: lead separado na limpeza (já cliente, duplicado, sem WhatsApp, fora do perfil; cartão #121) não é chamado.
const FECHADAS_LEAD = ['FECHADO', 'PERDIDO', 'ACEITO', 'CONTRATO_ASSINADO', 'CONTRATO_EM_ANDAMENTO', 'ONBOARDING', 'EXECUCAO_TECNICA', ETAPA_SEPARADO];
const PROPOSTA_ABERTA = ['ENVIADA', 'VISUALIZADA', 'EM_NEGOCIACAO', 'EXPIRADA', 'CONTRATO_EM_GERACAO'];
const SETE_DIAS = 7 * 864e5;

/**
 * Abastece as filas automáticas com poucos por vez (sem criar centenas de conversas):
 * Luiz Felipe = propostas não assinadas paradas há 7+ dias; Julio = leads abertos, na ordem da
 * pontuação (lib/higiene-leads.ts, cartão #121), sem conversa nos últimos 7 dias.
 */
async function abastecerFila(prisma: PrismaClient, agente: 'julio' | 'luiz_felipe', instanciaId: string) {
  const naFila = await prisma.sdrLead.count({ where: { agente, status: 'FILA' } });
  if (naFila >= 2) return;
  const jaTem = new Set((await prisma.sdrLead.findMany({ select: { lead_id: true, proposta_id: true, numero: true } })).flatMap(x => [x.lead_id, x.proposta_id, ultimos8(x.numero)]).filter(Boolean) as string[]);
  const recente = new Date(Date.now() - SETE_DIAS);
  const quer = 2 - naFila;
  let postos = 0;
  if (agente === 'luiz_felipe') {
    // Contrato em geração = o cliente já aceitou: não é proposta para cobrar (caso Varanda Padaria, 29/09/2026).
    const ps = await prisma.propostaComercial.findMany({
      where: { deleted_at: null, status: { in: PROPOSTA_ABERTA.filter(st => !PROPOSTA_FECHADA.includes(st)) }, updated_at: { lt: recente } },
      select: { id: true, responsavel_nome: true, responsavel_telefone: true, nome_fantasia: true, razao_social: true, segmento: true, created_at: true, wpp_enviada_em: true, wpp_followup_etapa: true },
      orderBy: { updated_at: 'desc' }, take: 50,
    });
    for (const x of ps) {
      if (postos >= quer) break;
      const numero = numeroWhatsapp(x.responsavel_telefone);
      if (!numero || jaTem.has(x.id) || jaTem.has(ultimos8(numero))) continue;
      if (x.wpp_enviada_em && (x.wpp_followup_etapa ?? 0) < 3) continue; // o follow-up dos dias 2/5/7 ainda está cuidando
      const lead = await acharLead(prisma, numero);
      const conv = await conversaPara(prisma, instanciaId, numero, { nome: x.responsavel_nome, lead_id: lead?.id || null });
      if (conv.optout_campanhas || (conv.ultima_em && conv.ultima_em > recente)) continue;
      await prisma.sdrLead.create({ data: { agente, proposta_id: x.id, lead_id: lead?.id || null, conversaId: conv.id, numero, nome: x.responsavel_nome, empresa: (x.nome_fantasia || x.razao_social || '').trim() || null, segmento: x.segmento, cadastro_em: x.created_at, status: 'FILA', criado_por: 'luiz_felipe' } });
      jaTem.add(ultimos8(numero)); postos++;
    }
  } else {
    // Prioridade: os leads parados em "Leads para Distribuir" (qualificados, sem vendedora) vêm primeiro;
    // depois os demais, pela pontuação (perfil, celular, CNPJ, ES, origem, recência; empate = mais novo).
    // O limite diário do número continua valendo.
    const selecao = { id: true, nome: true, nome_fantasia: true, razao_social: true, empresa: true, cnpj: true, estado: true, cidade: true, origem: true, temperatura: true, etapa_comercial: true,
      responsavel_nome: true, responsavel_telefone: true, telefone: true, segmento: true, created_at: true } as const;
    const baseWhere = { deleted_at: null, etapa_comercial: { notIn: FECHADAS_LEAD }, status: { notIn: ['GANHO', 'PERDIDO'] } } as any;
    // Mesma regra da tela "Leads para Distribuir": qualificado e sem vendedora (ou ainda com a própria SDR que cadastrou).
    const aDistribuir = (await prisma.lead.findMany({ where: { ...baseWhere, etapa_sdr: 'QUALIFICADO' }, select: { ...selecao, responsavel_id: true, created_by: true }, orderBy: { created_at: 'desc' }, take: 300 }).catch(() => []))
      .filter(l => !l.responsavel_id || l.responsavel_id === l.created_by);
    const demais = ordenarPorPontuacao(await prisma.lead.findMany({ where: baseWhere, select: selecao, orderBy: { created_at: 'desc' }, take: 3000 }));
    const vistos = new Set(aDistribuir.map(l => l.id));
    const ls = [...aDistribuir, ...demais.filter(l => !vistos.has(l.id))];
    const comProposta = new Set((await prisma.propostaComercial.findMany({ where: { deleted_at: null, status: { in: PROPOSTA_ABERTA } }, select: { responsavel_telefone: true } })).map(p => ultimos8((p.responsavel_telefone || '').replace(/\D/g, ''))));
    for (const x of ls) {
      if (postos >= quer) break;
      const numero = numeroWhatsapp(x.responsavel_telefone || x.telefone);
      if (!numero || jaTem.has(x.id) || jaTem.has(ultimos8(numero)) || comProposta.has(ultimos8(numero))) continue; // proposta aberta = Luiz Felipe
      const conv = await conversaPara(prisma, instanciaId, numero, { nome: x.responsavel_nome, lead_id: x.id });
      if (conv.optout_campanhas || (conv.ultima_em && conv.ultima_em > recente)) { jaTem.add(ultimos8(numero)); continue; }
      // Follow-up conduzido pelo Julio: a conversa parada fica sem dono enquanto ele fala (quem responder assume).
      await prisma.whatsappConversa.update({ where: { id: conv.id }, data: { dono_id: null, lead_id: x.id, bot_ativo: false } }).catch(() => {});
      await prisma.sdrLead.create({ data: { agente, lead_id: x.id, conversaId: conv.id, numero, nome: x.responsavel_nome, empresa: (x.nome_fantasia || x.empresa || x.nome || '').trim() || null, segmento: x.segmento, cadastro_em: x.created_at, status: 'FILA', criado_por: 'julio' } });
      jaTem.add(ultimos8(numero)); postos++;
    }
  }
}

/**
 * Conversa assumida por uma pessoa (pedido da Jessica, 01/10/2026): se a última mensagem foi nossa e o cliente
 * sumiu, o agente retoma com base na conversa. 1ª retomada após 1 dia útil sem resposta; 2ª após mais 3 dias
 * úteis; depois para. Se o cliente avisou que ainda não pode (CNPJ não saiu, viajando, loja abrindo), cada retomada
 * espera 3 dias úteis e leva a apresentação do segmento + "assim que sair, montamos a proposta com o melhor preço"
 * (pedido da Jessica, 06/10/2026). A conversa continua sendo de quem assumiu: se o cliente responder, o agente não responde.
 * Não vale para quem já é cliente (suporte, financeiro) nem para conversa finalizada.
 */
async function retomarAssumidas(prisma: PrismaClient, token: string, ativos: string[], agora: Date) {
  // Conversa de lead assumida direto por uma pessoa (veio da triagem, sem agente): passa a ter acompanhamento.
  // Agente: Luiz Felipe se já houve proposta enviada na conversa; senão, a Caroline.
  if (ativos.includes('caroline') || ativos.includes('luiz_felipe')) {
    const soltas = await prisma.whatsappConversa.findMany({
      where: { dono_id: { not: null }, finalizada_em: null, ultima_em: { gte: new Date(agora.getTime() - 30 * 864e5) }, OR: [{ tipo_contato: null }, { tipo_contato: 'LEAD' }] },
      select: { id: true, contato_numero: true, contato_nome: true, lead_id: true }, take: 60,
    });
    for (const c of soltas) {
      if (await prisma.sdrLead.findFirst({ where: { conversaId: c.id }, select: { id: true } })) continue;
      if (await ehClienteAtivo(prisma, c.contato_numero) || await contatoSemAgentes(prisma, c.contato_numero)) continue;
      const comProposta = !!(await prisma.whatsappMensagem.findFirst({ where: { conversaId: c.id, direcao: 'SAIDA', conteudo: { contains: '/p/' } }, select: { id: true } }));
      const agente = comProposta && ativos.includes('luiz_felipe') ? 'luiz_felipe' : 'caroline';
      if (!ativos.includes(agente)) continue;
      await prisma.sdrLead.create({ data: { agente, numero: c.contato_numero, nome: c.contato_nome || null, conversaId: c.id, lead_id: c.lead_id || null, status: 'HUMANO', abertura_enviada: true } as any }).catch(() => {});
    }
  }
  const candidatos = await prisma.sdrLead.findMany({
    // HUMANO (pessoa assumiu) e DEMO/VENDEDORA (demonstração marcada ou lead com a consultora): se o cliente sumir, não fica de lado.
    where: { status: { in: ['HUMANO', 'DEMO', 'VENDEDORA'] }, agente: { in: ativos }, conversaId: { not: null }, updated_at: { gte: new Date(agora.getTime() - 60 * 864e5) } },
    orderBy: { updated_at: 'desc' }, take: 40,
  });
  // Retorno marcado pela equipe (ex.: "te chamo no dia 28"): entra sempre, mesmo fora dos 40 mais recentes.
  const marcadas = await prisma.$queryRaw<{ id: string }[]>`SELECT id FROM SdrLead WHERE status IN ('HUMANO','DEMO','VENDEDORA') AND conversaId IS NOT NULL AND JSON_EXTRACT(dados, '$.retorno_equipe.em') IS NOT NULL`.catch(() => []);
  const faltam = marcadas.map(m => m.id).filter(id => !candidatos.some(c => c.id === id));
  if (faltam.length) candidatos.unshift(...await prisma.sdrLead.findMany({ where: { id: { in: faltam }, agente: { in: ativos } } }));
  let enviadas = 0;
  for (const s of candidatos) {
    if (enviadas >= 3) break; // poucas por rodada, para proteger o número
    const d: any = s.dados || {};
    if (d.ja_cliente || d.bloqueado_etiqueta || await contatoSemAgentes(prisma, s.numero)) continue;
    const retorno = retornoDaEquipe(d, agora);
    if (retorno === 'esperar') continue; // a equipe marcou um dia com o cliente: nenhuma retomada antes
    const conv = await prisma.whatsappConversa.findUnique({ where: { id: s.conversaId! }, select: { finalizada_em: true, tipo_contato: true, etiqueta: true, bot_dados: true, contato_empresa: true } });
    if (!conv || conv.finalizada_em || conv.tipo_contato === 'EQUIPE' || conv.tipo_contato === 'CLIENTE') continue;
    const [ultSaida, ultEntrada] = await Promise.all([
      prisma.whatsappMensagem.findFirst({ where: { conversaId: s.conversaId!, direcao: 'SAIDA' }, orderBy: { created_at: 'desc' }, select: { id: true, created_at: true, enviada_por: true } }),
      prisma.whatsappMensagem.findFirst({ where: { conversaId: s.conversaId!, direcao: 'ENTRADA' }, orderBy: { created_at: 'desc' }, select: { created_at: true } }),
    ]);
    if (retorno === 'chamar' && ultSaida && ultEntrada && ultEntrada.created_at > ultSaida.created_at) {
      // No dia marcado, um "ok"/"combinado" do cliente depois da última fala da equipe não cancela o retorno;
      // qualquer outra coisa sem resposta é com a pessoa (não chama por cima).
      const depois = await prisma.whatsappMensagem.findMany({ where: { conversaId: s.conversaId!, direcao: 'ENTRADA', created_at: { gt: ultSaida.created_at } }, select: { tipo: true, conteudo: true } });
      if (!depois.every(m => m.tipo === 'TEXTO' && ehSoConfirmacao(m.conteudo))) continue;
    } else if (!ultSaida || !ultEntrada || ultEntrada.created_at > ultSaida.created_at) continue; // cliente respondeu: é com a pessoa
    if (retorno === 'chamar') {
      // Dia marcado pela equipe: chama no contexto do combinado, sem esperar o intervalo das retomadas.
      if (await ehClienteAtivo(prisma, s.numero)) continue;
      const rc = d.retorno_equipe || {};
      const quem = rc.por === 'jessica' ? 'a Jessica' : 'a equipe';
      const dicaRetorno = `RETORNO COMBINADO PELA EQUIPE: ${quem} combinou com o cliente de chamar hoje. O combinado: ${rc.combinado || 'retomar a conversa no ponto em que parou'}. `
        + 'Leia a conversa inteira (inclusive os áudios transcritos) e escreva UMA mensagem curta, calorosa e humana, chamando pelo nome, '
        + `dizendo que está passando como ${quem === 'a Jessica' ? 'a Jessica combinou' : 'combinado'} e seguindo exatamente o combinado. Não se reapresente, não repita a apresentação nem valores já ditos e não invente condições. `
        + 'Termine com uma pergunta fácil de responder. Use acao "continuar".';
      const r = await gerarResposta(prisma, s, 'retomada', dicaRetorno).catch(() => null);
      if (!r || !r.mensagens.length) continue;
      const msgs = r.mensagens.slice(0, 2);
      await enviarMensagens(prisma, token, s, msgs);
      const ultima = await prisma.whatsappMensagem.findFirst({ where: { conversaId: s.conversaId!, direcao: 'SAIDA' }, orderBy: { created_at: 'desc' }, select: { id: true } });
      const { retorno_equipe: _feito, ...resto } = d;
      // Depois do retorno marcado, se o cliente não responder, valem as duas retomadas normais (contagem do zero).
      await prisma.sdrLead.update({ where: { id: s.id }, data: { dados: { ...resto, retorno_equipe_feito: { ...rc, enviado_em: agora.toISOString() }, retomada_assumida: { n: 0, em: agora.toISOString(), ultima_msg_id: ultima?.id || null } } } });
      await prisma.sdrMensagem.create({ data: { sdrId: s.id, conversaId: s.conversaId!, texto: msgs.join('\n\n'), status: 'ENVIADA_AUTO', acao: 'retorno_equipe', decidido_em: agora } }).catch(() => {});
      if (s.lead_id) await prisma.leadObservacao.create({ data: { lead_id: s.lead_id, tipo: 'SISTEMA', descricao: `📅 ${nomeDe(s)} chamou no dia combinado por ${quem}: ${rc.combinado || ''}`.trim(), created_by: 'bot', created_by_name: nomeDe(s) } }).catch(() => {});
      registrarAcaoAgente(agenteDe(s), `chamou ${s.nome || 'um lead'} no dia que ${quem} combinou com o cliente`);
      enviadas++;
      continue;
    }
    const f = d.retomada_assumida || {};
    // Contagem recomeça quando a última fala não é uma retomada nossa (a pessoa voltou a falar com o cliente).
    const n = f.ultima_msg_id && f.ultima_msg_id === ultSaida.id ? Number(f.n || 0) : 0;
    // O cliente avisou que ainda não pode (CNPJ não saiu, viajando, loja abrindo)? Olha as últimas falas dele e o combinado.
    const falasCliente = await prisma.whatsappMensagem.findMany({ where: { conversaId: s.conversaId!, direcao: 'ENTRADA', tipo: 'TEXTO' }, orderBy: { created_at: 'desc' }, take: 5, select: { conteudo: true } });
    const clienteAdiou = falasCliente.some(m => ehAdiamento(m.conteudo)) || ehAdiamento(d.combinado);
    const precisa = intervaloRetomadaAssumida(n, clienteAdiou);
    if (precisa == null || diasUteisEntre(ultSaida.created_at, agora) < precisa) continue;
    if (clienteAdiou && diasUteisEntre(ultEntrada.created_at, agora) < precisa) continue; // nunca em cima da fala dele
    if (await ehClienteAtivo(prisma, s.numero)) continue;
    const bd: any = conv.bot_dados || {};
    const ap0 = clienteAdiou ? apresentacaoDoSegmento(s.segmento, conv.etiqueta, bd.segmento, s.empresa, conv.contato_empresa) : null;
    const apJaEnviada = ap0 ? !!(await prisma.whatsappMensagem.findFirst({ where: { conversaId: s.conversaId!, direcao: 'SAIDA', conteudo: { contains: MARCA_APRESENTACAO } }, select: { id: true } })) : true;
    const loja = ap0?.tipo === 'padaria' ? 'padaria' : 'farmácia';
    const dica = clienteAdiou
      ? `CLIENTE AVISOU QUE AINDA NÃO PODE (ex.: o CNPJ não saiu, está viajando, a loja está abrindo) e a equipe estava atendendo. Regra da supervisão: NÃO pergunte se já saiu/se já voltou, NÃO faça perguntas de diagnóstico e não cobre resposta. `
        + 'Leia a conversa inteira e escreva UMA mensagem curta, calorosa e humana, como uma pessoa da equipe que lembrou dela, chamando pelo nome. '
        + (ap0 && !apJaEnviada ? `Envie a apresentação de ${loja} como um material para ela conhecer com calma (o link exato numa linha própria). ` : 'Ela já recebeu a apresentação: não mande de novo. ')
        + 'Diga que, assim que o CNPJ sair (ou ela puder), a gente monta a proposta para ela com o melhor preço que pudermos. Termine deixando a porta aberta (ex.: "fico à disposição"), sem pergunta obrigatória. Não invente valores. Use acao "continuar".'
        + (n > 0 ? ' Esta é a segunda e última retomada: mais curta ainda, só para mostrar que seguimos à disposição.' : '')
      : `CONVERSA ${s.status === 'HUMANO' ? 'ASSUMIDA PELA EQUIPE' : 'COM DEMONSTRAÇÃO/CONSULTORA'}: a equipe estava atendendo este cliente e ele parou de responder há ${diasUteisEntre(ultSaida.created_at, agora)} dia(s) útil(eis). Se havia uma demonstração ou ligação a combinar, o objetivo é REMARCAR (pergunte manhã ou tarde e um dia próximo). `
      + 'Leia a conversa inteira e escreva UMA retomada curta continuando exatamente do ponto em que parou (o último assunto, a última pergunta ou o próximo passo combinado), com leveza e sem cobrança. '
      + 'Não se reapresente como se fosse o primeiro contato, não repita o que já foi dito e não invente valores ou condições. Termine com uma pergunta fácil de responder. Use acao "continuar".'
      + (n > 0 ? ' Esta é a segunda e última retomada: deixe a porta aberta, sem insistir.' : '');
    const r = await gerarResposta(prisma, s, 'retomada', dica).catch(() => null);
    if (!r || !r.mensagens.length) continue;
    // Cliente que adiou recebe a apresentação: se a IA esquecer o link, ele vai no fim da última mensagem.
    const msgs = ap0 && !apJaEnviada ? garantirLinkApresentacao(r.mensagens.slice(0, 2), ap0.url) : r.mensagens.slice(0, 2);
    await enviarMensagens(prisma, token, s, msgs);
    const ultima = await prisma.whatsappMensagem.findFirst({ where: { conversaId: s.conversaId!, direcao: 'SAIDA' }, orderBy: { created_at: 'desc' }, select: { id: true } });
    await prisma.sdrLead.update({ where: { id: s.id }, data: { dados: { ...d, retomada_assumida: { n: n + 1, em: agora.toISOString(), ultima_msg_id: ultima?.id || null } } } });
    await prisma.sdrMensagem.create({ data: { sdrId: s.id, conversaId: s.conversaId!, texto: msgs.join('\n\n'), status: 'ENVIADA_AUTO', acao: 'retomada_assumida', decidido_em: agora } }).catch(() => {});
    registrarAcaoAgente(agenteDe(s), clienteAdiou
      ? `retomou ${s.nome || 'um lead'} que estava esperando (ex.: CNPJ), ${precisa} dias úteis depois${ap0 && !apJaEnviada ? `, com a apresentação de ${loja}` : ''} (${n + 1}ª tentativa)`
      : `retomou a conversa assumida de ${s.nome || 'um lead'} (${n + 1}ª tentativa): o cliente tinha parado de responder`);
    enviadas++;
  }
}

/**
 * Pedido da Jessica (05/10/2026): quem já foi contatado pela Caroline ou pelo Julio e ainda não recebeu a apresentação
 * do segmento recebe UMA retomada no contexto da conversa, sutil, com o link (padaria → padaria, farmácia → farmácia).
 * Protege o número: uma por vez, com o intervalo sorteado dos primeiros contatos, no máximo 20 por dia, só nos
 * horários de retomada e nunca antes de um horário combinado com o cliente. Passa pela aprovação como toda retomada.
 */
const MAX_APRESENTACAO_DIA = 20;
let proximaApresentacao = 0;
async function retomarComApresentacao(prisma: PrismaClient, token: string, ativos: string[], agora: Date) {
  const agentes = ativos.filter(a => a === 'caroline' || a === 'julio');
  if (!agentes.length || Date.now() < proximaApresentacao) return;
  const hoje = agora.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  const mexidosHoje = await prisma.sdrLead.findMany({ where: { updated_at: { gte: new Date(`${hoje}T00:00:00-03:00`) } }, select: { dados: true } });
  if (mexidosHoje.filter(x => (x.dados as any)?.apresentacao_retomada === hoje).length >= MAX_APRESENTACAO_DIA) return;
  const candidatos = await prisma.sdrLead.findMany({
    where: { agente: { in: agentes }, status: 'AGUARDANDO', conversaId: { not: null }, ultima_caroline_em: { not: null }, proposta_id: null },
    orderBy: { updated_at: 'desc' }, take: 200,
  });
  for (const s of candidatos) {
    const d: any = s.dados || {};
    if (d.apresentacao_retomada || d.retomar_em || d.ja_cliente || d.bloqueado_etiqueta || recuperacaoAtiva(s)) continue;
    if (s.tentativas >= TENTATIVAS_MAX && !d.ciclo_em && !d.encerramento_em) continue; // a mensagem de encerramento já leva o link
    if (s.ultima_lead_em && s.ultima_lead_em > s.ultima_caroline_em!) continue; // a vez é do agente responder
    if (diasUteisEntre(s.ultima_caroline_em!, agora) < 1) continue;             // falou há pouco: espera
    const ap = await apresentacaoPara(prisma, s, 'retomada');
    if (!ap || ap.enviada) continue;
    if (await prisma.sdrMensagem.findFirst({ where: { sdrId: s.id, status: { in: ['PENDENTE', 'ENVIANDO'] } }, select: { id: true } })) continue;
    // Marca antes de falar: nunca sai duas vezes para o mesmo lead, mesmo se a IA falhar.
    await prisma.sdrLead.update({ where: { id: s.id }, data: { dados: { ...d, apresentacao_retomada: hoje } } });
    const loja = ap.tipo === 'padaria' ? 'padaria' : 'farmácia';
    const dica = `RETOMADA COM A APRESENTAÇÃO: este cliente já foi contatado e ainda não recebeu a apresentação para ${loja}. Leia a conversa inteira e retome com sutileza, continuando do ponto em que parou (não se reapresente se já se apresentou, não cobre resposta, não repita o que já disse). Envie a apresentação como algo útil para ele, no espírito de "separei uma apresentação rápida de como o Prosystem vai adiantar a rotina da sua ${loja}, dá uma olhada quando puder", com o link exato numa linha própria, e termine com uma pergunta leve. Use acao "continuar".`;
    const r = await falar(prisma, token, s.id, 'retomada', dica).catch(() => 'falha' as const);
    registrarAcaoAgente(agenteDe(s), r === 'enviado' ? `retomou ${s.nome || 'um lead'} com a apresentação de ${loja}` : r === 'aprovacao' ? `escreveu para ${s.nome || 'um lead'} com a apresentação de ${loja}: esperando sua aprovação` : `não conseguiu retomar ${s.nome || 'um lead'} com a apresentação`);
    proximaApresentacao = Date.now() + intervaloSorteado();
    return; // uma por rodada
  }
}

export async function rodarCaroline(prisma: PrismaClient, agora = new Date()): Promise<void> {
  const cfgs = Object.fromEntries(await Promise.all(AGENTES_SDR.map(async a => [a, await obterConfigAgente(prisma, a)] as const))) as Record<PerfilSdr, ConfigCaroline>;
  await religarQuemVenceuAPausa(prisma, cfgs, agora);
  const ativos = AGENTES_SDR.filter(a => trabalhando(cfgs[a], agora));
  if (!ativos.length) return;
  const inst = await obterInstanciaEmpresa(prisma);
  if (!inst?.instance_token) return;
  const token = inst.instance_token;

  // Demonstração marcada pelo lead: status DEMO.
  const emDemo = await prisma.sdrLead.findMany({ where: { status: { in: [...ATIVOS, 'DEMO'] }, conversaId: { not: null } }, select: { id: true, conversaId: true, status: true } });
  if (emDemo.length) {
    const marcadas = await prisma.atividade.findMany({ where: { whatsapp_conversa_id: { in: emDemo.map(s => s.conversaId!) }, status: { not: 'CANCELADA' } }, select: { whatsapp_conversa_id: true } });
    const conv = new Set(marcadas.map(a => a.whatsapp_conversa_id));
    for (const s of emDemo) if (conv.has(s.conversaId) && s.status !== 'DEMO') await prisma.sdrLead.update({ where: { id: s.id }, data: { status: 'DEMO' } });
  }

  // Leads guardados fora do expediente: entram para a vendedora às 8h30 do dia útil.
  if (horarioVendedora(agora)) {
    const guardados = await prisma.sdrLead.findMany({ where: { status: 'VENDEDORA' }, select: { id: true, dados: true }, take: 100 });
    for (const g of guardados) {
      const em = (g.dados as any)?.entregar_em;
      if (em && new Date(em) <= agora) await entregarParaVendedora(prisma, g.id);
    }
  }

  // 1) Respostas atrasadas (a IA falhou, o servidor reiniciou ou chegou fora de hora): responde quem
  //    está esperando. É conversa que o cliente puxou, então vale das 7h às 21h, todos os dias.
  const horaSP = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', hour: '2-digit', hourCycle: 'h23' }).format(agora));
  if (horaSP >= 7 && horaSP < 21) {
    // Os mais recentes primeiro (12/11/2026): 14 conversas antigas travadas ocupavam quase todas as 20 vagas.
    const esperando = await prisma.sdrLead.findMany({ where: { agente: { in: ativos }, status: 'CONVERSANDO', ultima_lead_em: { not: null } }, orderBy: { ultima_lead_em: 'desc' }, take: 20 });
    for (const s of esperando) {
      if (s.ultima_caroline_em && s.ultima_lead_em! <= s.ultima_caroline_em) continue;
      if (Date.now() - s.ultima_lead_em!.getTime() < 2 * 60_000) continue; // o webhook está cuidando
      if ((falhouEm.get(s.id) || 0) > Date.now() - 10 * 60_000) continue; // falhou há pouco: tenta de novo em 10 min
      if (tentativasDeSocorro((s.dados as any)?.socorro, s.ultima_lead_em) >= SOCORRO_MAX) continue; // já pediu socorro: a equipe foi avisada
      const r = await falar(prisma, token, s.id, 'resposta').catch(() => 'falha' as const);
      if (r === 'falha') falhouEm.set(s.id, Date.now()); else falhouEm.delete(s.id);
      // Passou de 2 minutos e a resposta não saiu: prioridade máxima e aviso à gestão (só falas das últimas 24 h).
      // Esperando aprovação: o Rafael tem 2 minutos; a gestão só é avisada se passar de 3 (12/11/2026).
      const presa = r === 'aprovacao' && !!(await prisma.sdrMensagem.findFirst({ where: { sdrId: s.id, status: 'PENDENTE', created_at: { lt: new Date(Date.now() - 3 * 60_000) } }, select: { id: true } }));
      if ((r === 'falha' || presa) && Date.now() - s.ultima_lead_em!.getTime() < 864e5)
        await avisarSemResposta(prisma, s, r === 'aprovacao' ? 'a mensagem está esperando aprovação' : 'não conseguiu montar a resposta').catch((e: any) => console.warn('[AGENTES] aviso sem resposta:', e?.message));
    }
  }

  // 1b) Parou no meio da conversa (a última mensagem é do agente, 2 h sem resposta, entre 8h e 20h):
  //     vira retomada de follow-up e a gestão é avisada. Nenhum lead fica esquecido.
  const conversando = await prisma.sdrLead.findMany({ where: { agente: { in: ativos }, status: 'CONVERSANDO', ultima_caroline_em: { not: null } }, take: 50 });
  for (const s of conversando) {
    if (s.ultima_lead_em && s.ultima_lead_em > s.ultima_caroline_em!) continue; // a vez é do agente
    if (agora.getTime() - s.ultima_caroline_em!.getTime() < 2 * 3600_000) continue; // 2 h sem resposta
    const horaAgora = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', hour: '2-digit', hourCycle: 'h23' }).format(agora));
    if (horaAgora < 8 || horaAgora >= 20) continue; // cutuca de dia (a mensagem das 22h vira "bom dia")
    if (await prisma.sdrMensagem.findFirst({ where: { sdrId: s.id, status: { in: ['PENDENTE', 'ENVIANDO'] } }, select: { id: true } })) continue; // esperando aprovação
    if (recuperacaoAtiva(s)) { await prisma.sdrLead.update({ where: { id: s.id }, data: { status: 'AGUARDANDO' } }); continue; } // recuperação: sem cutucada, espera 3 dias
    // Sem cutucada no mesmo dia: retoma no próximo dia útil (ou em 5 dias, se o cliente tinha adiado).
    const dS: any = s.dados || {};
    const adiouRecente = dS.adiou_em && agora.getTime() - new Date(dS.adiou_em).getTime() < 5 * 864e5;
    const retomarEm = dS.retomar_em && new Date(dS.retomar_em) > agora ? dS.retomar_em : emDiasUteis(adiouRecente ? DIAS_RETOMADA_ADIOU : 1, agora).toISOString();
    await prisma.sdrLead.update({ where: { id: s.id }, data: { status: 'AGUARDANDO', tentativas: 1, dados: { ...dS, parou_em: agora.toISOString(), retomar_em: retomarEm } } });
    const { enviarAvisoGestao } = await import('./assistente-gestao.service');
    await enviarAvisoGestao(prisma, 'lead_qualificado', `⏸ *${s.nome || s.numero}${s.empresa ? ` (${s.empresa})` : ''} parou de responder* ${nomeDe(s) === 'Luiz Felipe' ? 'ao' : 'à'} ${nomeDe(s)}.\nÚltima mensagem ${s.ultima_caroline_em!.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}. Termômetro ${s.nota ?? '—'}.\nA retomada já está programada (até 3 tentativas). Se quiser, assuma a conversa.`).catch(() => {});
    registrarAcaoAgente(agenteDe(s), `${s.nome || 'um lead'} parou de responder: retomada em ${new Date(retomarEm).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`);
  }

  if (!horarioComercial(agora)) return;

  // 2) Retomadas de quem não respondeu; depois da 3ª tentativa, o ciclo longo (nunca desiste de cara).
  // Todos os que aguardam, do mais atrasado ao menos; no máximo MAX_RETOMADAS_RODADA mensagens por rodada (21/10/2026:
  // o antigo take: 50 sem ordem deixava ~200 leads sem nenhuma retomada).
  const aguardando = ordenarParaRetomada(await prisma.sdrLead.findMany({ where: { agente: { in: ativos }, status: 'AGUARDANDO' } }), agora);
  let faladas = 0;
  const falarNaVez = async (id: string, fase: Parameters<typeof falar>[3]) => { faladas++; await falar(prisma, token, id, fase); };
  for (const s of aguardando) {
    if (faladas >= MAX_RETOMADAS_RODADA) break;
    // Recuperação de proposta recusada: sem retomadas; fecha sozinha após 3 dias sem resposta.
    if (recuperacaoAtiva(s) && !(s.dados as any)?.retomar_em) { await fecharRecuperacaoSemResposta(prisma, s, agora); continue; }
    // Luiz Felipe sem resposta às 3 tentativas: encerra a proposta (expirada) com agradecimento, blog e Instagram.
    // Vale também para quem já recebeu o encerramento antigo; só um retorno combinado com o cliente vem antes.
    if (agenteDe(s) === 'luiz_felipe' && s.tentativas >= TENTATIVAS_MAX && !(s.dados as any)?.combinado) {
      if (s.ultima_caroline_em && diasUteisEntre(s.ultima_caroline_em, agora) >= ((s.dados as any)?.encerramento_em ? 1 : 2) && horaBoaParaRetomar(agora)) {
        faladas++;
        await encerrarPropostaSemResposta(prisma, token, s, agora).catch((e: any) => console.warn('[LUIZ FELIPE] encerramento:', e?.message));
      }
      continue;
    }
    // Horário combinado com o lead ("Me chama depois"): chama nesse horário, não antes.
    const combinado = (s.dados as any)?.retomar_em ? new Date((s.dados as any).retomar_em) : null;
    if (combinado) {
      if (agora >= combinado) {
        // "Como combinamos" só quando houve combinado de verdade com o cliente; retomada que o sistema agendou sozinho não é combinado.
        await prisma.sdrLead.update({ where: { id: s.id }, data: { dados: { ...((s.dados as any) || {}), retomar_em: null, chamar_combinado: (s.dados as any).combinado || null } } });
        await falarNaVez(s.id, 'retomada');
        // O "como combinamos" vale só para esta mensagem.
        const depois = await prisma.sdrLead.findUnique({ where: { id: s.id }, select: { dados: true } });
        await prisma.sdrLead.update({ where: { id: s.id }, data: { dados: { ...((depois?.dados as any) || {}), chamar_combinado: null } } });
      }
      continue;
    }
    // Ciclo longo (lead que não respondeu às 3 tentativas): o Julio volta a chamar na data marcada.
    const ciclo = (s.dados as any)?.ciclo_em ? new Date((s.dados as any).ciclo_em) : null;
    if (ciclo) {
      if (agora >= ciclo && horaBoaParaRetomar(agora)) {
        await prisma.sdrLead.update({ where: { id: s.id }, data: { tentativas: 0, dados: { ...((s.dados as any) || {}), ciclo_em: null } } });
        await falarNaVez(s.id, 'retomada');
      }
      continue;
    }
    if (s.tentativas >= TENTATIVAS_MAX) {
      const d: any = s.dados || {};
      // Antes do ciclo longo: mensagem de encerramento ("ainda tem interesse?") com soluções do material,
      // 2 dias úteis depois da 3ª tentativa. Sem resposta em 5 dias úteis, vai para o ciclo do Julio.
      if (!d.encerramento_em) {
        if (s.ultima_caroline_em && diasUteisEntre(s.ultima_caroline_em, agora) >= 2 && horaBoaParaRetomar(agora)) {
          await prisma.sdrLead.update({ where: { id: s.id }, data: { dados: { ...d, encerramento_em: agora.toISOString() } } });
          await falarNaVez(s.id, 'encerramento');
        }
        continue;
      }
      if (s.ultima_caroline_em && diasUteisEntre(s.ultima_caroline_em, agora) >= 5) await naoDesistir(prisma, s, agora);
      continue;
    }
    // Retomada só nos horários em que o comerciante costuma olhar o celular (9h–11h30 e 14h–17h).
    // Quem demonstrou interesse (pediu demonstração, proposta, preço, orçamento, "quero conhecer") não espera o
    // ritmo do lead frio: retomada a cada dia útil (pedido da Jessica, 01/10/2026).
    const interessado = (s.nota ?? 0) >= 35 || !!(s.conversaId && await prisma.whatsappMensagem.findFirst({
      where: { conversaId: s.conversaId, direcao: 'ENTRADA', OR: ['demonstra', 'apresenta', 'quero conhecer', 'proposta', 'valor', 'preço', 'preco', 'orçamento', 'orcamento', 'comprar'].map(t => ({ conteudo: { contains: t } })) },
      select: { id: true },
    }));
    const pronto = interessado
      ? !!s.ultima_caroline_em && s.tentativas < TENTATIVAS_MAX && diasUteisEntre(s.ultima_caroline_em, agora) >= 1
      : deveRetomar(s.tentativas, s.ultima_caroline_em, agora);
    if (pronto && horaBoaParaRetomar(agora)) await falarNaVez(s.id, 'retomada');
  }

  // 2b) Conversas assumidas por uma pessoa em que o cliente parou de responder: o agente retoma no contexto.
  if (horaBoaParaRetomar(agora)) await retomarAssumidas(prisma, token, ativos, agora).catch((e: any) => console.warn('[AGENTES] retomar assumidas:', e?.message));

  // 2c) Já contatados que ainda não receberam a apresentação do segmento: uma retomada com o link.
  if (horaBoaParaRetomar(agora)) await retomarComApresentacao(prisma, token, ativos, agora).catch((e: any) => console.warn('[AGENTES] apresentação:', e?.message));
  if (horaBoaParaRetomar(agora) && ativos.includes('luiz_felipe')) await complementarEncerramentosComApresentacao(prisma, token, agora).catch((e: any) => console.warn('[LUIZ FELIPE] apresentação:', e?.message));

  // 3) Primeiros contatos: UM por vez para todos os agentes juntos, intervalo sorteado (4–9 min)
  //    e um limite do dia ÚNICO (Caroline + Julio + Luiz Felipe + campanhas). Protege o número.
  for (const a of ['julio', 'luiz_felipe'] as const) if (ativos.includes(a)) await abastecerFila(prisma, a, inst.id).catch((e: any) => console.warn(`[${a}] fila:`, e?.message));
  if (Date.now() < proximoPrimeiroContato) return;
  const desde = new Date(`${agora.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })}T00:00:00-03:00`);
  // Rodízio (07/10/2026): número extra com folga no dia leva o primeiro contato; sem nenhum, o principal.
  const rodizio = await import('./prospeccao-rodizio.service');
  const numeroExtra = await rodizio.escolherNumeroProspeccao(prisma, desde, agora).catch(() => null);
  const [feitosAgentes, feitosCampanha, feitosPorNumero] = await Promise.all([
    prisma.sdrLead.count({ where: { primeiro_envio_em: { gte: desde } } }),
    prisma.campanhaEnvio.count({ where: { status: 'ENVIADO', enviado_em: { gte: desde } } }),
    rodizio.feitosHojePorNumero(prisma, desde),
  ]);
  // Limite mais conservador entre os agentes ligados (quem começou há menos de 2 semanas puxa para 15).
  // Vale para o número principal: os extras têm o limite próprio (aquecimento).
  const limite = Math.min(...ativos.map(a => limiteDoDia(cfgs[a].ativada_em ? new Date(cfgs[a].ativada_em!) : null, cfgs[a].limite, agora)));
  const feitosNoPrincipal = feitosAgentes - [...feitosPorNumero.entries()].filter(([id]) => id !== inst.id).reduce((t, [, n]) => t + n, 0);
  if (!numeroExtra && feitosNoPrincipal + feitosCampanha >= limite) return;
  let proximo = null as Awaited<ReturnType<typeof prisma.sdrLead.findFirst>>;
  // Prospecção do Heitor (contato ativo) só depois de todo o resto e até o teto próprio do dia.
  const { obterConfigHeitor, enviadosHeitorHoje } = await import('./heitor.service');
  const podeHeitor = (await enviadosHeitorHoje(prisma, agora)) < (await obterConfigHeitor(prisma)).envios_dia;
  // Quem tem a primeira mensagem esperando a aprovação da Jessica continua "na fila", mas não é a vez dele:
  // sem este filtro o mais antigo era escolhido de novo a cada rodada e travava a fila inteira (14/10/2026).
  const esperandoAprovacao = (await prisma.sdrMensagem.findMany({ where: { status: { in: ['PENDENTE', 'ENVIANDO'] } }, select: { sdrId: true } })).map(m => m.sdrId);
  const proximoDoHeitor = () => prisma.sdrLead.findFirst({ where: { agente: 'caroline', status: 'FILA', criado_por: 'heitor', id: { notIn: esperandoAprovacao } }, orderBy: { created_at: 'asc' } });
  // Números extras (rodízio) ficam com a prospecção do Heitor; o principal segue com campanha, propostas e base.
  // Sem isso a base do Julio, que se reabastece sozinha, nunca deixava a vez para o Heitor (decisão da Jessica, 14/10/2026).
  // O ritmo fica controlado pelo aquecimento de cada número extra (10 → 40 por dia em 3 semanas) e pelo teto do Heitor.
  if (numeroExtra && podeHeitor && ativos.includes('caroline')) proximo = await proximoDoHeitor();
  if (!proximo) for (const a of ativos) { // prioridade: Caroline (campanha) → Luiz Felipe (propostas) → Julio (base)
    proximo = await prisma.sdrLead.findFirst({ where: { agente: a, status: 'FILA', id: { notIn: esperandoAprovacao }, OR: [{ criado_por: null }, { criado_por: { not: 'heitor' } }] }, orderBy: a === 'caroline' ? { created_at: 'asc' } : { cadastro_em: 'desc' } });
    if (proximo) break;
  }
  if (!proximo && podeHeitor && ativos.includes('caroline')) proximo = await proximoDoHeitor();
  if (!proximo) return;
  // Confere se o número tem WhatsApp antes de chamar: sem WhatsApp, sai da fila e a fila segue.
  const temWpp = await evo.verificarWhatsapp(token, [proximo.numero]).then(m => m.get(proximo!.numero)).catch(() => undefined);
  if (temWpp === false) { await tirarDaFilaSemWhatsapp(prisma, proximo, 'o número não tem WhatsApp'); proximoPrimeiroContato = Date.now() + 60_000; return; }
  // Número extra: a conversa (ainda vazia) vai para ele e o contato fica preso lá. Se não der para
  // mover (contato já fala com outro número), o envio segue a regra do contato preso.
  let tokenAbertura = token;
  const vaiPeloExtra = !!numeroExtra && !!proximo.conversaId && await rodizio.moverConversaParaNumero(prisma, proximo.conversaId, numeroExtra.id).catch(() => false);
  if (vaiPeloExtra) tokenAbertura = numeroExtra!.instance_token;
  else if (feitosNoPrincipal + feitosCampanha >= limite) return;
  let r: Awaited<ReturnType<typeof falar>>;
  motivoFalha.delete(proximo.id);
  try { r = await falar(prisma, tokenAbertura, proximo.id, 'abertura'); }
  catch (e: any) { r = 'falha'; motivoFalha.set(proximo.id, `erro inesperado (${String(e?.message || e).slice(0, 160)})`); }
  proximoPrimeiroContato = Date.now() + intervaloSorteado();
  const motivo = r === 'falha' ? (motivoFalha.get(proximo.id) || 'motivo não informado') : null;
  // Número sem WhatsApp é problema do cadastro, não do número da empresa nem do agente: não conta falha.
  const contaFalha = r === 'falha' && !SEM_WHATSAPP.test(motivo || '');
  if (vaiPeloExtra) await rodizio.registrarResultadoRodizio(prisma, numeroExtra!, !contaFalha, motivo, proximo.nome || proximo.numero);
  const ag = agenteDe(proximo);
  if (contaFalha) {
    const lista = (ultimasFalhasAgente[ag] = [...(ultimasFalhasAgente[ag] || []), `${proximo.nome || proximo.numero}: ${motivo}`].slice(-3));
    falhasSeguidas[ag] = (falhasSeguidas[ag] || 0) + 1;
    const { enviarAvisoGestao } = await import('./assistente-gestao.service');
    if (falhasSeguidas[ag] >= 3) {
      // Pausa de 1 h que volta sozinha (10/11/2026): antes desligava de vez e a Caroline ficou 11 dias parada
      // sem ninguém religar. O motivo (chave, crédito, número) costuma ser resolvido no servidor.
      await salvarConfigAgente(prisma, ag, { pausada_ate: new Date(Date.now() + PAUSA_FALHAS_MS).toISOString(), pausada_motivo: `3 falhas seguidas no primeiro contato. Última: ${motivo}`.slice(0, 300) }, ag);
      registrarAcaoAgente(ag, 'pausou por 1 h depois de 3 falhas seguidas; volta sozinho(a)');
      await enviarAvisoGestao(prisma, 'lead_qualificado', `⚠️ *${PERFIS_SDR[ag].nome} pausou por 1 hora*: 3 falhas seguidas no primeiro contato.\n${lista.map(x => `• ${x}`).join('\n')}\nVolta sozinho(a) às ${new Date(Date.now() + PAUSA_FALHAS_MS).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })}. Se for chave ou crédito da IA, resolva no servidor.`).catch(() => {});
      falhasSeguidas[ag] = 0; ultimasFalhasAgente[ag] = [];
    } else if (Date.now() - (ultimoAvisoFalha[ag] || 0) > 30 * 60_000) {
      ultimoAvisoFalha[ag] = Date.now();
      await enviarAvisoGestao(prisma, 'lead_qualificado', `⚠️ *${PERFIS_SDR[ag].nome} não conseguiu chamar ${proximo.nome || proximo.numero}* (falha ${falhasSeguidas[ag]} de 3 antes de pausar).\nMotivo: ${motivo}`).catch(() => {});
    }
  } else if (r !== 'falha') { falhasSeguidas[ag] = 0; ultimasFalhasAgente[ag] = []; }
}

// ── Painel ─────────────────────────────────────────────────────────────────

export async function painelCaroline(prisma: PrismaClient, agente: PerfilSdr = 'caroline') {
  const [cfg, leads] = await Promise.all([
    obterConfigAgente(prisma, agente),
    prisma.sdrLead.findMany({ where: { agente }, orderBy: { updated_at: 'desc' }, take: 200 }),
  ]);
  // Pendentes de qualquer lead do agente (inclusive fora dos 200 mais recentes, como os da fila).
  const todasPendentes = await prisma.sdrMensagem.findMany({ where: { status: 'PENDENTE' }, orderBy: { created_at: 'asc' } });
  const doAgente = new Set((await prisma.sdrLead.findMany({ where: { id: { in: todasPendentes.map(m => m.sdrId) }, agente }, select: { id: true } })).map(s => s.id));
  const pendentes = todasPendentes.filter(m => doAgente.has(m.sdrId));
  // Contagem por status de TODOS os leads do agente (a lista acima traz só os 200 mais recentes).
  const porStatus: Record<string, number> = Object.fromEntries((await prisma.sdrLead.groupBy({ by: ['status'], where: { agente }, _count: true })).map(x => [x.status, x._count]));
  // Primeiros contatos de hoje (todos os agentes e números juntos) e o limite do número principal: mostra se a fila anda.
  const agora = new Date();
  const desde = new Date(`${agora.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })}T00:00:00-03:00`);
  const cfgs = await Promise.all(AGENTES_SDR.map(a => obterConfigAgente(prisma, a)));
  const ligados = cfgs.filter(c => trabalhando(c, agora));
  const hoje = {
    primeiros_contatos: await prisma.sdrLead.count({ where: { primeiro_envio_em: { gte: desde } } }),
    limite_principal: ligados.length ? Math.min(...ligados.map(c => limiteDoDia(c.ativada_em ? new Date(c.ativada_em) : null, c.limite, agora))) : 0,
    esperando_aprovacao: pendentes.length,
  };
  const nomes = new Map(leads.map(l => [l.id, l]));
  for (const m of pendentes) if (!nomes.has(m.sdrId)) { const s = await prisma.sdrLead.findUnique({ where: { id: m.sdrId } }); if (s) nomes.set(s.id, s); }
  const { usoIaUltimosDias } = await import('./uso-ia.service');
  return {
    uso_ia: await usoIaUltimosDias(prisma, 7),
    config: cfg, por_status: porStatus, hoje,
    leads: leads.map(l => ({ id: l.id, nome: l.nome, empresa: l.empresa, numero: l.numero, segmento: l.segmento, campanha: l.campanha, status: l.status, tentativas: l.tentativas, nota: l.nota, nota_motivo: l.nota_motivo, temperatura: l.temperatura, temperatura_confirmada: l.temperatura_confirmada, dados: l.dados, conversaId: l.conversaId, lead_id: l.lead_id, atualizado_em: l.updated_at })),
    pendentes: pendentes.map(m => ({ id: m.id, sdrId: m.sdrId, texto: m.texto, meta: (() => { try { return JSON.parse(m.acao || '{}'); } catch { return {}; } })(), criado_em: m.created_at, lead: nomes.get(m.sdrId)?.nome || null, empresa: nomes.get(m.sdrId)?.empresa || null })),
  };
}

const SEG_LAYA: Record<string, string> = { 'Farmácia': 'farmacia', 'Manipulação': 'manipulacao', 'Padaria': 'padaria', 'Varejo': 'varejo' };

/** A Jessica confirma/corrige a temperatura: vira exemplo de treino da Laya (fonte Caroline). */
export async function confirmarTemperatura(prisma: PrismaClient, sdrId: string, temperatura: string, userId: string) {
  if (!['FRIO', 'MORNO', 'QUENTE', 'MUITO_QUENTE'].includes(temperatura)) throw new Error('Temperatura inválida.');
  const s = await prisma.sdrLead.findUnique({ where: { id: sdrId } });
  if (!s?.conversaId) throw new Error('Lead da Caroline não encontrado.');
  const { textoParaIa } = await import('./laya.service');
  const texto = await textoParaIa(prisma, s.conversaId);
  await prisma.iaAmostra.create({
    data: {
      conversaId: s.conversaId, texto, criado_por: userId,
      rotulos: { segmento: SEG_LAYA[s.segmento || ''] || 'nao_sei', intencao: 'comprar', cancelar: false, temperatura, fonte: 'caroline' },
      sugestao: { ...(((await prisma.whatsappConversa.findUnique({ where: { id: s.conversaId }, select: { ia_sugestao: true } }))?.ia_sugestao as any) || {}), temperatura: s.temperatura, nota: s.nota, fonte: 'caroline' },
    },
  });
  await prisma.sdrLead.update({ where: { id: sdrId }, data: { temperatura_confirmada: temperatura } });
  if (s.lead_id && temperatura !== s.temperatura) {
    await prisma.lead.update({ where: { id: s.lead_id }, data: { temperatura } }).catch(() => {});
    await registrarMudancaTemperatura(prisma, { leadId: s.lead_id, temperaturaAnterior: s.temperatura, temperaturaNova: temperatura, autorId: userId, autorNome: 'Confirmação da gestão' }).catch(() => {});
  }
  (await import('./laya.service')).esquecerCacheLaya();
}
