'use client';

// Tipos, constantes e campos de formulário compartilhados pela tela de Leads e pelas partes em _partes/.

import React from 'react';
import { Phone, Mail, FileText, MessageSquare, Flame, Thermometer, Snowflake, Zap, Tag, Settings, Users as UsersIcon, Bell, Lock, Star } from 'lucide-react';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface KanbanColuna {
  id: string; chave: string; nome: string; cor: string; ordem: number;
  ativa: boolean; fixa: boolean;
}

export interface Etiqueta { id: string; nome: string; cor: string; descricao?: string; }

export interface LeadEtiqueta { etiqueta: Etiqueta; }

export interface Lead {
  id: string; nome: string; razao_social?: string; nome_fantasia?: string;
  cnpj?: string; segmento?: string; cidade?: string; estado?: string;
  qtd_lojas?: number; qtd_caixas?: number; sistema_atual?: string;
  responsavel_nome?: string; responsavel_cargo?: string;
  responsavel_telefone?: string; responsavel_email?: string; responsavel_horario?: string;
  vendedor_nome?: string; supervisor_nome?: string; responsavel_id?: string;
  temperatura: string; origem: string; etapa_comercial: string;
  status_atendimento?: string; motivo_perda?: string;
  completude_pct?: number;
  valor_estimado?: number; proximo_contato?: string; ultima_obs_at?: string;
  observacoes?: string;
  // UTM
  utm_source?: string; utm_medium?: string; utm_campaign?: string;
  campanha_nome?: string; plataforma?: string;
  etiquetas_lead?: LeadEtiqueta[];
  created_at: string; updated_at: string;
  _count?: { atividades: number; propostas: number; observacoes_lead: number };
}

export interface Observacao {
  id: string; tipo: string; descricao: string;
  proxima_acao?: string; data_proximo_retorno?: string;
  created_by_name?: string; created_at: string;
  coluna_anterior?: string; coluna_nova?: string;
  temperatura_anterior?: string; temperatura_nova?: string;
}

// Métricas do funil
export interface Metricas {
  leads_ativos: number; pipeline_total: number; vendido_mes: number;
  fechados_mes: number; perdidos_mes: number;
  meta_valor: number; meta_falta: number; meta_pct: number;
  meta_trim_valor: number; vendido_trim: number; bonus_valor: number;
  bonus_pct: number; bonus_falta: number; taxa_conversao: number;
  meu_papel: string; eh_vendedor: boolean;
}

// Etapas do funil (config)
export interface EtapaFunil {
  id: string; codigo: string; nome: string; cor: string; ordem: number;
  tipo: 'ANDAMENTO'|'FECHAMENTO'|'PERDIDA'|'SEM_PERFIL'|'REATIVACAO';
  conta_pipeline: boolean; visivel_vendedor: boolean; ativa: boolean; fixo: boolean;
}

// Régua motivacional (do funil)
export function reguaMotivacional(pct: number): { titulo: string; texto: string; cor: string } {
  if (pct >= 100) return { titulo: 'Meta batida!', texto: 'Agora é hora de superar o próprio resultado.', cor: '#16a34a' };
  if (pct >= 81)  return { titulo: 'Quase na meta', texto: 'Você está muito perto de bater a meta do mês.', cor: '#22c55e' };
  if (pct >= 61)  return { titulo: 'Boa evolução', texto: 'Priorize propostas em negociação para chegar na meta.', cor: '#84cc16' };
  if (pct >= 41)  return { titulo: 'Progresso consistente', texto: 'A meta está cada vez mais próxima. Foque nas oportunidades quentes.', cor: '#eab308' };
  if (pct >= 21)  return { titulo: 'Construindo resultado', texto: 'Continue alimentando o funil e mantendo os retornos em dia.', cor: '#f97316' };
  return                   { titulo: 'Início do mês', texto: 'Cada contato é uma nova oportunidade. Movimente o funil.', cor: '#3b82f6' };
}

export const fmtBRL2 = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

// ── Temperature config ────────────────────────────────────────────────────────

export const TEMP_CONFIG = {
  MUITO_QUENTE: { icon: Zap,         color: '#dc2626', bg: 'rgba(220,38,38,0.10)', label: 'Muito Quente' },
  QUENTE:       { icon: Flame,       color: '#ea580c', bg: 'rgba(234,88,12,0.10)', label: 'Quente' },
  MORNO:        { icon: Thermometer, color: '#d97706', bg: 'rgba(217,119,6,0.10)', label: 'Morno' },
  FRIO:         { icon: Snowflake,   color: '#2563eb', bg: 'rgba(37,99,235,0.10)', label: 'Frio' },
};

