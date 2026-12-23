// Cadastro do Cliente a partir do contrato assinado (cartão #127, 23/12/2026).
// Regras puras (sem banco), usadas pelo botão "Gerar cadastro" e pela assinatura automática.

/** Só contrato de cliente NOVO vira cadastro; troca de CNPJ é serviço de quem já é cliente. */
export function deveGerarClienteNaAssinatura(ct: { tipo_servico?: string | null; cliente_id?: string | null }): boolean {
  if (ct.cliente_id) return false;
  return (ct.tipo_servico || 'NOVO') !== 'TROCA_CNPJ';
}

/** Setup total: valor_setup_total, ou entrada + parcelas × valor da parcela. */
export function setupTotalDoContrato(ct: any): number | null {
  if (ct.valor_setup_total != null) return ct.valor_setup_total;
  const soma = Number(ct.valor_setup_entrada || 0) + Number(ct.setup_parcelas || 0) * Number(ct.valor_setup_parcela || 0);
  return soma || null;
}

export type ExtrasCliente = {
  codigo?: string; telefone?: string; telefone2?: string; email?: string;
  grupo_tecnico?: string; segmento?: string; observacoes?: string;
};

/** Texto que marca o cadastro como nascido deste contrato (usado no recuo). */
export const marcaDoContrato = (ct: { numero_contrato?: string | null; id: string }) =>
  `Cadastro gerado do contrato ${ct.numero_contrato || ct.id}.`;

/** Dados do Cliente: contrato + o que a gestão informou; sem chaves nulas. */
export function montarDadosCliente(ct: any, extras: ExtrasCliente = {}, segProposta?: string | null, agora = new Date()) {
  const b = extras;
  const dados: Record<string, any> = {
    nome: ct.nome_fantasia || ct.razao_social,
    razao_social: ct.razao_social,
    nome_fantasia: ct.nome_fantasia || null,
    cnpj: ct.cnpj || null,
    codigo: b.codigo || null,
    telefone: b.telefone || ct.representante_telefone || null,
    telefone2: b.telefone2 || null,
    email: b.email || ct.representante_email || null,
    plano: ct.plano_contratado || null,
    mensalidade_base: ct.mensalidade ?? null,
    valor_instalacao: setupTotalDoContrato(ct),
    situacao: 'ATIVA',
    segmento: b.segmento || segProposta || null,
    grupo_tecnico: b.grupo_tecnico || null,
    observacoes: b.observacoes || marcaDoContrato(ct),
    // Desde quando é cliente: a assinatura (não o dia em que alguém clicou no botão).
    data_entrada: ct.signed_at ? new Date(ct.signed_at) : agora,
  };
  Object.keys(dados).forEach(k => dados[k] === null && delete dados[k]);
  return dados;
}

/** O cadastro nasceu deste contrato? (criado depois da assinatura e ligado a ele) — só esse é desativado no recuo. */
export function clienteNasceuDoContrato(
  cli: { id: string; created_at: Date | string; situacao?: string | null },
  ct: { cliente_id?: string | null; signed_at?: Date | string | null; created_at: Date | string },
): boolean {
  if (!ct.cliente_id || ct.cliente_id !== cli.id) return false;
  const base = new Date(ct.signed_at || ct.created_at).getTime() - 24 * 3600e3; // folga de 1 dia
  return new Date(cli.created_at).getTime() >= base;
}

/** Só os dígitos do CNPJ (o cadastro guarda com e sem pontuação). */
export const cnpjDigitos = (s?: string | null) => (s || '').replace(/\D/g, '');
