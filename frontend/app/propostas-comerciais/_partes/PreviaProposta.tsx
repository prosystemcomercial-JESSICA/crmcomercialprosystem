'use client';

// Janela de prévia e ações de uma proposta comercial (links, WhatsApp, status, comportamento do cliente).
// Separada da página em 23/12/2026 (cartão #155): só é baixada quando a janela abre.

import React from 'react';
import { apiClient } from '@/lib/api-client';
import ComportamentoCliente from '@/components/propostas/ComportamentoCliente';
import { Eye, Trash2, Edit3, MessageSquare, X } from 'lucide-react';
import { PropostaComercial, STATUS_CONFIG, fmtBRL } from './comum';

export interface PreviaPropostaProps {
  isGestor: boolean;
  previewProposta: PropostaComercial | null;
  setPreviewProposta: React.Dispatch<React.SetStateAction<PropostaComercial | null>>;
  copied: boolean;
  load: () => Promise<void>;
  openEdit: (p: PropostaComercial) => void;
  handleDelete: (id: string) => Promise<void>;
  propostaLink: (p: PropostaComercial, modo?: 'cliente' | 'apresentador' | 'express', versao?: 'simples' | 'completa') => string;
  handleCopyLink: (p: PropostaComercial, modo?: 'cliente' | 'apresentador' | 'express', versao?: 'simples' | 'completa') => Promise<void>;
  handleWppCliente: (p: PropostaComercial) => void;
}

