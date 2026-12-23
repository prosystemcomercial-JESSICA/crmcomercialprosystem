'use client';

// Janelas do gestor na tela de Leads: configurar o funil, nova etapa e controle total.
// Separadas em 23/12/2026 (cartão #155): só são baixadas quando o gestor abre uma delas.

import React, { useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { X } from 'lucide-react';
import { EtapaFunil, fmtBRL2, Inp } from './comum';

export interface JanelasFunilProps {
  etapasFunil: EtapaFunil[];
  setEtapasFunil: React.Dispatch<React.SetStateAction<EtapaFunil[]>>;
  showConfigFunil: boolean;
  setShowConfigFunil: React.Dispatch<React.SetStateAction<boolean>>;
  showControle: boolean;
  setShowControle: React.Dispatch<React.SetStateAction<boolean>>;
  controleData: any[];
  loadData: () => Promise<void>;
}

export default function JanelasFunil(p: JanelasFunilProps) {
  const { etapasFunil, setEtapasFunil, showConfigFunil, setShowConfigFunil, showControle, setShowControle, controleData, loadData } = p;
  const [dragEtapaId, setDragEtapaId] = useState<string | null>(null);
  const [showNovaEtapa, setShowNovaEtapa] = useState(false);
  const [formEtapa, setFormEtapa] = useState({ codigo: '', nome: '', cor: '#6b7280', ordem: 99, tipo: 'ANDAMENTO' as EtapaFunil['tipo'], conta_pipeline: true });
  // Funil: editar/criar/remover etapas
  const editarEtapaFunil = async (etapa: EtapaFunil, dados: Partial<EtapaFunil>) => {
    try {
      await apiClient.client.patch(`/funil/etapas/${etapa.id}`, dados);
      await loadData();
    } catch (e: any) { console.error('Erro', e); }
  };
  // Arrastar para reordenar: solta a etapa arrastada na posição da etapa-alvo,
  // renumera `ordem` sequencialmente (0,1,2...) e persiste só as que mudaram.
  const moverEtapaFunil = async (idArrastada: string, idAlvo: string) => {
    if (idArrastada === idAlvo) return;
    const atual = [...etapasFunil].sort((a, b) => a.ordem - b.ordem);
    const idxOrigem = atual.findIndex(e => e.id === idArrastada);
    const idxDestino = atual.findIndex(e => e.id === idAlvo);
    if (idxOrigem === -1 || idxDestino === -1) return;
    const [movida] = atual.splice(idxOrigem, 1);
    atual.splice(idxDestino, 0, movida);

    const comNovaOrdem = atual.map((e, i) => ({ ...e, ordem: i }));
    setEtapasFunil(comNovaOrdem);

    // A troca de posição pode deslocar a ordem de todas as etapas entre a
    // origem e o destino — mais simples e seguro persistir todas de uma vez.
    try {
      await Promise.all(comNovaOrdem.map(e => apiClient.client.patch(`/funil/etapas/${e.id}`, { ordem: e.ordem })));
    } catch (err: any) {
      console.error('Erro ao reordenar etapas', err);
      await loadData(); // desfaz visualmente se a persistência falhar
    }
  };
  const removerEtapaFunil = async (etapa: EtapaFunil) => {
    if (etapa.fixo) { return; }
    if (!confirm(`Remover a etapa "${etapa.nome}"?`)) return;
    try {
      await apiClient.client.delete(`/funil/etapas/${etapa.id}`);
      await loadData();
    } catch (e: any) { console.error('Erro ao remover etapa', e); }
  };
  const criarNovaEtapaFunil = async () => {
    if (!formEtapa.codigo || !formEtapa.nome) return console.warn('Código e nome são obrigatórios');
    try {
      await apiClient.client.post('/funil/etapas', formEtapa);
      setShowNovaEtapa(false);
      setFormEtapa({ codigo: '', nome: '', cor: '#6b7280', ordem: 99, tipo: 'ANDAMENTO', conta_pipeline: true });
      await loadData();
    } catch (e: any) { console.error('Erro ao criar etapa', e); }
  };

  return (
    <>
      {showConfigFunil && (
        <div className="fixed inset-0 z-50 flex items-start justify-center p-4 overflow-y-auto" style={{ background: 'rgba(13,34,56,.6)' }} onClick={() => setShowConfigFunil(false)}>
          <div className="ps-card rounded-2xl shadow-2xl my-6 w-full" style={{ maxWidth: 900 }} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: '1px solid var(--t-card-border)' }}>
              <h2 className="text-sm font-extrabold" style={{ color: 'var(--t-text-primary)' }}>⚙ Configurar Etapas do Funil</h2>
              <button onClick={() => setShowConfigFunil(false)}><X size={16} style={{ color: 'var(--t-text-secondary)' }} /></button>
            </div>
            <div className="p-6 space-y-2 max-h-[70vh] overflow-y-auto">
              {etapasFunil.length === 0 ? (
                <p className="text-center py-8 text-sm" style={{ color: 'var(--t-text-secondary)' }}>Nenhuma etapa de funil configurada ainda.</p>
              ) : [...etapasFunil].sort((a, b) => a.ordem - b.ordem).map(et => (
                <div key={et.id}
                  draggable
                  onDragStart={() => setDragEtapaId(et.id)}
                  onDragEnd={() => setDragEtapaId(null)}
                  onDragOver={e => e.preventDefault()}
                  onDrop={() => { if (dragEtapaId) { moverEtapaFunil(dragEtapaId, et.id); setDragEtapaId(null); } }}
                  className="grid grid-cols-12 gap-2 items-center p-3 rounded-lg transition-opacity"
                  style={{
                    border: `1px solid ${et.fixo ? 'var(--t-primary)' : 'var(--t-card-border)'}`,
                    background: et.fixo ? 'var(--t-primary-light)' : 'var(--t-card-bg)',
                    opacity: dragEtapaId === et.id ? 0.4 : 1,
                  }}>
                  {et.fixo && <span className="col-span-12 text-[10px] font-semibold uppercase tracking-wide mb-1" style={{ color: 'var(--t-link)' }}>🔒 Coluna fixa do sistema</span>}
                  <span className="col-span-1 flex items-center justify-center cursor-grab active:cursor-grabbing text-lg select-none" title="Arraste para reordenar" style={{ color: 'var(--t-text-secondary)' }}>⠿</span>
                  <input value={et.nome}
                    onChange={e => setEtapasFunil(prev => prev.map(p => p.id === et.id ? { ...p, nome: e.target.value } : p))}
                    onBlur={() => editarEtapaFunil(et, { nome: et.nome })}
                    className="col-span-3 px-2 py-1.5 border rounded text-sm"
                    style={{ borderColor: 'var(--t-card-border)', color: 'var(--t-text-primary)' }} />
                  <input type="color" value={et.cor}
                    onChange={e => setEtapasFunil(prev => prev.map(p => p.id === et.id ? { ...p, cor: e.target.value } : p))}
                    onBlur={() => editarEtapaFunil(et, { cor: et.cor })}
                    className="col-span-1 w-full h-8 border rounded" style={{ borderColor: 'var(--t-card-border)' }} />
                  {et.fixo ? (
                    <span className="col-span-3 px-2 py-1.5 rounded text-xs font-medium" style={{ background: 'var(--t-content-bg)', color: 'var(--t-text-secondary)' }}>
                      {et.tipo === 'ANDAMENTO' ? 'Andamento' : et.tipo === 'FECHAMENTO' ? 'Fechamento' : et.tipo === 'PERDIDA' ? 'Perdida' : et.tipo === 'SEM_PERFIL' ? 'Sem perfil' : 'Reativação'}
                    </span>
                  ) : (
                    <select value={et.tipo}
                      onChange={e => { const novo = e.target.value as EtapaFunil['tipo']; setEtapasFunil(prev => prev.map(p => p.id === et.id ? { ...p, tipo: novo } : p)); editarEtapaFunil(et, { tipo: novo }); }}
                      className="col-span-3 px-2 py-1.5 border rounded text-xs" style={{ borderColor: 'var(--t-card-border)', color: 'var(--t-text-primary)' }}>
                      <option value="ANDAMENTO">Andamento</option>
                      <option value="FECHAMENTO">Fechamento</option>
                      <option value="PERDIDA">Perdida</option>
                      <option value="SEM_PERFIL">Sem perfil</option>
                      <option value="REATIVACAO">Reativação</option>
                    </select>
                  )}
                  <span className="col-span-3 text-xs truncate" style={{ color: 'var(--t-text-secondary)' }}>{et.codigo}</span>
                  {et.fixo ? (
                    <span className="col-span-1 text-center text-sm" title="Coluna fixa — não pode ser removida">🔒</span>
                  ) : (
                    <button onClick={() => removerEtapaFunil(et)} className="col-span-1 text-red-500 text-xs hover:underline">Remover</button>
                  )}
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between px-6 py-4" style={{ borderTop: '1px solid var(--t-card-border)' }}>
              <p className="text-xs" style={{ color: 'var(--t-text-secondary)' }}>🔒 Colunas fixas não podem ser removidas. Tipo "Perdida" exige motivo ao mover.</p>
              <button onClick={() => { setFormEtapa({ codigo: '', nome: '', cor: '#6b7280', ordem: 99, tipo: 'ANDAMENTO', conta_pipeline: true }); setShowNovaEtapa(true); }}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white" style={{ background: '#4B8EC8' }}>
                + Nova Etapa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Nova Etapa do Funil Modal ────────────────────────────────────── */}
      {showNovaEtapa && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center" style={{ background: 'rgba(13,34,56,.7)' }}>
          <div className="ps-card rounded-2xl shadow-2xl p-6" style={{ width: 420 }}>
            <div className="flex justify-between mb-4">
              <h3 className="font-extrabold text-sm" style={{ color: 'var(--t-text-primary)' }}>+ Nova Etapa de Funil</h3>
              <button onClick={() => setShowNovaEtapa(false)}><X size={16} style={{ color: 'var(--t-text-secondary)' }} /></button>
            </div>
            <div className="space-y-3">
              <Inp label="Código (ex: REATIVACAO_FUTURA) *" value={formEtapa.codigo}
                onChange={(e: any) => setFormEtapa(f => ({ ...f, codigo: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_') }))} />
              <Inp label="Nome visível *" value={formEtapa.nome} onChange={(e: any) => setFormEtapa(f => ({ ...f, nome: e.target.value }))} />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium mb-1.5" style={{ color: 'var(--t-text-secondary)' }}>Cor</label>
                  <input type="color" value={formEtapa.cor} onChange={e => setFormEtapa(f => ({ ...f, cor: e.target.value }))} className="w-full h-10 border rounded" style={{ borderColor: 'var(--t-card-border)' }} />
                </div>
                <Inp label="Ordem" type="number" value={formEtapa.ordem} onChange={(e: any) => setFormEtapa(f => ({ ...f, ordem: Number(e.target.value) || 99 }))} />
              </div>
              <div>
                <label className="block text-[13px] font-medium mb-1.5" style={{ color: 'var(--t-text-secondary)' }}>Tipo da etapa</label>
                <select value={formEtapa.tipo} onChange={e => setFormEtapa(f => ({ ...f, tipo: e.target.value as EtapaFunil['tipo'] }))}
                  className="w-full px-3 py-2 rounded-lg text-sm" style={{ border: '1px solid var(--t-card-border)', color: 'var(--t-text-primary)' }}>
                  <option value="ANDAMENTO">Andamento</option>
                  <option value="FECHAMENTO">Fechamento</option>
                  <option value="PERDIDA">Perdida</option>
                  <option value="SEM_PERFIL">Sem perfil</option>
                  <option value="REATIVACAO">Reativação</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" checked={formEtapa.conta_pipeline}
                  onChange={e => setFormEtapa(f => ({ ...f, conta_pipeline: e.target.checked }))}
                  className="w-4 h-4" style={{ accentColor: '#4B8EC8' }} />
                <span style={{ color: 'var(--t-text-primary)' }}>Contar no pipeline</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <button onClick={() => setShowNovaEtapa(false)} className="px-4 py-2 rounded-xl text-xs font-semibold" style={{ border: '1px solid var(--t-card-border)', color: 'var(--t-text-secondary)' }}>Cancelar</button>
              <button onClick={criarNovaEtapaFunil} className="px-4 py-2 rounded-xl text-xs font-semibold text-white" style={{ background: '#4B8EC8' }}>Criar Etapa</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Controle Total Modal (gestor) ────────────────────────────────── */}
      {showControle && (
        <div className="fixed inset-0 z-50 flex items-start justify-center p-4 overflow-y-auto" style={{ background: 'rgba(13,34,56,.6)' }} onClick={() => setShowControle(false)}>
          <div className="ps-card rounded-2xl shadow-2xl my-6 w-full" style={{ maxWidth: 980 }} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: '1px solid var(--t-card-border)' }}>
              <h2 className="text-sm font-extrabold" style={{ color: 'var(--t-text-primary)' }}>Controle Total do Comercial</h2>
              <button onClick={() => setShowControle(false)}><X size={16} style={{ color: 'var(--t-text-secondary)' }} /></button>
            </div>
            <div className="p-6 max-h-[70vh] overflow-y-auto">
              {controleData.length === 0 ? (
                <p className="text-sm text-center py-8" style={{ color: 'var(--t-text-secondary)' }}>Nenhum dado disponível</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead style={{ background: 'var(--t-content-bg)', borderBottom: '1px solid var(--t-card-border)' }}>
                      <tr>
                        {['#','Vendedor','Leads ativos','Pipeline','Vendido (mês)','Fechados','Perdidos'].map(h => (
                          <th key={h} className="px-3 py-2 text-left text-xs font-semibold" style={{ color: 'var(--t-text-secondary)' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {controleData.map((v, i) => (
                        <tr key={v.vendedor_id} style={{ borderBottom: '1px solid var(--t-card-border)', background: i % 2 === 0 ? 'var(--t-card-bg)' : 'var(--t-content-bg)' }}>
                          <td className="px-3 py-2">
                            <span className="text-xs font-bold" style={{ color: i === 0 ? '#eab308' : '#7AAACB' }}>
                              {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i+1}`}
                            </span>
                          </td>
                          <td className="px-3 py-2 font-medium" style={{ color: 'var(--t-text-primary)' }}>{v.vendedor_nome || v.vendedor_id}</td>
                          <td className="px-3 py-2" style={{ color: '#4A6E8A' }}>{v.leads_ativos}</td>
                          <td className="px-3 py-2" style={{ color: '#4A6E8A' }}>{fmtBRL2(v.pipeline)}</td>
                          <td className="px-3 py-2 font-bold text-green-600">{fmtBRL2(v.vendido_mes)}</td>
                          <td className="px-3 py-2" style={{ color: '#4A6E8A' }}>{v.fechados_mes}</td>
                          <td className="px-3 py-2 text-red-500">{v.perdidos_mes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
