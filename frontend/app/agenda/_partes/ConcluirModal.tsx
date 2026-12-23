'use client';

// Janela "Concluir atividade" da Agenda (resultado, percepção e temperatura do lead).
// Separada da página em 23/12/2026 (cartão #155): só é baixada quando a janela abre.

import React from 'react';
import { apiClient } from '@/lib/api-client';
import { CheckCircle2 } from 'lucide-react';
import { Atividade, TEMPERATURA_OPCOES, DURACAO_OPCOES, Modal, WhatsAppPanel, PERCEPCAO_OPCOES, btnPrimary, btnOutline, inputStyle, labelStyle, FormConcluir } from './comum';

export interface ConcluirModalProps {
  showConcluir: Atividade | null;
  setShowConcluir: React.Dispatch<React.SetStateAction<Atividade | null>>;
  concluirForm: FormConcluir;
  setConcluirForm: React.Dispatch<React.SetStateAction<FormConcluir>>;
  saving: boolean;
  setSaving: React.Dispatch<React.SetStateAction<boolean>>;
  load: () => Promise<void>;
}

export default function ConcluirModal(p: ConcluirModalProps) {
  const { showConcluir, setShowConcluir, concluirForm, setConcluirForm, saving, setSaving, load } = p;
  const handleConcluir = async () => {
    if (!showConcluir) return;
    setSaving(true);
    try {
      await apiClient.concluirAtividade(showConcluir.id, {
        resultado: concluirForm.resultado,
        duracao_minutos: concluirForm.duracao_minutos ? parseInt(concluirForm.duracao_minutos) : undefined,
        percepcao_tags: concluirForm.percepcao_tags.length > 0 ? concluirForm.percepcao_tags : undefined,
        percepcao_nota: concluirForm.percepcao_nota > 0 ? concluirForm.percepcao_nota : undefined,
        percepcao_observ: concluirForm.percepcao_observ || undefined,
        temperatura: concluirForm.temperatura || undefined,
        valor_estimado: concluirForm.valor_estimado ? parseFloat(concluirForm.valor_estimado) : undefined
      });
      setShowConcluir(null);
      setConcluirForm({ resultado: '', duracao_minutos: '', percepcao_tags: [], percepcao_nota: 0, percepcao_observ: '', temperatura: '', valor_estimado: '' });
      load();
    } catch { /* ignore */ }
    setSaving(false);
  };

  return (
    <>
      {showConcluir && (
        <Modal title="Concluir Atividade" onClose={() => setShowConcluir(null)}>
          <div style={{ marginBottom: 12, padding: 12, background: 'var(--t-primary-light)', borderRadius: 8 }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--t-text-primary)' }}>{showConcluir.titulo}</div>
            {showConcluir.lead && <div style={{ fontSize: 12, color: '#4A6E8A', marginTop: 2 }}>{showConcluir.lead.nome}</div>}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label style={labelStyle}>Resultado / Observações *</label>
              <textarea value={concluirForm.resultado}
                onChange={e => setConcluirForm(p => ({ ...p, resultado: e.target.value }))}
                rows={4} style={{ ...inputStyle, resize: 'vertical' }}
                placeholder="Descreva o que foi tratado, próximos passos, etc." />
            </div>
            <div>
              <label style={labelStyle}>Duração (minutos)</label>
              <select value={concluirForm.duracao_minutos}
                onChange={e => setConcluirForm(p => ({ ...p, duracao_minutos: e.target.value }))}
                style={inputStyle}>
                <option value="">Não informado</option>
                {DURACAO_OPCOES.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
              </select>
            </div>
            {showConcluir.lead && (
              <div style={{ background: 'var(--t-primary-light)', border: '1px solid #C3DCFC', borderRadius: 10, padding: 14 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--t-link)', marginBottom: 8 }}>
                  Como está o lead agora? (opcional — ajuda a priorizar quem contatar)
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                  {TEMPERATURA_OPCOES.map(opt => {
                    const ativo = concluirForm.temperatura === opt.value;
                    return (
                      <button key={opt.value} type="button"
                        onClick={() => setConcluirForm(p => ({ ...p, temperatura: opt.value }))}
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: 5,
                          padding: '6px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600,
                          background: ativo ? opt.color : opt.bg,
                          color: ativo ? '#fff' : opt.color,
                          border: `1.5px solid ${opt.color}`,
                          cursor: 'pointer', transition: 'all 0.15s'
                        }}>
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <div>
                  <label style={{ ...labelStyle, fontSize: 11 }}>Valor estimado (R$)</label>
                  <input type="number" min="0" step="0.01"
                    value={concluirForm.valor_estimado}
                    onChange={e => setConcluirForm(p => ({ ...p, valor_estimado: e.target.value }))}
                    placeholder="0,00"
                    style={inputStyle} />
                </div>
              </div>
            )}
            {/* Percepção da reunião — só para tipo REUNIAO */}
            {showConcluir.tipo === 'REUNIAO' && (
              <div style={{ background: 'var(--t-primary-light)', border: '1px solid #C3DCFC', borderRadius: 10, padding: 14 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--t-link)', marginBottom: 8 }}>
                  Como foi a reunião? Marque suas percepções (opcional)
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
                  {PERCEPCAO_OPCOES.map(opt => {
                    const ativo = concluirForm.percepcao_tags.includes(opt.value);
                    return (
                      <button key={opt.value} type="button"
                        onClick={() => setConcluirForm(p => ({
                          ...p,
                          percepcao_tags: ativo
                            ? p.percepcao_tags.filter(t => t !== opt.value)
                            : [...p.percepcao_tags, opt.value]
                        }))}
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: 5,
                          padding: '6px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600,
                          background: ativo ? opt.color : opt.bg,
                          color: ativo ? '#fff' : opt.color,
                          border: `1.5px solid ${opt.color}`,
                          cursor: 'pointer', transition: 'all 0.15s'
                        }}>
                        <span>{opt.emoji}</span> {opt.label}
                      </button>
                    );
                  })}
                </div>

                {/* Estrelas 1-5 */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#4A6E8A' }}>Nota geral:</span>
                  {[1, 2, 3, 4, 5].map(n => (
                    <button key={n} type="button"
                      onClick={() => setConcluirForm(p => ({
                        ...p,
                        percepcao_nota: p.percepcao_nota === n ? 0 : n
                      }))}
                      style={{
                        background: 'none', border: 'none', cursor: 'pointer',
                        fontSize: 22, lineHeight: 1, padding: 2,
                        color: n <= concluirForm.percepcao_nota ? '#f59e0b' : '#cbd5e1'
                      }}>★</button>
                  ))}
                  {concluirForm.percepcao_nota > 0 && (
                    <span style={{ fontSize: 11, color: 'var(--t-text-secondary)' }}>{concluirForm.percepcao_nota}/5</span>
                  )}
                </div>

                {/* Observação livre */}
                <textarea value={concluirForm.percepcao_observ}
                  onChange={e => setConcluirForm(p => ({ ...p, percepcao_observ: e.target.value }))}
                  placeholder="Observações sobre a percepção (opcional): objeções específicas, pontos de atenção, etc."
                  rows={2}
                  style={{ ...inputStyle, fontSize: 12, resize: 'vertical', width: '100%' }} />
              </div>
            )}

            {showConcluir.tipo === 'REUNIAO' && showConcluir.lead && (
              <div style={{ marginTop: 4 }}>
                <WhatsAppPanel atividade={{
                  ...showConcluir,
                  resumo_reuniao: concluirForm.resultado || showConcluir.resumo_reuniao
                }} />
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
              <button style={btnOutline} onClick={() => setShowConcluir(null)}>Cancelar</button>
              <button style={{ ...btnPrimary, background: 'linear-gradient(135deg, #16a34a, #15803d)' }}
                onClick={handleConcluir} disabled={saving || !concluirForm.resultado}>
                <CheckCircle2 size={13} /> {saving ? '...' : 'Concluir'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