export default function PreviaProposta(p: PreviaPropostaProps) {
  const { isGestor, previewProposta, setPreviewProposta, copied, load, openEdit, handleDelete, propostaLink, handleCopyLink, handleWppCliente } = p;
  const handleStatus = async (id: string, status: string) => {
    await apiClient.updatePropostaComercial(id, { status });
    // Quando proposta é aceita → cria contrato automaticamente
    if (status === 'ACEITA') {
      try {
        await apiClient.createContratoFromProposta(id);
      } catch { /* contrato pode já existir */ }
    }
    load();
  };

  return (
    <>
        {previewProposta && (
          <div style={{
            position: 'fixed', inset: 0, zIndex: 50,
            background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: 16,
          }}>
            <div style={{
              background: 'var(--t-card-bg)', borderRadius: 16, width: '100%', maxWidth: 640,
              boxShadow: '0 24px 64px rgba(0,0,0,0.25)', maxHeight: '92vh', overflowY: 'auto',
            }}>
              {/* header */}
              <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--t-card-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--t-text-primary)' }}>{previewProposta.razao_social}</div>
                  {previewProposta.nome_fantasia && <div style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>{previewProposta.nome_fantasia}</div>}
                </div>
                <button onClick={() => setPreviewProposta(null)}
                  style={{ color: 'var(--t-text-muted)', background: 'var(--t-card-bg)', border: '1px solid var(--t-card-border)', borderRadius: 8, padding: 6, cursor: 'pointer' }}>
                  <X size={14} />
                </button>
              </div>

              {/* body */}
              <div style={{ padding: 24 }}>
                {/* Info grid */}
                <div className="grid grid-cols-2 gap-3 mb-5">
                  {[
                    ['Plano', previewProposta.plano_selecionado],
                    ['Segmento', previewProposta.segmento],
                    ['Cidade/UF', [previewProposta.cidade, previewProposta.estado].filter(Boolean).join('/')],
                    ['Vendedor', previewProposta.vendedor_nome],
                    ['Campanha', previewProposta.campanha],
                    ['Validade', previewProposta.validade ? new Date(previewProposta.validade).toLocaleDateString('pt-BR') : undefined],
                  ].filter(([, v]) => v).map(([l, v]) => (
                    <div key={l as string}>
                      <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--t-text-muted)', fontWeight: 600 }}>{l}</div>
                      <div style={{ fontSize: 13, color: 'var(--t-text-primary)', fontWeight: 500 }}>{v}</div>
                    </div>
                  ))}
                </div>

                {/* Valores */}
                <div style={{ background: 'var(--t-primary-light)', border: '1px solid var(--t-primary-border)', borderRadius: 10, padding: '12px 16px', marginBottom: 20 }}>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <div style={{ fontSize: 10, color: 'var(--t-link)', fontWeight: 600, textTransform: 'uppercase' }}>Implantação</div>
                      <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--t-link)' }}>{fmtBRL(previewProposta.valor_final)}</div>
                    </div>
                    {previewProposta.parcelas && (
                      <div>
                        <div style={{ fontSize: 10, color: 'var(--t-link)', fontWeight: 600, textTransform: 'uppercase' }}>Parcelas</div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--t-link)' }}>
                          {previewProposta.parcelas}x {fmtBRL(previewProposta.valor_parcela)}
                        </div>
                      </div>
                    )}
                    {previewProposta.mensalidade_plus && (
                      <div>
                        <div style={{ fontSize: 10, color: 'var(--t-link)', fontWeight: 600, textTransform: 'uppercase' }}>Mensalidade</div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--t-link)' }}>{fmtBRL(previewProposta.mensalidade_plus)}/mês</div>
                      </div>
                    )}
                  </div>
                </div>

                <ComportamentoCliente propostaId={previewProposta.id} />

                {/* Status actions */}
                <div className="mb-4">
                  <p style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: 'var(--t-text-muted)', marginBottom: 8 }}>Alterar Status</p>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(STATUS_CONFIG).map(([k, v]) => (
                      <button key={k}
                        onClick={() => { handleStatus(previewProposta.id, k); setPreviewProposta({ ...previewProposta, status: k }); }}
                        style={{
                          padding: '4px 10px', borderRadius: 999, fontSize: 11, fontWeight: 600, cursor: 'pointer', border: '1.5px solid',
                          borderColor: previewProposta.status === k ? v.color : 'var(--t-card-border)',
                          background: previewProposta.status === k ? v.bg : 'transparent',
                          color: previewProposta.status === k ? v.color : 'var(--t-text-muted)',
                        }}>
                        {v.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Links públicos — cliente (com versões) e apresentador */}
                {previewProposta.public_token && (() => {
                  const LinkRow = ({ cor, rotulo, modo, versao }: { cor: string; rotulo: string; modo?: 'cliente' | 'apresentador' | 'express'; versao?: 'simples' | 'completa' }) => (
                    <div style={{ background: 'var(--t-content-bg)', borderRadius: 8, padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.06em', color: cor, flexShrink: 0, minWidth: 130 }}>{rotulo}</span>
                      <span style={{ fontSize: 11, color: 'var(--t-text-muted)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {propostaLink(previewProposta, modo, versao)}
                      </span>
                      <button onClick={() => handleCopyLink(previewProposta, modo, versao)}
                        style={{ fontSize: 11, color: 'var(--t-link)', fontWeight: 700, border: 'none', background: 'transparent', cursor: 'pointer', flexShrink: 0 }}>
                        Copiar
                      </button>
                    </div>
                  );
                  return (
                    <div style={{ marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <LinkRow cor="#ea580c" rotulo="⚡ Express — aceite direto" modo="express" />
                      <LinkRow cor="#16a34a" rotulo="👤 Cliente — escolhe" modo="cliente" />
                      <LinkRow cor="#0891b2" rotulo="⚡ Cliente — simplificada" modo="cliente" versao="simples" />
                      <LinkRow cor="#7c3aed" rotulo="🎬 Cliente — completa" modo="cliente" versao="completa" />
                      <LinkRow cor="#2E6EAB" rotulo="🎤 Apresentador" modo="apresentador" />
                      <p style={{ fontSize: 10, color: 'var(--t-text-muted)', marginTop: 2 }}>
                        <b>Express</b>: tela única p/ cliente leigo — só escolhe o plano e aceita, já vai ao contrato. <b>Cliente — escolhe</b>: decide entre completa e simplificada. <b>Simplificada</b>: abre direto nos planos. <b>Completa</b>: a jornada inteira. <b>Apresentador</b>: para você apresentar.
                      </p>
                      {copied && <p style={{ fontSize: 11, color: '#16a34a', fontWeight: 600 }}>✓ Link copiado!</p>}
                    </div>
                  );
                })()}
              </div>

              {/* footer actions */}
              <div style={{ padding: '12px 24px', borderTop: '1px solid var(--t-card-border)', display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button onClick={() => { openEdit(previewProposta); setPreviewProposta(null); }}
                  className="flex items-center gap-1.5"
                  style={{ padding: '7px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600, border: '1px solid var(--t-card-border)', background: 'transparent', color: 'var(--t-text-primary)', cursor: 'pointer' }}>
                  <Edit3 size={12} /> Editar
                </button>
                {previewProposta.public_token && (
                  <button
                    onClick={() => window.open(`/p/${previewProposta.public_token}`, '_blank')}
                    className="flex items-center gap-1.5"
                    style={{ padding: '7px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600, border: '1px solid var(--t-primary-border)', background: 'var(--t-primary-light)', color: 'var(--t-link)', cursor: 'pointer' }}>
                    <Eye size={12} /> Ver Proposta
                  </button>
                )}
                {previewProposta.responsavel_telefone && (
                  <button onClick={() => handleWppCliente(previewProposta)}
                    title="Enviar resumo da proposta para o WhatsApp do cliente"
                    className="flex items-center gap-1.5"
                    style={{ padding: '7px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600, border: 'none', background: '#16a34a', color: '#fff', cursor: 'pointer' }}>
                    <MessageSquare size={12} /> WhatsApp
                  </button>
                )}
                {isGestor && (
                  <button onClick={() => handleDelete(previewProposta.id)}
                    className="flex items-center gap-1.5"
                    style={{ padding: '7px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600, border: '1px solid #fca5a5', background: '#fee2e2', color: '#dc2626', cursor: 'pointer', marginLeft: 'auto' }}>
                    <Trash2 size={12} /> Excluir
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
    </>
  );
}
