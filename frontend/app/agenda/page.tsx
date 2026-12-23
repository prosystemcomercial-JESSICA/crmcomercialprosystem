'use client';

import { useState, useEffect, useCallback } from 'react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { apiClient } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import dynamic from 'next/dynamic';
import { carregandoNoLugar, carregandoSobreposto } from '@/components/ui/CarregandoParte';
import { Plus, Video, ChevronLeft, ChevronRight, Users, AlertCircle, Wifi, WifiOff, XCircle, RotateCcw, Search } from 'lucide-react';
import { ADMIN_ROLES, btnOutline, btnPrimary, card, inputStyle, STATUS_CONFIG, TIPO_CONFIG, formatTime, Modal, labelStyle, formatDateTime } from './_partes/comum';
import type { Atividade } from './_partes/comum';

// Partes da Agenda baixadas só quando abertas (23/12/2026, cartão #155 do Satelis Central).
// De início carregam só o calendário (mês/semana), o topo e os filtros.
const ListaAgenda = dynamic(() => import('./_partes/ListaAgenda'), { ssr: false, loading: carregandoNoLugar });
const RelatorioAgenda = dynamic(() => import('./_partes/RelatorioAgenda'), { ssr: false, loading: carregandoNoLugar });
const CriarAtividadeModal = dynamic(() => import('./_partes/CriarAtividadeModal'), { ssr: false, loading: carregandoSobreposto });
const ConcluirModal = dynamic(() => import('./_partes/ConcluirModal'), { ssr: false, loading: carregandoSobreposto });
const AtividadeDetail = dynamic(() => import('./_partes/AtividadeDetail').then((m) => m.AtividadeDetail), { ssr: false, loading: carregandoNoLugar });
const TranscricaoReuniao = dynamic(() => import('@/components/ui/TranscricaoReuniao').then((m) => m.TranscricaoReuniao), { ssr: false, loading: carregandoNoLugar });

