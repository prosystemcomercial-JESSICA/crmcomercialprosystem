'use client';

// Aba "Vendas" de Indicações (lista de vendas adicionais, filtros, status, comissão e termos).
// Separada da página em 23/12/2026 (cartão #155): só é baixada quando a aba é aberta.

import React, { useState } from 'react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiClient } from '@/lib/api-client';
import { showToast } from '@/components/ui/Toast';
import { abrirDocumentoCliente } from '@/components/clientes/DocumentosCliente';
import { Parceiro, VendaAdicional, CATEGORIA_LABEL, ETAPA_SERVICO, CATEGORIA_COLOR, STATUS_COLOR, STATUS_LABEL, prazoFinalizacao } from './comum';

export interface AbaVendasProps {
  vendas: VendaAdicional[];
  dataLoading: boolean;
  statusFilter: string;
  setStatusFilter: React.Dispatch<React.SetStateAction<string>>;
  usuarios: { id: string; nome: string }[];
  setPropostaUpgrade: React.Dispatch<React.SetStateAction<{ id: string; titulo: string } | null>>;
  setTrocaResumo: React.Dispatch<React.SetStateAction<{ texto: string; numero?: string; textoTecnico?: string; tecnico?: string | null } | null>>;
  setFiscalModal: React.Dispatch<React.SetStateAction<{ venda: VendaAdicional; modo: 'confirmar' | 'termo'; data: string; nome: string; cpf: string; erro?: string; salvando?: boolean } | null>>;
  setTermoAviso: React.Dispatch<React.SetStateAction<{ ok: boolean; texto: string; clienteId?: string; docId?: string; nome?: string } | null>>;
  setAbaResumoTroca: React.Dispatch<React.SetStateAction<'financeiro' | 'tecnico'>>;
  loadVendas: () => Promise<void>;
  mostrarTermo: (t: any) => void;
  isGestor: boolean;
}

