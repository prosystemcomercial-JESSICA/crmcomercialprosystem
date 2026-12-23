'use client';

// Vista "Lista" da Agenda (atividades ativas, histórico e métricas).
// Separada da página em 23/12/2026 (cartão #155): só é baixada quando a vista é aberta.

import React from 'react';
import { Clock, Video, Check, CheckCircle2, XCircle, RotateCcw, CalendarDays } from 'lucide-react';
import { Atividade, TIPO_CONFIG, Badge, TipoBadge, formatDateTime, card, btnOutline, FormConcluir } from './comum';

export interface ListaAgendaProps {
  isAdmin: boolean;
  atividades: Atividade[];
  loading: boolean;
  search: string;
  corColaborador: (id: string | undefined | null) => string;
  nomeColaborador: (id: string | undefined | null) => string;
  setShowConcluir: React.Dispatch<React.SetStateAction<Atividade | null>>;
  setShowCancelar: React.Dispatch<React.SetStateAction<Atividade | null>>;
  setShowRemarcar: React.Dispatch<React.SetStateAction<Atividade | null>>;
  setShowDetail: React.Dispatch<React.SetStateAction<Atividade | null>>;
  setConcluirForm: React.Dispatch<React.SetStateAction<FormConcluir>>;
  creatinguMeet: string | null;
  STATUS_HISTORICO: string[];
  handleConfirmar: (id: string) => Promise<void>;
  handleReagendarRapido: (id: string, tituloOriginal: string) => Promise<void>;
  handleCriarMeet: (id: string) => Promise<void>;
}