export const ORIGENS_MANUAL = [
  'Indicação','Prospecção ativa','WhatsApp','Instagram','Facebook',
  'Google','Visita comercial','Cliente antigo','Site','Telefone','Evento','Outro',
];

// Origens de tráfego pago — prioridade máxima de atendimento (a empresa paga por esses leads).
export const ORIGENS_PAGAS = ['Instagram', 'Facebook', 'Google'];
export const ehOrigemPaga = (origem?: string) => !!origem && ORIGENS_PAGAS.includes(origem);

export const SEGMENTOS = [
  'Farmácia','Drogaria','Farmácia de Manipulação','Padaria',
  'Varejo em Geral','Supermercado','Restaurante','Autopeças','Posto de Combustível','Outro',
];

export const ESTADOS_BR = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];

export const OBS_TIPOS = [
  { value: 'LIGACAO',              label: 'Ligação realizada' },
  { value: 'WHATSAPP',             label: 'WhatsApp enviado' },
  { value: 'EMAIL',                label: 'E-mail enviado' },
  { value: 'REUNIAO',              label: 'Reunião realizada' },
  { value: 'TENTATIVA_SEM_RESP',   label: 'Tentativa sem resposta' },
  { value: 'PEDIU_RETORNO',        label: 'Cliente pediu retorno' },
  { value: 'PEDIU_DESCONTO',       label: 'Cliente pediu desconto' },
  { value: 'PEDIU_PROPOSTA',       label: 'Cliente pediu proposta' },
  { value: 'INFO_IMPORTANTE',      label: 'Informação importante' },
  { value: 'OBSERVACAO_INTERNA',   label: 'Observação interna' },
];

export const OBS_ICON: Record<string, React.ElementType> = {
  LIGACAO: Phone, WHATSAPP: MessageSquare, EMAIL: Mail, REUNIAO: UsersIcon,
  TENTATIVA_SEM_RESP: Phone, PEDIU_RETORNO: Bell, PEDIU_DESCONTO: Tag,
  PEDIU_PROPOSTA: FileText, INFO_IMPORTANTE: Star, OBSERVACAO_INTERNA: Lock, SISTEMA: Settings,
};

// ── Status mapping for auto-status ────────────────────────────────────────────
export const OBS_STATUS_MAP: Record<string, string> = {
  LIGACAO: 'CONTATO_TENTADO', WHATSAPP: 'CONTATO_TENTADO', EMAIL: 'CONTATO_TENTADO',
  REUNIAO: 'EM_CONVERSA', TENTATIVA_SEM_RESP: 'CONTATO_TENTADO',
  PEDIU_RETORNO: 'AGUARDANDO_RETORNO', PEDIU_PROPOSTA: 'PROPOSTA_NECESSARIA',
};

export const fmtDateTime = (s?: string | null) => s
  ? new Date(s).toLocaleString('pt-BR', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' })
  : null;

export const fmtBRL = (v?: number | null) =>
  v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// ── Trilha / auditoria ────────────────────────────────────────────────────────
export const ETAPA_TRILHA_LABEL: Record<string, string> = {
  PROSPECCAO: 'Prospecção', QUALIFICACAO: 'Qualificação', APRESENTACAO: 'Apresentação',
  PROPOSTA: 'Proposta', NEGOCIACAO: 'Negociação', FECHAMENTO: 'Fechamento',
};

export type TrilhaItem = { data: string; titulo: string; descricao?: string; ator?: string | null; cor: string };

// Junta LeadHistorico (etapas + alterações de dados + atribuição) e observações
// numa única linha do tempo ordenada (mais recente no topo).
export function buildTrilhaItens(trilha: any): TrilhaItem[] {
  const itens: TrilhaItem[] = [];
  const corAcao: Record<string, string> = {
    MOVEU_ETAPA: 'var(--t-primary)', FECHOU_VENDA: '#16a34a', MARCOU_PERDIDO: '#dc2626',
    ALTEROU_DADOS: '#7c3aed', ATRIBUIU: '#00BFD1',
  };
  for (const h of (trilha?.trilha || [])) {
    let titulo = h.acao || 'Evento';
    let descricao: string | undefined;
    if (h.acao === 'MOVEU_ETAPA') { titulo = 'Mudou de etapa'; descricao = `${ETAPA_TRILHA_LABEL[h.etapa_anterior] || h.etapa_anterior || '—'} → ${ETAPA_TRILHA_LABEL[h.etapa_destino] || h.etapa_destino || '—'}`; }
    else if (h.acao === 'FECHOU_VENDA') { titulo = 'Venda fechada'; descricao = `Etapa: ${ETAPA_TRILHA_LABEL[h.etapa_destino] || h.etapa_destino}`; }
    else if (h.acao === 'MARCOU_PERDIDO') { titulo = 'Marcado como perdido'; }
    else if (h.acao === 'ALTEROU_DADOS') {
      titulo = 'Dados alterados';
      try {
        const d = typeof h.detalhes === 'string' ? JSON.parse(h.detalhes) : h.detalhes;
        descricao = (d?.mudancas || []).map((m: any) => `${m.label}: ${m.de} → ${m.para}`).join(' · ');
      } catch {}
    }
    itens.push({ data: h.created_at, titulo, descricao, ator: h.ator_nome, cor: corAcao[h.acao] || '#6b7280' });
  }
  for (const o of (trilha?.observacoes || [])) {
    if (o.tipo === 'SISTEMA' && (o.coluna_nova || o.temperatura_nova)) continue; // já coberto pela trilha de etapas
    itens.push({ data: o.created_at, titulo: o.tipo || 'Observação', descricao: o.descricao, ator: o.created_by_name, cor: '#0891b2' });
  }
  return itens.sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());
}

