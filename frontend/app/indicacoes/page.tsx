'use client';

import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiClient } from '@/lib/api-client';
import KanbanServicos from '@/components/crosssell/KanbanServicos';
import { abrirDocumentoCliente } from '@/components/clientes/DocumentosCliente';
import dynamic from 'next/dynamic';
import { carregandoNoLugar, carregandoSobreposto } from '@/components/ui/CarregandoParte';
import { ROLES_GESTOR, CATEGORIA_LABEL, CATEGORIA_COLOR } from './_partes/comum';
import type { VendaAdicional, Parceiro } from './_partes/comum';

// Abas e janelas baixadas só quando abertas (23/12/2026, cartão #155 do Satelis Central). De início carrega só a
// aba padrão (Serviços). Os gráficos (Dashboard e Resultado anual) usam uma biblioteca pesada e agora só chegam ao
// navegador quando a aba deles é aberta.
const DashboardCrossSell = dynamic(() => import('@/components/crosssell/DashboardCrossSell').then((m) => m.DashboardCrossSell), { ssr: false, loading: carregandoNoLugar });
const ResultadoAnual = dynamic(() => import('./_partes/ResultadoAnual'), { ssr: false, loading: carregandoNoLugar });
const AbaVendas = dynamic(() => import('./_partes/AbaVendas'), { ssr: false, loading: carregandoNoLugar });
const NovaVendaModal = dynamic(() => import('./_partes/NovaVendaModal'), { ssr: false, loading: carregandoSobreposto });
const TrocaCnpjModal = dynamic(() => import('./_partes/TrocaCnpjModal'), { ssr: false, loading: carregandoSobreposto });
const PropostaUpgradeModal = dynamic(() => import('@/components/crosssell/PropostaUpgradeModal'), { ssr: false, loading: carregandoSobreposto });