export default function ListaAgenda(p: ListaAgendaProps) {
  const { isAdmin, atividades, loading, search, corColaborador, nomeColaborador, setShowConcluir, setShowCancelar, setShowRemarcar, setShowDetail, setConcluirForm, creatinguMeet, STATUS_HISTORICO, handleConfirmar, handleReagendarRapido, handleCriarMeet } = p;
  const matchesSearch = (a: any) => {
    if (!search) return true;
    const s = search.toLowerCase();
    return a.titulo.toLowerCase().includes(s) || (a.lead?.nome?.toLowerCase().includes(s) ?? false) || (a.lead?.empresa?.toLowerCase().includes(s) ?? false);
  };
  // Lista principal — só ativas (PENDENTE/CONFIRMADA/AGUARDANDO_RETORNO)
  const filteredLista = atividades.filter(a =>
    !STATUS_HISTORICO.includes(a.status) && matchesSearch(a)
  );
  // Histórico — canceladas, não compareceu, remarcadas e realizadas
  const filteredProblemas = atividades.filter(a =>
    STATUS_HISTORICO.includes(a.status) && matchesSearch(a)
  );
  // Métricas
  const metricas = {
    agendadas: atividades.filter(a => ['PENDENTE', 'CONFIRMADA'].includes(a.status)).length,
    realizadas: atividades.filter(a => a.status === 'REALIZADA').length,
    canceladas: atividades.filter(a => a.status === 'CANCELADA').length,
    naoCompareceu: atividades.filter(a => a.status === 'CLIENTE_NAO_COMPARECEU').length,
  };
  const totalConcluidas = metricas.realizadas + metricas.canceladas + metricas.naoCompareceu;
  const taxaSucesso = totalConcluidas > 0 ? Math.round((metricas.realizadas / totalConcluidas) * 100) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {/* Métricas resumo */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 10, marginBottom: 8 }}>
        <div style={{ ...card, padding: '12px 14px', borderLeft: '3px solid #4B8EC8' }}>
          <div style={{ fontSize: 10, color: 'var(--t-text-secondary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5 }}>Agendadas</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--t-text-primary)', marginTop: 2 }}>{metricas.agendadas}</div>
        </div>
        <div style={{ ...card, padding: '12px 14px', borderLeft: '3px solid #16a34a' }}>
          <div style={{ fontSize: 10, color: 'var(--t-text-secondary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5 }}>Realizadas</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: '#16a34a', marginTop: 2 }}>{metricas.realizadas}</div>
        </div>
        <div style={{ ...card, padding: '12px 14px', borderLeft: '3px solid #dc2626' }}>
          <div style={{ fontSize: 10, color: 'var(--t-text-secondary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5 }}>Canceladas</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: '#dc2626', marginTop: 2 }}>{metricas.canceladas}</div>
        </div>
        <div style={{ ...card, padding: '12px 14px', borderLeft: '3px solid #ea580c' }}>
          <div style={{ fontSize: 10, color: 'var(--t-text-secondary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5 }}>Não Compareceu</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: '#ea580c', marginTop: 2 }}>{metricas.naoCompareceu}</div>
        </div>
        <div style={{ ...card, padding: '12px 14px', borderLeft: '3px solid #7c3aed' }}>
          <div style={{ fontSize: 10, color: 'var(--t-text-secondary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5 }}>Taxa Sucesso</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: '#7c3aed', marginTop: 2 }}>{taxaSucesso}%</div>
        </div>
      </div>

      {loading && <div style={{ textAlign: 'center', padding: 40, color: 'var(--t-text-secondary)' }}>Carregando...</div>}
      {!loading && filteredLista.length === 0 && filteredProblemas.length === 0 && (
        <div style={{ ...card, padding: 40, textAlign: 'center', color: 'var(--t-text-secondary)' }}>
          <CalendarDays size={32} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
          <p>Nenhuma atividade encontrada</p>
        </div>
      )}
      {filteredLista.map(a => {
        const cfg = TIPO_CONFIG[a.tipo] || TIPO_CONFIG.OUTRO;
        const Icon = cfg.icon;
        const isActive = a.status === 'PENDENTE' || a.status === 'CONFIRMADA';
        return (
          <div key={a.id} style={{ ...card, padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ width: 40, height: 40, borderRadius: 10, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: cfg.bg }}>
              <Icon size={18} color={cfg.color} />
            </div>
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--t-text-primary)' }}>{a.titulo}</span>
                <Badge status={a.status} />
                <TipoBadge tipo={a.tipo} />
                {/* Etiqueta colorida do colaborador (só admin) */}
                {isAdmin && (a.responsavel_id || a.created_by) && (() => {
                  const cid = a.responsavel_id || a.created_by;
                  return (
                    <span style={{
                      display: 'inline-flex', alignItems: 'center', gap: 4,
                      fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 20,
                      background: corColaborador(cid) + '20',
                      color: corColaborador(cid),
                      border: `1px solid ${corColaborador(cid)}`
                    }}>
                      <span style={{ width: 6, height: 6, borderRadius: 50, background: corColaborador(cid) }} />
                      {nomeColaborador(cid)}
                    </span>
                  );
                })()}
              </div>
              <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                {a.lead && <span style={{ fontSize: 12, color: '#4A6E8A' }}>{a.lead.nome}{a.lead.empresa ? ` · ${a.lead.empresa}` : ''}</span>}
                {a.data_prevista && (
                  <span style={{ fontSize: 12, color: 'var(--t-text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Clock size={11} /> {formatDateTime(a.data_prevista)}
                  </span>
                )}
                {a.google_meet_link && (
                  <a href={a.google_meet_link} target="_blank" rel="noreferrer"
                    style={{ fontSize: 12, color: 'var(--t-link)', display: 'flex', alignItems: 'center', gap: 4, textDecoration: 'none' }}>
                    <Video size={11} /> Link Meet
                  </a>
                )}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexShrink: 0, flexWrap: 'wrap' }}>
              {isActive && a.tipo === 'REUNIAO' && !a.google_meet_link && (
                <button onClick={() => handleCriarMeet(a.id)} disabled={creatinguMeet === a.id}
                  style={{ ...btnOutline, padding: '5px 10px', fontSize: 12 }}>
                  <Video size={12} />{creatinguMeet === a.id ? '...' : 'Meet'}
                </button>
              )}
              {isActive && a.status === 'PENDENTE' && (
                <button onClick={() => handleConfirmar(a.id)} style={{ ...btnOutline, padding: '5px 10px', fontSize: 12 }}>
                  <Check size={12} /> Confirmar
                </button>
              )}
              {isActive && (
                <>
                  <button onClick={() => {
                    setConcluirForm(p => ({
                      ...p,
                      temperatura: a.lead?.temperatura || '',
                      valor_estimado: a.lead?.valor_estimado != null ? String(a.lead.valor_estimado) : '',
                    }));
                    setShowConcluir(a);
                  }} style={{ ...btnOutline, padding: '5px 10px', fontSize: 12, color: '#16a34a', border: '1.5px solid #86efac' }}>
                    <CheckCircle2 size={12} />
                  </button>
                  <button onClick={() => setShowRemarcar(a)} style={{ ...btnOutline, padding: '5px 10px', fontSize: 12, color: '#7c3aed', border: '1.5px solid #c4b5fd' }}>
                    <RotateCcw size={12} />
                  </button>
                  <button onClick={() => setShowCancelar(a)} style={{ ...btnOutline, padding: '5px 10px', fontSize: 12, color: '#dc2626', border: '1.5px solid #fca5a5' }}>
                    <XCircle size={12} />
                  </button>
                </>
              )}
              <button onClick={() => setShowDetail(a)} style={{ ...btnOutline, padding: '5px 10px', fontSize: 12 }}>
                Ver
              </button>
            </div>
          </div>
        );
      })}

      {/* ── Seção VERMELHA — Canceladas / Não Compareceu ── */}
      {filteredProblemas.length > 0 && (
        <div style={{ marginTop: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <div style={{ width: 4, height: 22, background: '#64748b', borderRadius: 2 }} />
            <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--t-text-primary)' }}>
              Histórico — realizadas, canceladas, não compareceu e reagendadas ({filteredProblemas.length})
            </h3>
          </div>
          {filteredProblemas.map(a => {
            const cfg = TIPO_CONFIG[a.tipo] || TIPO_CONFIG.OUTRO;
            const Icon = cfg.icon;
            const statusLabel = a.status === 'CANCELADA' ? '✗ Cancelada'
              : a.status === 'CLIENTE_NAO_COMPARECEU' ? '✗ Não compareceu'
              : a.status === 'REALIZADA' ? '✓ Concluída'
              : '↻ Reagendada';
            // Cores: REALIZADA verde, REMARCADA roxa, demais vermelhas
            const statusCor = a.status === 'REALIZADA' ? '#16a34a'
              : a.status === 'REMARCADA' ? '#7c3aed'
              : '#dc2626';
            const statusBg = a.status === 'REALIZADA' ? '#dcfce7'
              : a.status === 'REMARCADA' ? '#f5f3ff'
              : '#fee2e2';
            const cardBg = a.status === 'REALIZADA' ? '#f0fdf4'
              : a.status === 'REMARCADA' ? '#faf5ff'
              : '#fef2f2';
            const cardBorder = a.status === 'REALIZADA' ? '#86efac'
              : a.status === 'REMARCADA' ? '#c4b5fd'
              : '#fca5a5';
            return (
              <div key={a.id} style={{
                ...card,
                padding: '14px 16px',
                display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
                background: cardBg,
                border: `1.5px solid ${cardBorder}`,
                marginBottom: 8
              }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: statusBg }}>
                  <Icon size={18} color={statusCor} />
                </div>
                <div style={{ flex: 1, minWidth: 200 }}>
                  <div style={{
                    fontSize: 14, fontWeight: 700, color: 'var(--t-text-primary)',
                    textDecoration: a.status === 'REALIZADA' ? 'none' : 'line-through',
                    textDecorationColor: statusCor
                  }}>{a.titulo}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 4, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: statusCor, padding: '2px 8px', background: statusBg, borderRadius: 20 }}>
                      {statusLabel}
                    </span>
                    {a.lead && <span style={{ fontSize: 12, color: '#7c2d12' }}>{a.lead.nome}</span>}
                    {a.data_prevista && (
                      <span style={{ fontSize: 12, color: '#7c2d12', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Clock size={11} /> {formatDateTime(a.data_prevista)}
                      </span>
                    )}
                  </div>
                  {a.motivo_cancelamento && (
                    <div style={{ fontSize: 11, color: '#7c2d12', marginTop: 4, fontStyle: 'italic' }}>
                      Motivo: {a.motivo_cancelamento}
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {/* Botão Reagendar só para CANCELADA e CLIENTE_NAO_COMPARECEU.
                      REMARCADA já foi reagendada; REALIZADA já foi concluída */}
                  {(a.status === 'CANCELADA' || a.status === 'CLIENTE_NAO_COMPARECEU') && (
                    <button onClick={() => handleReagendarRapido(a.id, a.titulo)}
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6,
                        padding: '8px 14px', borderRadius: 8,
                        background: 'linear-gradient(135deg, #4B8EC8, #2E6EAB)',
                        color: '#fff', border: 'none', fontSize: 13, fontWeight: 600, cursor: 'pointer',
                        boxShadow: '0 2px 6px rgba(75,142,200,0.3)'
                      }}>
                      <RotateCcw size={13} /> Reagendar
                    </button>
                  )}
                  {a.status === 'REMARCADA' && a.nova_data_remarcada && (
                    <span style={{
                      display: 'inline-flex', alignItems: 'center', gap: 5,
                      padding: '8px 12px', borderRadius: 8,
                      background: '#f5f3ff', color: '#7c3aed',
                      border: '1px solid #c4b5fd', fontSize: 12, fontWeight: 600
                    }}>
                      <Clock size={11} /> Nova data: {formatDateTime(a.nova_data_remarcada)}
                    </span>
                  )}
                  {a.status === 'REALIZADA' && a.data_realizada && (
                    <span style={{
                      display: 'inline-flex', alignItems: 'center', gap: 5,
                      padding: '8px 12px', borderRadius: 8,
                      background: '#dcfce7', color: '#16a34a',
                      border: '1px solid #86efac', fontSize: 12, fontWeight: 600
                    }}>
                      <CheckCircle2 size={11} /> Concluída em {formatDateTime(a.data_realizada)}
                    </span>
                  )}
                  <button onClick={() => setShowDetail(a)} style={{ ...btnOutline, padding: '8px 12px', fontSize: 12 }}>
                    Ver
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