export default function AgendaPage() {
  const { user } = useAuth();
  const isAdmin = ADMIN_ROLES.includes((user?.role || '').toUpperCase());

  const [atividades, setAtividades] = useState<Atividade[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'mes' | 'semana' | 'lista' | 'relatorio'>('semana');
  const [currentDate, setCurrentDate] = useState(new Date());
  const [filterStatus, setFilterStatus] = useState('');
  const [filterTipo, setFilterTipo] = useState('');
  const [search, setSearch] = useState('');
  const [googleConnected, setGoogleConnected] = useState(false);

  // Admin: filtro de agenda por colaborador
  const [colaboradores, setColaboradores] = useState<any[]>([]);
  const [filtroColaborador, setFiltroColaborador] = useState<string>(''); // '' = todos

  // Cor por colaborador (estável)
  const corColaborador = (id: string | undefined | null) => {
    if (!id) return '#94a3b8';
    const cores = ['#4B8EC8', '#16a34a', '#ea580c', '#7c3aed', '#0891b2', '#ca8a04', '#dc2626', '#0f766e'];
    const hash = id.split('').reduce((s, c) => s + c.charCodeAt(0), 0);
    return cores[hash % cores.length];
  };
  const CARGO_CURTO: Record<string, string> = {
    CEO: 'CEO',
    ADMIN: 'Admin',
    SUPERVISAO_COMERCIAL: 'Sup. Comercial',
    SUPERVISAO_TECNICA: 'Sup. Técnica',
    TECNICO_SUPORTE: 'Suporte',
    VENDEDOR: 'Vendedor',
    FINANCEIRO: 'Financeiro',
  };
  const nomeColaborador = (id: string | undefined | null) => {
    if (!id) return 'Sem responsável';
    const col = colaboradores.find((c: any) => c.id === id);
    if (!col) return 'Colaborador';
    const primeiroNome = (col.nome || col.email || '').split(' ')[0] || 'Colaborador';
    const cargo = CARGO_CURTO[(col.cargo || col.role || '').toUpperCase()] || col.cargo || '';
    return cargo ? `${primeiroNome} · ${cargo}` : primeiroNome;
  };

  const [showCreate, setShowCreate] = useState(false);
  const [showConcluir, setShowConcluir] = useState<Atividade | null>(null);
  const [showCancelar, setShowCancelar] = useState<Atividade | null>(null);
  const [showRemarcar, setShowRemarcar] = useState<Atividade | null>(null);
  const [showDetail, setShowDetail] = useState<Atividade | null>(null);

  const [formData, setFormData] = useState({
    titulo: '', tipo: 'REUNIAO', lead_id: '', descricao: '',
    resumo_reuniao: '', data_prevista: '', responsavel_id: user?.id || '',
    duracao_minutos: 60,
    convidados_ids: [] as string[],
    vinculo_tipo: 'LEAD',   // LEAD | PARCEIRO | INTERNO | MARKETING | EXTERNO | NENHUM
    vinculo_nome: '',       // ex.: "Skytef (Fiserv)", "Reunião geral"
    link_externo: '',       // link enviado pelo parceiro
  });
  const [meetLinkForm, setMeetLinkForm] = useState('');
  const [meetError, setMeetError] = useState('');
  const [showWaPreview, setShowWaPreview] = useState(false);
  const [concluirForm, setConcluirForm] = useState<{
    resultado: string; duracao_minutos: string;
    percepcao_tags: string[]; percepcao_nota: number; percepcao_observ: string;
    temperatura: string; valor_estimado: string;
  }>({ resultado: '', duracao_minutos: '', percepcao_tags: [], percepcao_nota: 0, percepcao_observ: '', temperatura: '', valor_estimado: '' });
  const [cancelarForm, setCancelarForm] = useState({ motivo_cancelamento: '' });
  const [remarcarForm, setRemarcarForm] = useState({ nova_data_remarcada: '', motivo: '' });
  const [leads, setLeads] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [creatinguMeet, setCreatingMeet] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: any = { limit: 300 };
      if (filterStatus) params.status = filterStatus;
      if (filterTipo) params.tipo = filterTipo;
      if (isAdmin && filtroColaborador) params.responsavel_id = filtroColaborador;
      const res = await apiClient.getAtividades(params);
      setAtividades(res.data.data.atividades || []);
    } catch { /* ignore */ }
    setLoading(false);
  }, [filterStatus, filterTipo, filtroColaborador, isAdmin]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    apiClient.getLeads({ limit: 200 }).then(r => setLeads(r.data.data?.leads || [])).catch(() => {});
    // Todos carregam lista de colaboradores (vendedor precisa pra convidar colegas)
    apiClient.getUsuarios()
      .then(r => setColaboradores(r.data.data?.usuarios || r.data.data || []))
      .catch(() => setColaboradores([]));
    apiClient.getGoogleStatus().then(r => setGoogleConnected(r.data.data?.connected)).catch(() => {});
    const params = new URLSearchParams(window.location.search);
    if (params.get('google_connected')) { setGoogleConnected(true); window.history.replaceState({}, '', '/agenda'); }
  }, []);

  // ── Week helpers ──────────────────────────────────────────
  const getWeekDays = () => {
    const start = new Date(currentDate);
    start.setDate(start.getDate() - start.getDay() + 1);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(d.getDate() + i);
      return d;
    });
  };

  // ── Month helpers ─────────────────────────────────────────
  const getMonthGrid = () => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    // Start from Monday
    let startDow = firstDay.getDay(); // 0=Sun
    if (startDow === 0) startDow = 7;
    const days: (Date | null)[] = [];
    for (let i = 1; i < startDow; i++) days.push(null);
    for (let d = 1; d <= lastDay.getDate(); d++) days.push(new Date(year, month, d));
    while (days.length % 7 !== 0) days.push(null);
    return days;
  };

  const weekDays = getWeekDays();
  const DAY_NAMES = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  const today = new Date();

  // Status que vão para o histórico (não aparecem mais no calendário/lista ativa)
  const STATUS_HISTORICO = ['CANCELADA', 'CLIENTE_NAO_COMPARECEU', 'REMARCADA', 'REALIZADA'];

  const atividadesForDay = (day: Date) =>
    atividades.filter(a => {
      if (!a.data_prevista) return false;
      if (STATUS_HISTORICO.includes(a.status)) return false;
      const d = new Date(a.data_prevista);
      return d.getDate() === day.getDate() && d.getMonth() === day.getMonth() && d.getFullYear() === day.getFullYear();
    });








  const handleCancelar = async () => {
    if (!showCancelar) return;
    setSaving(true);
    try {
      const id = showCancelar.id;
      const titulo = showCancelar.titulo;
      await apiClient.cancelarAtividade(id, cancelarForm.motivo_cancelamento);
      setShowCancelar(null);
      setCancelarForm({ motivo_cancelamento: '' });
      const querReagendar = window.confirm(
        `Atividade CANCELADA.\n\nDeseja reagendar "${titulo}" agora?`
      );
      if (querReagendar) {
        await handleReagendarRapido(id, titulo);
      } else {
        load();
      }
    } catch { /* ignore */ }
    setSaving(false);
  };

  const handleRemarcar = async () => {
    if (!showRemarcar) return;
    setSaving(true);
    try {
      await apiClient.remarcarAtividade(showRemarcar.id, {
        nova_data_remarcada: new Date(remarcarForm.nova_data_remarcada).toISOString(),
        motivo: remarcarForm.motivo
      });
      setShowRemarcar(null);
      setRemarcarForm({ nova_data_remarcada: '', motivo: '' });
      load();
    } catch { /* ignore */ }
    setSaving(false);
  };

  const handleConfirmar = async (id: string) => {
    await apiClient.confirmarAtividade(id);
    load();
  };

  const handleNaoCompareceu = async (id: string, titulo?: string) => {
    await apiClient.naoCompareceuAtividade(id);
    // Após marcar não compareceu, pergunta se quer reagendar agora
    const querReagendar = window.confirm(
      `Marcado como NÃO COMPARECEU.\n\nDeseja reagendar "${titulo || 'esta atividade'}" agora?`
    );
    if (querReagendar) {
      await handleReagendarRapido(id, titulo || 'Atividade');
    } else {
      load();
    }
  };

  const handleAguardarRetorno = async (id: string) => {
    await apiClient.aguardarRetornoAtividade(id);
    load();
  };

  // Reagendar com 1 clique — abre prompt simples de data
  const handleReagendarRapido = async (id: string, tituloOriginal: string) => {
    const sugestao = new Date();
    sugestao.setDate(sugestao.getDate() + 1);
    sugestao.setHours(10, 0, 0, 0);
    const sugestaoStr = sugestao.toISOString().slice(0, 16);

    const novaData = window.prompt(
      `Reagendar "${tituloOriginal}"\nInforme a nova data e hora (AAAA-MM-DD HH:MM):`,
      sugestaoStr.replace('T', ' ')
    );
    if (!novaData) return;

    try {
      const iso = new Date(novaData.replace(' ', 'T')).toISOString();
      await apiClient.reagendarRapido(id, iso);
      load();
    } catch (err: any) {
      console.error('Erro ao reagendar', err);
    }
  };

  const handleCriarMeet = async (id: string) => {
    setCreatingMeet(id);
    try {
      const res = await apiClient.criarMeetLink(id);
      if (res.data.data?.need_auth) {
        const authRes = await apiClient.getGoogleAuthUrl();
        window.location.href = authRes.data.data.auth_url;
        return;
      }
      const meetLink: string = res.data.data?.meet_link || '';
      if (meetLink) {
        setShowDetail(prev => prev?.id === id ? { ...prev, google_meet_link: meetLink } : prev);
        setAtividades(prev => prev.map(a => a.id === id ? { ...a, google_meet_link: meetLink } : a));
      }
      load();
    } catch { /* ignore */ }
    setCreatingMeet(null);
  };

  const handleGoogleConnect = async () => {
    try {
      const res = await apiClient.getGoogleAuthUrl();
      if (res.data.data?.auth_url) window.location.href = res.data.data.auth_url;
    } catch { /* ignore */ }
  };




  // Abre modal de criação pré-preenchido com o dia clicado (09:00)
  const handleDayClick = (day: Date) => {
    const dateStr = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9, 0)
      .toISOString().slice(0, 16);
    setFormData(prev => ({ ...prev, data_prevista: dateStr }));
    setMeetLinkForm('');
    setMeetError('');
    setShowWaPreview(false);
    setShowCreate(true);
  };

  // ── Navigate month/week ───────────────────────────────────
  const prevPeriod = () => {
    const d = new Date(currentDate);
    if (view === 'mes') d.setMonth(d.getMonth() - 1);
    else d.setDate(d.getDate() - 7);
    setCurrentDate(d);
  };
  const nextPeriod = () => {
    const d = new Date(currentDate);
    if (view === 'mes') d.setMonth(d.getMonth() + 1);
    else d.setDate(d.getDate() + 7);
    setCurrentDate(d);
  };

  const periodLabel = () => {
    if (view === 'mes') {
      return currentDate.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    }
    const days = getWeekDays();
    return `${days[0].toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })} – ${days[6].toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })}`;
  };

  return (
    <DashboardLayout>
      <div className="ios-tela" style={{ padding: '24px', minHeight: '100vh', background: 'var(--t-content-bg)' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 className="ios-large-title" style={{ fontSize: 22, fontWeight: 700, color: 'var(--t-text-primary)', marginBottom: 2 }}>Agenda</h1>
            <p style={{ fontSize: 13, color: '#4A6E8A' }}>Reuniões, atividades e integração com Google Calendar e WhatsApp</p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {/* Botão Google Calendar — visível apenas para administradores */}
            {isAdmin && (
              <button
                onClick={googleConnected ? undefined : handleGoogleConnect}
                style={{
                  ...btnOutline,
                  color: googleConnected ? '#16a34a' : '#4A6E8A',
                  border: `1.5px solid ${googleConnected ? '#86efac' : '#C3DCFC'}`
                }}
              >
                {googleConnected ? <Wifi size={14} /> : <WifiOff size={14} />}
                {googleConnected ? 'Google Conectado' : 'Conectar Google'}
              </button>
            )}
            {!isAdmin && googleConnected && (
              <span style={{ fontSize: 12, color: '#16a34a', display: 'flex', alignItems: 'center', gap: 4 }}>
                <Wifi size={13} /> Google Ativo
              </span>
            )}
            <button style={btnPrimary} onClick={() => setShowCreate(true)}>
              <Plus size={14} /> Nova Atividade
            </button>
          </div>
        </div>

        {/* Filtro de colaborador — apenas Admin */}
        {isAdmin && colaboradores.length > 0 && (
          <div style={{ ...card, padding: '10px 14px', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <Users size={14} color="#4B8EC8" />
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--t-link)', marginRight: 6 }}>Filtrar por colaborador:</span>
            <button onClick={() => setFiltroColaborador('')}
              style={{
                padding: '5px 12px', borderRadius: 20, fontSize: 12, fontWeight: 600,
                background: filtroColaborador === '' ? '#4B8EC8' : '#fff',
                color: filtroColaborador === '' ? '#fff' : '#4B8EC8',
                border: '1.5px solid #4B8EC8', cursor: 'pointer'
              }}>
              Todos ({atividades.length})
            </button>
            {colaboradores.filter((c: any) => c.id !== 'user-jessica' || c.status !== 'INATIVO').map((col: any) => {
              const ativo = filtroColaborador === col.id;
              // Cor estável por hash do id
              const cores = ['#4B8EC8', '#16a34a', '#ea580c', '#7c3aed', '#0891b2', '#ca8a04', '#dc2626', '#0f766e'];
              const hash = (col.id || '').split('').reduce((s: number, c: string) => s + c.charCodeAt(0), 0);
              const cor = cores[hash % cores.length];
              return (
                <button key={col.id} onClick={() => setFiltroColaborador(col.id)}
                  style={{
                    padding: '5px 12px', borderRadius: 20, fontSize: 12, fontWeight: 600,
                    background: ativo ? cor : '#fff',
                    color: ativo ? '#fff' : cor,
                    border: `1.5px solid ${cor}`, cursor: 'pointer',
                    display: 'inline-flex', alignItems: 'center', gap: 5
                  }}>
                  <span style={{ width: 6, height: 6, borderRadius: 50, background: ativo ? '#fff' : cor }} />
                  {nomeColaborador(col.id)}
                </button>
              );
            })}
          </div>
        )}

        {/* View tabs + filters */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', gap: 4, background: '#E8F0F8', borderRadius: 8, padding: 4 }}>
            {(['mes', 'semana', 'lista', 'relatorio'] as const).map(v => (
              <button key={v} onClick={() => setView(v)}
                style={{
                  padding: '6px 14px', borderRadius: 6, fontSize: 13, fontWeight: 600,
                  border: 'none', cursor: 'pointer',
                  background: view === v ? '#fff' : 'transparent',
                  color: view === v ? '#4B8EC8' : '#4A6E8A',
                  boxShadow: view === v ? '0 1px 3px rgba(0,0,0,0.08)' : 'none'
                }}>
                {v === 'mes' ? 'Mês' : v === 'semana' ? 'Semana' : v === 'lista' ? 'Lista' : 'Relatório'}
              </button>
            ))}
          </div>

          {view !== 'relatorio' && (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              {view === 'lista' && (
                <div style={{ position: 'relative' }}>
                  <Search size={14} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: 'var(--t-text-secondary)' }} />
                  <input placeholder="Buscar..." value={search} onChange={e => setSearch(e.target.value)}
                    style={{ ...inputStyle, paddingLeft: 28, width: 180 }} />
                </div>
              )}
              <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
                style={{ ...inputStyle, width: 'auto' }}>
                <option value="">Todos os status</option>
                {Object.entries(STATUS_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
              <select value={filterTipo} onChange={e => setFilterTipo(e.target.value)}
                style={{ ...inputStyle, width: 'auto' }}>
                <option value="">Todos os tipos</option>
                {Object.entries(TIPO_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
          )}
        </div>

        {/* ── MÊS VIEW ── */}
        {(view === 'mes' || view === 'semana') && (
          <div style={card}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid var(--t-card-border)' }}>
              <button onClick={prevPeriod} style={{ ...btnOutline, padding: '6px 12px' }}>
                <ChevronLeft size={14} />
              </button>
              <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--t-text-primary)', textTransform: 'capitalize' }}>
                {periodLabel()}
              </span>
              <button onClick={nextPeriod} style={{ ...btnOutline, padding: '6px 12px' }}>
                <ChevronRight size={14} />
              </button>
            </div>

            {/* Day headers */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', borderBottom: '1px solid var(--t-card-border)' }}>
              {DAY_NAMES.map((name, i) => (
                <div key={i} style={{
                  padding: '8px 6px', textAlign: 'center',
                  borderRight: i < 6 ? '1px solid #EBF4FF' : 'none'
                }}>
                  <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--t-text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{name}</span>
                </div>
              ))}
            </div>

            {view === 'semana' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', minHeight: 400 }}>
                {weekDays.map((day, i) => {
                  const dayAtividades = atividadesForDay(day);
                  const isToday = day.toDateString() === today.toDateString();
                  return (
                    <div key={i} style={{
                      borderRight: i < 6 ? '1px solid #EBF4FF' : 'none',
                      padding: '8px 6px', background: isToday ? '#FAFCFF' : 'transparent',
                      minHeight: 400, cursor: 'pointer', position: 'relative'
                    }}
                      onClick={() => handleDayClick(day)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 6, gap: 4 }}>
                        <div style={{
                          width: 28, height: 28, borderRadius: '50%',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: 13, fontWeight: 700,
                          background: isToday ? '#4B8EC8' : 'transparent',
                          color: isToday ? '#fff' : '#0D2238'
                        }}>{day.getDate()}</div>
                        <Plus size={12} color="#4B8EC8" style={{ opacity: 0.5 }} />
                      </div>
                      {dayAtividades.map(a => {
                        const cfg = TIPO_CONFIG[a.tipo] || TIPO_CONFIG.OUTRO;
                        const sCfg = STATUS_CONFIG[a.status] || STATUS_CONFIG.PENDENTE;
                        const Icon = cfg.icon;
                        return (
                          <div key={a.id} onClick={e => { e.stopPropagation(); setShowDetail(a); }}
                            style={{ marginBottom: 6, padding: '6px 8px', borderRadius: 8, cursor: 'pointer', background: cfg.bg, border: `1.5px solid ${sCfg.border}` }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 2 }}>
                              <Icon size={11} color={cfg.color} />
                              <span style={{ fontSize: 10, fontWeight: 600, color: cfg.color }}>{formatTime(a.data_prevista)}</span>
                            </div>
                            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--t-text-primary)', lineHeight: 1.3 }} title={a.titulo}>
                              {a.titulo.length > 22 ? a.titulo.slice(0, 22) + '…' : a.titulo}
                            </div>
                            {a.lead && <div style={{ fontSize: 10, color: '#4A6E8A' }}>{a.lead.nome}</div>}
                            {/* Etiqueta de colaborador (só admin) */}
                            {isAdmin && (a.responsavel_id || a.created_by) && (() => {
                              const cid = a.responsavel_id || a.created_by;
                              return (
                                <div style={{
                                  display: 'inline-flex', alignItems: 'center', gap: 3, marginTop: 2,
                                  fontSize: 9, fontWeight: 600,
                                  padding: '1px 5px', borderRadius: 6,
                                  background: corColaborador(cid) + '20',
                                  color: corColaborador(cid),
                                  border: `1px solid ${corColaborador(cid)}`
                                }}>
                                  <span style={{ width: 4, height: 4, borderRadius: 50, background: corColaborador(cid) }} />
                                  {nomeColaborador(cid).split(' · ')[0].slice(0, 10)}
                                </div>
                              );
                            })()}
                            {a.google_meet_link && (
                              <a href={a.google_meet_link} target="_blank" rel="noreferrer"
                                onClick={e => e.stopPropagation()}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 3, marginTop: 3, fontSize: 10, color: 'var(--t-link)', textDecoration: 'none' }}>
                                <Video size={9} /> Meet
                              </a>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}

            {view === 'mes' && (() => {
              const grid = getMonthGrid();
              return (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)' }}>
                  {grid.map((day, i) => {
                    if (!day) return (
                      <div key={i} style={{
                        borderRight: i % 7 < 6 ? '1px solid #EBF4FF' : 'none',
                        borderBottom: '1px solid var(--t-card-border)',
                        minHeight: 90, background: '#FAFAFA'
                      }} />
                    );
                    const dayAtividades = atividadesForDay(day);
                    const isToday = day.toDateString() === today.toDateString();
                    const isCurrentMonth = day.getMonth() === currentDate.getMonth();
                    return (
                      <div key={i} style={{
                        borderRight: i % 7 < 6 ? '1px solid #EBF4FF' : 'none',
                        borderBottom: '1px solid var(--t-card-border)',
                        padding: '6px 5px', minHeight: 90, cursor: 'pointer',
                        background: isToday ? '#FAFCFF' : isCurrentMonth ? '#fff' : '#FAFAFA'
                      }}
                        onClick={() => handleDayClick(day)}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 2, marginBottom: 4 }}>
                          <div style={{
                            width: 24, height: 24, borderRadius: '50%',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: 12, fontWeight: isToday ? 700 : 500,
                            background: isToday ? '#4B8EC8' : 'transparent',
                            color: isToday ? '#fff' : isCurrentMonth ? '#0D2238' : '#C3DCFC'
                          }}>{day.getDate()}</div>
                          {isCurrentMonth && <Plus size={10} color="#4B8EC8" style={{ opacity: 0.4 }} />}
                        </div>
                        {dayAtividades.slice(0, 3).map(a => {
                          const cfg = TIPO_CONFIG[a.tipo] || TIPO_CONFIG.OUTRO;
                          return (
                            <div key={a.id} onClick={e => { e.stopPropagation(); setShowDetail(a); }}
                              style={{
                                marginBottom: 2, padding: '2px 5px', borderRadius: 4, cursor: 'pointer',
                                background: cfg.bg, fontSize: 10, fontWeight: 600,
                                color: cfg.color, lineHeight: 1.4,
                                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
                              }} title={a.titulo}>
                              {formatTime(a.data_prevista)} {a.titulo}
                            </div>
                          );
                        })}
                        {dayAtividades.length > 3 && (
                          <div style={{ fontSize: 10, color: 'var(--t-text-secondary)', fontWeight: 600 }}>+{dayAtividades.length - 3} mais</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        )}

        {/* ── LISTA VIEW (carregada sob demanda: _partes/ListaAgenda.tsx) ── */}
        {view === 'lista' && <ListaAgenda isAdmin={isAdmin} atividades={atividades} loading={loading} search={search} corColaborador={corColaborador} nomeColaborador={nomeColaborador} setShowConcluir={setShowConcluir} setShowCancelar={setShowCancelar} setShowRemarcar={setShowRemarcar} setShowDetail={setShowDetail} setConcluirForm={setConcluirForm} creatinguMeet={creatinguMeet} STATUS_HISTORICO={STATUS_HISTORICO} handleConfirmar={handleConfirmar} handleReagendarRapido={handleReagendarRapido} handleCriarMeet={handleCriarMeet} />}

        {/* ── RELATÓRIO VIEW (carregada sob demanda: _partes/RelatorioAgenda.tsx) ── */}
        {view === 'relatorio' && <RelatorioAgenda isAdmin={isAdmin} filtroColaborador={filtroColaborador} corColaborador={corColaborador} />}
      </div>

      {/* ══ MODAL: Create (carregada sob demanda: _partes/CriarAtividadeModal.tsx) ══ */}
      {showCreate && <CriarAtividadeModal user={user} colaboradores={colaboradores} corColaborador={corColaborador} nomeColaborador={nomeColaborador} showCreate={showCreate} setShowCreate={setShowCreate} formData={formData} setFormData={setFormData} meetLinkForm={meetLinkForm} setMeetLinkForm={setMeetLinkForm} meetError={meetError} setMeetError={setMeetError} showWaPreview={showWaPreview} setShowWaPreview={setShowWaPreview} leads={leads} setLeads={setLeads} saving={saving} setSaving={setSaving} load={load} />}

      {/* ══ MODAL: Concluir (carregada sob demanda: _partes/ConcluirModal.tsx) ══ */}
      {showConcluir && <ConcluirModal showConcluir={showConcluir} setShowConcluir={setShowConcluir} concluirForm={concluirForm} setConcluirForm={setConcluirForm} saving={saving} setSaving={setSaving} load={load} />}

      {/* ══ MODAL: Cancelar ══════════════════════════════════════ */}
      {showCancelar && (
        <Modal title="Cancelar Atividade" onClose={() => setShowCancelar(null)}>
          <div style={{ marginBottom: 12, padding: 12, background: '#fef2f2', borderRadius: 8, border: '1px solid #fca5a5' }}>
            <div style={{ fontSize: 13, color: '#dc2626', display: 'flex', alignItems: 'center', gap: 6 }}>
              <AlertCircle size={14} /> Esta ação marcará a atividade como cancelada.
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label style={labelStyle}>Motivo do Cancelamento *</label>
              <textarea value={cancelarForm.motivo_cancelamento}
                onChange={e => setCancelarForm({ motivo_cancelamento: e.target.value })}
                rows={3} style={{ ...inputStyle, resize: 'vertical' }}
                placeholder="Ex: Cliente solicitou cancelamento..." />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
              <button style={btnOutline} onClick={() => setShowCancelar(null)}>Voltar</button>
              <button style={{ ...btnPrimary, background: 'linear-gradient(135deg, #dc2626, #b91c1c)' }}
                onClick={handleCancelar} disabled={saving || !cancelarForm.motivo_cancelamento}>
                <XCircle size={13} /> {saving ? '...' : 'Cancelar Atividade'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* ══ MODAL: Remarcar ══════════════════════════════════════ */}
      {showRemarcar && (
        <Modal title="Reagendar Atividade" onClose={() => setShowRemarcar(null)}>
          <div style={{ marginBottom: 12, padding: 12, background: '#f5f3ff', borderRadius: 8 }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--t-text-primary)' }}>{showRemarcar.titulo}</div>
            {showRemarcar.data_prevista && (
              <div style={{ fontSize: 12, color: '#4A6E8A', marginTop: 2 }}>
                Data atual: {formatDateTime(showRemarcar.data_prevista)}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label style={labelStyle}>Nova Data e Hora *</label>
              <input type="datetime-local" value={remarcarForm.nova_data_remarcada}
                onChange={e => setRemarcarForm(p => ({ ...p, nova_data_remarcada: e.target.value }))}
                style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle}>Motivo do Reagendamento</label>
              <textarea value={remarcarForm.motivo}
                onChange={e => setRemarcarForm(p => ({ ...p, motivo: e.target.value }))}
                rows={2} style={{ ...inputStyle, resize: 'vertical' }}
                placeholder="Ex: Conflito de agenda..." />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
              <button style={btnOutline} onClick={() => setShowRemarcar(null)}>Cancelar</button>
              <button style={{ ...btnPrimary, background: 'linear-gradient(135deg, #7c3aed, #6d28d9)' }}
                onClick={handleRemarcar} disabled={saving || !remarcarForm.nova_data_remarcada}>
                <RotateCcw size={13} /> {saving ? '...' : 'Reagendar'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* ══ MODAL: Detail ════════════════════════════════════════ */}
      {showDetail && (
        <Modal title="Detalhes da Atividade" onClose={() => setShowDetail(null)} wide>
          <AtividadeDetail
            atividade={showDetail}
            onConcluir={() => {
              setConcluirForm(p => ({
                ...p,
                temperatura: showDetail?.lead?.temperatura || '',
                valor_estimado: showDetail?.lead?.valor_estimado != null ? String(showDetail.lead.valor_estimado) : '',
              }));
              setShowDetail(null);
              setShowConcluir(showDetail);
            }}
            onCancelar={() => { setShowDetail(null); setShowCancelar(showDetail); }}
            onRemarcar={() => { setShowDetail(null); setShowRemarcar(showDetail); }}
            onCriarMeet={() => handleCriarMeet(showDetail.id)}
            onConfirmar={() => { handleConfirmar(showDetail.id); setShowDetail(null); }}
            onNaoCompareceu={() => { handleNaoCompareceu(showDetail.id, showDetail.titulo); setShowDetail(null); }}
            onAguardarRetorno={() => { handleAguardarRetorno(showDetail.id); setShowDetail(null); }}
            creatinguMeet={creatinguMeet === showDetail.id}
          />
          {/* Transcrição — visível para reuniões */}
          {showDetail.tipo === 'REUNIAO' && (
            <TranscricaoReuniao
              atividadeId={showDetail.id}
              transcricaoInicial={(showDetail as any).transcricao || ''}
              origemInicial={(showDetail as any).transcricao_origem}
              onSalvar={async (texto, origem) => {
                await apiClient.updateAtividade(showDetail.id, { transcricao: texto, transcricao_origem: origem });
                setShowDetail({ ...showDetail, transcricao: texto, transcricao_origem: origem } as any);
                load();
              }}
            />
          )}
        </Modal>
      )}
    </DashboardLayout>
  );
}
