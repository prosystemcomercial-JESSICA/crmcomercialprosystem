'use client';

// Tipos, rótulos, cores e formatos da tela de Indicações, usados pela página e pelas partes em _partes/.

import { type BadgeColor } from '@/components/ui/StatusBadge';

export interface Parceiro {
  id: string;
  nome: string;
  categoria: string;
  pitch?: string;
  comissao_valor: number;
  tabela_valores?: string;
  ativo: boolean;
}

export interface VendaAdicional {
  id: string;
  cliente_id: string;
  parceiro_id?: string | null;
  etapa?: string | null;
  descricao_servico?: string | null;
  autorizador_nome?: string | null;
  autorizador_cpf?: string | null;
  vendedor_id: string;
  vendedor_nome?: string;
  tipo_negocio?: string;
  valor_venda?: number;
  plano_anterior?: string;
  plano_novo?: string;
  mensalidade_anterior?: number;
  mensalidade_nova?: number;
  comissao_valor: number;
  comissao_paga: boolean;
  comissao_paga_em?: string;
  status: string;
  observacoes?: string;
  created_at: string;
  data_indicacao?: string;
  data_confirmacao?: string;
  data_fechamento?: string;
  primeiro_vencimento?: string;
  acrescimo_mensal?: number;
  origem_oportunidade_id?: string | null;
  cliente: { id: string; nome: string; empresa?: string; telefone?: string };
  parceiro?: { id: string; nome: string; categoria: string; comissao_valor: number } | null;
}

export const CATEGORIA_LABEL: Record<string, string> = {
  FISCAL:      'Fiscal',
  TEF:         'TEF',
  TRIBUTARIO:  'Corretor Tributário',
  COMUNICACAO: 'Comunicação',
  UPGRADE:     'Upgrade',
  TROCA_CNPJ:  'Troca de CNPJ',
  SERVICO:     'Serviços Prosystem',
  INTEGRADORA: 'Integradora (indicação)',
  OUTRO:       'Outro',
};

// Esteira do Serviço Prosystem: rótulo, cor e a próxima ação.
export const ETAPA_SERVICO: Record<string, { rot: string; cor: string; proxima?: string; acao?: string }> = {
  ORCAMENTO:     { rot: 'Orçamento', cor: '#64748b', proxima: 'ENVIADO', acao: 'Marquei como enviado' },
  ENVIADO:       { rot: 'Enviado ao cliente', cor: '#2563eb', proxima: 'ACEITO', acao: 'Registrar aceite' },
  ACEITO:        { rot: 'Aceito', cor: '#7c3aed', proxima: 'EM_EXECUCAO', acao: 'Encaminhei para execução' },
  EM_EXECUCAO:   { rot: 'Em execução', cor: '#d97706', proxima: 'CONCLUIDO', acao: 'Concluído' },
  CONCLUIDO:     { rot: 'Concluído', cor: '#0d9488', proxima: 'NO_FINANCEIRO', acao: 'Copiar para o Thiago' },
  NO_FINANCEIRO: { rot: 'No financeiro', cor: '#0891b2', proxima: 'LANCADO', acao: 'Lançado' },
  LANCADO:       { rot: 'Lançado', cor: '#16a34a' },
};

export const CATEGORIA_COLOR: Record<string, BadgeColor> = {
  FISCAL:      'blue',
  TEF:         'purple',
  TRIBUTARIO:  'yellow',
  COMUNICACAO: 'cyan',
  UPGRADE:     'green',
  TROCA_CNPJ:  'indigo',
  OUTRO:       'gray',
};

// Status flow: PENDENTE → CONFIRMADA → PAGA | CANCELADO
export const STATUS_COLOR: Record<string, BadgeColor> = {
  PENDENTE:    'yellow',
  CONFIRMADA:  'blue',
  PAGA:        'green',
  CANCELADO:   'red',
};

export const STATUS_LABEL: Record<string, string> = {
  PENDENTE:    'Pendente',
  CONFIRMADA:  'A Pagar',
  PAGA:        'Paga',
  CANCELADO:   'Cancelado',
};

export const ROLES_GESTOR = ['CEO', 'SUPERVISAO', 'SUPERVISAO_COMERCIAL', 'ADMIN', 'DIRETOR'];

// Cores e labels usados só na aba "Resultado Anual" (gráficos vindos de /vendas-adicionais).
export const PRO = '#417ABC', PRO_DARK = '#2E5A8F';
export const CORES_RESULTADO = ['#417ABC', '#16a34a', '#d97706', '#7c3aed', '#0d9488', '#dc2626', '#64748b'];
export const fmtResultado = (v: any) => `R$ ${Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
export const fmtResultado0 = (v: any) => `R$ ${Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`;
export const CATEGORIA_LABEL_RESULTADO: Record<string, string> = {
  FISCAL:      'Pacote Fiscal',
  TEF:         'TEF',
  TRIBUTARIO:  'Tributário',
  COMUNICACAO: 'Comunicação',
  UPGRADE:     'Upgrade de Plano',
  TROCA_CNPJ:  'Troca de CNPJ',
  OUTRO:       'Outro',
};

// Tempo entre o LANÇAMENTO da venda e a sua CONFIRMAÇÃO (onde o serviço finaliza).
// Retorna { dias, label } ou null quando ainda não confirmada / sem datas.
export function prazoFinalizacao(v: VendaAdicional): { dias: number; label: string } | null {
  const inicioStr = v.data_indicacao || v.created_at;
  const fimStr = v.data_confirmacao || (v.status === 'CONFIRMADA' || v.status === 'PAGA' ? v.data_fechamento : undefined);
  if (!inicioStr || !fimStr) return null;
  const ini = new Date(inicioStr); const fim = new Date(fimStr);
  if (isNaN(ini.getTime()) || isNaN(fim.getTime())) return null;
  // zera horas p/ contar dias de calendário
  const d0 = Date.UTC(ini.getFullYear(), ini.getMonth(), ini.getDate());
  const d1 = Date.UTC(fim.getFullYear(), fim.getMonth(), fim.getDate());
  const dias = Math.max(0, Math.round((d1 - d0) / 86400000));
  const label = dias === 0 ? 'no mesmo dia' : dias === 1 ? 'em 1 dia' : `em ${dias} dias`;
  return { dias, label };
}

export const PLANOS = ['MEI', 'Basic', 'Pro', 'Plus'];

// Vendedores carregados dinamicamente do backend (ver useEffect abaixo)

// Tipo de venda escolhido nos cartões do topo do formulário de nova venda.
export type TipoVenda = null | 'SERVICO' | 'INTEGRADORA' | 'FISCAL' | 'COMUNICACAO' | 'UPGRADE' | 'TROCA_CNPJ';