export default function IndicacoesPage() {
  const { isAuthenticated, loading, user } = useAuth();
  const router = useRouter();

  const [tab, setTab] = useState<'dashboard' | 'servicos' | 'vendas' | 'negociacao' | 'parceiros' | 'resultado'>('servicos');
  const [versaoKanban, setVersaoKanban] = useState(0);
  const [resultadoAnual, setResultadoAnual] = useState<any>(null);
  const [resultadoLoading, setResultadoLoading] = useState(false);
  const [anoResultado, setAnoResultado] = useState(new Date().getFullYear());
  const [vendas, setVendas] = useState<VendaAdicional[]>([]);
  const [negociacoes, setNegociacoes] = useState<any[]>([]);
  const [negociacaoLoading, setNegociacaoLoading] = useState(false);
  const [parceiros, setParceiros] = useState<Parceiro[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [dataLoading, setDataLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [clientes, setClientes] = useState<any[]>([]);
  const [clienteBusca, setClienteBusca] = useState('');
  const [usuarios, setUsuarios] = useState<{ id: string; nome: string }[]>([]);

  // Troca de CNPJ
  const [showTroca, setShowTroca] = useState(false);
  const [propostaUpgrade, setPropostaUpgrade] = useState<{ id: string; titulo: string } | null>(null);
  const [trocaResumo, setTrocaResumo] = useState<{ texto: string; numero?: string; textoTecnico?: string; tecnico?: string | null } | null>(null);
  // Pacote Fiscal: confirmar pede nome completo + CPF de quem autorizou; o termo aditivo vai pronto
  // para os documentos (contrato) do cliente. modo 'termo' = venda já confirmada, só falta o termo.
  const [fiscalModal, setFiscalModal] = useState<{ venda: VendaAdicional; modo: 'confirmar' | 'termo'; data: string; nome: string; cpf: string; erro?: string; salvando?: boolean } | null>(null);
  const [termoAviso, setTermoAviso] = useState<{ ok: boolean; texto: string; clienteId?: string; docId?: string; nome?: string } | null>(null);
  const [abaResumoTroca, setAbaResumoTroca] = useState<'financeiro' | 'tecnico'>('financeiro');


  // Abre a Troca de CNPJ garantindo a lista de vendedores carregada no dropdown.
  const abrirTroca = async () => {
    if (usuarios.length === 0) {
      try { const r = await apiClient.getVendedores(); setUsuarios(r.data?.data || []); }
      catch { setUsuarios([]); }
    }
    setShowTroca(true);
  };



  // Busca PRÓPRIA das lojas que vão se comunicar (separada da busca de cliente).
  const [lojaBusca, setLojaBusca] = useState('');
  const [lojaResultados, setLojaResultados] = useState<any[]>([]);
  const [lojaLoading, setLojaLoading] = useState(false);
  // Guarda os dados (nome/código) das lojas SELECIONADAS p/ exibir mesmo quando
  // somem dos resultados da busca atual.
  const [lojasSelMap, setLojasSelMap] = useState<Record<string, any>>({});
  // Acréscimo INDIVIDUAL por loja (id → valor em texto). 0/vazio = só associar.
  const [lojasAcrescimo, setLojasAcrescimo] = useState<Record<string, string>>({});

  // Modal venda
  const [showVendaModal, setShowVendaModal] = useState(false);
  // Tipo de venda escolhido nos cartões do topo do formulário (define os campos que aparecem).
  const [tipoVenda, setTipoVenda] = useState<null | 'SERVICO' | 'INTEGRADORA' | 'FISCAL' | 'COMUNICACAO' | 'UPGRADE' | 'TROCA_CNPJ'>(null);
  const [vendaForm, setVendaForm] = useState<any>({
    cliente_id: '', parceiro_id: '', vendedor_id: '', valor_venda: '',
    plano_anterior: '', plano_novo: '', observacoes: '',
  });

  // Modal parceiro
  const [showParceiroModal, setShowParceiroModal] = useState(false);
  const [parceiroForm, setParceiroForm] = useState<any>({
    nome: '', categoria: 'INTEGRADORA', pitch: '', comissao_valor: '50', tabela_valores: '',
  });
  const [savingParceiro, setSavingParceiro] = useState(false);
  const [editingParceiro, setEditingParceiro] = useState<Parceiro | null>(null);

  useEffect(() => {
    if (!isAuthenticated && !loading) router.push('/');
  }, [isAuthenticated, loading]);

  const loadVendas = useCallback(async () => {
    setDataLoading(true);
    try {
      const params: any = {};
      if (statusFilter) params.status = statusFilter;
      const res = await apiClient.getVendasAdicionais(params);
      setVendas(res.data.data.vendas);
      setStats(res.data.data.stats);
    } catch (e) { console.error(e); }
    finally { setDataLoading(false); }
  }, [statusFilter]);

  const loadParceiros = useCallback(async () => {
    try {
      const res = await apiClient.getParceiros();
      setParceiros(res.data.data);
    } catch (e) { console.error(e); }
  }, []);

  const loadNegociacoes = useCallback(async () => {
    setNegociacaoLoading(true);
    try { const r = await apiClient.getOportunidadesNegociacao(); setNegociacoes(r.data?.data || []); }
    catch { setNegociacoes([]); } finally { setNegociacaoLoading(false); }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    loadVendas();
    loadParceiros();
    loadNegociacoes();
  }, [isAuthenticated, loadVendas, loadParceiros, loadNegociacoes]);

  // Aba "Resultado Anual" — gráficos que antes eram exclusivos de /vendas-adicionais.
  useEffect(() => {
    if (tab !== 'resultado') return;
    setResultadoLoading(true);
    apiClient.getVendasAdicionaisCEO(anoResultado)
      .then(r => setResultadoAnual(r.data?.data || null))
      .catch(() => setResultadoAnual(null))
      .finally(() => setResultadoLoading(false));
  }, [tab, anoResultado]);

  const openNovaVenda = async () => {
    setClienteBusca('');
    try {
      setClientes([]); // a lista só aparece depois que a vendedora busca
      const [, vends] = await Promise.all([
        Promise.resolve(),
        // Vendedores reais cadastrados no CRM (ATIVOS) para a supervisão escolher.
        apiClient.getVendedores().catch(() => ({ data: { data: [] } })),
      ]);
      const vendList = vends.data.data || [];
      setUsuarios(vendList.length ? vendList : []);
    } catch { setClientes([]); setUsuarios([]); }
    setTipoVenda(null);
    setVendaForm({ cliente_id: '', parceiro_id: '', vendedor_id: user?.id || '', tipo_negocio: 'INDICACAO', valor_venda: '', acrescimo_mensal: '', plano_anterior: '', plano_novo: '', observacoes: '', setup_forma: 'PARCELADO', setup_entrada: '', setup_parcelas: 1, setup_primeiro_venc: '',
      // comunicação multi-loja + datas
      lojas_ids: [], setup_loja_id: '', data_venda: '', data_inicio_comunicacao: '', primeiro_vencimento: '', data_indicacao: '', data_fechamento: '' });
    setLojaBusca(''); setLojaResultados([]); setLojasSelMap({}); setLojasAcrescimo({});
    setShowVendaModal(true);
  };
  // Kanban de serviços: "+ Nova venda" já abre com o tipo Serviço escolhido.
  const abrirNovaVendaServico = async () => {
    await openNovaVenda();
    const serv = parceiros.find(x => x.categoria === 'SERVICO');
    setTipoVenda('SERVICO');
    if (serv) setVendaForm((f: any) => ({ ...f, parceiro_id: serv.id }));
  };



  const mostrarTermo = (t: any) => {
    if (!t) return;
    if (t.erro) { setTermoAviso({ ok: false, texto: `A venda foi confirmada, mas o termo aditivo não foi gerado: ${t.erro}` }); return; }
    setTermoAviso({ ok: true, texto: `Termo aditivo ${t.numero} ${t.ja_existia ? 'já estava' : 'foi guardado'} nos documentos do cliente.`, clienteId: t.cliente_id, docId: t.documento_id, nome: t.nome });
  };

  const salvarFiscal = async () => {
    if (!fiscalModal) return;
    const { venda, modo, data, nome, cpf } = fiscalModal;
    if (nome.trim().split(/\s+/).length < 2) { setFiscalModal({ ...fiscalModal, erro: 'Informe o nome completo de quem autorizou.' }); return; }
    if (cpf.replace(/\D/g, '').length !== 11) { setFiscalModal({ ...fiscalModal, erro: 'O CPF precisa ter 11 números.' }); return; }
    setFiscalModal({ ...fiscalModal, salvando: true, erro: undefined });
    try {
      if (modo === 'confirmar') {
        const res = await apiClient.updateVendaAdicional(venda.id, {
          status: 'CONFIRMADA', data_confirmacao: new Date(`${data}T12:00:00-03:00`).toISOString(),
          autorizador_nome: nome.trim(), autorizador_cpf: cpf,
        });
        mostrarTermo(res.data?.termo_fiscal);
      } else {
        const res = await apiClient.client.post(`/vendas-adicionais/${venda.id}/termo-fiscal`, { autorizador_nome: nome.trim(), autorizador_cpf: cpf });
        mostrarTermo(res.data?.data);
      }
      setFiscalModal(null);
      loadVendas();
    } catch (e: any) {
      setFiscalModal({ ...fiscalModal, salvando: false, erro: e?.response?.data?.message || 'Não foi possível salvar.' });
    }
  };







  const openNovoParceiro = () => {
    setEditingParceiro(null);
    setParceiroForm({ nome: '', categoria: 'OUTRO', pitch: '', comissao_valor: '50', tabela_valores: '' });
    setShowParceiroModal(true);
  };

  const openEditParceiro = (p: Parceiro) => {
    setEditingParceiro(p);
    setParceiroForm({ nome: p.nome, categoria: p.categoria, pitch: p.pitch || '', comissao_valor: String(p.comissao_valor), tabela_valores: p.tabela_valores || '' });
    setShowParceiroModal(true);
  };

  const handleSaveParceiro = async () => {
    setSavingParceiro(true);
    try {
      const payload = { ...parceiroForm, comissao_valor: parseFloat(parceiroForm.comissao_valor) };
      if (editingParceiro) {
        await apiClient.updateParceiro(editingParceiro.id, payload);
      } else {
        await apiClient.createParceiro(payload);
      }
      setShowParceiroModal(false);
      loadParceiros();
    } catch (e) { console.error(e); }
    finally { setSavingParceiro(false); }
  };

  const handleDesativarParceiro = async (id: string) => {
    if (!confirm('Desativar este parceiro?')) return;
    await apiClient.deleteParceiro(id);
    loadParceiros();
  };

  const parceiroSelecionado = parceiros.find(p => p.id === vendaForm.parceiro_id);
  const ehComunicacao = parceiroSelecionado?.categoria === 'COMUNICACAO';

  // Busca server-side das lojas (debounce 300ms) só com o modal de comunicação aberto.
  useEffect(() => {
    if (!showVendaModal || !ehComunicacao) return;
    const termo = lojaBusca.trim();
    if (termo.length < 2) { setLojaResultados([]); return; }
    setLojaLoading(true);
    const t = setTimeout(() => {
      apiClient.getClientes(0, 20, termo)
        .then(r => setLojaResultados(r.data.data.clientes || []))
        .catch(() => setLojaResultados([]))
        .finally(() => setLojaLoading(false));
    }, 300);
    return () => clearTimeout(t);
  }, [lojaBusca, showVendaModal, ehComunicacao]);

  const isGestor = ROLES_GESTOR.includes((user as any)?.role || '');

  if (loading || !isAuthenticated) {
    return <div className="flex items-center justify-center min-h-screen"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500" /></div>;
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">

        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-sm font-semibold">Vendas Adicionais</h1>
            <p className="text-gray-500 mt-1">Cross-sell para clientes da base — parceiros e comissões do vendedor</p>
          </div>
          {/* Vendedor também registra a própria venda; gestão confirma/data/libera. */}
          <div className="flex gap-2">
            {isGestor && (
              <button onClick={abrirTroca} className="px-4 py-2 bg-violet-600 text-white rounded-lg text-sm font-medium hover:bg-violet-700">
                🔄 Troca de CNPJ
              </button>
            )}
            <button onClick={openNovaVenda} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors">
              + Registrar Venda
            </button>
          </div>
        </div>
        {!isGestor && (
          <div className="rounded-lg bg-blue-50 border border-blue-200 px-3 py-2 text-xs text-blue-700">
            Você registra a venda e ela fica <b>pendente</b>. A confirmação, as datas e a liberação da comissão são feitas pela Supervisão.
          </div>
        )}

        {/* Stats */}
        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
            <div className="ps-card rounded-xl p-4 border border-gray-200">
              <p className="text-xs  uppercase font-semibold">Total</p>
              <p className="text-3xl font-bold  mt-1">{stats.total}</p>
            </div>
            <div className="bg-yellow-50 rounded-xl p-4 border border-yellow-200">
              <p className="text-xs  uppercase font-semibold">Pendentes</p>
              <p className="text-3xl font-bold text-yellow-700 mt-1">{stats.pendentes}</p>
            </div>
            <div className="bg-blue-50 rounded-xl p-4 border border-blue-200">
              <p className="text-xs  uppercase font-semibold">Confirmadas</p>
              <p className="text-3xl font-bold text-blue-700 mt-1">{stats.confirmadas}</p>
            </div>
            <div className="bg-green-50 rounded-xl p-4 border border-green-200">
              <p className="text-xs  uppercase font-semibold">Pagas</p>
              <p className="text-3xl font-bold text-green-700 mt-1">{stats.pagas}</p>
            </div>
            <div className="bg-orange-50 rounded-xl p-4 border border-orange-200">
              <p className="text-xs  uppercase font-semibold">Comissões Vendedor</p>
              <p className="text-xl font-bold text-orange-700 mt-1">R$ {(stats.comissoes_a_pagar || 0).toLocaleString('pt-BR')}</p>
              <p className="text-xs  mt-0.5">a pagar</p>
            </div>
            <div className="bg-teal-50 rounded-xl p-4 border border-teal-200">
              <p className="text-xs  uppercase font-semibold">Comissões Supervisão</p>
              <p className="text-xl font-bold text-teal-700 mt-1">R$ {(stats.supervisao_a_pagar || 0).toLocaleString('pt-BR')}</p>
              <p className="text-xs  mt-0.5">a pagar</p>
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-1 border-b border-gray-200">
          {([
            ['dashboard', '📊 Dashboard'],
            ['servicos', '🛠️ Serviços (kanban)'],
            ['vendas', 'Vendas'],
            ['negociacao', `Em negociação${negociacoes.length ? ` (${negociacoes.length})` : ''}`],
            ['parceiros', 'Parceiros & Produtos'],
            ['resultado', 'Resultado Anual'],
          ] as const).map(([key, label]) => (
            <button key={key} onClick={() => { setTab(key); if (key === 'negociacao') loadNegociacoes(); }}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${tab === key ? (key === 'negociacao' ? 'border-amber-500 text-amber-600' : 'border-blue-600 text-blue-600') : 'border-transparent  hover:text-gray-700'}`}>
              {label}
            </button>
          ))}
        </div>

        {/* Tab: Vendas */}
        {tab === 'dashboard' && <DashboardCrossSell />}

        {tab === 'servicos' && (
          <KanbanServicos versao={versaoKanban} onNovaVenda={() => { abrirNovaVendaServico(); }} />
        )}
        {tab === 'vendas' && <AbaVendas vendas={vendas} dataLoading={dataLoading} statusFilter={statusFilter} setStatusFilter={setStatusFilter} usuarios={usuarios} setPropostaUpgrade={setPropostaUpgrade} setTrocaResumo={setTrocaResumo} setFiscalModal={setFiscalModal} setTermoAviso={setTermoAviso} setAbaResumoTroca={setAbaResumoTroca} loadVendas={loadVendas} mostrarTermo={mostrarTermo} isGestor={isGestor} />}

        {/* Tab: Em negociação (oportunidades do Ativo ainda não confirmadas) */}
        {tab === 'negociacao' && (
          <div className="space-y-3">
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-sm text-amber-800">
              <p className="font-semibold">💬 Oportunidades em negociação</p>
              <p className="text-xs mt-0.5">Estes leads foram identificados no módulo Ativos. Ao confirmar o fechamento, a venda é registrada oficialmente em Vendas.</p>
            </div>

            {negociacaoLoading ? (
              <div className="text-center py-8 ">Carregando…</div>
            ) : negociacoes.length === 0 ? (
              <div className="ps-card rounded-xl border border-gray-200 p-12 text-center">
                <div className="text-4xl mb-3">🤝</div>
                <p className="text-gray-500 font-medium">Nenhuma oportunidade em negociação</p>
                <p className="text-sm  mt-1">Quando um vendedor identificar uma oportunidade nos Ativos, ela aparece aqui para confirmar o fechamento.</p>
              </div>
            ) : (
              <div className="ps-card rounded-xl border border-gray-200 overflow-hidden">
                <table className="w-full">
                  <thead className="bg-opacity-0 border-b border-gray-200">
                    <tr className="text-left text-xs ">
                      <th className="py-2.5 px-4">Cliente</th>
                      <th className="px-4">Produto / Oferta</th>
                      <th className="px-4">Categoria</th>
                      <th className="px-4">Vendedor</th>
                      <th className="px-4">Valor</th>
                      <th className="px-4">Observação</th>
                      <th className="px-4">Data</th>
                      <th className="px-4">Ação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {negociacoes.map((o: any) => (
                      <tr key={o.id} className="border-b border-gray-50 hover:opacity-80">
                        <td className="py-2.5 px-4 font-medium  text-sm">
                          {o.cliente_codigo ? `${o.cliente_codigo} · ` : ''}{o.cliente_nome}
                        </td>
                        <td className="px-4 text-sm ">{o.parceiro_nome}</td>
                        <td className="px-4">
                          <StatusBadge
                            label={CATEGORIA_LABEL[o.categoria] || o.categoria}
                            color={CATEGORIA_COLOR[o.categoria] || 'gray'}
                            size="sm"
                          />
                        </td>
                        <td className="px-4 text-sm ">{o.vendedor_nome}</td>
                        <td className="px-4 text-sm ">
                          {o.valor_venda ? `R$ ${Number(o.valor_venda).toLocaleString('pt-BR')}` : '—'}
                          {o.acrescimo_mensal ? <span className="block text-xs text-blue-600">+R$ {Number(o.acrescimo_mensal).toLocaleString('pt-BR')}/mês</span> : null}
                        </td>
                        <td className="px-4 text-xs  max-w-[160px]">{o.observacao || '—'}</td>
                        <td className="px-4 text-xs ">{new Date(o.created_at).toLocaleDateString('pt-BR')}</td>
                        <td className="px-4">
                          <div className="flex gap-1">
                            <button onClick={async () => {
                              if (!window.confirm(`Confirmar fechamento de "${o.parceiro_nome}" para "${o.cliente_nome}"?\n\nIsso vai criar a venda em Vendas Adicionais.`)) return;
                              try {
                                await apiClient.confirmarOportunidade(o.id);
                                loadNegociacoes();
                                loadVendas();
                              } catch (e: any) { console.error('Erro ao confirmar', e); }
                            }} className="text-[11px] px-2.5 py-1 rounded-lg bg-green-600 text-white font-semibold whitespace-nowrap">
                              ✓ Confirmar fechamento
                            </button>
                            <button onClick={async () => {
                              if (!window.confirm('Cancelar esta oportunidade?')) return;
                              try { await apiClient.cancelarOportunidade(o.id); loadNegociacoes(); }
                              catch (e: any) { console.error('Erro', e); }
                            }} className="text-[11px] px-2 py-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 whitespace-nowrap">
                              ✕
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab: Parceiros */}
        {tab === 'parceiros' && (
          <div className="space-y-4">
            {isGestor && (
              <div className="flex justify-end">
                <button onClick={openNovoParceiro}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors">
                  + Nova empresa parceira
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {parceiros.map(p => (
                <div key={p.id} className="ps-card rounded-xl p-5 space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <StatusBadge
                        label={CATEGORIA_LABEL[p.categoria] || p.categoria}
                        color={CATEGORIA_COLOR[p.categoria] || 'gray'}
                        size="sm"
                      />
                      <h3 className="font-semibold mt-1.5" style={{ color: 'var(--t-text-primary)' }}>{p.nome}</h3>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-green-700">R$ {p.comissao_valor.toLocaleString('pt-BR')}</p>
                      <p className="text-xs ">comissão/venda</p>
                    </div>
                  </div>

                  {p.pitch && (
                    <div className="bg-blue-50 rounded-lg p-3">
                      <p className="text-xs  uppercase font-semibold mb-1">Abordagem</p>
                      <p className="text-sm  italic">"{p.pitch}"</p>
                    </div>
                  )}

                  {p.tabela_valores && (
                    <p className="text-xs ">
                      <span className="font-medium">Valor para o cliente:</span> {p.tabela_valores}
                    </p>
                  )}

                  <div className="flex gap-2 pt-1">
                    <button onClick={() => openEditParceiro(p)}
                      className="flex-1 text-xs text-blue-600 border border-blue-200 rounded-lg py-1.5 hover:bg-blue-50 transition-colors">
                      Editar
                    </button>
                    <button onClick={() => handleDesativarParceiro(p.id)}
                      className="flex-1 text-xs text-red-500 border border-red-200 rounded-lg py-1.5 hover:bg-red-50 transition-colors">
                      Desativar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab: Resultado Anual (carregada sob demanda: _partes/ResultadoAnual.tsx) */}
        {tab === 'resultado' && <ResultadoAnual resultadoAnual={resultadoAnual} resultadoLoading={resultadoLoading} />}
      </div>

      {/* Modal: Nova Venda (carregada sob demanda: _partes/NovaVendaModal.tsx) */}
      {showVendaModal && <NovaVendaModal user={user} setVersaoKanban={setVersaoKanban} vendas={vendas} parceiros={parceiros} clientes={clientes} setClientes={setClientes} clienteBusca={clienteBusca} setClienteBusca={setClienteBusca} usuarios={usuarios} lojaBusca={lojaBusca} setLojaBusca={setLojaBusca} lojaResultados={lojaResultados} lojaLoading={lojaLoading} lojasSelMap={lojasSelMap} setLojasSelMap={setLojasSelMap} lojasAcrescimo={lojasAcrescimo} setLojasAcrescimo={setLojasAcrescimo} showVendaModal={showVendaModal} setShowVendaModal={setShowVendaModal} tipoVenda={tipoVenda} setTipoVenda={setTipoVenda} vendaForm={vendaForm} setVendaForm={setVendaForm} loadVendas={loadVendas} parceiroSelecionado={parceiroSelecionado} ehComunicacao={ehComunicacao} isGestor={isGestor} />}

      {/* Modal: Parceiro */}
      {showParceiroModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="ps-card rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">{editingParceiro ? 'Editar Parceiro' : 'Novo Parceiro'}</h2>
              <button onClick={() => setShowParceiroModal(false)} className="text-gray-400 hover:text-gray-600 text-xl">×</button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-sm font-medium ">Nome *</label>
                <input value={parceiroForm.nome} onChange={e => setParceiroForm((p: any) => ({ ...p, nome: e.target.value }))}
                  placeholder="Ex: BM Fiscal, Stone TEF..."
                  className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>

              <div>
                <label className="text-sm font-medium ">Categoria *</label>
                <select value={parceiroForm.categoria} onChange={e => setParceiroForm((p: any) => ({ ...p, categoria: e.target.value }))}
                  className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                  {Object.entries(CATEGORIA_LABEL).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-sm font-medium ">Abordagem de venda</label>
                <textarea value={parceiroForm.pitch} onChange={e => setParceiroForm((p: any) => ({ ...p, pitch: e.target.value }))}
                  rows={3} placeholder="Como apresentar para o cliente..."
                  className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-sm font-medium ">Comissão do vendedor (R$)</label>
                  <input type="number" value={parceiroForm.comissao_valor} onChange={e => setParceiroForm((p: any) => ({ ...p, comissao_valor: e.target.value }))}
                    className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="text-sm font-medium ">Valor para o cliente</label>
                  <input value={parceiroForm.tabela_valores} onChange={e => setParceiroForm((p: any) => ({ ...p, tabela_valores: e.target.value }))}
                    placeholder="Ex: R$ 100/mês"
                    className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button onClick={() => setShowParceiroModal(false)}
                className="flex-1 px-4 py-2 border border-gray-200 rounded-lg text-sm  hover:opacity-80">
                Cancelar
              </button>
              <button onClick={handleSaveParceiro}
                disabled={!parceiroForm.nome || savingParceiro}
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors">
                {savingParceiro ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Modal: Troca de CNPJ (carregada sob demanda: _partes/TrocaCnpjModal.tsx) ─── */}
      {showTroca && <TrocaCnpjModal usuarios={usuarios} showTroca={showTroca} setShowTroca={setShowTroca} setTrocaResumo={setTrocaResumo} setAbaResumoTroca={setAbaResumoTroca} loadVendas={loadVendas} />}

      {/* ─── Modal: confirmar Pacote Fiscal (quem autorizou → termo aditivo) ─── */}
      {fiscalModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="ps-card rounded-2xl w-full max-w-md p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">🧾 {fiscalModal.modo === 'confirmar' ? 'Confirmar Pacote de Arquivos Fiscais' : 'Termo aditivo do Pacote Fiscal'}</h2>
              <button onClick={() => setFiscalModal(null)} className="text-gray-400 text-xl">×</button>
            </div>
            <p className="text-xs text-gray-500">
              {fiscalModal.venda.cliente?.empresa || fiscalModal.venda.cliente?.nome}
              {fiscalModal.venda.acrescimo_mensal ? ` · R$ ${Number(fiscalModal.venda.acrescimo_mensal).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}/mês` : ''}
            </p>
            {fiscalModal.modo === 'confirmar' && (
              <label className="block text-xs font-medium">Data da confirmação
                <input type="date" value={fiscalModal.data} onChange={e => setFiscalModal({ ...fiscalModal, data: e.target.value })}
                  className="mt-1 w-full border rounded-lg px-3 py-2 text-sm" />
              </label>
            )}
            <label className="block text-xs font-medium">Nome completo de quem autorizou
              <input value={fiscalModal.nome} onChange={e => setFiscalModal({ ...fiscalModal, nome: e.target.value })}
                placeholder="Nome e sobrenome, como no documento" className="mt-1 w-full border rounded-lg px-3 py-2 text-sm" />
            </label>
            <label className="block text-xs font-medium">CPF de quem autorizou
              <input value={fiscalModal.cpf} onChange={e => setFiscalModal({ ...fiscalModal, cpf: e.target.value })} inputMode="numeric"
                placeholder="000.000.000-00" className="mt-1 w-full border rounded-lg px-3 py-2 text-sm" />
            </label>
            <p className="text-xs text-gray-500">O termo aditivo sai preenchido com esses dados e os da empresa, e fica guardado em Clientes › ficha › Contratos e documentos.</p>
            {fiscalModal.erro && <p className="text-xs text-red-600">{fiscalModal.erro}</p>}
            <div className="flex justify-end gap-2">
              <button onClick={() => setFiscalModal(null)} className="text-sm px-4 py-2 rounded-lg border">Cancelar</button>
              <button onClick={salvarFiscal} disabled={fiscalModal.salvando}
                className="text-sm px-4 py-2 rounded-lg text-white bg-blue-600 disabled:opacity-60">
                {fiscalModal.salvando ? 'Salvando…' : fiscalModal.modo === 'confirmar' ? 'Confirmar e gerar termo' : 'Gerar termo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Aviso do termo aditivo gerado (com botão para baixar) */}
      {termoAviso && (
        <div className={`fixed bottom-4 right-4 z-50 max-w-sm rounded-xl shadow-lg border p-4 text-sm ${termoAviso.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
          <div className="flex items-start gap-2">
            <span className="flex-1">{termoAviso.ok ? '✅ ' : '⚠️ '}{termoAviso.texto}</span>
            <button onClick={() => setTermoAviso(null)} className="text-gray-400">×</button>
          </div>
          {termoAviso.ok && termoAviso.docId && (
            <button onClick={() => abrirDocumentoCliente(termoAviso.clienteId!, termoAviso.docId!, termoAviso.nome || 'termo-aditivo.pdf').catch(() => {})}
              className="mt-2 text-xs font-medium underline">⬇ Baixar o termo</button>
          )}
        </div>
      )}

      {/* ─── Modal: Resumo da Troca de CNPJ (copiar p/ financeiro) ─── */}
      {trocaResumo && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="ps-card rounded-2xl w-full max-w-xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-sm font-semibold">🔄 Resumo da Troca de CNPJ</h2>
              <button onClick={() => setTrocaResumo(null)} className="text-gray-400 text-xl">×</button>
            </div>
            {trocaResumo.numero && (
              <p className="text-xs ">Contrato {trocaResumo.numero} gerado (marcado como serviço, não conta como cliente novo).</p>
            )}

            {/* Abas: Financeiro / Técnico */}
            <div className="flex gap-1 border-b border-gray-200">
              {([['financeiro', '💰 Para o Financeiro'], ['tecnico', `🔧 Para o Técnico${trocaResumo.tecnico ? ` (${trocaResumo.tecnico})` : ''}`]] as const).map(([key, label]) => (
                <button key={key} onClick={() => setAbaResumoTroca(key)}
                  className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${abaResumoTroca === key ? 'border-violet-600 text-violet-700' : 'border-transparent  hover:text-gray-700'}`}>
                  {label}
                </button>
              ))}
            </div>

            {abaResumoTroca === 'financeiro' && (
              <>
                <p className="text-xs ">Copie e encaminhe ao financeiro para lançar a cobrança.</p>
                <pre className="bg-slate-50 border border-gray-200 rounded-lg p-3 text-xs  whitespace-pre-wrap font-sans max-h-64 overflow-y-auto">{trocaResumo.texto}</pre>
                <div className="flex justify-end gap-2">
                  <button onClick={() => router.push('/contratos')} className="px-4 py-2 text-sm font-medium text-violet-700 border border-violet-200 rounded-lg">Abrir Contratos</button>
                  <button onClick={async () => { await navigator.clipboard.writeText(trocaResumo!.texto); console.warn('Resumo copiado!'); }} className="px-4 py-2 text-sm font-semibold bg-violet-600 text-white rounded-lg">📋 Copiar</button>
                </div>
              </>
            )}

            {abaResumoTroca === 'tecnico' && (
              <>
                {trocaResumo.tecnico ? (
                  <div className="flex items-center gap-2 rounded-lg bg-blue-50 border border-blue-200 px-3 py-2">
                    <span className="text-blue-600 text-base">🔧</span>
                    <div>
                      <p className="text-xs font-bold text-blue-800">Técnico responsável</p>
                      <p className="text-sm font-semibold text-blue-900">{trocaResumo.tecnico}</p>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                    ⚠️ Técnico responsável não definido no cadastro deste cliente.
                  </div>
                )}
                <p className="text-xs ">Copie e encaminhe ao técnico para atualizar o cadastro no sistema.</p>
                <pre className="bg-slate-50 border border-gray-200 rounded-lg p-3 text-xs  whitespace-pre-wrap font-sans max-h-64 overflow-y-auto">{trocaResumo.textoTecnico}</pre>
                <div className="flex justify-end">
                  <button onClick={async () => { await navigator.clipboard.writeText(trocaResumo!.textoTecnico || ''); console.warn('Texto do técnico copiado!'); }} className="px-4 py-2 text-sm font-semibold bg-blue-600 text-white rounded-lg">📋 Copiar texto do técnico</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
      {propostaUpgrade && <PropostaUpgradeModal vendaId={propostaUpgrade.id} titulo={propostaUpgrade.titulo} onClose={() => setPropostaUpgrade(null)} />}
    </DashboardLayout>
  );
}
