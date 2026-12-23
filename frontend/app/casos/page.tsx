'use client';

import GraficosChurn from '@/components/casos/GraficosChurn';
import ExclusaoCeo from '@/components/casos/ExclusaoCeo';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import ExportButton from '@/components/ui/ExportButton';
import { apiClient } from '@/lib/api-client';

// Somente estes papéis podem ver a aba "Visão Executiva" (Radar) — gate interno
// ao componente, independente do gate de rota de /casos (que é visível também
// para SUPERVISAO_TECNICA e TECNICO_SUPORTE, que NÃO devem ver dados executivos).
const SO_CEO_ROLES = ['CEO', 'ADMIN', 'SUPERVISAO_COMERCIAL'];

interface Caso {
  id: string;
  status: string;
  risk_score: number;
  motivo_principal?: string;
  descricao?: string;
  fin_situacao?: string;
  fin_valor_atraso?: number;
  fin_dias_atraso?: number;
  fin_observacao?: string;
  dias_sem_contato?: number | null;
  updated_at?: string;
  created_at: string;
  reneg_ativa?: boolean;
  reneg_como_mantido?: string;
  reneg_resultado?: string;
  reneg_valor_devido?: number;
  reneg_valor_entrada?: number;
  reneg_parcelas?: number;
  reneg_responsavel?: string;
  reneg_responsavel_cpf?: string;
  reneg_data?: string;
  reneg_proximo_vencimento?: string;
  resolvido_em?: string;
  reaberto?: boolean;
  reaberto_em?: string;
  reaberto_motivo_travado?: string;
  resolvido_em_2?: string;
  sistema_removido_em?: string;
  retroativo?: boolean;
  data_abertura_real?: string;
  situacao_pedido?: 'OBSERVACAO' | 'CANCELAMENTO' | null;
  retorno_em?: string | null;
  retorno_tipo?: string | null;
  retorno_obs?: string | null;
  retorno_responsavel_id?: string | null;
  retorno_responsavel_nome?: string | null;
  cliente: {
    id: string;
    nome: string;
    empresa?: string;
    email: string;
    razao_social?: string;
    nome_fantasia?: string;
    mensalidade_base?: number;
    grupo_tecnico?: string;
    situacao?: string;
  };
}

// Casos encerrados: risco não se aplica mais (não faz sentido reclassificar ou
// destacar como crítico algo que já foi resolvido, perdido, ou teve o sistema removido).
const ENCERRADOS = ['RECUPERADO', 'PERDIDO', 'SISTEMA_REMOVIDO', 'AGUARDANDO_EXCLUSAO', 'FINALIZADO'];

const STATUS_COLORS: Record<string, string> = {
  NOVO: 'bg-opacity-0 ',
  DIAGNOSTICADO: 'bg-blue-100 text-blue-700',
  PLANEJADO: 'bg-yellow-100 text-yellow-700',
  EXECUTANDO: 'bg-purple-100 text-purple-700',
  RECUPERADO: 'bg-green-100 text-green-700',
  PERDIDO: 'bg-red-100 text-red-700',
  SISTEMA_REMOVIDO: 'bg-gray-200 text-gray-700',
  AGUARDANDO_EXCLUSAO: 'bg-slate-200 text-slate-700',
  FINALIZADO: 'bg-emerald-100 text-emerald-800',
};

// Classificação de risco do cliente em churn — 4 faixas.
const RISK_COLOR = (score: number) => {
  if (score >= 85) return 'text-red-700';
  if (score >= 70) return 'text-red-600';
  if (score >= 40) return 'text-yellow-600';
  return 'text-green-600';
};

const RISK_LABEL = (score: number) => {
  if (score >= 85) return 'CRÍTICO';
  if (score >= 70) return 'ALTO';
  if (score >= 40) return 'MÉDIO';
  return 'BAIXO';
};

const RISK_BAR = (score: number) => {
  if (score >= 85) return 'bg-red-700';
  if (score >= 70) return 'bg-red-500';
  if (score >= 40) return 'bg-yellow-500';
  return 'bg-green-500';
};

// Dias em aberto: da data de início (retroativo, se informada, senão created_at)
// até a resolução (resolvido_em) ou até hoje, se ainda ativo.
const diasEmAberto = (caso: Caso): number => {
  const inicio = new Date(caso.data_abertura_real || caso.created_at).getTime();
  const fim = caso.resolvido_em ? new Date(caso.resolvido_em).getTime() : Date.now();
  return Math.max(0, Math.round((fim - inicio) / 86400000));
};

// Faixas que o gestor escolhe ao classificar manualmente (valor representativo).
const RISK_NIVEIS = [
  { label: 'BAIXO', valor: 20 },
  { label: 'MÉDIO', valor: 50 },
  { label: 'ALTO', valor: 75 },
  { label: 'CRÍTICO', valor: 95 },
];

// ── Aba "Visão Executiva" (Radar) — adaptado de app/churn-ceo/page.tsx ──────

interface Atualizacao {
  id: string;
  tipo: string;
  texto: string;
  canal?: string;
  resultado?: string;
  feito_por_nome?: string;
  created_at: string;
}

const STATUS_LABEL: Record<string, string> = {
  NOVO: 'Novo',
  DIAGNOSTICADO: 'Diagnosticado',
  PLANEJADO: 'Planejado',
  EXECUTANDO: 'Em andamento',
  RECUPERADO: 'Recuperado',
  PERDIDO: 'Perdido',
  SISTEMA_REMOVIDO: 'Sistema removido',
  AGUARDANDO_EXCLUSAO: 'Aguardando exclusão',
  FINALIZADO: 'Finalizado',
};

const STATUS_COR: Record<string, { bg: string; text: string; dot: string }> = {
  NOVO:             { bg: '#F3F4F6', text: '#374151', dot: '#9CA3AF' },
  DIAGNOSTICADO:    { bg: '#DBEAFE', text: '#1D4ED8', dot: '#3B82F6' },
  PLANEJADO:        { bg: '#FEF9C3', text: '#92400E', dot: '#F59E0B' },
  EXECUTANDO:       { bg: '#EDE9FE', text: '#6D28D9', dot: '#8B5CF6' },
  RECUPERADO:       { bg: '#DCFCE7', text: '#166534', dot: '#22C55E' },
  PERDIDO:          { bg: '#FEE2E2', text: '#991B1B', dot: '#EF4444' },
  SISTEMA_REMOVIDO: { bg: '#F3F4F6', text: '#374151', dot: '#9CA3AF' },
  AGUARDANDO_EXCLUSAO: { bg: '#E2E8F0', text: '#334155', dot: '#64748B' },
  FINALIZADO:       { bg: '#D1FAE5', text: '#065F46', dot: '#10B981' },
};

const RADAR_RISK_COR = (s: number) => s >= 85 ? '#B91C1C' : s >= 70 ? '#DC2626' : s >= 40 ? '#D97706' : '#16A34A';
const RADAR_RISK_LABEL = (s: number) => s >= 85 ? 'CRÍTICO' : s >= 70 ? 'ALTO' : s >= 40 ? 'MÉDIO' : 'BAIXO';

const URGENCIA_COR = (dias: number) =>
  dias >= 30 ? { bg: '#FEE2E2', text: '#991B1B', borda: '#FECACA' } :
  dias >= 14 ? { bg: '#FEF9C3', text: '#92400E', borda: '#FDE68A' } :
               { bg: '#F0FDF4', text: '#166534', borda: '#BBF7D0' };

const RADAR_ICON: Record<string, string> = {
  OBSERVACAO: '📝', CONTATO: '📞', TENTATIVA: '📲', FINANCEIRO: '💵', STATUS: '🔄', SISTEMA: '⚙️',
};