// ── Proposta form data ────────────────────────────────────────────────────────

export const MODULOS_PROP = [
  'Frente de Caixa', 'Estoque', 'Financeiro', 'Relatórios', 'Multi-empresa',
  'Controle de Acesso', 'Vendas Online', 'Delivery', 'NFe/NFCe', 'SAT/MFE',
];
export const SERVICOS_PROP = [
  'TEF', 'Pacote Fiscal', 'Dashboard', 'WhatsApp / Mensageria',
  'Imendes / Avant', 'Migração / Conversão de Dados', 'Treinamento', 'Suporte Prioritário',
];
export const TIPOS_LOJA_PROP = ['Nova Implantação', 'Migração', 'Upgrade', 'Filial', 'Reativação'];
export const ORIGENS_PROP = ['Indicação', 'Prospecção', 'WhatsApp', 'Visita', 'Tráfego Pago', 'Cliente Antigo', 'Evento'];
export const SEGMENTOS_PROP = ['Varejo', 'Supermercado', 'Farmácia', 'Drogaria', 'Padaria', 'Restaurante', 'Posto de Combustível', 'Autopeças', 'Outro'];


export const MENSAGENS_PROP: Record<string, { titulo: string; hero: string; valor: string }[]> = {
  farmacia: [
    { titulo: 'Farmácia com mais controle e menos perda', hero: 'Sua farmácia merece mais controle, menos perdas e decisões mais inteligentes.', valor: 'A Prosystem é uma solução ideal para farmácias que precisam controlar vendas, estoque, caixa, compras e indicadores com mais segurança. Com o Plano Plus, o cliente ganha visão gerencial, relatórios estratégicos, suporte ativo e ferramentas que ajudam a reduzir perdas e melhorar a operação todos os dias.' },
    { titulo: 'Gestão inteligente para drogarias', hero: 'Transforme sua drogaria em uma operação mais rápida, segura e inteligente.', valor: 'A Prosystem ajuda drogarias a organizar a rotina do balcão ao financeiro, integrando vendas, estoque, compras e relatórios. O Plano Plus amplia essa gestão com dashboard, indicadores e recursos que facilitam decisões mais rápidas e reduzem retrabalho.' },
    { titulo: 'Mais velocidade no balcão e no caixa', hero: 'Venda mais rápido, atenda melhor e tenha mais controle da sua farmácia.', valor: 'Para farmácias, velocidade no atendimento e segurança nas informações são essenciais. A Prosystem oferece um sistema preparado para melhorar o fluxo de vendas, reduzir falhas operacionais e garantir mais clareza sobre estoque, caixa e resultados.' },
    { titulo: 'Farmácia preparada para crescer', hero: 'Sua farmácia pronta para crescer com controle, suporte e tecnologia.', valor: 'A Prosystem acompanha o crescimento da farmácia com recursos que organizam a operação, facilitam a gestão e dão mais segurança ao empresário. Com suporte ativo das 7h às 22h e treinamento de 5 meses para novos clientes, a implantação acontece com mais tranquilidade.' },
    { titulo: 'Plano Plus para farmácias exigentes', hero: 'O Plano Plus leva sua farmácia para uma gestão mais estratégica.', valor: 'O Plano Plus é indicado para farmácias que querem mais do que operar vendas. Ele oferece recursos para acompanhar indicadores, entender resultados, melhorar processos e ter uma visão mais completa da empresa, com apoio da equipe Prosystem em toda a jornada.' },
  ],
  padaria: [
    { titulo: 'Padaria com mais controle e menos desperdício', hero: 'Sua padaria merece mais controle, menos desperdício e mais resultado.', valor: 'A Prosystem é ideal para padarias que precisam controlar vendas, estoque, produção, compras, caixa e financeiro com mais clareza. O Plano Plus ajuda o cliente a acompanhar indicadores e tomar decisões melhores para reduzir perdas e aumentar a rentabilidade.' },
    { titulo: 'Gestão inteligente para panificadoras', hero: 'Transforme sua padaria em uma operação mais organizada e lucrativa.', valor: 'A rotina de uma padaria exige controle constante de produção, insumos, vendas e fluxo de caixa. Com a Prosystem, o cliente consegue organizar melhor esses processos, reduzir retrabalho e ter uma visão mais segura do negócio.' },
    { titulo: 'Menos perda, mais margem', hero: 'Reduza perdas e acompanhe melhor a margem da sua padaria.', valor: 'Em padarias, pequenos desperdícios podem comprometer o resultado. A Prosystem ajuda o cliente a acompanhar estoque, compras, vendas e relatórios, facilitando a identificação de pontos de perda e oportunidades de melhoria.' },
    { titulo: 'Plano Plus para padarias que querem mais gestão', hero: 'O Plano Plus leva sua padaria para uma gestão mais estratégica.', valor: 'O Plano Plus é indicado para padarias que desejam mais controle, análise e segurança na tomada de decisão. Com recursos gerenciais, suporte próximo e ferramentas de acompanhamento, o cliente passa a ter uma visão mais completa da operação.' },
  ],
};

