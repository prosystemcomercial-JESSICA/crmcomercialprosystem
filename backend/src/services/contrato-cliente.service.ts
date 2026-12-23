// Gera (ou liga) o cadastro do Cliente a partir do contrato (cartão #127, 23/12/2026).
// Antes só o botão "Gerar cadastro" da tela de Contratos fazia isso, e quase nunca era clicado:
// de 26/10 a 22/12 nenhum cliente novo entrou na base. Agora a assinatura chama esta função sozinha,
// e o botão continua servindo para completar código do ERP, telefones e grupo técnico.
import type { PrismaClient } from '@prisma/client';
import { cnpjDigitos, clienteNasceuDoContrato, montarDadosCliente, type ExtrasCliente } from '@/lib/cliente-do-contrato';

export type ResultadoClienteContrato = { cliente: any; criado: boolean } | null;

/** Procura o cliente já existente: código → CNPJ (só dígitos) → razão social. */
async function acharExistente(prisma: PrismaClient, ct: any, codigo?: string) {
  if (codigo) {
    const c = await prisma.cliente.findFirst({ where: { codigo } });
    if (c) return c;
  }
  const dig = cnpjDigitos(ct.cnpj);
  if (dig.length >= 11) {
    const exato = await prisma.cliente.findFirst({ where: { cnpj: ct.cnpj } });
    if (exato) return exato;
    const comCnpj = await prisma.cliente.findMany({ where: { cnpj: { not: null } }, select: { id: true, cnpj: true } });
    const achado = comCnpj.find(c => cnpjDigitos(c.cnpj) === dig);
    if (achado) return prisma.cliente.findUnique({ where: { id: achado.id } });
  }
  if (ct.razao_social) return prisma.cliente.findFirst({ where: { razao_social: ct.razao_social } });
  return null;
}

/**
 * Cria o Cliente do contrato ou atualiza o que já existe (sem duplicar), grava `cliente_id` no contrato
 * e na implantação do contrato. Idempotente.
 */
export async function gerarClienteDoContrato(
  prisma: PrismaClient, contratoId: string, extras: ExtrasCliente = {},
  opcoes: { soVazios?: boolean } = {},
): Promise<ResultadoClienteContrato> {
  const ct: any = await prisma.contratoComercial.findUnique({ where: { id: contratoId } });
  if (!ct) return null;

  // Segmento: o informado pela gestão ou o da proposta assinada (vale da proposta até o fim, 29/10/2026).
  const segProposta = ct.proposta_comercial_id
    ? (await prisma.propostaComercial.findUnique({ where: { id: ct.proposta_comercial_id }, select: { segmento: true } }).catch(() => null))?.segmento?.trim() || null
    : null;
  const dados = montarDadosCliente(ct, extras, segProposta);

  // Já ligado a um cadastro? Usa esse; senão procura por código → CNPJ → razão social.
  let existente: any = ct.cliente_id ? await prisma.cliente.findUnique({ where: { id: ct.cliente_id } }).catch(() => null) : null;
  if (!existente) existente = await acharExistente(prisma, ct, extras.codigo);

  let cliente: any;
  if (existente) {
    // Atualiza só campos vazios + sempre setup/mensalidade/plano do contrato (na assinatura, o contrato é o mais novo).
    // soVazios (recuperação de contratos antigos): plano/mensalidade/setup também só se estiverem vazios, para não
    // apagar valores mais novos vindos do suporte/ERP.
    const upd: any = opcoes.soVazios ? {} : { mensalidade_base: dados.mensalidade_base, valor_instalacao: dados.valor_instalacao, plano: dados.plano };
    const campos = ['codigo', 'telefone', 'telefone2', 'email', 'segmento', 'grupo_tecnico', ...(opcoes.soVazios ? ['plano', 'mensalidade_base', 'valor_instalacao'] : [])];
    for (const k of campos) {
      if (dados[k] && (existente[k] == null || existente[k] === '')) upd[k] = dados[k];
    }
    Object.keys(upd).forEach(k => upd[k] == null && delete upd[k]);
    cliente = Object.keys(upd).length ? await prisma.cliente.update({ where: { id: existente.id }, data: upd }) : existente;
  } else {
    cliente = await prisma.cliente.create({ data: dados as any });
  }

  // Rastreabilidade: contrato e implantação apontam para o cadastro.
  await prisma.contratoComercial.update({ where: { id: contratoId }, data: { cliente_id: cliente.id } as any }).catch(() => {});
  await prisma.implantacao.updateMany({ where: { contrato_id: contratoId, cliente_id: null }, data: { cliente_id: cliente.id } }).catch(() => {});

  return { cliente, criado: !existente };
}

/**
 * Recuo/distrato: o cadastro que nasceu deste contrato sai da base (INATIVA, "Não chegou a usar").
 * Cliente antigo que só foi ligado ao contrato não é tocado.
 */
export async function desativarClienteDoRecuo(prisma: PrismaClient, contratoId: string, motivo?: string | null): Promise<boolean> {
  const ct: any = await prisma.contratoComercial.findUnique({ where: { id: contratoId } });
  if (!ct?.cliente_id) return false;
  const cli = await prisma.cliente.findUnique({ where: { id: ct.cliente_id }, select: { id: true, created_at: true, situacao: true } });
  if (!cli || cli.situacao === 'INATIVA' || !clienteNasceuDoContrato(cli, ct)) return false;
  await prisma.cliente.update({
    where: { id: cli.id },
    data: {
      situacao: 'INATIVA',
      inativado_em: new Date(),
      motivo_categoria: 'Não chegou a usar',
      motivo_inativacao: `Recuo/distrato do contrato ${ct.numero_contrato || contratoId} antes da instalação${motivo ? `: ${motivo}` : '.'}`,
    } as any,
  });
  return true;
}
