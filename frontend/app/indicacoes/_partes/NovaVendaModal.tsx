'use client';

// Janela "Nova venda" de Indicações (serviço, integradora, pacote fiscal, comunicação, upgrade e troca de CNPJ).
// Separada da página em 23/12/2026 (cartão #155): só é baixada quando a janela abre.

import React, { useCallback, useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { apiClient } from '@/lib/api-client';
import { Parceiro, VendaAdicional, CATEGORIA_LABEL, STATUS_LABEL, PLANOS, TipoVenda } from './comum';

export interface NovaVendaModalProps {
  user: ReturnType<typeof useAuth>['user'];
  setVersaoKanban: React.Dispatch<React.SetStateAction<number>>;
  vendas: VendaAdicional[];
  parceiros: Parceiro[];
  clientes: any[];
  setClientes: React.Dispatch<React.SetStateAction<any[]>>;
  clienteBusca: string;
  setClienteBusca: React.Dispatch<React.SetStateAction<string>>;
  usuarios: { id: string; nome: string }[];
  lojaBusca: string;
  setLojaBusca: React.Dispatch<React.SetStateAction<string>>;
  lojaResultados: any[];
  lojaLoading: boolean;
  lojasSelMap: Record<string, any>;
  setLojasSelMap: React.Dispatch<React.SetStateAction<Record<string, any>>>;
  lojasAcrescimo: Record<string, string>;
  setLojasAcrescimo: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  showVendaModal: boolean;
  setShowVendaModal: React.Dispatch<React.SetStateAction<boolean>>;
  tipoVenda: TipoVenda;
  setTipoVenda: React.Dispatch<React.SetStateAction<TipoVenda>>;
  vendaForm: any;
  setVendaForm: React.Dispatch<React.SetStateAction<any>>;
  loadVendas: () => Promise<void>;
  parceiroSelecionado: Parceiro | undefined;
  ehComunicacao: boolean;
  isGestor: boolean;
}

export default function NovaVendaModal(p: NovaVendaModalProps) {
  const { user, setVersaoKanban, vendas, parceiros, clientes, setClientes, clienteBusca, setClienteBusca, usuarios, lojaBusca, setLojaBusca, lojaResultados, lojaLoading, lojasSelMap, setLojasSelMap, lojasAcrescimo, setLojasAcrescimo, showVendaModal, setShowVendaModal, tipoVenda, setTipoVenda, vendaForm, setVendaForm, loadVendas, parceiroSelecionado, ehComunicacao, isGestor } = p;
  const [clienteLoading, setClienteLoading] = useState(false);
  // Busca clientes da base por código, razão social, nome fantasia, nome ou CNPJ
  // (server-side, traz até 200 — antes só pegava os 20 primeiros, sem busca).
  // Inativos são marcados na lista, mas a busca traz todos p/ não "sumir" cliente.
  const buscarClientes = useCallback(async (termo: string) => {
    setClienteLoading(true);
    try {
      const res = await apiClient.getClientes(0, 200, termo || undefined);
      setClientes(res.data.data.clientes || []);
    } catch {
      setClientes([]);
    } finally {
      setClienteLoading(false);
    }
  }, []);
  const [savingVenda, setSavingVenda] = useState(false);
  const handleCreateVenda = async () => {
    // Detecta duplicado: mesmo cliente + mesmo parceiro com venda não-cancelada
    if (vendaForm.cliente_id && vendaForm.parceiro_id) {
      const dupla = vendas.find(v =>
        v.cliente_id === vendaForm.cliente_id &&
        v.parceiro_id === vendaForm.parceiro_id &&
        v.status !== 'CANCELADO'
      );
      if (dupla) {
        const nomeCliente = dupla.cliente?.nome || vendaForm.cliente_id;
        const nomeParceiro = dupla.parceiro?.nome || vendaForm.parceiro_id;
        const confirmar = window.confirm(
          `⚠️ POSSÍVEL DUPLICADO DETECTADO\n\n` +
          `Já existe uma venda de "${nomeParceiro}" para "${nomeCliente}" com status "${STATUS_LABEL[dupla.status] || dupla.status}".\n\n` +
          `Registrada em: ${new Date(dupla.created_at).toLocaleDateString('pt-BR')}\n\n` +
          `Deseja registrar mesmo assim?`
        );
        if (!confirmar) return;
      }
    }

    setSavingVenda(true);
    try {
      const payload: any = {
        cliente_id: vendaForm.cliente_id,
        parceiro_id: vendaForm.parceiro_id,
        vendedor_id: vendaForm.vendedor_id,
        tipo_negocio: vendaForm.tipo_negocio || 'INDICACAO',
        observacoes: vendaForm.observacoes || undefined,
        ...(vendaForm.descricao_servico ? { descricao_servico: vendaForm.descricao_servico } : {}),
      };
      if (vendaForm.valor_venda) payload.valor_venda = parseFloat(vendaForm.valor_venda);
      if (vendaForm.acrescimo_mensal) payload.acrescimo_mensal = parseFloat(vendaForm.acrescimo_mensal);
      if (vendaForm.plano_anterior) payload.plano_anterior = vendaForm.plano_anterior;
      if (vendaForm.plano_novo) payload.plano_novo = vendaForm.plano_novo;
      // Comunicação multi-loja + datas do ciclo
      const pSel = parceiros.find(p => p.id === vendaForm.parceiro_id);
      const isComunic = pSel?.categoria === 'COMUNICACAO';
      const isoOrUndef = (v?: string) => (v ? new Date(v).toISOString() : undefined);
      if (isComunic && (vendaForm.lojas_ids || []).length) {
        payload.lojas_ids = vendaForm.lojas_ids;
        // Acréscimo INDIVIDUAL por loja.
        payload.lojas_detalhe = (vendaForm.lojas_ids as string[]).map(id => ({
          cliente_id: id,
          acrescimo: Number((lojasAcrescimo[id] || '').toString().replace(',', '.') || 0),
        }));
      }
      if (isComunic && vendaForm.setup_loja_id) payload.setup_loja_id = vendaForm.setup_loja_id;
      payload.data_venda = isoOrUndef(vendaForm.data_venda);
      payload.data_inicio_comunicacao = isoOrUndef(vendaForm.data_inicio_comunicacao);
      payload.primeiro_vencimento = isoOrUndef(vendaForm.primeiro_vencimento);
      payload.data_indicacao = isoOrUndef(vendaForm.data_indicacao);
      payload.data_fechamento = isoOrUndef(vendaForm.data_fechamento);
      // Mensalidade atual do cliente (snapshot) p/ o backend gravar anterior→nova.
      if (mensalidadeAtual > 0) payload.mensalidade_anterior = mensalidadeAtual;
      // Forma de pagamento do setup do upgrade.
      if (setupTotal > 0) {
        payload.setup_forma = vendaForm.setup_forma || 'PARCELADO';
        if (vendaForm.setup_forma === 'ENTRADA_PARCELAS' && vendaForm.setup_entrada) {
          payload.setup_entrada = parseFloat(vendaForm.setup_entrada);
        }
        if (vendaForm.setup_parcelas) payload.setup_parcelas = Number(vendaForm.setup_parcelas);
        // Vencimento do setup: campo próprio (upgrade) ou o 1º vencimento (comunicação).
        if (vendaForm.setup_primeiro_venc) payload.setup_primeiro_venc = new Date(vendaForm.setup_primeiro_venc).toISOString();
        else if (isComunic && vendaForm.primeiro_vencimento) payload.setup_primeiro_venc = new Date(vendaForm.primeiro_vencimento).toISOString();
      }

      await apiClient.createVendaAdicional(payload);
      setVersaoKanban(v => v + 1);
      setShowVendaModal(false);
      loadVendas();
    } catch (e) { console.error(e); }
    finally { setSavingVenda(false); }
  };
  const clienteSelecionado = clientes.find((c: any) => c.id === vendaForm.cliente_id);
  const nLojasComunic = ehComunicacao ? Math.max(1, (vendaForm.lojas_ids || []).length) : 1;
  const acrescimoTotalComunic = ehComunicacao
    ? (vendaForm.lojas_ids || []).reduce((s: number, id: string) => s + Number((lojasAcrescimo[id] || '').toString().replace(',', '.') || 0), 0)
    : 0;
  // Marca/desmarca uma loja, preservando seus dados p/ exibição posterior.
  const toggleLoja = (c: any) => {
    setLojasSelMap(prev => ({ ...prev, [c.id]: { id: c.id, nome: c.nome_fantasia || c.razao_social || c.nome, codigo: c.codigo } }));
    setVendaForm((p: any) => {
      const cur: string[] = p.lojas_ids || [];
      return { ...p, lojas_ids: cur.includes(c.id) ? cur.filter(x => x !== c.id) : [...cur, c.id] };
    });
  };
  // Mensalidade atual do cliente (base) → nova = atual + acréscimo do upgrade.
  const mensalidadeAtual = Number(clienteSelecionado?.mensalidade_base || 0);
  const acrescimo = Number(vendaForm.acrescimo_mensal || 0);
  const mensalidadeNova = mensalidadeAtual + acrescimo;
  // Setup do upgrade e plano de pagamento.
  const setupTotal = Number(vendaForm.valor_venda || 0);
  const setupEntrada = vendaForm.setup_forma === 'ENTRADA_PARCELAS' ? Number(vendaForm.setup_entrada || 0) : 0;
  const setupParcelas = Math.max(1, Number(vendaForm.setup_parcelas || 1));
  const saldoSetup = Math.max(0, setupTotal - setupEntrada);
  const valorParcelaSetup = setupParcelas > 0 ? saldoSetup / setupParcelas : 0;
  const fmtReal = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  return (
    <>
      {showVendaModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="ps-card rounded-2xl shadow-xl w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Registrar Venda Adicional</h2>
              <button onClick={() => setShowVendaModal(false)} className="text-gray-400 hover:text-gray-600 text-xl">×</button>
            </div>

            <div className="space-y-3">
            <div>
              <label className="text-sm font-medium">Tipo de venda *</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-1">
                {([
                  ['SERVICO', '🛠️', 'Serviço', 'Orçamento, aceite e execução'],
                  ['INTEGRADORA', '🤝', 'Indicação de integradora', 'Imendes, Avant, TEF… · R$ 50'],
                  ['FISCAL', '🧾', 'Pacote de arquivos fiscais', 'Na mensalidade · R$ 50'],
                  ['COMUNICACAO', '🔗', 'Comunicação de dados', 'Várias lojas'],
                  ['UPGRADE', '⬆️', 'Upgrade de plano', 'Basic → Pro → Plus'],
                  ['TROCA_CNPJ', '🏢', 'Troca de CNPJ', 'Nova razão social'],
                ] as const).map(([k, ic, nome, sub]) => (
                  <button key={k} type="button"
                    onClick={() => {
                      setTipoVenda(k);
                      // Tipos com um item só no catálogo: já seleciona; integradora escolhe na lista.
                      const alvo = k === 'INTEGRADORA' ? null : parceiros.find(p => p.categoria === k);
                      setVendaForm((f: any) => ({ ...f, parceiro_id: alvo ? alvo.id : '', plano_anterior: '', plano_novo: '', tipo_negocio: k === 'INTEGRADORA' ? 'INDICACAO' : f.tipo_negocio }));
                    }}
                    className={`text-left rounded-xl border px-3 py-2 transition-colors ${tipoVenda === k ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-200' : 'border-gray-200 hover:bg-gray-50'}`}>
                    <span className="block text-lg leading-none">{ic}</span>
                    <span className="block text-sm font-semibold mt-1">{nome}</span>
                    <span className="block text-[11px] text-gray-500">{sub}</span>
                  </button>
                ))}
              </div>
            </div>

              <div>
                <label className="text-sm font-medium ">Cliente da base *</label>
                <div className="flex gap-2 mt-1">
                  <input
                    type="text"
                    value={clienteBusca}
                    onChange={e => setClienteBusca(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); buscarClientes(clienteBusca); } }}
                    placeholder="Buscar por código, razão social, fantasia, nome ou CNPJ…"
                    className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => buscarClientes(clienteBusca)}
                    className="px-3 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 whitespace-nowrap"
                  >
                    {clienteLoading ? '…' : '🔍 Buscar'}
                  </button>
                </div>
                <select value={vendaForm.cliente_id} onChange={e => setVendaForm((p: any) => ({ ...p, cliente_id: e.target.value }))}
                  className="w-full mt-2 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  size={clientes.length > 6 ? 6 : undefined}>
                  <option value="">{clienteLoading ? 'Carregando…' : `Selecione… (${clientes.length} encontrado${clientes.length === 1 ? '' : 's'})`}</option>
                  {clientes.map((c: any) => {
                    const nome = c.razao_social || c.nome_fantasia || c.nome || c.empresa || 'Sem nome';
                    const extra = [c.codigo && `#${c.codigo}`, c.nome_fantasia && c.nome_fantasia !== nome ? c.nome_fantasia : '', c.cnpj].filter(Boolean).join(' · ');
                    const inativo = (c.situacao || '').toUpperCase().startsWith('INAT');
                    return (
                      <option key={c.id} value={c.id}>
                        {nome}{extra ? ` — ${extra}` : ''}{inativo ? ' (INATIVO)' : ''}
                      </option>
                    );
                  })}
                </select>
                <p className="mt-1 text-xs ">Digite e clique em Buscar (ou Enter). Busca toda a base por código, razão social, nome fantasia, nome ou CNPJ.</p>
              </div>

              <div>
                {(!tipoVenda || tipoVenda === 'INTEGRADORA') && (<>
                <label className="text-sm font-medium ">{tipoVenda === 'INTEGRADORA' ? 'Qual integradora? *' : 'Produto / Parceiro *'}</label>
                <select value={vendaForm.parceiro_id} onChange={e => setVendaForm((p: any) => ({ ...p, parceiro_id: e.target.value, plano_anterior: '', plano_novo: '' }))}
                  className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="">Selecione...</option>
                  {/* Agrupado por categoria: ex. Corretor Tributário → Avant, Imendes; TEF → parceiros de TEF */}
                  {Object.entries(parceiros.filter(p => tipoVenda !== 'INTEGRADORA' || ['TEF', 'TRIBUTARIO', 'INTEGRADORA', 'OUTRO'].includes(p.categoria)).reduce((acc: Record<string, Parceiro[]>, p) => {
                    (acc[p.categoria] = acc[p.categoria] || []).push(p); return acc;
                  }, {})).map(([cat, lista]) => (
                    <optgroup key={cat} label={CATEGORIA_LABEL[cat] || cat}>
                      {(lista as Parceiro[]).map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
                    </optgroup>
                  ))}
                </select>
                </>)}
                {parceiroSelecionado?.pitch && (
                  <p className="mt-1.5 text-xs text-blue-600 bg-blue-50 rounded p-2 italic">"{parceiroSelecionado.pitch}"</p>
                )}
                {parceiroSelecionado && (
                  <p className="mt-1 text-xs ">
                    Comissão: <span className="font-semibold text-green-700">R$ {parceiroSelecionado.comissao_valor.toLocaleString('pt-BR')}</span>
                    {parceiroSelecionado.tabela_valores && ` · ${parceiroSelecionado.tabela_valores}`}
                  </p>
                )}
                {parceiroSelecionado?.categoria === 'SERVICO' && (
                  <div className="mt-3 rounded-lg border border-slate-200 p-3 space-y-2">
                    <div>
                      <label className="text-sm font-medium">Demanda (descreva o serviço) *</label>
                      <textarea rows={3} value={vendaForm.descricao_servico || ''} onChange={e => setVendaForm((p: any) => ({ ...p, descricao_servico: e.target.value }))}
                        placeholder="Ex.: Migração do cadastro de produtos do sistema antigo + treinamento de 2 h para a equipe do caixa"
                        className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="text-xs font-medium">Valor do serviço (R$) *</label>
                        <input type="number" step="0.01" min="0" value={vendaForm.valor_venda || ''} onChange={e => setVendaForm((p: any) => ({ ...p, valor_venda: e.target.value }))}
                          placeholder="Ex.: 450,00" className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                      </div>
                      <div>
                        <label className="text-xs font-medium">1º vencimento</label>
                        <input type="date" value={vendaForm.setup_primeiro_venc || ''} onChange={e => setVendaForm((p: any) => ({ ...p, setup_primeiro_venc: e.target.value }))}
                          className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                      </div>
                      <div>
                        <label className="text-xs font-medium">Parcelas</label>
                        <input type="number" min="1" max="24" value={vendaForm.setup_parcelas || 1} onChange={e => setVendaForm((p: any) => ({ ...p, setup_parcelas: e.target.value }))}
                          className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                      </div>
                      <div>
                        <label className="text-xs font-medium">Entrada (R$, opcional)</label>
                        <input type="number" step="0.01" min="0" value={vendaForm.setup_entrada || ''} onChange={e => setVendaForm((p: any) => ({ ...p, setup_entrada: e.target.value, setup_forma: e.target.value ? 'ENTRADA_PARCELAS' : 'PARCELADO' }))}
                          className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                      </div>
                    </div>
                    <p className="text-xs text-slate-500">Comissão: 15% do valor para o vendedor e 5% para a supervisão (sobre o serviço, nunca sobre a mensalidade). O serviço começa em &quot;Orçamento&quot;.</p>
                  </div>
                )}
                {/* Aviso inline de duplicado */}
                {vendaForm.cliente_id && vendaForm.parceiro_id && (() => {
                  const dupla = vendas.find(v =>
                    v.cliente_id === vendaForm.cliente_id &&
                    v.parceiro_id === vendaForm.parceiro_id &&
                    v.status !== 'CANCELADO'
                  );
                  if (!dupla) return null;
                  return (
                    <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                      <p className="font-bold mb-0.5">⚠️ Possível duplicado detectado</p>
                      <p>Já existe uma venda de <b>{dupla.parceiro?.nome}</b> para este cliente com status <b>{STATUS_LABEL[dupla.status] || dupla.status}</b> (registrada em {new Date(dupla.created_at).toLocaleDateString('pt-BR')}).</p>
                      <p className="mt-0.5 text-amber-700">Você ainda pode salvar, mas confirme se não é um lançamento repetido.</p>
                    </div>
                  );
                })()}
              </div>

              {/* ── COMUNICAÇÃO: lojas que vão se comunicar (acréscimo por loja) ── */}
              {ehComunicacao && (
                <div className="rounded-lg border border-teal-200 bg-teal-50 p-3 space-y-3">
                  <p className="text-sm font-bold text-teal-800">📡 Lojas que vão se comunicar</p>
                  <p className="text-[11px] text-teal-700">O acréscimo na mensalidade é cobrado <b>por loja</b>. Pesquise e marque todas as lojas envolvidas.</p>

                  {/* Busca própria das lojas */}
                  <input
                    type="text"
                    value={lojaBusca}
                    onChange={e => setLojaBusca(e.target.value)}
                    placeholder="🔍 Pesquisar loja por código, razão social, fantasia ou CNPJ…"
                    className="w-full px-3 py-2 border border-teal-200 rounded-lg text-sm ps-card focus:outline-none focus:ring-2 focus:ring-teal-400"
                    autoComplete="off"
                  />
                  {lojaBusca.trim().length >= 2 && (
                    <div className="max-h-40 overflow-auto rounded border border-teal-200 ps-card divide-y">
                      {lojaLoading && <p className="text-xs  p-2">Buscando…</p>}
                      {!lojaLoading && lojaResultados.length === 0 && <p className="text-xs  p-2">Nenhuma loja encontrada.</p>}
                      {lojaResultados.map((c: any) => {
                        const nome = c.nome_fantasia || c.razao_social || c.nome || 'Sem nome';
                        const marcada = (vendaForm.lojas_ids || []).includes(c.id);
                        return (
                          <label key={c.id} className="flex items-center gap-2 px-2 py-1.5 text-sm cursor-pointer hover:bg-teal-50">
                            <input type="checkbox" checked={marcada} onChange={() => toggleLoja(c)} />
                            <span>{nome}{c.codigo ? ` · #${c.codigo}` : ''}{c.cidade ? ` · ${c.cidade}` : ''}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {/* Lojas selecionadas — cada uma com seu acréscimo individual.
                      Deixe 0 (ou vazio) p/ lojas que já comunicam e estão só sendo associadas. */}
                  {(vendaForm.lojas_ids || []).length > 0 && (
                    <div className="rounded border border-teal-200 ps-card divide-y">
                      {(vendaForm.lojas_ids || []).map((lid: string) => {
                        const info = lojasSelMap[lid] || lojaResultados.find((x: any) => x.id === lid) || {};
                        const nome = info.nome || info.nome_fantasia || info.razao_social || lid;
                        return (
                          <div key={lid} className="flex items-center gap-2 px-2 py-1.5">
                            <button type="button" title="Remover loja"
                              onClick={() => { setVendaForm((p: any) => ({ ...p, lojas_ids: (p.lojas_ids || []).filter((x: string) => x !== lid), setup_loja_id: p.setup_loja_id === lid ? '' : p.setup_loja_id })); setLojasAcrescimo(prev => { const n = { ...prev }; delete n[lid]; return n; }); }}
                              className="text-red-400 hover:text-red-600 font-bold text-sm">×</button>
                            <span className="flex-1 text-sm  truncate">{info.codigo ? `${info.codigo} · ` : ''}{nome}</span>
                            <div className="flex items-center gap-1 shrink-0">
                              <span className="text-[11px] ">+ R$</span>
                              <input type="number" step="0.01" min="0" value={lojasAcrescimo[lid] || ''}
                                onChange={e => setLojasAcrescimo(prev => ({ ...prev, [lid]: e.target.value }))}
                                placeholder="0,00"
                                className="w-24 px-2 py-1 border border-gray-200 rounded text-sm text-right" />
                              <span className="text-[11px] ">/mês</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="text-xs text-teal-800">
                    {nLojasComunic} loja(s) · acréscimo total: <b>R$ {acrescimoTotalComunic.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}/mês</b>
                  </div>

                  {/* Setup: valor cobrado + de qual loja + forma de pagamento */}
                  <div className="rounded border border-teal-200 ps-card p-2 space-y-2">
                    <p className="text-xs font-semibold text-teal-800">Setup (cobrado de UMA loja)</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="text-xs font-medium ">Valor do setup (R$)</label>
                        <input type="number" step="0.01" min="0" value={vendaForm.valor_venda || ''}
                          onChange={e => setVendaForm((p: any) => ({ ...p, valor_venda: e.target.value }))}
                          placeholder="Ex: 650,00" className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm ps-card" />
                      </div>
                      <div>
                        <label className="text-xs font-medium ">Cobrado da loja</label>
                        <select value={vendaForm.setup_loja_id || ''} onChange={e => setVendaForm((p: any) => ({ ...p, setup_loja_id: e.target.value }))}
                          className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm ps-card">
                          <option value="">Selecione a loja…</option>
                          {(vendaForm.lojas_ids || []).map((lid: string) => {
                            const info = lojasSelMap[lid] || {};
                            return <option key={lid} value={lid}>{info.codigo ? `${info.codigo} · ` : ''}{info.nome || lid}</option>;
                          })}
                        </select>
                      </div>
                    </div>
                    {/* Forma de pagamento do setup */}
                    <div className="flex gap-2">
                      {[['PARCELADO', 'Parcelamento direto'], ['ENTRADA_PARCELAS', 'Entrada + parcelamento']].map(([v, label]) => (
                        <button key={v} type="button" onClick={() => setVendaForm((p: any) => ({ ...p, setup_forma: v }))}
                          className={`flex-1 px-2 py-1.5 rounded-lg text-xs border ${vendaForm.setup_forma === v ? 'bg-teal-600 text-white border-teal-600' : 'bg-white  border-gray-200'}`}>
                          {label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {vendaForm.setup_forma === 'ENTRADA_PARCELAS' && (
                        <div>
                          <label className="text-xs font-medium ">Entrada (R$)</label>
                          <input type="number" step="0.01" min="0" value={vendaForm.setup_entrada || ''}
                            onChange={e => setVendaForm((p: any) => ({ ...p, setup_entrada: e.target.value }))}
                            placeholder="0,00" className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm ps-card" />
                        </div>
                      )}
                      <div>
                        <label className="text-xs font-medium ">Nº de parcelas</label>
                        <input type="number" min="1" max="24" value={vendaForm.setup_parcelas || 1}
                          onChange={e => setVendaForm((p: any) => ({ ...p, setup_parcelas: e.target.value }))}
                          className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm ps-card" />
                      </div>
                    </div>
                    {Number(vendaForm.valor_venda || 0) > 0 && (
                      <p className="text-[11px] text-teal-700">
                        {vendaForm.setup_forma === 'ENTRADA_PARCELAS'
                          ? `Entrada R$ ${Number(vendaForm.setup_entrada || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} + ${Math.max(1, Number(vendaForm.setup_parcelas || 1))}x de R$ ${valorParcelaSetup.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                          : `${Math.max(1, Number(vendaForm.setup_parcelas || 1))}x de R$ ${valorParcelaSetup.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
                      </p>
                    )}
                    {Number(vendaForm.valor_venda || 0) > 0 && (
                      <div className="mt-2 rounded-lg bg-green-50 border border-green-200 px-3 py-2 text-[11px] text-green-800">
                        <b>Comissão sobre o setup:</b> Vendedor 15% = R$ {(Number(vendaForm.valor_venda || 0) * 0.15).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} · Supervisão 5% = R$ {(Number(vendaForm.valor_venda || 0) * 0.05).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        <span className="block text-green-600">Paga no mês seguinte ao 1º vencimento, após a confirmação.</span>
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs font-medium ">Data inicial da venda</label>
                      <input type="date" value={vendaForm.data_venda || ''} onChange={e => setVendaForm((p: any) => ({ ...p, data_venda: e.target.value }))}
                        className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm ps-card" />
                    </div>
                    <div>
                      <label className="text-xs font-medium ">Início da comunicação</label>
                      <input type="date" value={vendaForm.data_inicio_comunicacao || ''} onChange={e => setVendaForm((p: any) => ({ ...p, data_inicio_comunicacao: e.target.value }))}
                        className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm ps-card" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-xs font-medium ">Primeiro vencimento</label>
                      <input type="date" value={vendaForm.primeiro_vencimento || ''} onChange={e => setVendaForm((p: any) => ({ ...p, primeiro_vencimento: e.target.value }))}
                        className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm ps-card" />
                      <p className="text-[11px] text-teal-700 mt-1">A comissão do vendedor entra no <b>mês seguinte</b> a este vencimento.</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Tipo do negócio: Indicação (R$50) ou Revenda (valor do parceiro) — só para integradora */}
              <div style={{ display: tipoVenda && tipoVenda !== 'INTEGRADORA' ? 'none' : undefined }}>
                <label className="text-sm font-medium ">Tipo do negócio *</label>
                <div className="flex gap-2 mt-1">
                  {[['INDICACAO', 'Indicação', 'Comissão R$ 50'], ['REVENDA', 'Revenda', 'Comissão do parceiro']].map(([val, label, hint]) => {
                    const ativo = (vendaForm.tipo_negocio || 'INDICACAO') === val;
                    return (
                      <button key={val} type="button" onClick={() => setVendaForm((p: any) => ({ ...p, tipo_negocio: val }))}
                        className="flex-1 px-3 py-2 rounded-lg border text-sm text-left transition-colors"
                        style={{ borderColor: ativo ? '#2563eb' : '#e5e7eb', background: ativo ? '#eff6ff' : '#fff' }}>
                        <div className="font-semibold" style={{ color: ativo ? '#2563eb' : '#374151' }}>{label}</div>
                        <div className="text-[10px] ">{hint}</div>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1 text-[11px] ">
                  Indicação fica <b>pendente</b> até o retorno do parceiro — depois você confirma a venda.
                </p>
              </div>

              {/* Acréscimo na mensalidade — oculto na Comunicação (cada loja tem o seu), no serviço e na integradora */}
              {!ehComunicacao && tipoVenda !== 'SERVICO' && tipoVenda !== 'INTEGRADORA' && (
              <div>
                <label className="text-sm font-medium ">
                  Acréscimo na mensalidade (R$/mês)
                  {parceiroSelecionado?.categoria === 'FISCAL' && <span className="text-amber-600"> *</span>}
                </label>
                <input type="number" step="0.01" min="0" value={vendaForm.acrescimo_mensal || ''}
                  onChange={e => setVendaForm((p: any) => ({ ...p, acrescimo_mensal: e.target.value }))}
                  placeholder="Ex: 80,00"
                  className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                <p className="mt-1 text-[11px] ">
                  Valor negociado a mais por mês com o cliente. Soma na <b>mensalidade total</b> da ficha do cliente quando a venda for confirmada.
                </p>
              </div>
              )}

              {/* Datas do negócio: indicação (demais parceiros) + fechamento. A
                  comissão entra no mês seguinte à CONFIRMAÇÃO (informada ao confirmar). */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" style={{ display: tipoVenda === 'SERVICO' ? 'none' : undefined }}>
                {!ehComunicacao && (
                  <div>
                    <label className="text-sm font-medium ">Data da indicação</label>
                    <input type="date" value={vendaForm.data_indicacao || ''} onChange={e => setVendaForm((p: any) => ({ ...p, data_indicacao: e.target.value }))}
                      className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                )}
                <div>
                  <label className="text-sm font-medium ">Data de fechamento</label>
                  <input type="date" value={vendaForm.data_fechamento || ''} onChange={e => setVendaForm((p: any) => ({ ...p, data_fechamento: e.target.value }))}
                    className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
              </div>
              {!ehComunicacao && (
                <p className="text-[11px] ">Ao confirmar, você informa a data da confirmação e a comissão entra no <b>mês seguinte</b>.</p>
              )}

              {/* Mensalidade atual → nova (atual + acréscimo) */}
              {vendaForm.cliente_id && (
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-3">
                  <p className="text-xs font-semibold text-blue-700 mb-2">💳 Impacto na mensalidade do cliente</p>
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-center flex-1">
                      <p className="text-[11px] ">Plano atual</p>
                      <p className="text-base font-bold ">{fmtReal(mensalidadeAtual)}</p>
                      <p className="text-[10px] ">{clienteSelecionado?.plano || '—'}/mês</p>
                    </div>
                    <span className="text-gray-400 text-lg">→</span>
                    <div className="text-center flex-1">
                      <p className="text-[11px] ">Novo plano</p>
                      <p className="text-base font-extrabold text-green-700">{fmtReal(mensalidadeNova)}</p>
                      <p className="text-[10px] ">
                        {acrescimo > 0 ? `+ ${fmtReal(acrescimo)}/mês` : 'sem acréscimo'}
                      </p>
                    </div>
                  </div>
                  {mensalidadeAtual === 0 && (
                    <p className="mt-2 text-[10px] text-amber-600">⚠️ Este cliente não tem mensalidade cadastrada na ficha. Informe o acréscimo para ver a nova mensalidade.</p>
                  )}
                </div>
              )}

              <div>
                <label className="text-sm font-medium ">Vendedor *</label>
                {isGestor ? (
                  // Supervisão/CEO: pode indicar qual vendedor fez a venda.
                  <select value={vendaForm.vendedor_id} onChange={e => setVendaForm((p: any) => ({ ...p, vendedor_id: e.target.value }))}
                    className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                    <option value="">Selecione o vendedor...</option>
                    {usuarios.map((u: any) => (
                      <option key={u.id} value={u.id}>{u.nome}</option>
                    ))}
                  </select>
                ) : (
                  // Vendedor logado: registra para si mesmo (nome fixo).
                  <input
                    value={(user as any)?.nome || 'Você'}
                    disabled
                    className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm bg-opacity-0 "
                  />
                )}
              </div>

              {parceiroSelecionado?.categoria === 'UPGRADE' ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium ">Plano atual</label>
                    <select value={vendaForm.plano_anterior} onChange={e => setVendaForm((p: any) => ({ ...p, plano_anterior: e.target.value }))}
                      className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                      <option value="">Selecione...</option>
                      {PLANOS.map(p => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-sm font-medium ">Novo plano</label>
                    <select value={vendaForm.plano_novo} onChange={e => setVendaForm((p: any) => ({ ...p, plano_novo: e.target.value }))}
                      className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                      <option value="">Selecione...</option>
                      {PLANOS.map(p => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </div>
                  {/* Setup do upgrade (valor único cobrado pela mudança de plano) */}
                  <div className="col-span-2">
                    <label className="text-sm font-medium ">Valor do setup do upgrade (R$)</label>
                    <input type="number" step="0.01" min="0" value={vendaForm.valor_venda}
                      onChange={e => setVendaForm((p: any) => ({ ...p, valor_venda: e.target.value }))}
                      placeholder="Ex: 200,00"
                      className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    <p className="mt-1 text-[11px] ">Valor único cobrado pelo upgrade. O acréscimo na mensalidade é informado no campo acima.</p>
                  </div>

                  {/* Forma de pagamento do setup */}
                  {setupTotal > 0 && (
                    <div className="col-span-2 rounded-xl border border-gray-200 bg-opacity-0 p-3 space-y-3">
                      <p className="text-xs font-semibold ">Forma de pagamento do setup</p>
                      <div className="flex gap-2">
                        {[
                          { v: 'PARCELADO', l: 'Parcelado direto' },
                          { v: 'ENTRADA_PARCELAS', l: 'Entrada + parcelas' },
                        ].map(o => (
                          <button key={o.v} type="button"
                            onClick={() => setVendaForm((p: any) => ({ ...p, setup_forma: o.v }))}
                            className={`flex-1 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                              vendaForm.setup_forma === o.v ? 'bg-blue-600 text-white border-blue-600' : 'bg-white  border-gray-200'
                            }`}>
                            {o.l}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        {vendaForm.setup_forma === 'ENTRADA_PARCELAS' && (
                          <div>
                            <label className="text-[11px] font-medium ">Entrada (R$)</label>
                            <input type="number" step="0.01" min="0" value={vendaForm.setup_entrada || ''}
                              onChange={e => setVendaForm((p: any) => ({ ...p, setup_entrada: e.target.value }))}
                              placeholder="0,00"
                              className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                          </div>
                        )}
                        <div>
                          <label className="text-[11px] font-medium ">Parcelas do saldo</label>
                          <select value={vendaForm.setup_parcelas || 1}
                            onChange={e => setVendaForm((p: any) => ({ ...p, setup_parcelas: Number(e.target.value) }))}
                            className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm ps-card focus:outline-none focus:ring-2 focus:ring-blue-500">
                            {[1, 2, 3, 4, 5, 6, 10, 12].map(n => <option key={n} value={n}>{n}x</option>)}
                          </select>
                        </div>
                        <div className={vendaForm.setup_forma === 'ENTRADA_PARCELAS' ? '' : 'col-span-1'}>
                          <label className="text-[11px] font-medium ">Vencimento da 1ª parcela</label>
                          <input type="date" value={vendaForm.setup_primeiro_venc || ''}
                            onChange={e => setVendaForm((p: any) => ({ ...p, setup_primeiro_venc: e.target.value }))}
                            className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                        </div>
                      </div>

                      {/* Resumo do parcelamento */}
                      <div className="text-[11px]  ps-card rounded-lg border border-gray-100 p-2">
                        {vendaForm.setup_forma === 'ENTRADA_PARCELAS' && setupEntrada > 0 && (
                          <p>Entrada: <b>{fmtReal(setupEntrada)}</b></p>
                        )}
                        <p>Saldo: <b>{fmtReal(saldoSetup)}</b> em <b>{setupParcelas}x</b> de <b className="text-blue-700">{fmtReal(valorParcelaSetup)}</b></p>
                        {vendaForm.setup_primeiro_venc && (
                          <p className="text-gray-400">1ª em {new Date(vendaForm.setup_primeiro_venc).toLocaleDateString('pt-BR')} · demais mensais sucessivas</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <label className="text-sm font-medium ">Valor para o cliente (R$/mês)</label>
                  <input type="number" value={vendaForm.valor_venda} onChange={e => setVendaForm((p: any) => ({ ...p, valor_venda: e.target.value }))}
                    placeholder="Opcional"
                    className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
              )}

              <div>
                <label className="text-sm font-medium ">Observações</label>
                <textarea value={vendaForm.observacoes} onChange={e => setVendaForm((p: any) => ({ ...p, observacoes: e.target.value }))}
                  rows={2} placeholder="Detalhes da conversa, próximos passos..."
                  className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none" />
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button onClick={() => setShowVendaModal(false)}
                className="flex-1 px-4 py-2 border border-gray-200 rounded-lg text-sm  hover:opacity-80">
                Cancelar
              </button>
              <button onClick={handleCreateVenda}
                disabled={!vendaForm.cliente_id || !vendaForm.parceiro_id || !vendaForm.vendedor_id || savingVenda}
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors">
                {savingVenda ? 'Registrando...' : 'Registrar Venda'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