function RadarCard({ caso, atualizacoes, onClick }: { caso: Caso; atualizacoes: Atualizacao[]; onClick: () => void }) {
  const encerrado = ENCERRADOS.includes(caso.status);
  const dias = diasEmAberto(caso);
  const urg = encerrado ? { bg: '#F3F4F6', text: '#374151', borda: '#E5E7EB' } : URGENCIA_COR(dias);
  const cor = STATUS_COR[caso.status] || STATUS_COR.NOVO;
  const atts = atualizacoes || [];
  const ultimaAtt = atts[0];
  const responsavel = caso.cliente?.grupo_tecnico || '—';

  // Contagem por tipo de ação
  const contatos = atts.filter(a => ['CONTATO', 'TENTATIVA'].includes(a.tipo)).length;
  const observacoes = atts.filter(a => a.tipo === 'OBSERVACAO').length;
  const financeiro = atts.filter(a => a.tipo === 'FINANCEIRO').length;

  const nomeCliente = caso.cliente?.razao_social || caso.cliente?.nome_fantasia || caso.cliente?.nome || '—';

  return (
    <button
      onClick={onClick}
      className="w-full text-left rounded-2xl p-4 transition-all hover:shadow-md"
      style={{ background: '#fff', border: `1.5px solid ${urg.borda}`, boxShadow: '0 1px 4px rgba(13,34,56,.06)' }}
    >
      {/* Topo: nome + status */}
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center font-bold text-white text-xs"
            style={{ background: cor.dot }}>
            {nomeCliente.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="font-bold text-sm text-sm font-semibold truncate max-w-[180px]">{nomeCliente}</p>
            <span style={{ background: cor.bg, color: cor.text, borderRadius: 5, padding: '1px 6px', fontSize: 10, fontWeight: 700 }}>
              {STATUS_LABEL[caso.status] || caso.status}
            </span>
            {!encerrado && caso.situacao_pedido && <span style={{ marginLeft: 4 }}><SeloSituacao s={caso.situacao_pedido} /></span>}
          </div>
        </div>
        {/* Risco score */}
        {!encerrado && (
          <span className="text-xs font-black flex-shrink-0" style={{ color: RADAR_RISK_COR(caso.risk_score) }}>
            {caso.risk_score}% {RADAR_RISK_LABEL(caso.risk_score)}
          </span>
        )}
      </div>

      {/* 3 métricas do radar */}
      <div className="grid grid-cols-3 gap-2 mb-3">
        {/* Tempo */}
        <div className="rounded-xl p-2 text-center" style={{ background: urg.bg, border: `1px solid ${urg.borda}` }}>
          <p className="text-[18px] font-black leading-tight" style={{ color: urg.text }}>{dias}</p>
          <p className="text-[9px] font-bold uppercase tracking-wide" style={{ color: urg.text, opacity: 0.75 }}>
            {encerrado ? 'dias (total)' : 'dias aberto'}
          </p>
        </div>
        {/* Ações */}
        <div className="rounded-xl p-2 text-center" style={{ background: '#F0F4FF', border: '1px solid #C7D7F5' }}>
          <p className="text-[18px] font-black text-blue-700 leading-tight">{atts.length}</p>
          <p className="text-[9px] font-bold uppercase tracking-wide text-blue-500">ações feitas</p>
        </div>
        {/* Em quem está */}
        <div className="rounded-xl p-2 text-center" style={{ background: '#F5F3FF', border: '1px solid #DDD6FE' }}>
          <p className="text-[11px] font-bold text-purple-800 leading-tight truncate" title={responsavel}>
            {responsavel.length > 10 ? responsavel.slice(0, 10) + '…' : responsavel}
          </p>
          <p className="text-[9px] font-bold uppercase tracking-wide text-purple-500">responsável</p>
        </div>
      </div>

      {/* Breakdown de ações */}
      {atts.length > 0 && (
        <div className="flex gap-2 mb-2 flex-wrap">
          {contatos > 0 && <span className="text-[10px] font-semibold rounded-full px-2 py-0.5">📞 {contatos} contato{contatos > 1 ? 's' : ''}</span>}
          {observacoes > 0 && <span className="text-[10px] font-semibold rounded-full px-2 py-0.5">📝 {observacoes} obs.</span>}
          {financeiro > 0 && <span className="text-[10px] font-semibold rounded-full px-2 py-0.5">💵 {financeiro} fin.</span>}
        </div>
      )}

      {/* Última ação */}
      <div className="border-t pt-2" style={{ borderColor: '#F0F4F8' }}>
        {ultimaAtt ? (
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider mb-0.5">Última ação</p>
            <p className="text-[11px] leading-snug line-clamp-2">
              {RADAR_ICON[ultimaAtt.tipo] || '•'} {ultimaAtt.texto}
            </p>
            <p className="text-[10px] mt-0.5">
              {ultimaAtt.feito_por_nome ? `${ultimaAtt.feito_por_nome} · ` : ''}
              {new Date(ultimaAtt.created_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
            </p>
          </div>
        ) : (
          <p className="text-[11px] italic">Nenhuma ação registrada ainda.</p>
        )}
      </div>
    </button>
  );
}

// ── Kanban de casos: uma coluna por fase; arrastar o card muda o status ──────────
const COLUNAS_CASO: { k: string; rot: string; dica: string; cor: string }[] = [
  { k: 'NOVO', rot: 'Novo', dica: 'Caso aberto, ainda sem diagnóstico', cor: '#64748b' },
  { k: 'DIAGNOSTICADO', rot: 'Diagnosticado', dica: 'Sabemos o motivo do risco', cor: '#2563eb' },
  { k: 'PLANEJADO', rot: 'Plano definido', dica: 'Ação de retenção combinada', cor: '#7c3aed' },
  { k: 'EXECUTANDO', rot: 'Em execução', dica: 'Plano sendo aplicado com o cliente', cor: '#d97706' },
  { k: 'RECUPERADO', rot: 'Recuperado', dica: 'Cliente ficou', cor: '#16a34a' },
  { k: 'PERDIDO', rot: 'Perdido', dica: 'Cliente saiu (inclui sistema removido)', cor: '#dc2626' },
  { k: 'AGUARDANDO_EXCLUSAO', rot: 'Aguardando exclusão do cadastro', dica: 'Enviado ao CEO para excluir o cadastro', cor: '#475569' },
];
// Etiqueta do caso (pedido da Jessica, 26/10/2026): em observação = bolinha azul piscando;
// pediu cancelamento = bolinha vermelha. Mesmas regras de backend/src/lib/churn-retorno.ts.
const SITUACAO_PEDIDO: Record<'OBSERVACAO' | 'CANCELAMENTO', { rot: string; cor: string; fundo: string; pisca: boolean }> = {
  OBSERVACAO: { rot: 'Em observação', cor: '#2563eb', fundo: '#dbeafe', pisca: true },
  CANCELAMENTO: { rot: 'Pediu cancelamento', cor: '#dc2626', fundo: '#fee2e2', pisca: false },
};
const ROTULO_RETORNO: Record<string, string> = { CONTATO: 'Contato', ATIVIDADE: 'Atividade', ACAO: 'Ação' };
const diaBR = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const estadoRetorno = (c: Caso, agora = new Date()): 'VENCIDO' | 'HOJE' | 'FUTURO' | null => {
  if (!c.retorno_em) return null;
  const em = new Date(c.retorno_em);
  if (em.getTime() <= agora.getTime()) return 'VENCIDO';
  return diaBR(em) === diaBR(agora) ? 'HOJE' : 'FUTURO';
};
const quandoRetorno = (iso: string) => {
  const d = new Date(iso);
  return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
};
const ESTILO_PISCA = `@keyframes casoPisca { 0%,100% { opacity: 1; box-shadow: 0 0 0 0 rgba(37,99,235,.55); } 50% { opacity: .35; box-shadow: 0 0 0 5px rgba(37,99,235,0); } }
.caso-pisca { animation: casoPisca 1.4s ease-in-out infinite; }
@keyframes casoAlerta { 0%,100% { opacity: 1; } 50% { opacity: .5; } }
.caso-alerta { animation: casoAlerta 1.6s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .caso-pisca, .caso-alerta { animation: none; } }`;

function SeloSituacao({ s, grande }: { s?: Caso['situacao_pedido']; grande?: boolean }) {
  if (!s || !SITUACAO_PEDIDO[s]) return null;
  const v = SITUACAO_PEDIDO[s];
  return (
    <span title={v.rot} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: grande ? 12 : 10.5, fontWeight: 800, padding: grande ? '3px 10px' : '1px 8px', borderRadius: 999, background: v.fundo, color: v.cor, whiteSpace: 'nowrap' }}>
      <span className={v.pisca ? 'caso-pisca' : undefined} style={{ width: 8, height: 8, borderRadius: 999, background: v.cor, flexShrink: 0 }} />
      {v.rot}
    </span>
  );
}

function ChipRetorno({ c }: { c: Caso }) {
  const est = estadoRetorno(c);
  if (!est || !c.retorno_em) return null;
  const cores = est === 'VENCIDO' ? { bg: '#fee2e2', c: '#b91c1c' } : est === 'HOJE' ? { bg: '#fef3c7', c: '#a16207' } : { bg: '#e0f2fe', c: '#0369a1' };
  const quem = c.retorno_responsavel_nome ? ` · ${c.retorno_responsavel_nome.split(' ')[0]}` : '';
  return (
    <span title={`${ROTULO_RETORNO[c.retorno_tipo || ''] || 'Retorno'}${c.retorno_obs ? `: ${c.retorno_obs}` : ''}`}
      className={est === 'VENCIDO' ? 'caso-alerta' : undefined}
      style={chip(cores.bg, cores.c)}>
      {est === 'VENCIDO' ? '⏰' : '📅'} {est === 'VENCIDO' ? 'Retorno vencido' : est === 'HOJE' ? 'Retorno hoje' : 'Retorno'} {quandoRetorno(c.retorno_em)}{quem}
    </span>
  );
}

const RISCO_PILL = (s: number) => s >= 85 ? { t: 'Crítico', bg: '#fee2e2', c: '#b91c1c' } : s >= 70 ? { t: 'Alto', bg: '#ffedd5', c: '#c2410c' } : s >= 40 ? { t: 'Médio', bg: '#fef3c7', c: '#a16207' } : { t: 'Baixo', bg: '#dcfce7', c: '#15803d' };
const chip = (bg: string, c: string): React.CSSProperties => ({ fontSize: 10.5, fontWeight: 700, padding: '1px 7px', borderRadius: 999, background: bg, color: c });

function KanbanCasos({ casos, carregando, arrastando, sobre, setArrastando, setSobre, onMover, onAbrir, onRenegociar, onNovo }: {
  casos: Caso[]; carregando: boolean; arrastando: string | null; sobre: string | null;
  setArrastando: (v: string | null) => void; setSobre: (v: string | null) => void;
  onMover: (c: Caso, status: string) => void; onAbrir: (c: Caso) => void; onRenegociar: (c: Caso) => void; onNovo: () => void;
}) {
  if (carregando && !casos.length) return <div className="p-8 text-center">Carregando…</div>;
  const colunaDe = (c: Caso) => (c.status === 'SISTEMA_REMOVIDO' ? 'PERDIDO' : c.status);
  const quando = (c: Caso) => new Date((c as any).updated_at || c.created_at).getTime();
  // Organização: pediu cancelamento no topo, depois em observação, depois retorno vencido; o resto pelo risco.
  const pesoSituacao = (c: Caso) => (c.situacao_pedido === 'CANCELAMENTO' ? 4 : c.situacao_pedido === 'OBSERVACAO' ? 2 : 0) + (estadoRetorno(c) === 'VENCIDO' ? 1 : 0);
  return (
    <div style={{ display: 'grid', gridAutoFlow: 'column', gridAutoColumns: 'minmax(250px, 1fr)', gap: 10, overflowX: 'auto', paddingBottom: 8 }}>
      {COLUNAS_CASO.map(col => {
        const encerrada = ENCERRADOS.includes(col.k);
        const lista = casos.filter(c => colunaDe(c) === col.k)
          .sort((a, b) => encerrada ? quando(b) - quando(a) : (pesoSituacao(b) - pesoSituacao(a)) || (b.risk_score - a.risk_score) || (diasEmAberto(b) - diasEmAberto(a)));
        const visiveis = encerrada ? lista.slice(0, 25) : lista;
        const criticos = encerrada ? 0 : lista.filter(c => c.risk_score >= 70).length;
        return (
          <div key={col.k}
            onDragOver={e => { e.preventDefault(); setSobre(col.k); }}
            onDragLeave={() => setSobre(null)}
            onDrop={e => { e.preventDefault(); setSobre(null); const c = casos.find(x => x.id === arrastando); setArrastando(null); if (c) onMover(c, col.k); }}
            style={{ background: sobre === col.k ? `${col.cor}14` : 'var(--t-content-bg)', border: `1px solid ${sobre === col.k ? col.cor : 'var(--t-card-border)'}`, borderRadius: 12, padding: 10, minHeight: 420, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 8, height: 8, borderRadius: 999, background: col.cor }} />
              <b style={{ fontSize: 13, color: 'var(--t-text-primary)' }}>{col.rot}</b>
              <span style={{ marginLeft: 'auto', fontSize: 12, fontWeight: 800, color: col.cor }}>{lista.length}</span>
            </div>
            <span style={{ fontSize: 11, color: 'var(--t-text-muted)', marginTop: -4 }}>{col.dica}{criticos ? ` · ${criticos} em risco alto` : ''}</span>
            {visiveis.map(c => {
              const nome = c.cliente?.nome_fantasia || c.cliente?.razao_social || c.cliente?.nome || 'Cliente';
              const risco = RISCO_PILL(c.risk_score || 0);
              const dias = diasEmAberto(c);
              const atraso = c.fin_situacao === 'EM_ATRASO' || c.fin_situacao === 'INADIMPLENTE';
              const codigo = (c.cliente as any)?.codigo;
              return (
                <div key={c.id} draggable onDragStart={() => setArrastando(c.id)} onDragEnd={() => setArrastando(null)} onClick={() => onAbrir(c)}
                  style={{ background: 'var(--t-card-bg)', border: '1px solid var(--t-card-border)', borderLeft: `3px solid ${encerrada ? col.cor : c.situacao_pedido === 'CANCELAMENTO' ? '#dc2626' : c.situacao_pedido === 'OBSERVACAO' ? '#2563eb' : risco.c}`, borderRadius: 10, padding: 10, cursor: 'grab', opacity: arrastando === c.id ? 0.5 : 1, display: 'grid', gap: 5 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, alignItems: 'flex-start' }}>
                    <b style={{ fontSize: 13, color: 'var(--t-text-primary)', lineHeight: 1.25 }}>{codigo ? `${codigo} · ` : ''}{nome}</b>
                    {!encerrada && <span style={{ fontSize: 10.5, fontWeight: 700, padding: '1px 7px', borderRadius: 999, background: risco.bg, color: risco.c, whiteSpace: 'nowrap' }}>{risco.t}</span>}
                  </div>
                  {!encerrada && c.situacao_pedido && <div><SeloSituacao s={c.situacao_pedido} /></div>}
                  {c.motivo_principal && <span style={{ fontSize: 12, color: 'var(--t-text-secondary)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{c.motivo_principal}</span>}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    {!encerrada && <ChipRetorno c={c} />}
                    {atraso && <span style={chip('#fee2e2', '#b91c1c')}>💸 em atraso{c.fin_valor_atraso ? ` ${Number(c.fin_valor_atraso).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}` : ''}</span>}
                    {typeof c.dias_sem_contato === 'number' && c.dias_sem_contato >= 3 && <span style={chip(c.dias_sem_contato >= 7 ? '#fee2e2' : '#fef3c7', c.dias_sem_contato >= 7 ? '#b91c1c' : '#a16207')}>⏰ {c.dias_sem_contato}d sem contato</span>}
                    {c.reneg_ativa && <span style={chip('#dcfce7', '#15803d')}>🤝 acordo</span>}
                    {c.reaberto && <span style={chip('#ffedd5', '#c2410c')}>🔄 reaberto</span>}
                    {c.sistema_removido_em && <span style={chip('#e5e7eb', '#374151')}>🗑 sistema removido</span>}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--t-text-muted)' }}>
                    <span>{c.cliente?.grupo_tecnico || 'sem técnico'}</span>
                    <span style={{ fontWeight: 700, color: !encerrada && dias >= 30 ? '#dc2626' : 'var(--t-text-muted)' }}>{encerrada ? new Date(quando(c)).toLocaleDateString('pt-BR') : `${dias}d em aberto`}</span>
                  </div>
                  {!encerrada && atraso && (
                    <button onClick={e => { e.stopPropagation(); onRenegociar(c); }}
                      style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 8, border: '1px solid var(--t-card-border)', background: 'var(--t-card-bg)', color: 'var(--t-link)', cursor: 'pointer', justifySelf: 'start' }}>
                      💰 {c.reneg_ativa ? 'Ver acordo' : 'Renegociar'}
                    </button>
                  )}
                </div>
              );
            })}
            {encerrada && lista.length > visiveis.length && <span style={{ fontSize: 11, color: 'var(--t-text-muted)', textAlign: 'center' }}>+{lista.length - visiveis.length} mais antigos (use o filtro de mês ou a tabela)</span>}
            {!lista.length && (col.k === 'NOVO'
              ? <button onClick={onNovo} style={{ fontSize: 12, color: 'var(--t-link)', background: 'none', border: '1px dashed var(--t-card-border)', borderRadius: 10, padding: 12, cursor: 'pointer' }}>+ Abrir um caso</button>
              : <span style={{ fontSize: 12, color: 'var(--t-text-muted)', textAlign: 'center', marginTop: 20 }}>Arraste um card para cá</span>)}
          </div>
        );
      })}
    </div>
  );
}

export default function CasosPage() {
  const { isAuthenticated, loading, user } = useAuth();
  const router = useRouter();
  const [casos, setCasos] = useState<Caso[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [busca, setBusca] = useState('');
  const [mesFiltro, setMesFiltro] = useState(''); // 'YYYY-MM' = filtra do 1º ao último dia do mês
  const [dataLoading, setDataLoading] = useState(true);
  // Dossiê do caso (ficha completa: financeiro + linha do tempo)
  const [dossie, setDossie] = useState<Caso | null>(null);
  const [atualizacoes, setAtualizacoes] = useState<any[]>([]);
  const [finForm, setFinForm] = useState<any>({});
  const [novaAtt, setNovaAtt] = useState<any>({ tipo: 'OBSERVACAO', texto: '', canal: '', resultado: '' });
  const [salvandoDossie, setSalvandoDossie] = useState(false);
  const [reabrirModal, setReabrirModal] = useState<Caso | null>(null);
  const [reabrirRelato, setReabrirRelato] = useState('');
  const [reabrindo, setReabrindo] = useState(false);
  // Modo de visualização da lista: kanban (padrão, uma coluna por fase) ou tabela.
  const [modo, setModo] = useState<'kanban' | 'tabela'>('kanban');
  useEffect(() => { try { const m = localStorage.getItem('casos-modo'); if (m === 'tabela' || m === 'kanban') setModo(m); } catch { /* sem storage */ } }, []);
  const trocarModo = (m: 'kanban' | 'tabela') => { setModo(m); setPage(0); try { localStorage.setItem('casos-modo', m); } catch { /* sem storage */ } };
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [sobreColuna, setSobreColuna] = useState<string | null>(null);
  const limit = modo === 'kanban' ? 500 : 20;

  // Gate de role interno: mesmo dentro de /casos (visível a papéis técnicos),
  // só CEO/ADMIN/SUPERVISAO_COMERCIAL podem ver a aba "Visão Executiva".
  const podeVerVisaoExecutiva = SO_CEO_ROLES.includes((user?.role || '').toUpperCase());
  // Aba Exclusões (CEO): gestão, admin ou quem tem "administrar" no módulo Cancelamentos / Churn (ex.: Ana Clara).
  // Quem não é da gestão seleciona e envia; as confirmações de suporte e cobrança ficam com a gestão.
  const podeConfirmarExclusao = podeVerVisaoExecutiva || !!user?.admin;
  const podeExclusao = podeConfirmarExclusao || !!(user as any)?.modulos_permissao?.['Cancelamentos / Churn']?.administrar;
  const [abaAtiva, setAbaAtiva] = useState<'lista' | 'executiva' | 'graficos' | 'exclusao'>('lista');
  // Link do aviso ao CEO abre direto na aba Exclusões (/casos?aba=exclusao).
  useEffect(() => { try { if (new URLSearchParams(window.location.search).get('aba') === 'exclusao') setAbaAtiva('exclusao'); } catch { /* sem window */ } }, []);

  // Dados da aba executiva (Radar): busca própria (getCasos(0,200) sem filtro),
  // guardada em state SEPARADO de `casos` (que alimenta a Lista paginada) para
  // não contaminar a contagem/paginação exibida na aba Lista.
  const [casosRadar, setCasosRadar] = useState<Caso[]>([]);
  // Dados da aba executiva (Radar): atualizações de cada caso ativo, carregadas
  // sob demanda — só dispara se a aba estiver ativa E o usuário tiver o role certo.
  const [atualizacoesPorCaso, setAtualizacoesPorCaso] = useState<Record<string, Atualizacao[]>>({});
  const [carregandoRadar, setCarregandoRadar] = useState(false);
  const radarCarregadoRef = useRef(false);

  useEffect(() => {
    if (!isAuthenticated && !loading) router.push('/');
  }, [isAuthenticated, loading]);

  const fetchCasos = async () => {
    setDataLoading(true);
    try {
      // Mês selecionado → intervalo do 1º ao último dia.
      let di: string | undefined, df: string | undefined;
      if (mesFiltro && /^\d{4}-\d{2}$/.test(mesFiltro)) {
        const [y, mo] = mesFiltro.split('-').map(Number);
        di = new Date(y, mo - 1, 1).toISOString();
        df = new Date(y, mo, 0, 23, 59, 59).toISOString();
      } else if (mesFiltro && /^\d{4}$/.test(mesFiltro)) {
        // Ano inteiro: 1º de janeiro a 31 de dezembro.
        const y = Number(mesFiltro);
        di = new Date(y, 0, 1).toISOString();
        df = new Date(y, 11, 31, 23, 59, 59).toISOString();
      }
      const res = await apiClient.getCasos(modo === 'kanban' ? 0 : page, limit, modo === 'kanban' ? undefined : (statusFilter || undefined), undefined, undefined, busca || undefined, di, df);
      const data = res.data.data;
      setCasos(data.casos || []);
      setTotal(data.total || 0);
    } catch (e) {
      console.error(e);
    } finally {
      setDataLoading(false);
    }
  };

  // Abre o dossiê completo do caso (financeiro + linha do tempo).
  const abrirDossie = async (c: Caso) => {
    setDossie(c);
    setFinForm({ fin_situacao: c.fin_situacao || '', fin_valor_atraso: c.fin_valor_atraso ?? '', fin_dias_atraso: c.fin_dias_atraso ?? '', fin_observacao: c.fin_observacao || '', descricao: c.descricao || '', motivo_principal: c.motivo_principal || '' });
    setNovaAtt({ tipo: 'OBSERVACAO', texto: '', canal: '', resultado: '' });
    setAtualizacoes([]);
    try { const r = await apiClient.getAtualizacoesCaso(c.id); setAtualizacoes(r.data.data || []); } catch { /**/ }
    setRetornoForm(formRetornoDe(c));
  };

  // ── Etiqueta (observação / pediu cancelamento) e retorno marcado (26/10/2026) ──
  const [filtroSituacao, setFiltroSituacao] = useState<'' | 'CANCELAMENTO' | 'OBSERVACAO' | 'RETORNO' | 'VENCIDO'>('');
  const [equipe, setEquipe] = useState<{ id: string; nome: string }[]>([]);
  useEffect(() => { if (isAuthenticated) apiClient.getResponsaveis().then(r => setEquipe(r.data?.data || [])).catch(() => {}); }, [isAuthenticated]);
  const formRetornoDe = (c: Caso) => {
    const amanha9 = new Date(); amanha9.setDate(amanha9.getDate() + 1); amanha9.setHours(9, 0, 0, 0);
    const base = c.retorno_em ? new Date(c.retorno_em) : amanha9;
    const local = new Date(base.getTime() - base.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    return { em: local, tipo: c.retorno_tipo || 'CONTATO', obs: c.retorno_obs || '', responsavel_id: c.retorno_responsavel_id || user?.id || '', feito: '' };
  };
  const [retornoForm, setRetornoForm] = useState<any>({ em: '', tipo: 'CONTATO', obs: '', responsavel_id: '', feito: '' });
  const [salvandoRetorno, setSalvandoRetorno] = useState(false);
  const [erroRetorno, setErroRetorno] = useState('');
  const aplicarNoCaso = (novo: any) => {
    setCasos(cs => cs.map(x => x.id === novo.id ? { ...x, ...novo, cliente: x.cliente } : x));
    setDossie(d => d && d.id === novo.id ? { ...d, ...novo, cliente: d.cliente } : d);
    if (dossie?.id === novo.id) apiClient.getAtualizacoesCaso(novo.id).then(r => setAtualizacoes(r.data.data || [])).catch(() => {});
  };
  const mudarSituacao = async (c: Caso, situacao: 'OBSERVACAO' | 'CANCELAMENTO' | null) => {
    try { const r = await apiClient.situacaoCaso(c.id, situacao); aplicarNoCaso(r.data.data); }
    catch (e: any) { alert(e?.response?.data?.message || 'Não foi possível salvar a etiqueta.'); }
  };
  const acaoRetorno = async (acao: 'marcar' | 'concluir' | 'desmarcar') => {
    if (!dossie) return;
    setErroRetorno('');
    if (acao === 'marcar' && !retornoForm.em) { setErroRetorno('Escolha a data e a hora do retorno.'); return; }
    setSalvandoRetorno(true);
    try {
      const r = acao === 'marcar'
        ? await apiClient.marcarRetornoCaso(dossie.id, { em: new Date(retornoForm.em).toISOString(), tipo: retornoForm.tipo, obs: retornoForm.obs, responsavel_id: retornoForm.responsavel_id || null })
        : acao === 'concluir' ? await apiClient.concluirRetornoCaso(dossie.id, retornoForm.feito) : await apiClient.desmarcarRetornoCaso(dossie.id);
      aplicarNoCaso(r.data.data);
      setRetornoForm(formRetornoDe(r.data.data));
    } catch (e: any) { setErroRetorno(e?.response?.data?.message || 'Não foi possível salvar o retorno.'); }
    finally { setSalvandoRetorno(false); }
  };
  // Link do aviso (/casos?caso=<id>) abre a ficha do caso.
  const casoDoLinkRef = useRef<string | null>(null);
  useEffect(() => { try { casoDoLinkRef.current = new URLSearchParams(window.location.search).get('caso'); } catch { /* sem window */ } }, []);
  useEffect(() => {
    const id = casoDoLinkRef.current; if (!id || dataLoading) return;
    casoDoLinkRef.current = null;
    const achado = casos.find(c => c.id === id);
    if (achado) { setAbaAtiva('lista'); abrirDossie(achado); }
    else apiClient.getCaso(id).then(r => { if (r?.data?.data) { setAbaAtiva('lista'); abrirDossie(r.data.data); } }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [casos, dataLoading]);
  const abertos = casos.filter(c => !ENCERRADOS.includes(c.status));
  const contagem = {
    CANCELAMENTO: abertos.filter(c => c.situacao_pedido === 'CANCELAMENTO').length,
    OBSERVACAO: abertos.filter(c => c.situacao_pedido === 'OBSERVACAO').length,
    RETORNO: abertos.filter(c => c.retorno_em).length,
    VENCIDO: abertos.filter(c => estadoRetorno(c) === 'VENCIDO').length,
  };
  const casosVisiveis = !filtroSituacao ? casos : casos.filter(c => !ENCERRADOS.includes(c.status) && (
    filtroSituacao === 'RETORNO' ? !!c.retorno_em : filtroSituacao === 'VENCIDO' ? estadoRetorno(c) === 'VENCIDO' : c.situacao_pedido === filtroSituacao));
  const retornosPendentes = abertos.filter(c => ['VENCIDO', 'HOJE'].includes(estadoRetorno(c) || '')).sort((a, b) => new Date(a.retorno_em!).getTime() - new Date(b.retorno_em!).getTime());

  const salvarDossie = async () => {
    if (!dossie) return;
    setSalvandoDossie(true);
    try {
      const payload: any = { descricao: finForm.descricao || undefined, motivo_principal: finForm.motivo_principal || undefined, fin_observacao: finForm.fin_observacao || undefined };
      if (finForm.fin_situacao) payload.fin_situacao = finForm.fin_situacao;
      if (finForm.fin_valor_atraso !== '') payload.fin_valor_atraso = Number(finForm.fin_valor_atraso);
      if (finForm.fin_dias_atraso !== '') payload.fin_dias_atraso = Number(finForm.fin_dias_atraso);
      await apiClient.updateCaso(dossie.id, payload);
      await fetchCasos();
      console.warn('Caso atualizado.');
    } catch (e: any) { console.error('Erro ao salvar.', e); }
    finally { setSalvandoDossie(false); }
  };

  // Monta o texto pronto para encaminhar ao SUPERVISOR TÉCNICO os problemas técnicos.
  const textoSupervisorTecnico = (c: Caso | null, atts: any[]): string => {
    if (!c) return '';
    const cli: any = c.cliente || {};
    const nome = cli.razao_social || cli.nome_fantasia || cli.nome || 'Cliente';
    const codigo = cli.codigo || cli.suporte || '—';
    const fila = cli.grupo_tecnico || '—';
    // Observação = descrição do caso + as atualizações registradas (linha do tempo).
    const obsCaso = (c.descricao || '').trim();
    const obsAtts = (atts || []).map((a: any) => `• ${a.texto}`).filter(Boolean).join('\n');
    const obs = [obsCaso, obsAtts].filter(Boolean).join('\n');
    return [
      `🔧 *Caso técnico para análise — ${nome}*`,
      `Cliente: ${nome} (cód. ${codigo})`,
      `Fila/Técnico responsável: ${fila}`,
      c.motivo_principal ? `Motivo: ${c.motivo_principal}` : '',
      ``,
      `*Problema relatado:*`,
      obs || '(sem observação registrada)',
      ``,
      `Favor avaliar e dar retorno sobre a resolução. Obrigada!`,
    ].filter(l => l !== undefined).join('\n');
  };
  const copiarParaTecnico = async () => {
    const txt = textoSupervisorTecnico(dossie, atualizacoes);
    try { await navigator.clipboard.writeText(txt); console.warn('Texto copiado! Cole no WhatsApp/e-mail do supervisor técnico.'); }
    catch { /* fallback: mostra para copiar manual */ window.prompt('Copie o texto para o supervisor técnico:', txt); }
  };

  const addAtualizacao = async () => {
    if (!dossie || !novaAtt.texto.trim()) { console.warn('Escreva a atualização.'); return; }
    try {
      await apiClient.addAtualizacaoCaso(dossie.id, novaAtt);
      const r = await apiClient.getAtualizacoesCaso(dossie.id);
      setAtualizacoes(r.data.data || []);
      setNovaAtt({ tipo: 'OBSERVACAO', texto: '', canal: '', resultado: '' });
    } catch (e: any) { console.error('Erro ao adicionar.', e); }
  };

  useEffect(() => {
    if (isAuthenticated) fetchCasos();
  }, [isAuthenticated, page, statusFilter, mesFiltro, modo]);

  // Busca por cliente (debounce 350ms).
  useEffect(() => {
    if (!isAuthenticated) return;
    const t = setTimeout(() => { setPage(0); fetchCasos(); }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busca]);

  // Carrega as atualizações de cada caso ativo para os cards do Radar (aba
  // "Visão Executiva"). Busca dedicada porque a listagem paginada de /casos
  // não cobre necessariamente todos os casos ativos (paginação/filtros distintos
  // do que o Radar precisa mostrar), e porque nunca deve disparar para quem
  // não tem o role executivo.
  const carregarRadar = useCallback(async () => {
    if (!podeVerVisaoExecutiva) return;
    setCarregandoRadar(true);
    try {
      const res = await apiClient.getCasos(0, 200);
      const todosCasos: Caso[] = res.data?.data?.casos || [];
      const ativos = todosCasos.filter(c => !ENCERRADOS.includes(c.status));
      const resultados = await Promise.all(ativos.map(async (c) => {
        try {
          const r = await apiClient.getAtualizacoesCaso(c.id);
          return [c.id, r.data?.data || []] as const;
        } catch {
          return [c.id, []] as const;
        }
      }));
      setAtualizacoesPorCaso(Object.fromEntries(resultados));
      // Popula o state dedicado do Radar — nunca mescla em `casos`, que é o
      // state paginado usado pela aba Lista (evita alterar a contagem/paginação
      // exibida lá com casos que o backend não retornou para aquela página/filtro).
      setCasosRadar(todosCasos);
    } catch { /* silencioso */ }
    finally { setCarregandoRadar(false); }
  }, [podeVerVisaoExecutiva]);

  useEffect(() => {
    if (abaAtiva === 'executiva' && podeVerVisaoExecutiva && !radarCarregadoRef.current) {
      radarCarregadoRef.current = true;
      carregarRadar();
    }
    if (abaAtiva !== 'executiva') radarCarregadoRef.current = false;
  }, [abaAtiva, podeVerVisaoExecutiva, carregarRadar]);

  const handleUpdateStatus = async (id: string, status: string) => {
    try {
      await apiClient.updateCaso(id, { status });
      await fetchCasos();
      return true;
    } catch (e: any) {
      console.error(e);
      alert(e?.response?.data?.message || 'Não foi possível mudar o status. Tente novamente.');
      return false;
    }
  };

  const handleReabrir = async () => {
    if (!reabrirModal || !reabrirRelato.trim()) return;
    setReabrindo(true);
    try {
      await apiClient.reabrirCaso(reabrirModal.id, reabrirRelato.trim());
      setReabrirModal(null);
      setReabrirRelato('');
      setDossie(null);
      fetchCasos();
    } catch (e: any) {
      console.error('Erro ao reabrir caso.', e?.response?.data?.message || e);
    } finally {
      setReabrindo(false);
    }
  };

  // Classifica o risco do cliente manualmente (Baixo/Médio/Alto/Crítico → score).
  const handleClassificarRisco = async (id: string, valor: number) => {
    try {
      await apiClient.updateCaso(id, { risk_score: valor });
      fetchCasos();
    } catch (e: any) {
      console.error('Erro ao classificar o risco.', e);
    }
  };

  // ── Renegociação (dificuldade financeira) ───────────────────────────────────
  const [reneg, setReneg] = useState<Caso | null>(null);
  const [renegForm, setRenegForm] = useState<any>({});
  const [renegSaving, setRenegSaving] = useState(false);
  const [renegErr, setRenegErr] = useState('');

  const abrirRenegociacao = (c: Caso) => {
    setRenegErr('');
    setRenegForm({
      reneg_valor_devido: c.reneg_valor_devido ?? '',
      reneg_valor_entrada: c.reneg_valor_entrada ?? '',
      reneg_parcelas: c.reneg_parcelas ?? '',
      reneg_responsavel: c.reneg_responsavel ?? '',
      reneg_responsavel_cpf: c.reneg_responsavel_cpf ?? '',
      reneg_como_mantido: c.reneg_como_mantido ?? '',
      reneg_resultado: c.reneg_resultado ?? '',
      reneg_data: c.reneg_data ? c.reneg_data.slice(0, 10) : new Date().toISOString().slice(0, 10),
      reneg_proximo_vencimento: (c as any).reneg_proximo_vencimento ? (c as any).reneg_proximo_vencimento.slice(0, 10) : '',
    });
    setReneg(c);
  };

  const salvarRenegociacao = async (): Promise<boolean> => {
    if (!reneg) return false;
    setRenegSaving(true);
    setRenegErr('');
    try {
      await apiClient.salvarRenegociacao(reneg.id, { ...renegForm, reneg_ativa: true });
      await fetchCasos();
      return true;
    } catch (e: any) {
      setRenegErr(e?.response?.data?.message || 'Erro ao salvar renegociação');
      return false;
    } finally {
      setRenegSaving(false);
    }
  };

  const gerarTermoPdf = async () => {
    if (!renegForm.reneg_valor_devido || Number(renegForm.reneg_valor_devido) <= 0) {
      setRenegErr('Informe o valor devido antes de gerar o documento.'); return;
    }
    if (!renegForm.reneg_responsavel || !renegForm.reneg_responsavel_cpf) {
      setRenegErr('Informe o responsável e o CPF antes de gerar o documento.'); return;
    }
    const ok = await salvarRenegociacao(); // salva antes de gerar p/ refletir os campos
    if (ok && reneg) {
      try { await apiClient.abrirTermoRenegociacaoPdf(reneg.id); }
      catch { setRenegErr('Não consegui gerar o PDF do termo. Tente de novo.'); }
    }
  };

  // Cálculo do saldo/parcelas (preview no modal)
  const rDevido = Number(renegForm.reneg_valor_devido) || 0;
  const rEntrada = Number(renegForm.reneg_valor_entrada) || 0;
  const rParcelas = Number(renegForm.reneg_parcelas) || 0;
  const rSaldo = Math.max(0, rDevido - rEntrada);
  const rValorParcela = rParcelas > 0 ? rSaldo / rParcelas : 0;
  const fmtBRL = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  if (loading || !isAuthenticated) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  const statuses = ['', 'NOVO', 'DIAGNOSTICADO', 'PLANEJADO', 'EXECUTANDO', 'RECUPERADO', 'PERDIDO', 'SISTEMA_REMOVIDO', 'AGUARDANDO_EXCLUSAO'];

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-sm font-semibold">Churn & Retenção</h1>
            <p className="text-gray-500 mt-1">{total} casos registrados</p>
          </div>
          <div className="flex items-center gap-2">
            <ExportButton
              nome="churn-casos" titulo="Churn & Retenção — Casos"
              linhas={casos}
              colunas={[
                { header: 'Código', value: (c: Caso) => (c.cliente as any)?.codigo || '' },
                { header: 'Cliente', value: (c: Caso) => c.cliente?.nome || '' },
                { header: 'Empresa', value: (c: Caso) => c.cliente?.empresa || '' },
                { header: 'Fila/Técnico', value: (c: Caso) => (c.cliente as any)?.grupo_tecnico || '' },
                { header: 'E-mail', value: (c: Caso) => c.cliente?.email || '' },
                { header: 'Status', value: (c: Caso) => c.status },
                { header: 'Risco', value: (c: Caso) => c.risk_score },
                { header: 'Motivo principal', value: (c: Caso) => c.motivo_principal || '' },
                { header: 'Relato / resumo', value: (c: Caso) => c.descricao || '' },
                { header: 'Situação financeira', value: (c: Caso) => c.fin_situacao || '' },
                { header: 'Valor devedor (R$)', value: (c: Caso) => c.fin_valor_atraso != null ? Number(c.fin_valor_atraso).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '' },
                { header: 'Aberto em', value: (c: Caso) => c.created_at ? new Date(c.created_at).toLocaleDateString('pt-BR') : '' },
              ]}
            />
            <button
              onClick={() => router.push('/casos/novo')}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
            >
              + Novo Caso
            </button>
          </div>
        </div>

        {/* Alternador Lista / Visão Executiva — a aba executiva só é renderizada
            (botão e conteúdo) para quem tem o role certo; dupla checagem abaixo. */}
        {(podeVerVisaoExecutiva || podeExclusao) && (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setAbaAtiva('lista')}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-colors ${abaAtiva === 'lista' ? 'bg-blue-600 text-white' : 'bg-white border border-gray-200 hover:bg-opacity-0'}`}
            >
              ☰ Lista
            </button>
            {podeVerVisaoExecutiva && <>
            <button
              onClick={() => setAbaAtiva('executiva')}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-colors ${abaAtiva === 'executiva' ? 'bg-blue-600 text-white' : 'bg-white border border-gray-200 hover:bg-opacity-0'}`}
            >
              ◎ Visão Executiva
            </button>
            <button
              onClick={() => setAbaAtiva('graficos')}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-colors ${abaAtiva === 'graficos' ? 'bg-blue-600 text-white' : 'bg-white border border-gray-200 hover:bg-opacity-0'}`}
            >
              📊 Gráficos
            </button>
            </>}
            {podeExclusao && (
            <button
              onClick={() => setAbaAtiva('exclusao')}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-colors ${abaAtiva === 'exclusao' ? 'bg-blue-600 text-white' : 'bg-white border border-gray-200 hover:bg-opacity-0'}`}
            >
              📤 Exclusões (CEO)
            </button>
            )}
          </div>
        )}

        {/* ===== ABA VISÃO EXECUTIVA (Radar) — gate de role duplicado aqui,
            não depende apenas do botão acima não ter sido renderizado ===== */}
        {abaAtiva === 'executiva' && podeVerVisaoExecutiva && (() => {
          const emAndamento = casosRadar.filter(c => !ENCERRADOS.includes(c.status));
          const encerradosLista = casosRadar.filter(c => ENCERRADOS.includes(c.status));
          const kpis = [
            { l: 'Em andamento', v: emAndamento.length, cor: '#7C3AED' },
            { l: 'Crítico / Alto risco', v: emAndamento.filter(c => c.risk_score >= 70).length, cor: '#DC2626' },
            { l: 'Recuperados', v: encerradosLista.filter(c => c.status === 'RECUPERADO').length, cor: '#16A34A' },
            { l: 'Perdidos', v: encerradosLista.filter(c => c.status === 'PERDIDO').length, cor: '#B91C1C' },
          ];
          return (
            <div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
                {kpis.map((k, i) => (
                  <div key={i} className="ps-card rounded-2xl p-4 relative overflow-hidden" style={{ border: '1px solid #E3ECF5', boxShadow: '0 1px 3px rgba(13,34,56,.05)' }}>
                    <span className="absolute left-0 top-0 bottom-0" style={{ width: 4, background: k.cor }} />
                    <p className="text-[11px] font-medium pl-1.5">{k.l}</p>
                    <p className="text-3xl font-extrabold pl-1.5 mt-1" style={{ color: k.cor }}>{k.v}</p>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between mb-3">
                <div>
                  <p className="text-sm font-bold">Radar de Casos em Aberto</p>
                  <p className="text-xs">Tempo registrado · ações tomadas · responsável atual — apenas casos ativos</p>
                </div>
                <button onClick={() => { radarCarregadoRef.current = false; carregarRadar(); }}
                  className="text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors bg-blue-50 text-blue-700 border border-blue-200">
                  ↻ Atualizar
                </button>
              </div>

              {carregandoRadar && emAndamento.length === 0 ? (
                <div className="text-center py-16">Carregando…</div>
              ) : emAndamento.length === 0 ? (
                <div className="text-center py-16">Nenhum caso ativo no momento.</div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                  {emAndamento
                    .slice()
                    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                    .map(c => (
                      <RadarCard
                        key={c.id}
                        caso={c}
                        atualizacoes={atualizacoesPorCaso[c.id] || []}
                        onClick={() => { setAbaAtiva('lista'); abrirDossie(c); }}
                      />
                    ))}
                </div>
              )}
            </div>
          );
        })()}

        {abaAtiva === 'graficos' && podeVerVisaoExecutiva && <GraficosChurn />}

        {abaAtiva === 'exclusao' && podeExclusao && <ExclusaoCeo podeConfirmar={podeConfirmarExclusao} />}

        {/* ===== ABA LISTA ===== */}
        {abaAtiva === 'lista' && <>
        {/* Busca por cliente + filtro mensal */}
        <div className="mb-2 flex gap-2 flex-wrap items-center">
          <input
            value={busca}
            onChange={e => setBusca(e.target.value)}
            placeholder="🔍 Buscar cliente por razão social, nome fantasia, contato, código ou CNPJ…"
            className="flex-1 min-w-[220px] px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
          />
          {(() => {
            // Filtro: Total (tudo), Ano (jan–dez) ou Mês (1º ao último dia).
            const anoAtual = new Date().getFullYear();
            const tipo = /^\d{4}-\d{2}$/.test(mesFiltro) ? 'mes' : /^\d{4}$/.test(mesFiltro) ? 'ano' : 'total';
            const ano = mesFiltro ? Number(mesFiltro.slice(0, 4)) : anoAtual;
            const mes = tipo === 'mes' ? Number(mesFiltro.slice(5, 7)) : new Date().getMonth() + 1;
            const aplicar = (v: string) => { setPage(0); setMesFiltro(v); };
            const mm = (m: number) => String(m).padStart(2, '0');
            const cls = 'px-3 py-2.5 border border-gray-200 rounded-lg text-sm';
            return <>
              <select value={tipo} aria-label="Período" className={cls}
                onChange={e => aplicar(e.target.value === 'mes' ? `${ano}-${mm(mes)}` : e.target.value === 'ano' ? String(ano) : '')}>
                <option value="total">Total</option><option value="ano">Ano</option><option value="mes">Mês</option>
              </select>
              {tipo === 'mes' && (
                <select value={mes} aria-label="Mês" className={cls} onChange={e => aplicar(`${ano}-${mm(Number(e.target.value))}`)}>
                  {['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'].map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
                </select>
              )}
              {tipo !== 'total' && (
                <select value={ano} aria-label="Ano" className={cls} onChange={e => aplicar(tipo === 'mes' ? `${e.target.value}-${mm(mes)}` : e.target.value)}>
                  {Array.from({ length: anoAtual - 2019 }, (_, i) => anoAtual - i).map(a => <option key={a} value={a}>{a}</option>)}
                </select>
              )}
            </>;
          })()}
        </div>

        <div className="flex gap-2">
          {(['kanban', 'tabela'] as const).map(m => (
            <button key={m} onClick={() => trocarModo(m)}
              className={`px-3 py-1.5 rounded-lg text-sm font-semibold ${modo === m ? 'bg-blue-600 text-white' : 'bg-white border border-gray-200'}`}>
              {m === 'kanban' ? '▦ Kanban' : '☰ Tabela'}
            </button>
          ))}
        </div>

        {/* Organização por etiqueta e retornos marcados (26/10/2026) */}
        <style>{ESTILO_PISCA}</style>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          {([
            ['', 'Todos os casos', null, casos.length],
            ['CANCELAMENTO', 'Pediu cancelamento', 'CANCELAMENTO', contagem.CANCELAMENTO],
            ['OBSERVACAO', 'Em observação', 'OBSERVACAO', contagem.OBSERVACAO],
            ['RETORNO', '📅 Com retorno marcado', null, contagem.RETORNO],
            ['VENCIDO', '⏰ Retorno vencido', null, contagem.VENCIDO],
          ] as const).map(([k, rot, sit, n]) => {
            const ativo = filtroSituacao === k;
            const cor = sit ? SITUACAO_PEDIDO[sit].cor : k === 'VENCIDO' ? '#b91c1c' : '#2563eb';
            return (
              <button key={k || 'todos'} onClick={() => setFiltroSituacao(k)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, padding: '6px 12px', borderRadius: 999, cursor: 'pointer',
                  border: `1px solid ${ativo ? cor : 'var(--t-card-border)'}`, background: ativo ? `${cor}14` : 'var(--t-card-bg)', color: ativo ? cor : 'var(--t-text-secondary)' }}>
                {sit && <span className={SITUACAO_PEDIDO[sit].pisca ? 'caso-pisca' : undefined} style={{ width: 9, height: 9, borderRadius: 999, background: SITUACAO_PEDIDO[sit].cor }} />}
                {rot} <span style={{ fontWeight: 800 }}>{n}</span>
              </button>
            );
          })}
        </div>
        {retornosPendentes.length > 0 && (
          <div style={{ border: '1px solid #fcd34d', background: '#fffbeb', borderRadius: 12, padding: '10px 12px', display: 'grid', gap: 6 }}>
            <b style={{ fontSize: 13, color: '#92400e' }}>⏰ Retornos para agora e para hoje ({retornosPendentes.length})</b>
            {retornosPendentes.map(c => {
              const vencido = estadoRetorno(c) === 'VENCIDO';
              return (
                <button key={c.id} onClick={() => abrirDossie(c)} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, textAlign: 'left', background: '#fff', border: `1px solid ${vencido ? '#fecaca' : '#fde68a'}`, borderRadius: 8, padding: '6px 10px', cursor: 'pointer', fontSize: 12.5, color: '#1f2937' }}>
                  <span style={{ fontWeight: 800, color: vencido ? '#b91c1c' : '#a16207', whiteSpace: 'nowrap' }}>{vencido ? 'Vencido' : 'Hoje'} · {quandoRetorno(c.retorno_em!)}</span>
                  <b>{c.cliente?.nome_fantasia || c.cliente?.razao_social || c.cliente?.nome}</b>
                  <SeloSituacao s={c.situacao_pedido} />
                  <span style={{ color: '#4b5563' }}>{ROTULO_RETORNO[c.retorno_tipo || ''] || 'Retorno'}{c.retorno_responsavel_nome ? ` com ${c.retorno_responsavel_nome}` : ''}{c.retorno_obs ? `: ${c.retorno_obs}` : ''}</span>
                </button>
              );
            })}
          </div>
        )}

        {modo === 'kanban' && <KanbanCasos
          casos={casosVisiveis} carregando={dataLoading} arrastando={arrastando} sobre={sobreColuna}
          setArrastando={setArrastando} setSobre={setSobreColuna}
          onMover={async (c, st) => { if (c.status !== st) await handleUpdateStatus(c.id, st); }}
          onAbrir={abrirDossie} onRenegociar={abrirRenegociacao} onNovo={() => router.push('/casos/novo')}
        />}

        {modo === 'tabela' && <>
        {/* Status filter tabs */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {statuses.map(s => (
            <button
              key={s}
              onClick={() => { setStatusFilter(s); setPage(0); }}
              className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                statusFilter === s
                  ? 'bg-blue-600 text-white'
                  : 'bg-white border border-gray-200  hover:bg-opacity-0'
              }`}
            >
              {s === '' ? 'Todos' : s}
            </button>
          ))}
        </div>


        {/* Table */}
        <div className="ps-card rounded-xl border border-gray-200 overflow-hidden">
          {dataLoading ? (
            <div className="p-8 text-center ">Carregando...</div>
          ) : casos.length === 0 ? (
            <div className="p-12 text-center">
              <div className="text-4xl mb-3">📋</div>
              <p className="text-gray-500">Nenhum caso encontrado</p>
              <button onClick={() => router.push('/casos/novo')} className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm">
                Criar primeiro caso
              </button>
            </div>
          ) : (
            <table className="w-full">
              <thead className="bg-opacity-0 border-b border-gray-200">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold  uppercase tracking-wider">Cliente</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold  uppercase tracking-wider">Técnico</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold  uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold  uppercase tracking-wider">Risco</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold  uppercase tracking-wider">Motivo</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold  uppercase tracking-wider">Data</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold  uppercase tracking-wider">Dias em aberto</th>
                  <th className="px-6 py-3 text-right text-xs font-semibold  uppercase tracking-wider">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {casosVisiveis.map((caso) => (
                  <tr key={caso.id} className={`hover:opacity-80 transition-colors ${caso.reaberto ? 'bg-orange-50' : ''}`}>
                    <td className="px-6 py-4">
                      <button onClick={() => abrirDossie(caso)} className="flex items-center gap-3 text-left hover:opacity-80" title="Abrir caso (ver como está sendo tratado)">
                        <div className="w-9 h-9 bg-orange-100 rounded-full flex items-center justify-center text-orange-600 font-semibold">
                          {caso.cliente?.nome?.charAt(0) || '?'}
                        </div>
                        <div>
                          <p className="font-medium text-blue-700 hover:underline">{caso.cliente?.razao_social || caso.cliente?.nome_fantasia || caso.cliente?.nome}</p>
                          <p className="text-sm ">{caso.cliente?.empresa || (caso.fin_situacao === 'EM_ATRASO' || caso.fin_situacao === 'INADIMPLENTE' ? `⚠ em atraso${caso.fin_valor_atraso ? ' R$ ' + Number(caso.fin_valor_atraso).toLocaleString('pt-BR') : ''}` : '')}</p>
                        </div>
                      </button>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm ">{caso.cliente?.grupo_tecnico || '—'}</span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${STATUS_COLORS[caso.status] || 'bg-opacity-0 '}`}>
                          {caso.status}
                        </span>
                        {!ENCERRADOS.includes(caso.status) && <SeloSituacao s={caso.situacao_pedido} />}
                        {!ENCERRADOS.includes(caso.status) && <ChipRetorno c={caso} />}
                        {caso.reaberto && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-orange-100 text-orange-700 border border-orange-300" title="Este caso já foi reaberto uma vez">
                            🔄 Reaberto
                          </span>
                        )}
                        {caso.sistema_removido_em && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-gray-200 text-gray-700 border border-gray-300" title={`Sistema removido em ${new Date(caso.sistema_removido_em).toLocaleDateString('pt-BR')}`}>
                            🗑️ Removido
                          </span>
                        )}
                        {typeof caso.dias_sem_contato === 'number' && caso.dias_sem_contato >= 3 && (
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${caso.dias_sem_contato >= 7 ? 'bg-red-100 text-red-700 border-red-300' : 'bg-amber-100 text-amber-700 border-amber-300'}`}
                            title="Cliente em atraso/inadimplência sem nenhum registro de contato na linha do tempo do caso — considere entrar em contato ou renegociar."
                          >
                            ⏰ {caso.dias_sem_contato} {caso.dias_sem_contato === 1 ? 'dia' : 'dias'} sem contato
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      {ENCERRADOS.includes(caso.status) ? (
                        <span className="text-sm text-gray-400">—</span>
                      ) : (
                        <div>
                          <p className={`font-semibold text-sm ${RISK_COLOR(caso.risk_score)}`}>
                            {RISK_LABEL(caso.risk_score)}
                          </p>
                          <div className="w-16 bg-gray-200 rounded-full h-1.5 mt-1">
                            <div className={`h-1.5 rounded-full ${RISK_BAR(caso.risk_score)}`} style={{ width: `${caso.risk_score}%` }} />
                          </div>
                          {/* Classificar manualmente o risco do cliente */}
                          <select
                            value={RISK_LABEL(caso.risk_score)}
                            onChange={e => { const n = RISK_NIVEIS.find(r => r.label === e.target.value); if (n) handleClassificarRisco(caso.id, n.valor); }}
                            className="mt-1 text-xs border border-gray-200 rounded-md px-1.5 py-0.5 outline-none focus:ring-2 focus:ring-blue-500"
                            title="Classificar risco do cliente"
                          >
                            {RISK_NIVEIS.map(r => <option key={r.label} value={r.label}>{r.label}</option>)}
                          </select>
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-sm  max-w-xs truncate">{caso.motivo_principal || '—'}</p>
                    </td>
                    <td className="px-6 py-4 text-sm ">
                      {new Date(caso.data_abertura_real || caso.created_at).toLocaleDateString('pt-BR')}
                      {caso.retroativo && <span className="ml-1 text-[10px] text-gray-400" title="Data retroativa informada manualmente">(retroativo)</span>}
                    </td>
                    <td className="px-6 py-4 text-sm font-semibold">
                      {diasEmAberto(caso)} {diasEmAberto(caso) === 1 ? 'dia' : 'dias'}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => abrirRenegociacao(caso)}
                          title="Renegociar dívida (dificuldade financeira)"
                          className={`text-sm px-2.5 py-1 rounded-lg border font-medium transition-colors whitespace-nowrap ${
                            caso.reneg_ativa
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100'
                              : 'bg-white border-gray-200  hover:bg-opacity-0'
                          }`}
                        >
                          💰 {caso.reneg_ativa ? 'Acordo' : 'Renegociar'}
                        </button>
                        <select
                          value={caso.status}
                          onChange={e => handleUpdateStatus(caso.id, e.target.value)}
                          className="text-sm border border-gray-200 rounded-lg px-2 py-1 focus:ring-2 focus:ring-blue-500 outline-none"
                        >
                          {[
                            'NOVO', 'DIAGNOSTICADO', 'PLANEJADO', 'EXECUTANDO', 'RECUPERADO', 'PERDIDO',
                            // "Sistema removido" e exclusão só valem a partir de PERDIDO (regra do backend).
                            // Finalizado não é escolhido aqui: vem das duas confirmações do CEO (aba Exclusões).
                            ...(['PERDIDO', 'SISTEMA_REMOVIDO', 'AGUARDANDO_EXCLUSAO'].includes(caso.status) ? ['SISTEMA_REMOVIDO', 'AGUARDANDO_EXCLUSAO'] : []),
                          ].map(s => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {modo === 'tabela' && total > limit && (
          <div className="flex items-center justify-between">
            <p className="text-sm ">Mostrando {page * limit + 1}–{Math.min((page + 1) * limit, total)} de {total}</p>
            <div className="flex gap-2">
              <button onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0}
                className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg disabled:opacity-50 hover:opacity-80">Anterior</button>
              <button onClick={() => setPage(p => p + 1)} disabled={(page + 1) * limit >= total}
                className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg disabled:opacity-50 hover:opacity-80">Próximo</button>
            </div>
          </div>
        )}
        </>}
        </>}
      </div>

      {/* ── Modal DOSSIÊ do caso (como está sendo tratado) ───────────────────── */}
      {dossie && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setDossie(null)}>
          <div className="ps-card rounded-2xl shadow-xl w-full max-w-3xl max-h-[92vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="sticky top-0 ps-card border-b px-5 py-3 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-sm font-semibold">{dossie.cliente?.razao_social || dossie.cliente?.nome_fantasia || dossie.cliente?.nome}</h3>
                <p className="text-xs ">
                  Caso de churn · {dossie.status}{!ENCERRADOS.includes(dossie.status) && <> · risco {RISK_LABEL(dossie.risk_score)}</>} · {diasEmAberto(dossie)} {diasEmAberto(dossie) === 1 ? 'dia' : 'dias'} em aberto
                  {dossie.retroativo && <span className="ml-1.5 text-gray-500">(retroativo, iniciado em {new Date(dossie.data_abertura_real!).toLocaleDateString('pt-BR')})</span>}
                  {dossie.reaberto && <span className="ml-1.5 text-orange-600 font-semibold">· 🔄 já reaberto uma vez</span>}
                  {dossie.sistema_removido_em && <span className="ml-1.5 text-gray-500 font-semibold">· 🗑️ sistema removido em {new Date(dossie.sistema_removido_em).toLocaleDateString('pt-BR')}</span>}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {dossie.status === 'RECUPERADO' && !dossie.reaberto && (
                  <button onClick={() => { setReabrirModal(dossie); setReabrirRelato(''); }}
                    className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-orange-100 text-orange-700 border border-orange-300 hover:bg-orange-200">
                    🔄 Reabrir caso
                  </button>
                )}
                {dossie.status === 'PERDIDO' && !dossie.sistema_removido_em && (
                  <button onClick={async () => { const ok = await handleUpdateStatus(dossie.id, 'SISTEMA_REMOVIDO'); if (ok) setDossie(null); }}
                    className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-gray-200 text-gray-700 border border-gray-300 hover:bg-gray-300">
                    🗑️ Marcar sistema removido
                  </button>
                )}
                <button onClick={() => setDossie(null)} className="text-gray-400 hover:text-gray-700">✕</button>
              </div>
            </div>

            <div className="p-5 space-y-5">
              {!ENCERRADOS.includes(dossie.status) && (
                <div style={{ display: 'grid', gap: 12 }}>
                  {/* Etiqueta do cliente */}
                  <div className="rounded-xl border p-4" style={{ borderColor: 'var(--t-card-border)' }}>
                    <p className="text-sm font-bold mb-2">🏷️ Situação do cliente</p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {([[null, 'Sem marcação'], ['OBSERVACAO', 'Em observação'], ['CANCELAMENTO', 'Pediu cancelamento']] as const).map(([k, rot]) => {
                        const ativo = (dossie.situacao_pedido || null) === k;
                        const cor = k ? SITUACAO_PEDIDO[k].cor : '#64748b';
                        return (
                          <button key={rot} onClick={() => mudarSituacao(dossie, k)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minHeight: 40, padding: '0 14px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer',
                              border: `2px solid ${ativo ? cor : 'var(--t-card-border)'}`, background: ativo ? `${cor}14` : 'var(--t-card-bg)', color: ativo ? cor : 'var(--t-text-secondary)' }}>
                            {k && <span className={SITUACAO_PEDIDO[k].pisca ? 'caso-pisca' : undefined} style={{ width: 10, height: 10, borderRadius: 999, background: cor }} />}
                            {rot}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] mt-2" style={{ color: 'var(--t-text-muted)' }}>Em observação: o cliente está sendo acompanhado. Pediu cancelamento: o cliente pediu para cancelar de fato. Aparece no card do Kanban.</p>
                  </div>

                  {/* Próximo retorno */}
                  <div className="rounded-xl border p-4" style={{ borderColor: estadoRetorno(dossie) === 'VENCIDO' ? '#fca5a5' : '#bae6fd', background: estadoRetorno(dossie) === 'VENCIDO' ? '#fef2f2' : '#f0f9ff' }}>
                    <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                      <p className="text-sm font-bold" style={{ color: '#075985' }}>📅 Próximo retorno</p>
                      <ChipRetorno c={dossie} />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-medium mb-1">Data e hora</label>
                        <input type="datetime-local" value={retornoForm.em} onChange={e => setRetornoForm((f: any) => ({ ...f, em: e.target.value }))} className="ps-input w-full" />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">O que fazer</label>
                        <select value={retornoForm.tipo} onChange={e => setRetornoForm((f: any) => ({ ...f, tipo: e.target.value }))} className="ps-input w-full">
                          <option value="CONTATO">Contato com o cliente</option>
                          <option value="ATIVIDADE">Atividade</option>
                          <option value="ACAO">Ação</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Quem faz</label>
                        <select value={retornoForm.responsavel_id} onChange={e => setRetornoForm((f: any) => ({ ...f, responsavel_id: e.target.value }))} className="ps-input w-full">
                          {user?.id && !equipe.some(u => u.id === user.id) && <option value={user.id}>Eu</option>}
                          {dossie.retorno_responsavel_id && dossie.retorno_responsavel_id !== user?.id && !equipe.some(u => u.id === dossie.retorno_responsavel_id) && <option value={dossie.retorno_responsavel_id}>{dossie.retorno_responsavel_nome || 'Responsável atual'}</option>}
                          {equipe.map(u => <option key={u.id} value={u.id}>{u.id === user?.id ? `Eu (${u.nome})` : u.nome}</option>)}
                        </select>
                      </div>
                    </div>
                    <input value={retornoForm.obs} onChange={e => setRetornoForm((f: any) => ({ ...f, obs: e.target.value }))} className="ps-input w-full mt-2" placeholder="O que combinar ou verificar (ex.: ligar para o dono e oferecer a renegociação)" />
                    {erroRetorno && <p className="text-xs text-red-600 mt-2">{erroRetorno}</p>}
                    <div className="flex flex-wrap gap-2 mt-3 items-center">
                      <button onClick={() => acaoRetorno('marcar')} disabled={salvandoRetorno} className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-blue-600 disabled:opacity-50">
                        {dossie.retorno_em ? 'Remarcar retorno' : 'Marcar retorno'}
                      </button>
                      {dossie.retorno_em && <>
                        <input value={retornoForm.feito} onChange={e => setRetornoForm((f: any) => ({ ...f, feito: e.target.value }))} className="ps-input" style={{ flex: '1 1 220px' }} placeholder="Como foi? (vai para a linha do tempo)" />
                        <button onClick={() => acaoRetorno('concluir')} disabled={salvandoRetorno} className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-emerald-600 disabled:opacity-50">✅ Retorno feito</button>
                        <button onClick={() => acaoRetorno('desmarcar')} disabled={salvandoRetorno} className="px-3 py-2 rounded-lg text-sm font-semibold border border-gray-300 disabled:opacity-50">Desmarcar</button>
                      </>}
                    </div>
                    <p className="text-[11px] mt-2" style={{ color: '#0369a1' }}>Na hora marcada, quem faz e quem marcou recebem aviso no celular, e o retorno fica no sino de Alertas e no topo do Churn até ser feito ou remarcado. Se for outra pessoa, ela é avisada na hora em que você marcar.</p>
                  </div>
                </div>
              )}

              {/* Encaminhar ao supervisor técnico — texto pronto p/ copiar */}
              <div className="rounded-xl border border-sky-200 bg-sky-50 p-4">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <p className="text-sm font-bold text-sky-800">🔧 Encaminhar ao supervisor técnico</p>
                  <button onClick={copiarParaTecnico} className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-sky-600 text-white hover:bg-sky-700">📋 Copiar texto</button>
                </div>
                <pre className="text-xs  whitespace-pre-wrap font-sans ps-card rounded-lg border border-sky-100 p-3 max-h-40 overflow-y-auto">{textoSupervisorTecnico(dossie, atualizacoes)}</pre>
                <p className="text-[11px] text-sky-700 mt-1">Inclui nome + código do cliente, a fila/técnico que atende e a observação registrada. Atualiza ao adicionar novas observações abaixo.</p>
              </div>

              {/* Motivo + descrição do problema */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium  mb-1">Motivo principal</label>
                  <input value={finForm.motivo_principal || ''} onChange={e => setFinForm((f: any) => ({ ...f, motivo_principal: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="Ex.: Dificuldade financeira" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium  mb-1">Descrição do problema / contexto</label>
                  <textarea value={finForm.descricao || ''} onChange={e => setFinForm((f: any) => ({ ...f, descricao: e.target.value }))} rows={2}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="O que motivou a abertura do caso, contexto, histórico…" />
                </div>
              </div>

              {/* Situação financeira */}
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                <p className="text-sm font-bold text-amber-800 mb-2">💵 Situação financeira</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium  mb-1">Situação</label>
                    <select value={finForm.fin_situacao || ''} onChange={e => setFinForm((f: any) => ({ ...f, fin_situacao: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm ps-card">
                      <option value="">—</option>
                      <option value="EM_DIA">Em dia</option>
                      <option value="EM_ATRASO">Em atraso</option>
                      <option value="NEGOCIANDO">Negociando</option>
                      <option value="INADIMPLENTE">Inadimplente</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium  mb-1">Valor em atraso (R$)</label>
                    <input type="number" step="0.01" value={finForm.fin_valor_atraso} onChange={e => setFinForm((f: any) => ({ ...f, fin_valor_atraso: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="0,00" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium  mb-1">Dias em atraso</label>
                    <input type="number" value={finForm.fin_dias_atraso} onChange={e => setFinForm((f: any) => ({ ...f, fin_dias_atraso: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="0" />
                  </div>
                </div>
                <textarea value={finForm.fin_observacao || ''} onChange={e => setFinForm((f: any) => ({ ...f, fin_observacao: e.target.value }))} rows={2}
                  className="w-full mt-2 px-3 py-2 border border-amber-200 rounded-lg text-sm ps-card" placeholder="Detalhes: boletos vencidos, parcelas, acordo em andamento…" />
              </div>

              <div className="flex justify-end">
                <button onClick={salvarDossie} disabled={salvandoDossie}
                  className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-blue-600 disabled:opacity-50">
                  {salvandoDossie ? 'Salvando…' : 'Salvar dados do caso'}
                </button>
              </div>

              {/* Linha do tempo / atualizações */}
              <div>
                <p className="text-sm font-bold  mb-2">🕓 Atualizações, contatos e tentativas</p>
                {/* Adicionar */}
                <div className="rounded-lg border border-gray-200 p-3 mb-3 space-y-2">
                  <div className="flex gap-2 flex-wrap">
                    <select value={novaAtt.tipo} onChange={e => setNovaAtt((a: any) => ({ ...a, tipo: e.target.value }))}
                      className="px-2 py-1.5 border border-gray-200 rounded-lg text-sm ps-card">
                      <option value="OBSERVACAO">📝 Observação</option>
                      <option value="CONTATO">📞 Contato</option>
                      <option value="TENTATIVA">📲 Tentativa</option>
                      <option value="FINANCEIRO">💵 Financeiro</option>
                    </select>
                    {(novaAtt.tipo === 'CONTATO' || novaAtt.tipo === 'TENTATIVA') && (
                      <>
                        <select value={novaAtt.canal} onChange={e => setNovaAtt((a: any) => ({ ...a, canal: e.target.value }))}
                          className="px-2 py-1.5 border border-gray-200 rounded-lg text-sm ps-card">
                          <option value="">Canal…</option>
                          <option value="TELEFONE">Telefone</option><option value="WHATSAPP">WhatsApp</option>
                          <option value="EMAIL">E-mail</option><option value="PRESENCIAL">Presencial</option><option value="OUTRO">Outro</option>
                        </select>
                        <select value={novaAtt.resultado} onChange={e => setNovaAtt((a: any) => ({ ...a, resultado: e.target.value }))}
                          className="px-2 py-1.5 border border-gray-200 rounded-lg text-sm ps-card">
                          <option value="">Resultado…</option>
                          <option value="ATENDEU">Atendeu</option><option value="NAO_ATENDEU">Não atendeu</option>
                          <option value="RETORNARA">Vai retornar</option><option value="SEM_RESPOSTA">Sem resposta</option><option value="RESOLVIDO">Resolvido</option>
                        </select>
                      </>
                    )}
                  </div>
                  <textarea value={novaAtt.texto} onChange={e => setNovaAtt((a: any) => ({ ...a, texto: e.target.value }))} rows={2}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="Descreva a atualização, o contato realizado, o que foi tratado…" />
                  <div className="flex justify-end">
                    <button onClick={addAtualizacao} className="px-3 py-1.5 rounded-lg text-sm font-semibold text-white bg-emerald-600">+ Adicionar atualização</button>
                  </div>
                </div>
                {/* Lista */}
                <div className="space-y-2 max-h-64 overflow-auto">
                  {atualizacoes.length === 0 && <p className="text-sm ">Nenhuma atualização ainda.</p>}
                  {atualizacoes.map((a: any) => {
                    const ICON: Record<string, string> = { OBSERVACAO: '📝', CONTATO: '📞', TENTATIVA: '📲', FINANCEIRO: '💵', STATUS: '🔄', SISTEMA: '⚙️' };
                    return (
                      <div key={a.id} className="flex gap-2 rounded-lg border border-gray-100 px-3 py-2">
                        <span>{ICON[a.tipo] || '•'}</span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm ">{a.texto}</p>
                          <p className="text-[11px] ">
                            {a.canal ? `${a.canal} · ` : ''}{a.resultado ? `${a.resultado} · ` : ''}
                            {a.feito_por_nome || ''} · {new Date(a.created_at).toLocaleString('pt-BR')}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal de Renegociação (dificuldade financeira) ───────────────────── */}
      {reneg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setReneg(null)}>
          <div
            className="ps-card rounded-2xl shadow-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            {/* header */}
            <div className="flex items-start justify-between gap-4 p-6 border-b border-gray-100 sticky top-0 ps-card rounded-t-2xl">
              <div>
                <h2 className="text-xl font-bold text-sm font-semibold flex items-center gap-2">💰 Renegociação de dívida</h2>
                <p className="text-sm  mt-0.5">
                  {reneg.cliente?.nome}{reneg.cliente?.empresa ? ` — ${reneg.cliente.empresa}` : ''}
                </p>
              </div>
              <button onClick={() => setReneg(null)} className="text-gray-400 hover:text-gray-600 text-2xl leading-none">×</button>
            </div>

            <div className="p-6 space-y-5">
              {renegErr && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">{renegErr}</div>
              )}

              <div className="bg-blue-50 border border-blue-100 rounded-lg p-3 text-sm text-blue-700">
                Registre o acordo feito com o cliente. Os campos de parcelamento aparecem ao informar o <b>valor devido</b>.
                Ao final, gere o <b>termo de renegociação (PDF)</b> para formalizar e assinar.
              </div>

              {/* valores */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium  mb-1">Valor devido (R$) *</label>
                  <input
                    type="number" min="0" step="0.01" inputMode="decimal"
                    value={renegForm.reneg_valor_devido}
                    onChange={e => setRenegForm((f: any) => ({ ...f, reneg_valor_devido: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                    placeholder="0,00"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium  mb-1">Entrada (R$)</label>
                  <input
                    type="number" min="0" step="0.01" inputMode="decimal"
                    value={renegForm.reneg_valor_entrada}
                    onChange={e => setRenegForm((f: any) => ({ ...f, reneg_valor_entrada: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                    placeholder="0,00"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium  mb-1">Data do acordo</label>
                  <input
                    type="date"
                    value={renegForm.reneg_data}
                    onChange={e => setRenegForm((f: any) => ({ ...f, reneg_data: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
              </div>

              {/* parcelas — só quando há valor devido informado */}
              {rDevido > 0 && (
                <div className="bg-opacity-0 border border-gray-200 rounded-lg p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                    <div>
                      <label className="block text-sm font-medium  mb-1">Parcelas restantes</label>
                      <select
                        value={renegForm.reneg_parcelas}
                        onChange={e => setRenegForm((f: any) => ({ ...f, reneg_parcelas: e.target.value }))}
                        className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none ps-card"
                      >
                        <option value="">À vista / sem parcelar</option>
                        {[1, 2, 3, 4, 5, 6].map(n => (
                          <option key={n} value={n}>{n}x</option>
                        ))}
                      </select>
                    </div>
                    <div className="text-sm  space-y-0.5">
                      <p>Saldo a parcelar: <b className="text-sm font-semibold">{fmtBRL(rSaldo)}</b></p>
                      {rParcelas > 0 && (
                        <p>{rParcelas}x de <b className="text-emerald-700">{fmtBRL(rValorParcela)}</b></p>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium  mb-1">Data do próximo vencimento</label>
                    <input
                      type="date"
                      value={renegForm.reneg_proximo_vencimento || ''}
                      onChange={e => setRenegForm((f: any) => ({ ...f, reneg_proximo_vencimento: e.target.value }))}
                      className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none ps-card"
                    />
                    <p className="text-xs  mt-1">Quando vence a entrada/1ª parcela acordada.</p>
                  </div>
                </div>
              )}

              {/* responsável */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium  mb-1">Responsável (nome completo) *</label>
                  <input
                    type="text"
                    value={renegForm.reneg_responsavel}
                    onChange={e => setRenegForm((f: any) => ({ ...f, reneg_responsavel: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                    placeholder="Quem assina o acordo"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium  mb-1">CPF do responsável *</label>
                  <input
                    type="text"
                    value={renegForm.reneg_responsavel_cpf}
                    onChange={e => setRenegForm((f: any) => ({ ...f, reneg_responsavel_cpf: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                    placeholder="000.000.000-00"
                  />
                </div>
              </div>

              {/* contexto de retenção */}
              <div>
                <label className="block text-sm font-medium  mb-1">O que foi feito para manter o cliente?</label>
                <textarea
                  rows={2}
                  value={renegForm.reneg_como_mantido}
                  onChange={e => setRenegForm((f: any) => ({ ...f, reneg_como_mantido: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  placeholder="Ex.: desconto temporário, parcelamento do débito, troca de plano…"
                />
              </div>
              <div>
                <label className="block text-sm font-medium  mb-1">Como ficou após a renegociação?</label>
                <textarea
                  rows={2}
                  value={renegForm.reneg_resultado}
                  onChange={e => setRenegForm((f: any) => ({ ...f, reneg_resultado: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  placeholder="Ex.: cliente mantido no plano Pro, débito quitado em 3x, relação normalizada."
                />
              </div>

              {/* RESUMO DO ACORDO — como fica a mensalidade + o que foi acordado */}
              {rDevido > 0 && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <p className="text-sm font-bold text-emerald-800 mb-2">📋 Resumo do acordo</p>
                  <div className="space-y-1 text-sm ">
                    <div className="flex justify-between"><span>Mensalidade do cliente (cadastro)</span><b className="text-sm font-semibold">{fmtBRL(Number(reneg?.cliente?.mensalidade_base || 0))}</b></div>
                    <div className="flex justify-between"><span>Valor devido</span><b className="text-sm font-semibold">{fmtBRL(rDevido)}</b></div>
                    {rEntrada > 0 && <div className="flex justify-between"><span>Entrada no ato</span><b className="text-sm font-semibold">{fmtBRL(rEntrada)}</b></div>}
                    <div className="flex justify-between">
                      <span>Parcelamento do débito</span>
                      <b className="text-emerald-700">{rParcelas > 0 ? `${rParcelas}x de ${fmtBRL(rValorParcela)}` : 'À vista'}</b>
                    </div>
                    {renegForm.reneg_proximo_vencimento && (
                      <div className="flex justify-between border-t border-emerald-200 pt-1 mt-1">
                        <span>Próximo vencimento</span>
                        <b className="text-sm font-semibold">{new Date(renegForm.reneg_proximo_vencimento + 'T00:00:00').toLocaleDateString('pt-BR')}</b>
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-emerald-700 mt-2">Este resumo fica registrado na ficha do cliente.</p>
                </div>
              )}
            </div>

            {/* footer */}
            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3 p-6 border-t border-gray-100 sticky bottom-0 ps-card rounded-b-2xl">
              <button
                onClick={() => setReneg(null)}
                className="px-4 py-2.5  border border-gray-300 rounded-lg hover:opacity-80 transition-colors"
              >
                Fechar
              </button>
              <button
                onClick={async () => { const ok = await salvarRenegociacao(); if (ok) setReneg(null); }}
                disabled={renegSaving}
                className="px-5 py-2.5 ps-card border border-blue-600 text-blue-700 rounded-lg hover:bg-blue-50 disabled:opacity-50 transition-colors font-medium"
              >
                {renegSaving ? 'Salvando…' : 'Salvar acordo'}
              </button>
              <button
                onClick={gerarTermoPdf}
                disabled={renegSaving}
                className="px-5 py-2.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 transition-colors font-medium"
              >
                📄 Gerar termo (PDF)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal de REABERTURA (só permitida 1x, mesmo motivo travado) ──────── */}
      {reabrirModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setReabrirModal(null)}>
          <div className="ps-card rounded-2xl shadow-xl w-full max-w-md" onClick={e => e.stopPropagation()}>
            <div className="px-5 py-3 border-b flex items-center justify-between">
              <h3 className="font-bold text-sm">🔄 Reabrir caso</h3>
              <button onClick={() => setReabrirModal(null)} className="text-gray-400 hover:text-gray-700">✕</button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-gray-600">
                Esta reabertura só pode ser feita <b>uma única vez</b>. O caso volta para "EXECUTANDO" mantendo o motivo original — se o cliente for perdido de novo depois desta reabertura, será necessário abrir um caso novo.
              </p>
              <div>
                <label className="block text-xs font-medium mb-1">Motivo original (travado)</label>
                <input value={reabrirModal.motivo_principal || '—'} disabled
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-gray-50 text-gray-500" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">O que aconteceu de novo?</label>
                <textarea value={reabrirRelato} onChange={e => setReabrirRelato(e.target.value)} rows={3} autoFocus
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="Descreva o que motivou a reabertura…" />
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 p-5 border-t">
              <button onClick={() => setReabrirModal(null)} className="px-4 py-2 border border-gray-300 rounded-lg text-sm hover:opacity-80">
                Cancelar
              </button>
              <button onClick={handleReabrir} disabled={reabrindo || !reabrirRelato.trim()}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-orange-600 hover:bg-orange-700 disabled:opacity-50">
                {reabrindo ? 'Reabrindo…' : 'Confirmar reabertura'}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
