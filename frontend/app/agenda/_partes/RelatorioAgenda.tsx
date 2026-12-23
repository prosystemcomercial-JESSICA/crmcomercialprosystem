'use client';

// Vista "Relatório" da Agenda (filtros, ranking de produtividade e detalhamento).
// Separada da página em 23/12/2026 (cartão #155 do Satelis Central): só é baixada quando a vista é aberta.

import React, { useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { Clock, Video, BarChart2, CheckCircle2, XCircle, RotateCcw, Filter } from 'lucide-react';
import { Atividade, TIPO_CONFIG, STATUS_CONFIG, Badge, TipoBadge, formatDate, vinculoLabel, PERCEPCAO_OPCOES, card, btnPrimary, inputStyle, labelStyle } from './comum';

export interface RelatorioAgendaProps {
  isAdmin: boolean;
  filtroColaborador: string;
  corColaborador: (id: string | undefined | null) => string;
}

export default function RelatorioAgenda(p: RelatorioAgendaProps) {
  const { isAdmin, filtroColaborador, corColaborador } = p;
  const [dashboardProd, setDashboardProd] = useState<any>(null);
  const [relatorio, setRelatorio] = useState<any>(null);
  const [relFiltros, setRelFiltros] = useState({ data_inicio: '', data_fim: '', status: '', tipo: '' });
  const loadRelatorio = async () => {
    try {
      const params: any = {};
      if (relFiltros.data_inicio) params.data_inicio = new Date(relFiltros.data_inicio).toISOString();
      if (relFiltros.data_fim) params.data_fim = new Date(relFiltros.data_fim).toISOString();
      if (relFiltros.status) params.status = relFiltros.status;
      if (relFiltros.tipo) params.tipo = relFiltros.tipo;
      const res = await apiClient.getRelatorioAtividades(params);
      setRelatorio(res.data.data);
    } catch { /* ignore */ }
  };

  useEffect(() => { loadRelatorio(); }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ ...card, padding: 16 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 12 }}>
          <div>
            <label style={labelStyle}>Data início</label>
            <input type="date" value={relFiltros.data_inicio} onChange={e => setRelFiltros(p => ({ ...p, data_inicio: e.target.value }))} style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>Data fim</label>
            <input type="date" value={relFiltros.data_fim} onChange={e => setRelFiltros(p => ({ ...p, data_fim: e.target.value }))} style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>Status</label>
            <select value={relFiltros.status} onChange={e => setRelFiltros(p => ({ ...p, status: e.target.value }))} style={inputStyle}>
              <option value="">Todos</option>
              {Object.entries(STATUS_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          <div>
            <label style={labelStyle}>Tipo</label>
            <select value={relFiltros.tipo} onChange={e => setRelFiltros(p => ({ ...p, tipo: e.target.value }))} style={inputStyle}>
              <option value="">Todos</option>
              {Object.entries(TIPO_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button style={btnPrimary} onClick={loadRelatorio}>
            <Filter size={13} /> Gerar Relatório
          </button>
          {isAdmin && (
            <button style={{ ...btnPrimary, background: 'linear-gradient(135deg, #7c3aed, #6d28d9)' }}
              onClick={async () => {
                try {
                  const params: any = {
                    data_inicio: relFiltros.data_inicio || undefined,
                    data_fim: relFiltros.data_fim || undefined
                  };
                  // Aplica filtro por colaborador se selecionado nos chips no topo
                  if (filtroColaborador) params.responsavel_id = filtroColaborador;
                  const res = await apiClient.getDashboardProdutividade(params);
                  setDashboardProd(res.data.data);
                } catch (err: any) {
                  console.error('Erro ao salvar', err);
                }
              }}>
              <BarChart2 size={13} /> Dashboard Produtividade {filtroColaborador && '· filtrado'}
            </button>
          )}
        </div>
      </div>

      {/* Dashboard de Produtividade (admin only) */}
      {isAdmin && dashboardProd && (
        <div style={{ ...card, padding: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--t-text-primary)' }}>
              Ranking de Produtividade — {dashboardProd.total_usuarios} colaborador(es)
            </h3>
            {dashboardProd.percepcoes?.nota_media_geral && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 11, color: 'var(--t-text-secondary)', fontWeight: 600 }}>Nota média geral:</span>
                <span style={{ fontSize: 16, fontWeight: 800, color: '#f59e0b' }}>★ {dashboardProd.percepcoes.nota_media_geral}</span>
              </div>
            )}
          </div>

          {/* Cards ranking */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12, marginBottom: 20 }}>
            {dashboardProd.ranking.map((u: any, idx: number) => {
              const cor = corColaborador(u.id);
              const medalha = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : null;
              return (
                <div key={u.id} style={{
                  ...card,
                  padding: 14, borderLeft: `4px solid ${cor}`,
                  background: idx < 3 ? `${cor}08` : '#fff'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {medalha && <span style={{ fontSize: 18 }}>{medalha}</span>}
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--t-text-primary)' }}>{u.nome}</div>
                        <div style={{ fontSize: 10, color: 'var(--t-text-secondary)' }}>{u.email}</div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 22, fontWeight: 800, color: cor }}>{u.realizadas}</div>
                      <div style={{ fontSize: 9, color: 'var(--t-text-secondary)', fontWeight: 700, textTransform: 'uppercase' }}>Realizadas</div>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginBottom: 10, fontSize: 11 }}>
                    <div><div style={{ color: 'var(--t-link)', fontWeight: 700 }}>{u.agendadas}</div><div style={{ color: 'var(--t-text-secondary)', fontSize: 9 }}>Agendadas</div></div>
                    <div><div style={{ color: '#dc2626', fontWeight: 700 }}>{u.canceladas}</div><div style={{ color: 'var(--t-text-secondary)', fontSize: 9 }}>Cancel.</div></div>
                    <div><div style={{ color: '#ea580c', fontWeight: 700 }}>{u.nao_compareceu}</div><div style={{ color: 'var(--t-text-secondary)', fontSize: 9 }}>No-show</div></div>
                    <div><div style={{ color: '#7c3aed', fontWeight: 700 }}>{u.remarcadas}</div><div style={{ color: 'var(--t-text-secondary)', fontSize: 9 }}>Remarc.</div></div>
                  </div>

                  <div style={{ display: 'flex', gap: 8, fontSize: 11, paddingTop: 8, borderTop: '1px solid var(--t-card-border)' }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ color: '#16a34a', fontWeight: 700 }}>{u.taxa_sucesso}%</div>
                      <div style={{ color: 'var(--t-text-secondary)', fontSize: 9 }}>Taxa Sucesso</div>
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ color: '#dc2626', fontWeight: 700 }}>{u.taxa_no_show}%</div>
                      <div style={{ color: 'var(--t-text-secondary)', fontSize: 9 }}>Taxa No-show</div>
                    </div>
                    {u.nota_media != null && (
                      <div style={{ flex: 1 }}>
                        <div style={{ color: '#f59e0b', fontWeight: 700 }}>★ {u.nota_media}</div>
                        <div style={{ color: 'var(--t-text-secondary)', fontSize: 9 }}>Nota Média</div>
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: 6, marginTop: 10, fontSize: 9, color: 'var(--t-text-secondary)', flexWrap: 'wrap' }}>
                    {u.reunioes > 0 && <span>🎥 {u.reunioes} Reuniões</span>}
                    {u.ligacoes > 0 && <span>📞 {u.ligacoes} Ligações</span>}
                    {u.visitas > 0 && <span>📍 {u.visitas} Visitas</span>}
                    {u.tarefas > 0 && <span>📋 {u.tarefas} Tarefas</span>}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Distribuição de percepções */}
          {dashboardProd.percepcoes?.tags && Object.keys(dashboardProd.percepcoes.tags).length > 0 && (
            <div style={{ ...card, padding: 14, marginTop: 8 }}>
              <h4 style={{ fontSize: 13, fontWeight: 700, color: 'var(--t-text-primary)', marginBottom: 10 }}>
                Percepções das reuniões (consolidado)
              </h4>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {PERCEPCAO_OPCOES.map(opt => {
                  const count = dashboardProd.percepcoes.tags[opt.value] || 0;
                  if (count === 0) return null;
                  return (
                    <span key={opt.value} style={{
                      display: 'inline-flex', alignItems: 'center', gap: 5,
                      padding: '5px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600,
                      background: opt.bg, color: opt.color, border: `1.5px solid ${opt.color}`
                    }}>
                      {opt.emoji} {opt.label} <strong>{count}</strong>
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {relatorio && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
            {[
              { label: 'Total', value: relatorio.total, icon: BarChart2, color: 'var(--t-link)' },
              { label: 'Reuniões', value: relatorio.reunioes_total, icon: Video, color: '#7c3aed' },
              { label: 'Realizadas', value: relatorio.reunioes_realizadas, icon: CheckCircle2, color: '#16a34a' },
              { label: 'Canceladas', value: relatorio.reunioes_canceladas, icon: XCircle, color: '#dc2626' },
              { label: 'Reagendadas', value: relatorio.reunioes_remarcadas, icon: RotateCcw, color: '#ea580c' },
              { label: 'Horas em reunião', value: (relatorio.duracao_total_horas || 0) + 'h', icon: Clock, color: '#0891b2' },
            ].map((k, i) => {
              const Icon = k.icon;
              return (
                <div key={i} style={{ ...card, padding: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 40, height: 40, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', background: `${k.color}18` }}>
                    <Icon size={18} color={k.color} />
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: '#4A6E8A', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{k.label}</div>
                    <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--t-text-primary)' }}>{k.value}</div>
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ ...card, overflow: 'hidden' }}>
            <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--t-card-border)' }}>
              <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--t-text-primary)' }}>Detalhamento — {relatorio.total} registro(s)</span>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ background: 'var(--t-content-bg)' }}>
                    {['Título', 'Lead', 'Tipo', 'Status', 'Data', 'Duração'].map(h => (
                      <th key={h} style={{ padding: '10px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#4A6E8A', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {relatorio.atividades.map((a: Atividade) => (
                    <tr key={a.id} style={{ borderTop: '1px solid var(--t-card-border)' }}>
                      <td style={{ padding: '10px 12px', color: 'var(--t-text-primary)', fontWeight: 500 }}>{a.titulo}</td>
                      <td style={{ padding: '10px 12px', color: '#4A6E8A' }}>{vinculoLabel(a)}</td>
                      <td style={{ padding: '10px 12px' }}><TipoBadge tipo={a.tipo} /></td>
                      <td style={{ padding: '10px 12px' }}><Badge status={a.status} /></td>
                      <td style={{ padding: '10px 12px', color: '#4A6E8A' }}>{formatDate(a.data_prevista)}</td>
                      <td style={{ padding: '10px 12px', color: '#4A6E8A' }}>{a.duracao_minutos ? `${a.duracao_minutos} min` : '—'}</td>
                    </tr>
                  ))}
                  {relatorio.atividades.length === 0 && (
                    <tr><td colSpan={6} style={{ padding: 24, textAlign: 'center', color: 'var(--t-text-secondary)' }}>Nenhum resultado</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
