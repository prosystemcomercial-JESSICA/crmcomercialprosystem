'use client';

// Aba "Satisfação (CSAT)" do Portal Técnico (só gestão).
// Separada da página do Portal Técnico em 23/12/2026 (cartão #155): só é baixada quando a aba é aberta.

import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import {
  Wrench, Rocket, Headphones, CalendarCheck, Clock,
  CheckCircle, X, Loader2, FileText, Briefcase, Coins, BookOpen,
  Copy, Check, AlertTriangle, User, MessageSquare, Send, ChevronDown,
  BarChart2, Timer, ShieldAlert, PhoneCall, Mail, Zap,
  LayoutGrid, RefreshCw, Printer, Building2, ArrowRight, Plus,
  Star, Database, BookMarked, ThumbsUp, ThumbsDown, Edit3, Trash2, FolderOpen, Eye, Globe,
} from 'lucide-react';
import { Kpi } from './comum';

export default function AbaCsat() {
  const [csatMetricas, setCsatMetricas] = useState<any>(null);
  const [csatSurveys, setCsatSurveys] = useState<any[]>([]);
  const [csatLoading, setCsatLoading] = useState(false);
  const [csatView, setCsatView] = useState<'dashboard' | 'lista'>('dashboard');

  const loadCsat = useCallback(async () => {
    setCsatLoading(true);
    try {
      const [metR, surR] = await Promise.all([
        apiClient.getCsatMetricas(),
        apiClient.getCsatSurveys({ limit: 50 }),
      ]);
      setCsatMetricas(metR.data?.data || null);
      setCsatSurveys(surR.data?.data?.surveys || []);
    } catch { /* ignore */ } finally { setCsatLoading(false); }
  }, []);

  useEffect(() => { loadCsat(); }, []);

  return (
    <div>
      {/* Sub-nav */}
      <div style={{ display: 'flex', gap: 1, marginBottom: 20, background: 'var(--t-card-bg)', border: '1px solid var(--t-card-border)', borderRadius: 6, padding: 3, width: 'fit-content' }}>
        {([['dashboard', 'Dashboard', BarChart2], ['lista', 'Respostas', FileText]] as const).map(([v, l, Icon]) => (
          <button key={v} onClick={() => setCsatView(v)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px', borderRadius: 6, fontSize: 12, fontWeight: 600, border: 'none', cursor: 'pointer', background: csatView === v ? '#7c3aed' : 'transparent', color: csatView === v ? '#fff' : 'var(--t-text-muted)' }}>
            <Icon size={13} />{l}
          </button>
        ))}
      </div>

      {csatLoading ? (
        <div style={{ textAlign: 'center', padding: 48 }}><Loader2 size={24} className="animate-spin" style={{ color: '#7c3aed', margin: '0 auto' }} /></div>
      ) : csatView === 'dashboard' ? (
        <div>
          {!csatMetricas || csatMetricas.total === 0 ? (
            <div style={{ textAlign: 'center', padding: 48, color: 'var(--t-text-muted)' }}>
              <Star size={32} style={{ margin: '0 auto 12px', opacity: 0.3 }} />
              <p style={{ fontSize: 14 }}>Nenhuma pesquisa de satisfação enviada ainda.</p>
              <p style={{ fontSize: 12, marginTop: 6 }}>As pesquisas são criadas automaticamente ao fechar um ticket.</p>
            </div>
          ) : (
            <div>
              {/* KPIs */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 24 }}>
                <Kpi label="Total enviadas"    value={csatMetricas.total}          color="#7c3aed" icon={Send} />
                <Kpi label="Respondidas"       value={csatMetricas.respondidos}     color="#16a34a" icon={Check} />
                <Kpi label="Taxa de resposta"  value={`${csatMetricas.taxa_resposta}%`} color="#0891b2" icon={BarChart2} />
                <Kpi label="Nota média"        value={csatMetricas.media ? `${csatMetricas.media.toFixed(1)} ★` : '—'} color="#f59e0b" icon={Star} />
              </div>
              {/* Distribuição de notas */}
              <div style={{ background: 'var(--t-card-bg)', border: '1px solid var(--t-card-border)', borderRadius: 6, padding: '20px 24px', marginBottom: 16 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--t-text-muted)', marginBottom: 14 }}>DISTRIBUIÇÃO DE NOTAS</div>
                {csatMetricas.distribuicao?.map((d: any) => (
                  <div key={d.nota} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                    <div style={{ display: 'flex', gap: 2, width: 80 }}>
                      {Array.from({ length: 5 }).map((_, i) => <Star key={i} size={12} fill={i < d.nota ? '#f59e0b' : 'none'} color={i < d.nota ? '#f59e0b' : 'var(--t-card-border)'} />)}
                    </div>
                    <div style={{ flex: 1, height: 8, background: 'var(--t-content-bg)', borderRadius: 99, overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${csatMetricas.respondidos > 0 ? (d.qtd / csatMetricas.respondidos) * 100 : 0}%`, background: '#f59e0b', borderRadius: 99 }} />
                    </div>
                    <span style={{ fontSize: 12, color: 'var(--t-text-secondary)', width: 24, textAlign: 'right' }}>{d.qtd}</span>
                  </div>
                ))}
              </div>
              {/* Últimas respostas com comentário */}
              {csatMetricas.respostas?.filter((r: any) => r.comentario).length > 0 && (
                <div style={{ background: 'var(--t-card-bg)', border: '1px solid var(--t-card-border)', borderRadius: 6, padding: '20px 24px' }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--t-text-muted)', marginBottom: 14 }}>COMENTÁRIOS RECENTES</div>
                  {csatMetricas.respostas.filter((r: any) => r.comentario).slice(0, 5).map((r: any, i: number) => (
                    <div key={i} style={{ padding: '10px 0', borderBottom: i < 4 ? '1px solid var(--t-card-border)' : 'none' }}>
                      <div style={{ display: 'flex', gap: 2, marginBottom: 4 }}>
                        {Array.from({ length: 5 }).map((_, j) => <Star key={j} size={11} fill={j < r.nota ? '#f59e0b' : 'none'} color={j < r.nota ? '#f59e0b' : 'var(--t-card-border)'} />)}
                      </div>
                      <p style={{ fontSize: 13, color: 'var(--t-text-primary)', margin: '0 0 4px' }}>{r.comentario}</p>
                      <span style={{ fontSize: 11, color: 'var(--t-text-muted)' }}>{r.respondido_at ? new Date(r.respondido_at).toLocaleDateString('pt-BR') : ''} · {r.tipo}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* ── LISTA DE SURVEYS ── */
        <div style={{ background: 'var(--t-card-bg)', border: '1px solid var(--t-card-border)', borderRadius: 6, overflow: 'hidden' }}>
          <table className="w-full text-sm">
            <thead>
              <tr style={{ background: 'var(--t-content-bg)' }}>
                {['Tipo', 'Cliente', 'Nota', 'Status', 'Enviado em', 'Expiração'].map(h => (
                  <th key={h} style={{ padding: '10px 14px', fontSize: 11, color: 'var(--t-text-muted)', fontWeight: 700, textAlign: 'left' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {csatSurveys.map((s: any, i: number) => (
                <tr key={s.id} style={{ borderTop: '1px solid var(--t-card-border)', background: i % 2 === 0 ? 'transparent' : 'var(--t-content-bg)' }}>
                  <td style={{ padding: '10px 14px' }}><span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 99, background: s.tipo === 'TICKET' ? 'rgba(124,58,237,0.1)' : 'rgba(8,145,178,0.1)', color: s.tipo === 'TICKET' ? '#7c3aed' : '#0891b2', fontWeight: 600 }}>{s.tipo}</span></td>
                  <td style={{ padding: '10px 14px', fontSize: 13, color: 'var(--t-text-primary)' }}>{s.cliente_nome || '—'}</td>
                  <td style={{ padding: '10px 14px' }}>
                    {s.nota ? <div style={{ display: 'flex', gap: 1 }}>{Array.from({ length: 5 }).map((_, j) => <Star key={j} size={12} fill={j < s.nota ? '#f59e0b' : 'none'} color={j < s.nota ? '#f59e0b' : 'var(--t-card-border)'} />)}</div> : <span style={{ fontSize: 11, color: 'var(--t-text-muted)' }}>—</span>}
                  </td>
                  <td style={{ padding: '10px 14px' }}><span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 99, fontWeight: 600, color: s.status === 'RESPONDIDO' ? '#16a34a' : s.status === 'EXPIRADO' ? '#9ca3af' : '#a16207', background: s.status === 'RESPONDIDO' ? 'rgba(22,163,74,0.1)' : s.status === 'EXPIRADO' ? 'rgba(148,163,184,0.1)' : 'rgba(234,179,8,0.1)' }}>{s.status}</span></td>
                  <td style={{ padding: '10px 14px', fontSize: 12, color: 'var(--t-text-muted)' }}>{new Date(s.created_at).toLocaleDateString('pt-BR')}</td>
                  <td style={{ padding: '10px 14px', fontSize: 12, color: 'var(--t-text-muted)' }}>{new Date(s.expira_at).toLocaleDateString('pt-BR')}</td>
                </tr>
              ))}
              {csatSurveys.length === 0 && <tr><td colSpan={6} style={{ textAlign: 'center', padding: 32, color: 'var(--t-text-muted)', fontSize: 13 }}>Nenhuma pesquisa enviada</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