export default function AbaVendas(p: AbaVendasProps) {
  const { vendas, dataLoading, statusFilter, setStatusFilter, usuarios, setPropostaUpgrade, setTrocaResumo, setFiscalModal, setTermoAviso, setAbaResumoTroca, loadVendas, mostrarTermo, isGestor } = p;
  const [categoriaFilter, setCategoriaFilter] = useState('');
  const [vendedorFilter, setVendedorFilter] = useState('');
  const [apenasNovas, setApenasNovas] = useState(false);
  const abrirConfirmacaoFiscal = (v: VendaAdicional, modo: 'confirmar' | 'termo') => {
    setFiscalModal({ venda: v, modo, data: new Date().toISOString().slice(0, 10), nome: v.autorizador_nome || '', cpf: v.autorizador_cpf || '' });
  };
  // Botão "Termo aditivo" de um Pacote Fiscal confirmado: baixa o termo (gera se ainda não existe).
  const termoAditivo = async (v: VendaAdicional) => {
    if (!v.autorizador_nome || !v.autorizador_cpf) { abrirConfirmacaoFiscal(v, 'termo'); return; }
    try {
      const res = await apiClient.client.post(`/vendas-adicionais/${v.id}/termo-fiscal`, {});
      const t = res.data?.data;
      mostrarTermo(t);
      if (t?.documento_id) await abrirDocumentoCliente(t.cliente_id, t.documento_id, t.nome);
    } catch (e: any) {
      setTermoAviso({ ok: false, texto: e?.response?.data?.message || 'Não foi possível gerar o termo aditivo.' });
    }
  };
  const handleUpdateStatus = async (id: string, status: string) => {
    const payload: any = { status };
    const vendaFiscal = status === 'CONFIRMADA' ? vendas.find(x => x.id === id && x.parceiro?.categoria === 'FISCAL') : undefined;
    if (vendaFiscal) { abrirConfirmacaoFiscal(vendaFiscal, 'confirmar'); return; }
    // Ao CONFIRMAR, pergunta a data da confirmação (demais parceiros: base da
    // comissão = mês seguinte a ela). Default: hoje.
    if (status === 'CONFIRMADA') {
      const hoje = new Date().toISOString().slice(0, 10);
      const d = window.prompt('Data da confirmação (AAAA-MM-DD):', hoje);
      if (d === null) return; // cancelou
      payload.data_confirmacao = new Date(d || hoje).toISOString();
    }
    await apiClient.updateVendaAdicional(id, payload);
    loadVendas();
  };
  // Gera o resumo p/ o financeiro e copia p/ a área de transferência.
  const copiarResumoFinanceiro = async (id: string) => {
    try {
      const res = await apiClient.resumoFinanceiroVenda(id);
      const texto = res.data?.data?.texto || '';
      await navigator.clipboard.writeText(texto);
      // resumo copiado para área de transferência
    } catch (e: any) {
      console.error('Não foi possível gerar o resumo.', e);
    }
  };
  // Reabre o resumo de uma Troca de CNPJ já lançada (financeiro + técnico), a
  // qualquer momento, para copiar de novo. Usa o mesmo modal do pós-registro.
  const verResumoTroca = async (id: string, numeroContrato?: string) => {
    try {
      const res = await apiClient.resumoFinanceiroVenda(id);
      const d = res.data?.data || {};
      setAbaResumoTroca('financeiro');
      setTrocaResumo({
        texto: d.texto || '',
        textoTecnico: d.textoTecnico || '',
        tecnico: d.tecnico || null,
        numero: numeroContrato,
      });
    } catch (e: any) {
      console.error('Não foi possível carregar o resumo.', e);
    }
  };
  // ── Serviço Prosystem: textos prontos e avanço de etapa ──
  const copiarTextoServico = async (id: string, qual: 'orcamento' | 'financeiro') => {
    try {
      const r = await apiClient.textosVendaAdicional(id);
      await navigator.clipboard.writeText(r.data.data[qual]);
      showToast.success(qual === 'orcamento' ? 'Orçamento copiado' : 'Texto do Thiago copiado', qual === 'orcamento' ? 'Cole no WhatsApp do cliente.' : 'Cole no Teams para o Thiago lançar no financeiro.');
    } catch { showToast.error('Não consegui copiar', 'Tente de novo.'); }
  };
  const avancarServico = async (v: any) => {
    const prox = ETAPA_SERVICO[v.etapa]?.proxima;
    if (!prox) return;
    const dados: any = { etapa: prox };
    if (prox === 'ACEITO') {
      const nome = window.prompt('Nome completo de quem autorizou o orçamento:');
      if (!nome) return;
      const cpf = window.prompt('CPF de quem autorizou:');
      if (!cpf) return;
      dados.autorizador_nome = nome; dados.autorizador_cpf = cpf;
    }
    if (prox === 'NO_FINANCEIRO') await copiarTextoServico(v.id, 'financeiro');
    if (prox === 'LANCADO' && !window.confirm('O Thiago já lançou no financeiro? Isso confirma a venda e libera as comissões.')) return;
    try {
      await apiClient.etapaVendaAdicional(v.id, dados);
      loadVendas();
    } catch (e: any) { showToast.error('Não deu certo', e?.response?.data?.message || 'Tente de novo.'); }
  };
  const handlePagarComissao = async (id: string) => {
    await apiClient.updateVendaAdicional(id, { comissao_paga: true, status: 'PAGA' });
    loadVendas();
  };

  return (
    <>
      {/* Filtros */}
      <div className="flex flex-wrap gap-x-4 gap-y-2 items-end">
        {/* Novas (1–3 dias) — destaque para admin */}
        {isGestor && (() => {
          const agora = Date.now();
          const qtdNovas = vendas.filter(v => {
            const dias = Math.floor((agora - new Date(v.created_at).getTime()) / 86_400_000);
            return dias >= 0 && dias <= 3 && v.status === 'PENDENTE';
          }).length;
          if (qtdNovas === 0) return null;
          return (
            <div>
              <p className="text-[11px] font-semibold uppercase  mb-1">Atenção</p>
              <button onClick={() => setApenasNovas(v => !v)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${apenasNovas ? 'bg-emerald-600 text-white' : 'bg-emerald-50 border border-emerald-300 text-emerald-700 hover:bg-emerald-100'}`}>
                🆕 Novas ({qtdNovas})
                <span className="text-[10px] font-normal opacity-80">· últimos 3 dias</span>
              </button>
            </div>
          );
        })()}

        {/* Status */}
        <div>
          <p className="text-[11px] font-semibold uppercase  mb-1">Status</p>
          <div className="flex flex-wrap gap-1.5">
            {(['', 'PENDENTE', 'CONFIRMADA', 'PAGA', 'CANCELADO'] as const).map(s => (
              <button key={s} onClick={() => { setStatusFilter(s); setApenasNovas(false); }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${statusFilter === s && !apenasNovas ? 'bg-blue-600 text-white' : 'bg-white border border-gray-200  hover:bg-opacity-0'}`}>
                {s === '' ? 'Todas' : STATUS_LABEL[s]}
              </button>
            ))}
          </div>
        </div>

        {/* Categoria */}
        <div>
          <p className="text-[11px] font-semibold uppercase  mb-1">Categoria</p>
          <div className="flex flex-wrap gap-1.5">
            {(['', ...Object.keys(CATEGORIA_LABEL)] as const).map(cat => {
              const qtd = cat === '' ? vendas.length : vendas.filter(v => v.parceiro?.categoria === cat).length;
              if (qtd === 0 && cat !== '') return null;
              return (
                <button key={cat} onClick={() => setCategoriaFilter(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${categoriaFilter === cat ? 'bg-indigo-600 text-white' : 'bg-white border border-gray-200  hover:bg-opacity-0'}`}>
                  {cat === '' ? 'Todas' : `${CATEGORIA_LABEL[cat]} (${qtd})`}
                </button>
              );
            })}
          </div>
        </div>

        {/* Vendedor (gestor only) */}
        {isGestor && (() => {
          const vendedoresUnicos = [...new Map(
            vendas.filter(v => v.vendedor_id).map(v => [v.vendedor_id, (v as any).vendedor_nome || v.vendedor_id])
          ).entries()].sort((a, b) => a[1].localeCompare(b[1]));
          if (vendedoresUnicos.length < 2) return null;
          return (
            <div>
              <p className="text-[11px] font-semibold uppercase  mb-1">Vendedor</p>
              <select value={vendedorFilter} onChange={e => setVendedorFilter(e.target.value)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-gray-200  ps-card focus:outline-none focus:ring-1 focus:ring-indigo-400">
                <option value="">Todos</option>
                {vendedoresUnicos.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
              </select>
            </div>
          );
        })()}

        {/* Limpar filtros */}
        {(statusFilter || categoriaFilter || vendedorFilter || apenasNovas) && (
          <button onClick={() => { setStatusFilter(''); setCategoriaFilter(''); setVendedorFilter(''); setApenasNovas(false); }}
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-red-500 border border-red-200 hover:bg-red-50 transition-colors self-end">
            ✕ Limpar filtros
          </button>
        )}
      </div>

      {/* Lista filtrada */}
      {(() => {
        const agora = Date.now();
        const listaFiltrada = vendas.filter(v => {
          if (apenasNovas) {
            const dias = Math.floor((agora - new Date(v.created_at).getTime()) / 86_400_000);
            return dias >= 0 && dias <= 3 && v.status === 'PENDENTE';
          }
          return (
            (!statusFilter || v.status === statusFilter) &&
            (!categoriaFilter || v.parceiro?.categoria === categoriaFilter) &&
            (!vendedorFilter || v.vendedor_id === vendedorFilter)
          );
        });
        return (
      <div className="ps-card rounded-xl border border-gray-200 overflow-hidden">
        {dataLoading ? (
          <div className="p-8 text-center ">Carregando...</div>
        ) : listaFiltrada.length === 0 ? (
          <div className="p-12 text-center">
            <div className="text-4xl mb-3">💰</div>
            <p className="text-gray-500 font-medium">{vendas.length === 0 ? 'Nenhuma venda adicional registrada' : 'Nenhuma venda com esses filtros'}</p>
            <p className="text-sm  mt-1">{vendas.length === 0 ? 'Registre vendas de Pacote Fiscal, TEF, Avant/Imendes, Upgrade e mais' : `${vendas.length} venda(s) no total — ajuste os filtros acima`}</p>
          </div>
        ) : (
          <table className="w-full">
            <thead className="bg-opacity-0 border-b border-gray-200">
              <tr>
                <th className="px-5 py-3 text-left text-xs font-semibold  uppercase">Cliente</th>
                <th className="px-5 py-3 text-left text-xs font-semibold  uppercase">Produto / Parceiro</th>
                <th className="px-5 py-3 text-left text-xs font-semibold  uppercase">Vendedor</th>
                <th className="px-5 py-3 text-left text-xs font-semibold  uppercase">Comissão</th>
                <th className="px-5 py-3 text-left text-xs font-semibold  uppercase">Status</th>
                <th className="px-5 py-3 text-left text-xs font-semibold  uppercase">Prazo</th>
                <th className="px-5 py-3 text-right text-xs font-semibold  uppercase">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {listaFiltrada.map(v => (
                <tr key={v.id} className="hover:opacity-80 transition-colors">
                  <td className="px-5 py-4">
                    <p className="font-medium text-sm font-semibold">{v.cliente.nome}</p>
                    {v.cliente.empresa && <p className="text-xs ">{v.cliente.empresa}</p>}
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2 flex-wrap">
                      {v.parceiro ? (
                        <>
                          <StatusBadge
                            label={CATEGORIA_LABEL[v.parceiro.categoria] || v.parceiro.categoria}
                            color={CATEGORIA_COLOR[v.parceiro.categoria] || 'gray'}
                            size="sm"
                          />
                          <span className="text-sm" style={{ color: 'var(--t-text-primary)' }}>{v.parceiro.nome}</span>
                        </>
                      ) : (
                        <StatusBadge label="Expansão Interna" color="blue" size="sm" />
                      )}
                      {(v as any).tipo_negocio && (
                        <StatusBadge
                          size="sm"
                          label={(v as any).tipo_negocio === 'REVENDA' ? 'Revenda' : (v as any).tipo_negocio === 'EXPANSAO' ? 'Expansão' : 'Indicação'}
                          color={(v as any).tipo_negocio === 'REVENDA' ? 'green' : (v as any).tipo_negocio === 'EXPANSAO' ? 'blue' : 'yellow'}
                        />
                      )}
                    </div>
                    {v.plano_anterior && v.plano_novo && (
                      <p className="text-xs  mt-0.5">{v.plano_anterior} → {v.plano_novo}</p>
                    )}
                    {(v.mensalidade_anterior != null || v.mensalidade_nova != null) && (
                      <p className="text-xs mt-0.5">
                        <span className="text-gray-400">Mensalidade: </span>
                        <span className="text-gray-500">R$ {Number(v.mensalidade_anterior || 0).toLocaleString('pt-BR')}</span>
                        <span className="text-gray-400"> → </span>
                        <span className="font-semibold text-green-700">R$ {Number(v.mensalidade_nova || 0).toLocaleString('pt-BR')}</span>
                      </p>
                    )}
                    {v.valor_venda && (
                      <p className="text-xs  mt-0.5">R$ {v.valor_venda.toLocaleString('pt-BR')}/mês</p>
                    )}
                    {/* Datas do ciclo (indicação / confirmação / 1º venc.) */}
                    {(v.data_indicacao || v.data_confirmacao || v.data_fechamento || v.primeiro_vencimento) && (
                      <p className="text-[11px]  mt-1 flex flex-wrap gap-x-3">
                        {v.data_indicacao && <span>📅 Indicado: <b>{new Date(v.data_indicacao).toLocaleDateString('pt-BR')}</b></span>}
                        {v.data_fechamento && <span>🤝 Fechado: <b>{new Date(v.data_fechamento).toLocaleDateString('pt-BR')}</b></span>}
                        {v.data_confirmacao && <span>✅ Confirmado: <b>{new Date(v.data_confirmacao).toLocaleDateString('pt-BR')}</b></span>}
                        {v.primeiro_vencimento && <span>💳 1º venc.: <b>{new Date(v.primeiro_vencimento).toLocaleDateString('pt-BR')}</b></span>}
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    <p className="text-sm ">
                      {(v as any).vendedor_nome || usuarios.find((u: any) => u.id === v.vendedor_id)?.nome || v.vendedor_id}
                    </p>
                  </td>
                  <td className="px-5 py-4">
                    <div>
                      <p className="text-xs  mb-0.5">Vendedor</p>
                      <p className="text-sm font-semibold ">R$ {v.comissao_valor.toLocaleString('pt-BR')}</p>
                    </div>
                    {(v as any).comissao_supervisao_valor > 0 && (
                      <div className="mt-1">
                        <p className="text-xs  mb-0.5">Supervisão</p>
                        <p className="text-sm font-medium text-teal-700">R$ {(v as any).comissao_supervisao_valor.toLocaleString('pt-BR')}</p>
                      </div>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    <StatusBadge
                      label={STATUS_LABEL[v.status] || v.status}
                      color={STATUS_COLOR[v.status] || 'gray'}
                      dot
                    />
                  </td>
                  <td className="px-5 py-4">
                    {(() => {
                      const p = prazoFinalizacao(v);
                      if (!p) {
                        // Ainda em aberto: mostra há quantos dias está pendente.
                        if (v.status === 'PENDENTE') {
                          const ini = new Date(v.data_indicacao || v.created_at);
                          const dias = isNaN(ini.getTime()) ? null : Math.max(0, Math.round((Date.now() - ini.getTime()) / 86400000));
                          return dias == null ? <span className="text-xs ">—</span>
                            : <span className="text-xs text-amber-600" title="Dias em aberto desde o lançamento">⏳ {dias === 0 ? 'hoje' : `${dias}d em aberto`}</span>;
                        }
                        return <span className="text-xs ">—</span>;
                      }
                      return (
                        <span className="text-xs font-medium text-green-700" title="Tempo entre o lançamento e a confirmação da venda">
                          ✅ Finalizado {p.label}
                        </span>
                      );
                    })()}
                  </td>
                  <td className="px-5 py-4 text-right">
                    {v.etapa && ETAPA_SERVICO[v.etapa] && (
                      <span className="inline-flex flex-wrap items-center justify-end gap-1 mb-1 w-full">
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full text-white" style={{ background: ETAPA_SERVICO[v.etapa].cor }}>{ETAPA_SERVICO[v.etapa].rot}</span>
                        {['ORCAMENTO', 'ENVIADO'].includes(v.etapa) && (
                          <button onClick={() => copiarTextoServico(v.id, 'orcamento')} className="text-xs text-slate-700 border border-slate-200 rounded-lg px-2 py-1 hover:bg-slate-50">📋 Orçamento</button>
                        )}
                        {['CONCLUIDO', 'NO_FINANCEIRO', 'LANCADO'].includes(v.etapa) && v.etapa !== 'CONCLUIDO' && (
                          <button onClick={() => copiarTextoServico(v.id, 'financeiro')} className="text-xs text-slate-700 border border-slate-200 rounded-lg px-2 py-1 hover:bg-slate-50">📋 Texto do Thiago</button>
                        )}
                        {ETAPA_SERVICO[v.etapa].proxima && (ETAPA_SERVICO[v.etapa].proxima !== 'LANCADO' || isGestor) && (
                          <button onClick={() => avancarServico(v)} className="text-xs text-white rounded-lg px-2 py-1 font-medium" style={{ background: ETAPA_SERVICO[ETAPA_SERVICO[v.etapa].proxima!].cor }}>
                            {ETAPA_SERVICO[v.etapa].acao}
                          </button>
                        )}
                      </span>
                    )}
                    {v.autorizador_nome && <span className="block text-[11px] text-slate-500 mb-1">Autorizado por {v.autorizador_nome} · CPF {v.autorizador_cpf}</span>}
                    {/* Resumo p/ financeiro — Comunicação, Upgrade e Fiscal */}
                    {['COMUNICACAO', 'UPGRADE', 'FISCAL'].includes(v.parceiro?.categoria || '') && (
                      <button onClick={() => copiarResumoFinanceiro(v.id)} title="Copiar resumo para o financeiro"
                        className="mr-1 text-xs text-teal-700 border border-teal-200 rounded-lg px-2 py-1 hover:bg-teal-50 font-medium transition-colors">
                        📋 Resumo
                      </button>
                    )}
                    {/* Upgrade de plano — proposta com link público e prévia (17/12/2026) */}
                    {v.parceiro?.categoria === 'UPGRADE' && v.status !== 'CANCELADO' && (
                      <button onClick={() => setPropostaUpgrade({ id: v.id, titulo: `${(v as any).cliente?.nome_fantasia || (v as any).cliente?.nome || 'Cliente'} · ${(v as any).plano_anterior || ''} → ${(v as any).plano_novo || ''}` })}
                        title="Ver a proposta de upgrade e copiar o link para o cliente"
                        className="mr-1 text-xs text-white bg-blue-600 hover:bg-blue-700 rounded-lg px-2 py-1 font-semibold transition-colors">
                        🔗 Proposta
                      </button>
                    )}
                    {/* Pacote Fiscal confirmado — termo aditivo pronto (guardado nos documentos do cliente) */}
                    {v.parceiro?.categoria === 'FISCAL' && ['CONFIRMADA', 'PAGA'].includes(v.status) && (
                      <button onClick={() => termoAditivo(v)} title="Baixar o termo aditivo preenchido (fica nos documentos do cliente)"
                        className="mr-1 text-xs text-blue-700 border border-blue-200 rounded-lg px-2 py-1 hover:bg-blue-50 font-medium transition-colors">
                        📄 Termo aditivo
                      </button>
                    )}
                    {/* Troca de CNPJ — reabre o resumo (financeiro + técnico) p/ copiar */}
                    {v.parceiro?.categoria === 'TROCA_CNPJ' && (
                      <button onClick={() => verResumoTroca(v.id)} title="Ver resumo da troca de CNPJ (financeiro e técnico)"
                        className="mr-1 text-xs text-violet-700 border border-violet-200 rounded-lg px-2 py-1 hover:bg-violet-50 font-medium transition-colors">
                        📋 Resumo
                      </button>
                    )}
                    {isGestor && v.status === 'PENDENTE' && (
                      <button onClick={() => handleUpdateStatus(v.id, 'CONFIRMADA')}
                        className="text-xs text-blue-600 border border-blue-200 rounded-lg px-2 py-1 hover:bg-blue-50 font-medium transition-colors">
                        Confirmar
                      </button>
                    )}
                    {isGestor && v.status === 'CONFIRMADA' && (
                      <button onClick={() => handlePagarComissao(v.id)}
                        className="text-xs text-green-600 border border-green-200 rounded-lg px-2 py-1 hover:bg-green-50 font-medium transition-colors">
                        Marcar paga
                      </button>
                    )}
                    {isGestor && v.status !== 'PAGA' && v.status !== 'CANCELADO' && (
                      <button onClick={() => handleUpdateStatus(v.id, 'CANCELADO')}
                        className="ml-1 text-xs text-red-400 hover:text-red-600 transition-colors">
                        ×
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
        );
      })()}
    </>
  );
}
