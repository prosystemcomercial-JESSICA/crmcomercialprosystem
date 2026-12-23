'use client';

// Detalhe de uma atividade da Agenda (janela que abre ao clicar numa atividade).

import { Video, Check, CheckCircle2, XCircle, RotateCcw, ExternalLink, UserX, Hourglass } from 'lucide-react';
import { TIPO_CONFIG, Badge, TipoBadge, VINCULO_ICON, formatDateTime, DURACAO_OPCOES, WhatsAppPanel } from './comum';
import type { Atividade } from './comum';

// ─── Atividade Detail component ───────────────────────────

export function AtividadeDetail({
  atividade, onConcluir, onCancelar, onRemarcar, onCriarMeet, onConfirmar,
  onNaoCompareceu, onAguardarRetorno, creatinguMeet
}: {
  atividade: Atividade;
  onConcluir: () => void;
  onCancelar: () => void;
  onRemarcar: () => void;
  onCriarMeet: () => void;
  onConfirmar: () => void;
  onNaoCompareceu: () => void;
  onAguardarRetorno: () => void;
  creatinguMeet: boolean;
}) {
  const cfg = TIPO_CONFIG[atividade.tipo] || TIPO_CONFIG.OUTRO;
  const Icon = cfg.icon;
  const isActive = atividade.status === 'PENDENTE' || atividade.status === 'CONFIRMADA';
  const isProblema = atividade.status === 'CANCELADA' || atividade.status === 'CLIENTE_NAO_COMPARECEU';

  const row = (label: string, value: React.ReactNode) => (
    <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
      <span style={{ fontSize: 12, color: 'var(--t-text-secondary)', fontWeight: 600, minWidth: 120 }}>{label}</span>
      <span style={{ fontSize: 13, color: 'var(--t-text-primary)', flex: 1 }}>{value || '—'}</span>
    </div>
  );

  return (
    <div style={isProblema ? { background: '#fef2f2', border: '2px solid #fca5a5', borderRadius: 12, padding: 14, margin: -8 } : undefined}>
      {isProblema && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', background: '#fee2e2', borderRadius: 8, marginBottom: 14 }}>
          <XCircle size={16} color="#dc2626" />
          <span style={{ fontSize: 13, fontWeight: 700, color: '#dc2626' }}>
            {atividade.status === 'CANCELADA' ? 'Atividade cancelada' : 'Cliente não compareceu'}
          </span>
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 20 }}>
        <div style={{ width: 44, height: 44, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', background: isProblema ? '#fee2e2' : cfg.bg, flexShrink: 0 }}>
          <Icon size={20} color={isProblema ? '#dc2626' : cfg.color} />
        </div>
        <div style={{ flex: 1 }}>
          <h4 style={{ fontSize: 16, fontWeight: 700, color: isProblema ? '#7c2d12' : '#0D2238', marginBottom: 6, textDecoration: isProblema ? 'line-through' : 'none', textDecorationColor: '#dc2626' }}>{atividade.titulo}</h4>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Badge status={atividade.status} />
            <TipoBadge tipo={atividade.tipo} />
          </div>
        </div>
      </div>

      <div style={{ background: 'var(--t-content-bg)', borderRadius: 10, padding: '14px 16px', marginBottom: 16 }}>
        {atividade.lead && row('Contato', `${atividade.lead.nome}${atividade.lead.empresa ? ` · ${atividade.lead.empresa}` : ''}`)}
        {atividade.lead?.email && row('E-mail', <a href={`mailto:${atividade.lead.email}`} style={{ color: 'var(--t-link)' }}>{atividade.lead.email}</a>)}
        {atividade.lead?.telefone && row('Telefone', atividade.lead.telefone)}
        {!atividade.lead && atividade.vinculo_nome && row(
          atividade.vinculo_tipo === 'PARCEIRO' ? 'Parceiro'
            : atividade.vinculo_tipo === 'INTERNO' ? 'Interno'
            : atividade.vinculo_tipo === 'MARKETING' ? 'Marketing'
            : 'Vínculo',
          `${VINCULO_ICON[atividade.vinculo_tipo || ''] || ''} ${atividade.vinculo_nome}`.trim()
        )}
        {atividade.link_externo && row('Link da reunião',
          <a href={atividade.link_externo} target="_blank" rel="noreferrer" style={{ color: 'var(--t-link)', wordBreak: 'break-all' }}>{atividade.link_externo}</a>
        )}
        {row('Data prevista', formatDateTime(atividade.data_prevista))}
        {atividade.data_realizada && row('Realizada em', formatDateTime(atividade.data_realizada))}
        {atividade.duracao_minutos && row('Duração', DURACAO_OPCOES.find(d => d.value === atividade.duracao_minutos)?.label || `${atividade.duracao_minutos} min`)}
        {atividade.nova_data_remarcada && row('Reagendado para', formatDateTime(atividade.nova_data_remarcada))}
      </div>

      {atividade.descricao && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#4A6E8A', marginBottom: 6 }}>Descrição</div>
          <div style={{ fontSize: 13, color: 'var(--t-text-primary)', lineHeight: 1.6, background: 'var(--t-content-bg)', borderRadius: 8, padding: '10px 12px' }}>
            {atividade.descricao}
          </div>
        </div>
      )}

      {atividade.resultado && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#16a34a', marginBottom: 6 }}>Resultado / Resumo da reunião</div>
          <div style={{ fontSize: 13, color: 'var(--t-text-primary)', lineHeight: 1.6, background: '#dcfce7', borderRadius: 8, padding: '10px 12px', border: '1px solid #86efac', whiteSpace: 'pre-wrap' }}>
            {atividade.resultado}
          </div>
        </div>
      )}

      {/* Notas e percepção da reunião (nota 1-5, tags e observações finais) */}
      {(atividade.percepcao_observ || (atividade.percepcao_nota || 0) > 0 || (atividade.percepcao_tags?.length || 0) > 0) && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--t-link)', marginBottom: 6 }}>Notas e percepção da reunião</div>
          <div style={{ background: 'var(--t-primary-light)', borderRadius: 8, padding: '10px 12px', border: '1px solid #C3DCFC' }}>
            {(atividade.percepcao_nota || 0) > 0 && (
              <div style={{ fontSize: 13, color: 'var(--t-text-primary)', marginBottom: 6 }}>
                Nota: <b>{'★'.repeat(atividade.percepcao_nota || 0)}{'☆'.repeat(5 - (atividade.percepcao_nota || 0))}</b> <span style={{ color: '#4A6E8A' }}>({atividade.percepcao_nota}/5)</span>
              </div>
            )}
            {(atividade.percepcao_tags?.length || 0) > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: atividade.percepcao_observ ? 8 : 0 }}>
                {atividade.percepcao_tags!.map(t => (
                  <span key={t} style={{ fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 14, background: '#fff', color: 'var(--t-link)', border: '1px solid #C3DCFC' }}>{t}</span>
                ))}
              </div>
            )}
            {atividade.percepcao_observ && (
              <div style={{ fontSize: 13, color: 'var(--t-text-primary)', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{atividade.percepcao_observ}</div>
            )}
          </div>
        </div>
      )}

      {atividade.motivo_cancelamento && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#dc2626', marginBottom: 6 }}>Motivo do Cancelamento</div>
          <div style={{ fontSize: 13, color: 'var(--t-text-primary)', lineHeight: 1.6, background: '#fef2f2', borderRadius: 8, padding: '10px 12px', border: '1px solid #fca5a5' }}>
            {atividade.motivo_cancelamento}
          </div>
        </div>
      )}

      {atividade.google_meet_link && (
        <div style={{ marginBottom: 16 }}>
          <a href={atividade.google_meet_link} target="_blank" rel="noreferrer"
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              padding: '10px 16px', borderRadius: 10, fontSize: 13, fontWeight: 600,
              color: '#fff', background: 'linear-gradient(135deg, #4B8EC8, #2E6EAB)',
              textDecoration: 'none', boxShadow: '0 2px 8px rgba(75,142,200,0.3)'
            }}>
            <Video size={14} /> Entrar na Reunião (Google Meet) <ExternalLink size={12} />
          </a>
        </div>
      )}

      {/* WhatsApp templates - show for active meetings with phone */}
      {isActive && atividade.tipo === 'REUNIAO' && atividade.lead && (
        <div style={{ marginBottom: 16 }}>
          <WhatsAppPanel atividade={atividade} />
        </div>
      )}

      {isActive && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', borderTop: '1px solid var(--t-card-border)', paddingTop: 16, marginTop: 8 }}>
          {atividade.tipo === 'REUNIAO' && !atividade.google_meet_link && (
            <button onClick={onCriarMeet} disabled={creatinguMeet}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px',
                borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer', border: '1.5px solid #C3DCFC',
                color: 'var(--t-link)', background: '#fff'
              }}>
              <Video size={13} /> {creatinguMeet ? 'Criando...' : 'Criar Link Meet'}
            </button>
          )}
          {atividade.status === 'PENDENTE' && (
            <button onClick={onConfirmar}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px',
                borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer', border: '1.5px solid #C3DCFC',
                color: 'var(--t-link)', background: '#fff'
              }}>
              <Check size={13} /> Confirmar
            </button>
          )}
          <button onClick={onConcluir}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px',
              borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer',
              color: '#fff', background: 'linear-gradient(135deg, #16a34a, #15803d)', border: 'none'
            }}>
            <CheckCircle2 size={13} /> Concluído
          </button>
          <button onClick={onNaoCompareceu}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px',
              borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer',
              color: '#fff', background: 'linear-gradient(135deg, #ea580c, #c2410c)', border: 'none'
            }}>
            <UserX size={13} /> Não compareceu
          </button>
          <button onClick={onAguardarRetorno}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px',
              borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer',
              color: '#fff', background: 'linear-gradient(135deg, #0f766e, #0d9488)', border: 'none'
            }}>
            <Hourglass size={13} /> Aguardar retorno
          </button>
          <button onClick={onRemarcar}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px',
              borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer',
              color: '#fff', background: 'linear-gradient(135deg, #7c3aed, #6d28d9)', border: 'none'
            }}>
            <RotateCcw size={13} /> Reagendar
          </button>
          <button onClick={onCancelar}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px',
              borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer',
              color: '#fff', background: 'linear-gradient(135deg, #dc2626, #b91c1c)', border: 'none'
            }}>
            <XCircle size={13} /> Cancelar
          </button>
        </div>
      )}

      {/* Quando cancelada ou cliente não compareceu — botão Reagendar destacado */}
      {isProblema && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', borderTop: '1.5px solid #fca5a5', paddingTop: 16, marginTop: 16 }}>
          <button onClick={onRemarcar}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 18px',
              borderRadius: 8, fontSize: 14, fontWeight: 700, cursor: 'pointer',
              color: '#fff', background: 'linear-gradient(135deg, #4B8EC8, #2E6EAB)', border: 'none',
              boxShadow: '0 2px 8px rgba(75,142,200,0.3)'
            }}>
            <RotateCcw size={14} /> Reagendar agora
          </button>
        </div>
      )}
    </div>
  );
}
