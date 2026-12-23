'use client';

// Janela "Nova atividade" da Agenda (com Meet, prévia do WhatsApp e novo lead).
// Separada da página em 23/12/2026 (cartão #155): só é baixada quando a janela abre.

import React, { useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import { Calendar, Plus, Video, Users, MessageCircle } from 'lucide-react';
import { Atividade, TIPO_CONFIG, DURACAO_OPCOES, CopyButton, Modal, WhatsAppPanel, btnPrimary, btnOutline, inputStyle, labelStyle, FormAtividade } from './comum';

export interface CriarAtividadeModalProps {
  user: ReturnType<typeof useAuth>['user'];
  colaboradores: any[];
  corColaborador: (id: string | undefined | null) => string;
  nomeColaborador: (id: string | undefined | null) => string;
  showCreate: boolean;
  setShowCreate: React.Dispatch<React.SetStateAction<boolean>>;
  formData: FormAtividade;
  setFormData: React.Dispatch<React.SetStateAction<FormAtividade>>;
  meetLinkForm: string;
  setMeetLinkForm: React.Dispatch<React.SetStateAction<string>>;
  meetError: string;
  setMeetError: React.Dispatch<React.SetStateAction<string>>;
  showWaPreview: boolean;
  setShowWaPreview: React.Dispatch<React.SetStateAction<boolean>>;
  leads: any[];
  setLeads: React.Dispatch<React.SetStateAction<any[]>>;
  saving: boolean;
  setSaving: React.Dispatch<React.SetStateAction<boolean>>;
  load: () => Promise<void>;
}

export default function CriarAtividadeModal(p: CriarAtividadeModalProps) {
  const { user, colaboradores, corColaborador, nomeColaborador, showCreate, setShowCreate, formData, setFormData, meetLinkForm, setMeetLinkForm, meetError, setMeetError, showWaPreview, setShowWaPreview, leads, setLeads, saving, setSaving, load } = p;
  const [novoLead, setNovoLead] = useState(false);
  const [novoLeadData, setNovoLeadData] = useState({ nome: '', telefone: '', email: '', empresa: '' });
  const [generatingMeet, setGeneratingMeet] = useState(false);
  // ── Handlers ─────────────────────────────────────────────
  const handleGerarMeetForm = async () => {
    if (!formData.titulo || !formData.data_prevista) {
      setMeetError('Preencha o título e a data antes de gerar o link.');
      return;
    }
    setGeneratingMeet(true);
    setMeetError('');
    try {
      const lead = leads.find((l: any) => l.id === formData.lead_id);
      const leadEmail = novoLead ? novoLeadData.email : lead?.email;
      const res = await apiClient.criarMeetTemp({
        titulo: formData.titulo,
        data_prevista: new Date(formData.data_prevista).toISOString(),
        duracao_minutos: formData.duracao_minutos,
        lead_email: leadEmail || undefined
      });
      if (res.data.data?.need_auth) {
        const authRes = await apiClient.getGoogleAuthUrl();
        window.location.href = authRes.data.data.auth_url;
        return;
      }
      const link = res.data.data?.meet_link || '';
      if (link) {
        setMeetLinkForm(link);
        setShowWaPreview(true);
      } else {
        setMeetError('Link não retornado. Tente conectar o Google novamente ou cole o link manualmente.');
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || '';
      const detail = err?.response?.data?.details || '';
      const needAuth = err?.response?.data?.need_auth;
      if (needAuth) {
        setMeetError('Google Calendar não conectado ou token expirado. Clique em "Conectar Google" no topo da página.');
      } else {
        setMeetError(`${msg}${detail ? ` — ${detail}` : ''}`  || 'Erro ao gerar link. Conecte o Google Calendar ou cole o link manualmente.');
      }
    }
    setGeneratingMeet(false);
  };
  const handleCreate = async () => {
    setSaving(true);
    try {
      const data: any = { ...formData };
      const ehLead = data.vinculo_tipo === 'LEAD';

      // Compromisso ligado a LEAD: pode criar um lead novo ("não cadastrado").
      if (ehLead && novoLead) {
        if (!novoLeadData.nome || !novoLeadData.telefone) {
          console.warn('Informe pelo menos nome e telefone do novo lead');
          setSaving(false);
          return;
        }
        const novoLeadRes = await apiClient.createLead({
          nome: novoLeadData.nome,
          telefone: novoLeadData.telefone,
          email: novoLeadData.email || undefined,
          empresa: novoLeadData.empresa || undefined,
          origem: 'AGENDA',
          status: 'NOVO'
        });
        const created = novoLeadRes.data?.data || novoLeadRes.data;
        data.lead_id = created.id;
        setLeads(prev => [created, ...prev]);
      }

      // Validação por tipo de vínculo
      if (ehLead && !data.lead_id) { console.warn('Selecione o lead do compromisso (ou troque o tipo de vínculo).'); setSaving(false); return; }
      if (!ehLead && data.vinculo_tipo !== 'NENHUM' && !data.vinculo_nome?.trim()) {
        console.warn('Informe com quem é o compromisso (ex.: Skytef (Fiserv), Reunião geral, Marketing).'); setSaving(false); return;
      }
      // Sem vínculo de lead → não envia lead_id
      if (!ehLead) data.lead_id = null;

      if (data.data_prevista) data.data_prevista = new Date(data.data_prevista).toISOString();
      if (!data.duracao_minutos) delete data.duracao_minutos;
      if (!data.vinculo_nome) delete data.vinculo_nome;
      if (!data.link_externo) delete data.link_externo;
      if (meetLinkForm) data.google_meet_link = meetLinkForm;
      await apiClient.createAtividade(data);
      setShowCreate(false);
      setFormData({ titulo: '', tipo: 'REUNIAO', lead_id: '', descricao: '', resumo_reuniao: '', data_prevista: '', responsavel_id: user?.id || '', duracao_minutos: 60, convidados_ids: [], vinculo_tipo: 'LEAD', vinculo_nome: '', link_externo: '' });
      setNovoLead(false);
      setNovoLeadData({ nome: '', telefone: '', email: '', empresa: '' });
      setMeetLinkForm('');
      setMeetError('');
      setShowWaPreview(false);
      load();
    } catch (err: any) {
      console.error('Erro ao criar atividade', err);
    }
    setSaving(false);
  };
  // ── Helpers for creating the WhatsApp preview lead ────────
  const selectedLead = leads.find((l: any) => l.id === formData.lead_id);
  const previewAtividade: Partial<Atividade> = {
    titulo: formData.titulo,
    data_prevista: formData.data_prevista ? new Date(formData.data_prevista).toISOString() : undefined,
    duracao_minutos: formData.duracao_minutos,
    resumo_reuniao: formData.resumo_reuniao,
    google_meet_link: meetLinkForm || undefined,
    lead: selectedLead ? { id: selectedLead.id, nome: selectedLead.nome, telefone: selectedLead.telefone, empresa: selectedLead.empresa } : undefined
  };

  return (
    <>
      {showCreate && (
        <Modal title="Nova Atividade / Reunião" onClose={() => setShowCreate(false)} wide>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={labelStyle}>Tipo *</label>
                <select value={formData.tipo} onChange={e => setFormData(p => ({ ...p, tipo: e.target.value }))} style={inputStyle}>
                  {Object.entries(TIPO_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </div>
              <div>
                <label style={labelStyle}>Data e Hora *</label>
                <input type="datetime-local" value={formData.data_prevista}
                  onChange={e => setFormData(p => ({ ...p, data_prevista: e.target.value }))} style={inputStyle} />
              </div>
            </div>

            <div>
              <label style={labelStyle}>Título *</label>
              <input placeholder="Ex: Reunião de apresentação do sistema" value={formData.titulo}
                onChange={e => setFormData(p => ({ ...p, titulo: e.target.value }))} style={inputStyle} />
            </div>

            {/* Tipo de vínculo do compromisso */}
            <div>
              <label style={labelStyle}>Vincular o compromisso a *</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {[
                  { v: 'LEAD', l: '👤 Lead/Cliente' },
                  { v: 'PARCEIRO', l: '🤝 Parceiro' },
                  { v: 'INTERNO', l: '🏢 Interno' },
                  { v: 'MARKETING', l: '📣 Marketing' },
                  { v: 'EXTERNO', l: '🌐 Externo' },
                  { v: 'NENHUM', l: '— Sem vínculo' },
                ].map(o => {
                  const ativo = formData.vinculo_tipo === o.v;
                  return (
                    <button key={o.v} type="button"
                      onClick={() => setFormData(p => ({ ...p, vinculo_tipo: o.v, ...(o.v !== 'LEAD' ? { lead_id: '' } : {}) }))}
                      style={{
                        padding: '6px 12px', borderRadius: 8, fontSize: 13, cursor: 'pointer',
                        border: ativo ? '1px solid #1A4E82' : '1px solid #D5DEE8',
                        background: ativo ? '#1A4E82' : '#fff', color: ativo ? '#fff' : '#4A6E8A', fontWeight: 500,
                      }}>
                      {o.l}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              {formData.vinculo_tipo === 'LEAD' ? (
                <div>
                  <label style={labelStyle}>Lead / Contato *</label>
                  <select
                    value={formData.lead_id}
                    onChange={e => setFormData(p => ({ ...p, lead_id: e.target.value }))}
                    disabled={novoLead}
                    style={{ ...inputStyle, opacity: novoLead ? 0.5 : 1 }}>
                    <option value="">Selecione...</option>
                    {leads.map((l: any) => <option key={l.id} value={l.id}>{l.nome}{l.empresa ? ` – ${l.empresa}` : ''}</option>)}
                  </select>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, fontSize: 12, color: '#4A6E8A', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={novoLead}
                      onChange={e => {
                        setNovoLead(e.target.checked);
                        if (e.target.checked) setFormData(p => ({ ...p, lead_id: '' }));
                      }}
                      style={{ cursor: 'pointer' }}
                    />
                    Lead não cadastrado — criar agora
                  </label>
                </div>
              ) : formData.vinculo_tipo !== 'NENHUM' ? (
                <div>
                  <label style={labelStyle}>
                    {formData.vinculo_tipo === 'PARCEIRO' ? 'Parceiro *'
                      : formData.vinculo_tipo === 'INTERNO' ? 'Assunto interno *'
                      : formData.vinculo_tipo === 'MARKETING' ? 'Ação de marketing *'
                      : 'Com quem / o quê *'}
                  </label>
                  <input
                    value={formData.vinculo_nome}
                    onChange={e => setFormData(p => ({ ...p, vinculo_nome: e.target.value }))}
                    placeholder={
                      formData.vinculo_tipo === 'PARCEIRO' ? 'Ex.: Skytef (Fiserv)'
                        : formData.vinculo_tipo === 'INTERNO' ? 'Ex.: Reunião geral da equipe'
                        : formData.vinculo_tipo === 'MARKETING' ? 'Ex.: Campanha / agência'
                        : 'Ex.: visita externa'
                    }
                    style={inputStyle}
                  />
                </div>
              ) : (
                <div>
                  <label style={labelStyle}>Compromisso pessoal</label>
                  <input value="Sem vínculo" disabled style={{ ...inputStyle, opacity: 0.6 }} />
                </div>
              )}
              {formData.tipo === 'REUNIAO' && (
                <div>
                  <label style={labelStyle}>Duração</label>
                  <select value={formData.duracao_minutos}
                    onChange={e => setFormData(p => ({ ...p, duracao_minutos: parseInt(e.target.value) }))} style={inputStyle}>
                    {DURACAO_OPCOES.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
                  </select>
                </div>
              )}
            </div>

            {/* Link enviado pelo parceiro / link externo de reunião */}
            {formData.vinculo_tipo !== 'LEAD' && (
              <div>
                <label style={labelStyle}>Link da reunião (enviado pelo parceiro/externo)</label>
                <input
                  value={formData.link_externo}
                  onChange={e => setFormData(p => ({ ...p, link_externo: e.target.value }))}
                  placeholder="Cole aqui o link (Meet, Zoom, Teams…) que o parceiro enviou"
                  style={inputStyle}
                />
              </div>
            )}

            {/* Convidados — outros colaboradores da empresa */}
            {colaboradores.length > 0 && (
              <div style={{ background: '#F0F9FF', border: '1px solid #BAE6FD', borderRadius: 10, padding: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                  <Users size={13} color="#0891b2" />
                  <label style={{ ...labelStyle, marginBottom: 0, color: '#0891b2' }}>Convidados (outros colaboradores da empresa)</label>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {colaboradores
                    .filter((c: any) => c.id !== user?.id && c.id !== formData.responsavel_id && (c.status || 'ATIVO') !== 'INATIVO')
                    .map((col: any) => {
                      const ativo = formData.convidados_ids.includes(col.id);
                      const cor = corColaborador(col.id);
                      return (
                        <button key={col.id} type="button"
                          onClick={() => setFormData(p => ({
                            ...p,
                            convidados_ids: ativo
                              ? p.convidados_ids.filter(id => id !== col.id)
                              : [...p.convidados_ids, col.id]
                          }))}
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: 5,
                            padding: '5px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600,
                            background: ativo ? cor : '#fff',
                            color: ativo ? '#fff' : cor,
                            border: `1.5px solid ${cor}`, cursor: 'pointer'
                          }}>
                          {ativo && '✓ '}{nomeColaborador(col.id)}
                        </button>
                      );
                    })}
                </div>
                {formData.convidados_ids.length > 0 && (
                  <div style={{ fontSize: 11, color: '#0891b2', marginTop: 6 }}>
                    {formData.convidados_ids.length} convidado{formData.convidados_ids.length > 1 ? 's' : ''} — receberão alarme do compromisso
                  </div>
                )}
              </div>
            )}

            {/* Campos do novo lead — exibidos quando checkbox marcado */}
            {novoLead && (
              <div style={{ background: '#FEF9E7', border: '1px solid #FDE68A', borderRadius: 10, padding: 14, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div style={{ gridColumn: '1 / -1', fontSize: 12, fontWeight: 700, color: '#92400E', marginBottom: 2 }}>
                  Cadastrar novo lead
                </div>
                <div>
                  <label style={labelStyle}>Nome *</label>
                  <input placeholder="Nome do contato" value={novoLeadData.nome}
                    onChange={e => setNovoLeadData(p => ({ ...p, nome: e.target.value }))} style={inputStyle} />
                </div>
                <div>
                  <label style={labelStyle}>Telefone *</label>
                  <input placeholder="(00) 00000-0000" value={novoLeadData.telefone}
                    onChange={e => setNovoLeadData(p => ({ ...p, telefone: e.target.value }))} style={inputStyle} />
                </div>
                <div>
                  <label style={labelStyle}>Email</label>
                  <input type="email" placeholder="email@empresa.com" value={novoLeadData.email}
                    onChange={e => setNovoLeadData(p => ({ ...p, email: e.target.value }))} style={inputStyle} />
                </div>
                <div>
                  <label style={labelStyle}>Empresa</label>
                  <input placeholder="Nome da empresa" value={novoLeadData.empresa}
                    onChange={e => setNovoLeadData(p => ({ ...p, empresa: e.target.value }))} style={inputStyle} />
                </div>
              </div>
            )}

            <div>
              <label style={labelStyle}>Descrição / Pauta</label>
              <textarea value={formData.descricao}
                onChange={e => setFormData(p => ({ ...p, descricao: e.target.value }))}
                rows={2} style={{ ...inputStyle, resize: 'vertical' }} placeholder="Pontos a tratar, informações adicionais..." />
            </div>

            {formData.tipo === 'REUNIAO' && (
              <div>
                <label style={labelStyle}>
                  Resumo / Pauta para o cliente
                  <span style={{ marginLeft: 6, fontSize: 10, color: 'var(--t-text-secondary)', fontWeight: 400 }}>Aparece nas mensagens WhatsApp</span>
                </label>
                <textarea value={formData.resumo_reuniao}
                  onChange={e => setFormData(p => ({ ...p, resumo_reuniao: e.target.value }))}
                  rows={2} style={{ ...inputStyle, resize: 'vertical', fontSize: 12, lineHeight: 1.6 }}
                  placeholder="Descreva o objetivo da reunião para o cliente..." />
              </div>
            )}

            {/* Google Meet link generator */}
            {formData.tipo === 'REUNIAO' && (
              <div style={{ background: 'var(--t-primary-light)', borderRadius: 10, padding: 14, border: '1px solid #C3DCFC' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: meetLinkForm ? 10 : 0 }}>
                  <Video size={14} color="#4B8EC8" />
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--t-link)', flex: 1 }}>Google Meet</span>
                  {!meetLinkForm && (
                    <button onClick={handleGerarMeetForm} disabled={generatingMeet || !formData.titulo || !formData.data_prevista}
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6,
                        padding: '6px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600,
                        border: 'none', cursor: 'pointer',
                        background: generatingMeet ? '#C3DCFC' : 'linear-gradient(135deg, #4B8EC8, #2E6EAB)',
                        color: '#fff', opacity: (!formData.titulo || !formData.data_prevista) ? 0.5 : 1
                      }}>
                      <Video size={12} /> {generatingMeet ? 'Gerando...' : 'Gerar Link Meet'}
                    </button>
                  )}
                </div>
                {meetError && (
                  <div style={{ marginTop: 8 }}>
                    <div style={{ fontSize: 11, color: '#dc2626', padding: '8px 10px', background: '#fef2f2', borderRadius: 6, marginBottom: 8 }}>
                      ⚠️ {meetError}
                    </div>
                    {/* Manual entry fallback */}
                    <label style={{ ...labelStyle, marginBottom: 4 }}>Ou cole o link do Meet manualmente:</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input placeholder="https://meet.google.com/xxx-xxx-xxx" value={meetLinkForm}
                        onChange={e => { setMeetLinkForm(e.target.value); if (e.target.value) { setMeetError(''); setShowWaPreview(true); } }}
                        style={{ ...inputStyle, flex: 1, fontSize: 12 }} />
                    </div>
                  </div>
                )}
                {meetLinkForm && !meetError && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                    <a href={meetLinkForm} target="_blank" rel="noreferrer"
                      style={{ fontSize: 12, color: 'var(--t-link)', fontWeight: 600, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 4, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <Video size={12} /> {meetLinkForm}
                    </a>
                    <CopyButton text={meetLinkForm} />
                    <button onClick={() => { setMeetLinkForm(''); setMeetError(''); }}
                      style={{ fontSize: 11, color: '#dc2626', background: 'none', border: 'none', cursor: 'pointer', padding: '2px 6px' }}>
                      Remover
                    </button>
                  </div>
                )}
                {!meetLinkForm && !meetError && !formData.titulo && (
                  <p style={{ fontSize: 11, color: 'var(--t-text-secondary)', marginTop: 6 }}>Preencha o título e a data para gerar o link.</p>
                )}
              </div>
            )}

            {/* WhatsApp messages — auto-show when lead selected */}
            {formData.tipo === 'REUNIAO' && formData.lead_id && (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#16a34a' }}>Mensagens WhatsApp</span>
                  <button onClick={() => setShowWaPreview(v => !v)}
                    style={{ fontSize: 11, color: 'var(--t-text-secondary)', background: 'none', border: 'none', cursor: 'pointer' }}>
                    {showWaPreview ? 'Ocultar' : 'Mostrar'}
                  </button>
                </div>
                {(showWaPreview || meetLinkForm) && (
                  <WhatsAppPanel atividade={previewAtividade} />
                )}
                {!showWaPreview && !meetLinkForm && (
                  <button onClick={() => setShowWaPreview(true)}
                    style={{ ...btnOutline, color: '#16a34a', border: '1.5px solid #86efac', fontSize: 12, padding: '6px 12px', width: '100%', justifyContent: 'center' }}>
                    <MessageCircle size={13} /> Ver mensagens WhatsApp
                  </button>
                )}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
              <button style={btnOutline} onClick={() => setShowCreate(false)}>Cancelar</button>
              <button style={btnPrimary} onClick={handleCreate} disabled={(() => {
                if (saving || !formData.titulo) return true;
                const ehLead = formData.vinculo_tipo === 'LEAD';
                // Só exige lead quando o vínculo é LEAD. Parceiro/Interno/Marketing/Externo/Sem vínculo não precisam.
                if (ehLead) {
                  if (novoLead) return !novoLeadData.nome || !novoLeadData.telefone; // criando lead novo
                  return !formData.lead_id; // selecionando lead existente
                }
                // Vínculos não-LEAD: exige o nome do vínculo (exceto "Sem vínculo").
                if (formData.vinculo_tipo !== 'NENHUM' && !formData.vinculo_nome?.trim()) return true;
                return false;
              })()}>
                {saving ? 'Salvando...' : <><Plus size={13} /> Criar</>}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