export const TIPO_OP_MAP: Record<string, string> = {
  NOVA_IMPLANTACAO: 'Nova Implantação', MIGRACAO: 'Migração',
  UPGRADE: 'Upgrade', FILIAL: 'Filial', REATIVACAO: 'Reativação',
};

// ── Small form helpers ────────────────────────────────────────────────────────

export function Inp({ label, value, onChange, type = 'text', placeholder = '', required = false }: any) {
  return (
    <div>
      <label className="block text-[13px] font-medium mb-1.5" style={{ color: 'var(--t-text-secondary)' }}>
        {label}{required && <span className="text-red-400 ml-0.5">*</span>}
      </label>
      <input type={type} value={value ?? ''} onChange={onChange} placeholder={placeholder}
        className="ps-input w-full" />
    </div>
  );
}

export function Sel({ label, value, onChange, options, required = false }: any) {
  return (
    <div>
      <label className="block text-[13px] font-medium mb-1.5" style={{ color: 'var(--t-text-secondary)' }}>
        {label}{required && <span className="text-red-400 ml-0.5">*</span>}
      </label>
      <select value={value ?? ''} onChange={onChange}
        className="ps-input w-full">
        <option value="">Selecione</option>
        {options.map((o: any) => (
          <option key={typeof o === 'string' ? o : o.value} value={typeof o === 'string' ? o : o.value}>
            {typeof o === 'string' ? o : o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Txt({ label, value, onChange, rows = 3 }: any) {
  return (
    <div>
      <label className="block text-[13px] font-medium mb-1.5" style={{ color: 'var(--t-text-secondary)' }}>{label}</label>
      <textarea value={value ?? ''} onChange={onChange} rows={rows}
        className="ps-input w-full" />
    </div>
  );
}

export function FormField({ label, children, col }: { label: string; children: React.ReactNode; col?: number }) {
  return (
    <div style={{ gridColumn: col === 2 ? 'span 2' : undefined }}>
      <label className="block text-[13px] font-medium mb-1.5" style={{ color: 'var(--t-text-secondary)' }}>{label}</label>
      {children}
    </div>
  );
}
// Cor do badge de completude de cadastro — usado no painel de detalhe do lead
// (não no card do kanban, que mostra completude como texto neutro discreto).
export const corCompletude = (pct: number) => pct >= 80 ? '#16a34a' : pct >= 50 ? '#d97706' : '#dc2626';
