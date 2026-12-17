'use client';

import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { StatusBadge, type BadgeColor } from '@/components/ui/StatusBadge';
import { apiClient } from '@/lib/api-client';
import { showToast } from '@/components/ui/Toast';
import KanbanServicos from '@/components/crosssell/KanbanServicos';
import { DashboardCrossSell } from '@/components/crosssell/DashboardCrossSell';
import { abrirDocumentoCliente } from '@/components/clientes/DocumentosCliente';
import PropostaUpgradeModal from '@/components/crosssell/PropostaUpgradeModal';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell, PieChart, Pie, Legend,
} from 'recharts';

interface Parceiro {
  id: string;
  nome: string;
  categoria: string;
  pitch?: string;
  comissao_valor: number;
  tabela_valores?: string;
  ativo: boolean;
}

interface VendaAdicional {
  id: string;
  cliente_id: string;
  parceiro_id?: string | null;
  etapa?: string | null;
  descricao_servico?: string | null;
  autorizador_nome?: string | null;
  autorizador_cpf?: string | null;
  vendedor_id: string;
  vendedor_nome?: string;
  tipo_negocio?: string;
  valor_venda?: number;
  plano_anterior?: string;
  plano_novo?: string;
  mensalidade_anterior?: number;
  mensalidade_nova?: number;
  comissao_valor: number;
  comissao_paga: boolean;
  comissao_paga_em?: string;
  status: string;
  observacoes?: string;
  created_at: string;
  data_indicacao?: string;
  data_confirmacao?: string;
  data_fechamento?: string;
  primeiro_vencimento?: string;
  acrescimo_mensal?: number;
  origem_oportunidade_id?: string | null;
  cliente: { id: string; nome: string; empresa?: string; telefone?: string };
  parceiro?: { id: string; nome: string; categoria: string; comissao_valor: number } | null;
}

const CATEGORIA_LABEL: Record<string, string> = {
  FISCAL:      'Fiscal',
  TEF:         'TEF',
  TRIBUTARIO:  'Corretor Tributário',
  COMUNICACAO: 'Comunicação',
  UPGRADE:     'Upgrade',
  TROCA_CNPJ:  'Troca de CNPJ',
  SERVICO:     'Serviços Prosystem',
  INTEGRADORA: 'Integradora (indicação)',
  OUTRO:       'Outro',
};

// Esteira do Serviço Prosystem: rótulo, cor e a próxima ação.
const ETAPA_SERVICO: Record<string, { rot: string; cor: string; proxima?: string; acao?: string }> = {
  ORCAMENTO:     { rot: 'Orçamento', cor: '#64748b', proxima: 'ENVIADO', acao: 'Marquei como enviado' },
  ENVIADO:       { rot: 'Enviado ao cliente', cor: '#2563eb', proxima: 'ACEITO', acao: 'Registrar aceite' },
  ACEITO:        { rot: 'Aceito', cor: '#7c3aed', proxima: 'EM_EXECUCAO', acao: 'Encaminhei para execução' },
  EM_EXECUCAO:   { rot: 'Em execução', cor: '#d97706', proxima: 'CONCLUIDO', acao: 'Concluído' },
  CONCLUIDO:     { rot: 'Concluído', cor: '#0d9488', proxima: 'NO_FINANCEIRO', acao: 'Copiar para o Thiago' },
  NO_FINANCEIRO: { rot: 'No financeiro', cor: '#0891b2', proxima: 'LANCADO', acao: 'Lançado' },
  LANCADO:       { rot: 'Lançado', cor: '#16a34a' },
};

const CATEGORIA_COLOR: Record<string, BadgeColor> = {
  FISCAL:      'blue',
  TEF:         'purple',
  TRIBUTARIO:  'yellow',
  COMUNICACAO: 'cyan',
  UPGRADE:     'green',
  TROCA_CNPJ:  'indigo',
  OUTRO:       'gray',
};

// Status flow: PENDENTE → CONFIRMADA → PAGA | CANCELADO
const STATUS_COLOR: Record<string, BadgeColor> = {
  PENDENTE:    'yellow',
  CONFIRMADA:  'blue',
  PAGA:        'green',
  CANCELADO:   'red',
};

const STATUS_LABEL: Record<string, string> = {
  PENDENTE:    'Pendente',
  CONFIRMADA:  'A Pagar',
  PAGA:        'Paga',
  CANCELADO:   'Cancelado',
};

const ROLES_GESTOR = ['CEO', 'SUPERVISAO', 'SUPERVISAO_COMERCIAL', 'ADMIN', 'DIRETOR'];

// Cores e labels usados só na aba "Resultado Anual" (gráficos vindos de /vendas-adicionais).
const PRO = '#417ABC', PRO_DARK = '#2E5A8F';
const CORES_RESULTADO = ['#417ABC', '#16a34a', '#d97706', '#7c3aed', '#0d9488', '#dc2626', '#64748b'];
const fmtResultado = (v: any) => `R$ ${Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
const fmtResultado0 = (v: any) => `R$ ${Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`;
const CATEGORIA_LABEL_RESULTADO: Record<string, string> = {
  FISCAL:      'Pacote Fiscal',
  TEF:         'TEF',
  TRIBUTARIO:  'Tributário',
  COMUNICACAO: 'Comunicação',
  UPGRADE:     'Upgrade de Plano',
  TROCA_CNPJ:  'Troca de CNPJ',
  OUTRO:       'Outro',
};

// Tempo entre o LANÇAMENTO da venda e a sua CONFIRMAÇÃO (onde o serviço finaliza).
// Retorna { dias, label } ou null quando ainda não confirmada / sem datas.
function prazoFinalizacao(v: VendaAdicional): { dias: number; label: string } | null {
  const inicioStr = v.data_indicacao || v.created_at;
  const fimStr = v.data_confirmacao || (v.status === 'CONFIRMADA' || v.status === 'PAGA' ? v.data_fechamento : undefined);
  if (!inicioStr || !fimStr) return null;
  const ini = new Date(inicioStr); const fim = new Date(fimStr);
  if (isNaN(ini.getTime()) || isNaN(fim.getTime())) return null;
  // zera horas p/ contar dias de calendário
  const d0 = Date.UTC(ini.getFullYear(), ini.getMonth(), ini.getDate());
  const d1 = Date.UTC(fim.getFullYear(), fim.getMonth(), fim.getDate());
  const dias = Math.max(0, Math.round((d1 - d0) / 86400000));
  const label = dias === 0 ? 'no mesmo dia' : dias === 1 ? 'em 1 dia' : `em ${dias} dias`;
  return { dias, label };
}

const PLANOS = ['MEI', 'Basic', 'Pro', 'Plus'];

// Vendedores carregados dinamicamente do backend (ver useEffect abaixo)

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
  const [categoriaFilter, setCategoriaFilter] = useState('');
  const [vendedorFilter, setVendedorFilter] = useState('');
  const [apenasNovas, setApenasNovas] = useState(false);
  const [clientes, setClientes] = useState<any[]>([]);
  const [clienteBusca, setClienteBusca] = useState('');
  const [clienteLoading, setClienteLoading] = useState(false);
  const [usuarios, setUsuarios] = useState<{ id: string; nome: string }[]>([]);

  // Troca de CNPJ
  const [showTroca, setShowTroca] = useState(false);
  const [trocaBusca, setTrocaBusca] = useState('');
  const [trocaResultados, setTrocaResultados] = useState<any[]>([]);
  const [trocaCli, setTrocaCli] = useState<any>(null);
  const [trocaSalvando, setTrocaSalvando] = useState(false);
  const [propostaUpgrade, setPropostaUpgrade] = useState<{ id: string; titulo: string } | null>(null);
  const [trocaResumo, setTrocaResumo] = useState<{ texto: string; numero?: string; textoTecnico?: string; tecnico?: string | null } | null>(null);
  // Pacote Fiscal: confirmar pede nome completo + CPF de quem autorizou; o termo aditivo vai pronto
  // para os documentos (contrato) do cliente. modo 'termo' = venda já confirmada, só falta o termo.
  const [fiscalModal, setFiscalModal] = useState<{ venda: VendaAdicional; modo: 'confirmar' | 'termo'; data: string; nome: string; cpf: string; erro?: string; salvando?: boolean } | null>(null);
  const [termoAviso, setTermoAviso] = useState<{ ok: boolean; texto: string; clienteId?: string; docId?: string; nome?: string } | null>(null);
  const [abaResumoTroca, setAbaResumoTroca] = useState<'financeiro' | 'tecnico'>('financeiro');
  const [buscandoCnpj, setBuscandoCnpj] = useState(false);
  const [cnpjMsg, setCnpjMsg] = useState('');
  // Busca os dados do novo CNPJ na Receita e preenche o formulário (o que vier vazio da Receita fica como está).
  const buscarCnpjTroca = async (cnpj: string) => {
    if (cnpj.replace(/\D/g, '').length !== 14) { setCnpjMsg('Digite os 14 números do CNPJ.'); return; }
    setBuscandoCnpj(true); setCnpjMsg('Buscando na Receita...');
    try {
      const d = (await apiClient.consultarCnpj(cnpj)).data.data;
      setTrocaForm((f: any) => ({
        ...f,
        razao_social_nova: d.razao_social || f.razao_social_nova,
        nome_fantasia_nova: d.nome_fantasia || d.razao_social || f.nome_fantasia_nova,
        cep: d.cep || f.cep,
        endereco: [d.logradouro, d.complemento].filter(Boolean).join(', ') || f.endereco,
        numero_end: d.numero || f.numero_end,
        bairro: d.bairro || f.bairro,
        cidade: d.municipio || f.cidade,
        estado: d.uf || f.estado,
        telefone: d.telefones?.[0] || f.telefone,
        email: d.email || f.email,
      }));
      setCnpjMsg(`Dados preenchidos pela Receita${d.situacao ? ` · situação: ${d.situacao}` : ''}. Confira a inscrição estadual (a Receita não informa).`);
    } catch (e: any) {
      setCnpjMsg(e?.response?.data?.message || 'Não consegui buscar este CNPJ.');
    } finally { setBuscandoCnpj(false); }
  };
  const [trocaForm, setTrocaForm] = useState<any>({ taxa: '', vendedor_id: '', cnpj_novo: '', razao_social_nova: '', nome_fantasia_nova: '', inscricao_nova: '', cep: '', endereco: '', numero_end: '', bairro: '', cidade: '', estado: '', telefone: '', email: '', motivo: '', taxa_entrada: '', taxa_parcelas: '', taxa_primeiro_venc: '' });

  const buscarTroca = useCallback(async (termo: string) => {
    if (!termo || termo.length < 2) { setTrocaResultados([]); return; }
    try { const r = await apiClient.getClientes(0, 8, termo); setTrocaResultados(r.data?.data?.clientes || []); } catch { setTrocaResultados([]); }
  }, []);

  // Abre a Troca de CNPJ garantindo a lista de vendedores carregada no dropdown.
  const abrirTroca = async () => {
    if (usuarios.length === 0) {
      try { const r = await apiClient.getVendedores(); setUsuarios(r.data?.data || []); }
      catch { setUsuarios([]); }
    }
    setShowTroca(true);
  };

  const salvarTroca = async () => {
    if (!trocaCli) return console.warn('Selecione o cliente.');
    if (!trocaForm.cnpj_novo.trim()) return console.warn('Informe o novo CNPJ.');
    setTrocaSalvando(true);
    try {
      const resp = await apiClient.trocaCnpj({
        cliente_id: trocaCli.id,
        taxa: Number(trocaForm.taxa) || 0,
        vendedor_id: trocaForm.vendedor_id || undefined,
        taxa_entrada: trocaForm.taxa_entrada ? Number(trocaForm.taxa_entrada) : undefined,
        taxa_parcelas: trocaForm.taxa_parcelas ? Number(trocaForm.taxa_parcelas) : undefined,
        taxa_primeiro_venc: trocaForm.taxa_primeiro_venc || undefined,
        cnpj_novo: trocaForm.cnpj_novo.trim(),
        razao_social_nova: trocaForm.razao_social_nova || undefined, nome_fantasia_nova: trocaForm.nome_fantasia_nova || undefined,
        inscricao_nova: trocaForm.inscricao_nova || undefined,
        cep: trocaForm.cep || undefined, endereco: trocaForm.endereco || undefined, numero_end: trocaForm.numero_end || undefined,
        bairro: trocaForm.bairro || undefined, cidade: trocaForm.cidade || undefined, estado: trocaForm.estado || undefined,
        telefone: trocaForm.telefone || undefined, email: trocaForm.email || undefined, motivo: trocaForm.motivo || undefined,
      });
      const numero = resp.data?.data?.contrato?.numero_contrato;
      const resumo = resp.data?.data?.resumo || '';
      const textoTecnico = resp.data?.data?.resumo_tecnico || '';
      const tecnico = resp.data?.data?.tecnico_responsavel || null;
      setShowTroca(false); setTrocaCli(null); setTrocaBusca(''); setTrocaResultados([]);
      setTrocaForm({ taxa: '', vendedor_id: '', cnpj_novo: '', razao_social_nova: '', nome_fantasia_nova: '', inscricao_nova: '', cep: '', endereco: '', numero_end: '', bairro: '', cidade: '', estado: '', telefone: '', email: '', motivo: '', taxa_entrada: '', taxa_parcelas: '', taxa_primeiro_venc: '' });
      loadVendas();
      setAbaResumoTroca('financeiro');
      setTrocaResumo({ texto: resumo, numero, textoTecnico, tecnico });
    } catch (e: any) { console.error('Erro ao processar a troca.', e); }
    finally { setTrocaSalvando(false); }
  };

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
  const [savingVenda, setSavingVenda] = useState(false);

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

  const abrirConfirmacaoFiscal = (v: VendaAdicional, modo: 'confirmar' | 'termo') => {
    setFiscalModal({ venda: v, modo, data: new Date().toISOString().slice(0, 10), nome: v.autorizador_nome || '', cpf: v.autorizador_cpf || '' });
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
  const clienteSelecionado = clientes.find((c: any) => c.id === vendaForm.cliente_id);
  const ehComunicacao = parceiroSelecionado?.categoria === 'COMUNICACAO';
  const nLojasComunic = ehComunicacao ? Math.max(1, (vendaForm.lojas_ids || []).length) : 1;
  const acrescimoTotalComunic = ehComunicacao
    ? (vendaForm.lojas_ids || []).reduce((s: number, id: string) => s + Number((lojasAcrescimo[id] || '').toString().replace(',', '.') || 0), 0)
    : 0;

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
        {tab === 'vendas' && (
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
        )}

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

        {/* Tab: Resultado Anual (gráficos que antes eram exclusivos de /vendas-adicionais) */}
        {tab === 'resultado' && (() => {
          const rd = resultadoAnual;
          const meta = rd?.meta_anual || 30000;
          const sup = rd?.super_meta || 50000;
          const fat = rd?.faturamento || 0;
          const pctMeta = Math.min(100, Math.round((fat / meta) * 100));
          const pctSuper = Math.min(100, Math.round((fat / sup) * 100));
          const markMeta = Math.round((meta / sup) * 100);
          return (
            <div className="space-y-4">
              {resultadoLoading ? (
                <div className="text-center py-16 ">Carregando…</div>
              ) : !rd ? (
                <div className="text-center py-16 ">Sem dados.</div>
              ) : (
                <>
                  {/* Barra de acompanhamento da meta anual / supermeta */}
                  <div className="ps-card rounded-2xl border border-gray-200 p-5">
                    <div className="flex items-end justify-between flex-wrap gap-2 mb-3">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wide" style={{ color: PRO_DARK }}>Meta anual de vendas adicionais</p>
                        <p className="text-3xl font-extrabold mt-1" style={{ color: PRO }}>{fmtResultado0(fat)}</p>
                        <p className="text-sm ">de {fmtResultado0(meta)} (meta) · super {fmtResultado0(sup)}</p>
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-bold px-3 py-1 rounded-full" style={{ background: fat >= sup ? '#dcfce7' : fat >= meta ? '#fef9c3' : '#eef5fc', color: fat >= sup ? '#15803d' : fat >= meta ? '#a16207' : PRO_DARK }}>
                          {fat >= sup ? '🏆 Supermeta batida!' : fat >= meta ? '✅ Meta batida!' : `${pctMeta}% da meta`}
                        </span>
                      </div>
                    </div>
                    {/* Barra única que vai até a SUPER meta, com marca da meta */}
                    <div className="relative w-full rounded-full h-5" style={{ background: '#eef2f7' }}>
                      <div className="absolute left-0 top-0 h-5 rounded-full transition-all" style={{
                        width: `${pctSuper}%`,
                        background: fat >= meta ? 'linear-gradient(90deg,#417ABC,#16a34a)' : PRO,
                      }} />
                      <span className="absolute top-[-3px] h-[26px] w-0.5 bg-opacity-00" style={{ left: `${markMeta}%` }} title={`Meta ${fmtResultado0(meta)}`} />
                    </div>
                    <div className="flex justify-between text-[11px]  mt-1">
                      <span>R$ 0</span>
                      <span style={{ position: 'relative', left: `${markMeta - 50}%` }}>Meta {fmtResultado0(meta)}</span>
                      <span>Super {fmtResultado0(sup)}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-3 mt-4">
                      <div className="bg-opacity-0 rounded-lg p-3 border border-gray-100"><p className="text-xs ">Vendas confirmadas</p><p className="text-lg font-bold ">{rd.total}</p></div>
                      <div className="bg-opacity-0 rounded-lg p-3 border border-gray-100"><p className="text-xs ">↑ Mensalidade gerada</p><p className="text-lg font-bold text-blue-700">+{fmtResultado0(rd.acrescimo_mrr_total)}/mês</p></div>
                      <div className="bg-opacity-0 rounded-lg p-3 border border-gray-100"><p className="text-xs ">% da supermeta</p><p className="text-lg font-bold" style={{ color: PRO }}>{pctSuper}%</p></div>
                    </div>
                  </div>

                  {/* Evolução mensal */}
                  <div className="ps-card rounded-2xl border border-gray-200 p-4">
                    <h2 className="text-sm font-bold uppercase mb-3" style={{ color: PRO_DARK }}>📈 Faturamento por mês ({rd.ano})</h2>
                    <ResponsiveContainer width="100%" height={230}>
                      <BarChart data={rd.serie} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#eef3f9" />
                        <XAxis dataKey="mes" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(v: any) => fmtResultado(v)} />
                        <Bar dataKey="valor" name="Faturamento" fill={PRO} radius={[4, 4, 0, 0]} animationDuration={900} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Por vendedor */}
                    <div className="ps-card rounded-2xl border border-gray-200 p-4">
                      <h2 className="text-sm font-bold uppercase mb-2" style={{ color: PRO_DARK }}>Por vendedor (faturamento)</h2>
                      <ResponsiveContainer width="100%" height={220}>
                        <BarChart data={rd.por_vendedor.map((v: any) => ({ nome: (v.vendedor || '').split(' ')[0], Faturamento: v.valor }))} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#eef3f9" />
                          <XAxis dataKey="nome" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} />
                          <Tooltip formatter={(v: any) => fmtResultado(v)} />
                          <Bar dataKey="Faturamento" fill={PRO} radius={[4, 4, 0, 0]} animationDuration={900} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    {/* Por categoria */}
                    <div className="ps-card rounded-2xl border border-gray-200 p-4">
                      <h2 className="text-sm font-bold uppercase mb-2" style={{ color: PRO_DARK }}>Por categoria (valor)</h2>
                      {rd.por_categoria.length > 0 ? (
                        <ResponsiveContainer width="100%" height={220}>
                          <PieChart>
                            <Pie data={rd.por_categoria.map((c: any) => ({ ...c, nome: CATEGORIA_LABEL_RESULTADO[c.categoria] || c.categoria }))} dataKey="valor" nameKey="nome" cx="50%" cy="50%" innerRadius={48} outerRadius={82} paddingAngle={2} animationDuration={900} label={(p: any) => p.nome}>
                              {rd.por_categoria.map((_: any, i: number) => <Cell key={i} fill={CORES_RESULTADO[i % CORES_RESULTADO.length]} />)}
                            </Pie>
                            <Tooltip formatter={(v: any) => fmtResultado(v)} /><Legend />
                          </PieChart>
                        </ResponsiveContainer>
                      ) : <p className="text-center  py-12 text-sm">Sem dados.</p>}
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })()}
      </div>

      {/* Modal: Nova Venda */}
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

      {/* ─── Modal: Troca de CNPJ ─── */}
      {showTroca && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="ps-card rounded-2xl w-full max-w-2xl p-6 space-y-3 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-sm font-semibold">🔄 Troca de CNPJ</h2>
              <button onClick={() => setShowTroca(false)} className="text-gray-400 text-xl">×</button>
            </div>
            <p className="text-xs ">Mesmo cadastro, mesmo plano e mesma mensalidade. Cobra a taxa do serviço, gera venda + comissão (15%/5%) e um contrato novo com os dados novos. Os dados antigos ficam guardados na ficha.</p>

            {/* Buscar cliente */}
            {!trocaCli ? (
              <div>
                <label className="text-xs font-medium ">Cliente (buscar por nome/razão/código/CNPJ)</label>
                <input value={trocaBusca} onChange={e => { setTrocaBusca(e.target.value); buscarTroca(e.target.value); }} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="Digite para buscar…" />
                {trocaResultados.length > 0 && (
                  <div className="mt-1 border border-gray-200 rounded-lg divide-y max-h-44 overflow-auto">
                    {trocaResultados.map((c: any) => (
                      <button key={c.id} type="button" onClick={() => { setTrocaCli(c); setTrocaForm((f: any) => ({ ...f, razao_social_nova: '', cnpj_novo: '' })); setTrocaResultados([]); }} className="block w-full text-left px-3 py-2 text-sm hover:bg-violet-50">
                        <b>{c.razao_social || c.nome_fantasia || c.nome}</b>{c.codigo ? ` · ${c.codigo}` : ''}{c.cnpj ? ` · ${c.cnpj}` : ''}{c.plano ? ` · ${c.plano}` : ''}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-slate-50 rounded-lg p-3 text-sm">
                <div className="flex items-center justify-between">
                  <span><b>{trocaCli.razao_social || trocaCli.nome_fantasia || trocaCli.nome}</b>{trocaCli.codigo ? ` · ${trocaCli.codigo}` : ''}</span>
                  <button className="text-violet-700 text-xs underline" onClick={() => setTrocaCli(null)}>trocar</button>
                </div>
                <p className="text-xs  mt-1">Atual: CNPJ {trocaCli.cnpj || '—'} · Plano {trocaCli.plano || '—'} · Mensalidade R$ {Number(trocaCli.mensalidade_base || 0).toLocaleString('pt-BR')} (mantidos)</p>
              </div>
            )}

            {trocaCli && (
              <>
                <p className="text-xs font-bold  uppercase mt-1">Novos dados</p>
                <div className="grid grid-cols-2 gap-2">
                  <div><label className="text-xs ">Novo CNPJ * <span className="text-gray-400">(preenche o resto sozinho)</span></label>
                    <div className="flex gap-1 mt-1">
                      <input value={trocaForm.cnpj_novo} onChange={e => { const v = e.target.value; setTrocaForm({ ...trocaForm, cnpj_novo: v }); if (v.replace(/\D/g, '').length === 14) buscarCnpjTroca(v); }} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                      <button type="button" onClick={() => buscarCnpjTroca(trocaForm.cnpj_novo)} disabled={buscandoCnpj} className="px-2 rounded-lg border border-violet-200 text-violet-700 text-xs font-semibold whitespace-nowrap">{buscandoCnpj ? '...' : 'Buscar'}</button>
                    </div>
                    {cnpjMsg && <p className="text-[11px] mt-1 text-gray-500">{cnpjMsg}</p>}
                  </div>
                  <div><label className="text-xs ">Inscrição estadual</label><input value={trocaForm.inscricao_nova} onChange={e => setTrocaForm({ ...trocaForm, inscricao_nova: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                  <div className="col-span-2"><label className="text-xs ">Razão social</label><input value={trocaForm.razao_social_nova} onChange={e => setTrocaForm({ ...trocaForm, razao_social_nova: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                  <div className="col-span-2"><label className="text-xs ">Nome fantasia</label><input value={trocaForm.nome_fantasia_nova} onChange={e => setTrocaForm({ ...trocaForm, nome_fantasia_nova: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                  <div><label className="text-xs ">CEP</label><input value={trocaForm.cep} onChange={e => setTrocaForm({ ...trocaForm, cep: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                  <div><label className="text-xs ">Endereço</label><input value={trocaForm.endereco} onChange={e => setTrocaForm({ ...trocaForm, endereco: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                  <div><label className="text-xs ">Número</label><input value={trocaForm.numero_end} onChange={e => setTrocaForm({ ...trocaForm, numero_end: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                  <div><label className="text-xs ">Bairro</label><input value={trocaForm.bairro} onChange={e => setTrocaForm({ ...trocaForm, bairro: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                  <div><label className="text-xs ">Cidade</label><input value={trocaForm.cidade} onChange={e => setTrocaForm({ ...trocaForm, cidade: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                  <div><label className="text-xs ">Estado (UF)</label><input value={trocaForm.estado} onChange={e => setTrocaForm({ ...trocaForm, estado: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                  <div><label className="text-xs ">Telefone</label><input value={trocaForm.telefone} onChange={e => setTrocaForm({ ...trocaForm, telefone: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                  <div><label className="text-xs ">E-mail</label><input value={trocaForm.email} onChange={e => setTrocaForm({ ...trocaForm, email: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                </div>

                <p className="text-xs font-bold  uppercase mt-2">Taxa do serviço + comissão</p>
                <div className="grid grid-cols-2 gap-2">
                  <div><label className="text-xs ">Taxa (R$) *</label><input type="number" value={trocaForm.taxa} onChange={e => setTrocaForm({ ...trocaForm, taxa: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="0" /></div>
                  <div><label className="text-xs ">Vendedor</label>
                    <select value={trocaForm.vendedor_id} onChange={e => setTrocaForm({ ...trocaForm, vendedor_id: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm">
                      <option value="">— selecione —</option>
                      {usuarios.map(u => <option key={u.id} value={u.id}>{u.nome}</option>)}
                    </select>
                  </div>
                  <div><label className="text-xs ">Entrada (R$)</label><input type="number" value={trocaForm.taxa_entrada} onChange={e => setTrocaForm({ ...trocaForm, taxa_entrada: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                  <div><label className="text-xs ">Parcelas</label><input type="number" value={trocaForm.taxa_parcelas} onChange={e => setTrocaForm({ ...trocaForm, taxa_parcelas: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                  <div><label className="text-xs ">1º vencimento</label><input type="date" value={trocaForm.taxa_primeiro_venc} onChange={e => setTrocaForm({ ...trocaForm, taxa_primeiro_venc: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                </div>
                {Number(trocaForm.taxa) > 0 && (
                  <p className="text-[11px] text-green-700">Comissão: Vendedor 15% = R$ {(Number(trocaForm.taxa) * 0.15).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} · Supervisão 5% = R$ {(Number(trocaForm.taxa) * 0.05).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
                )}
                <div><label className="text-xs ">Motivo / observação</label><input value={trocaForm.motivo} onChange={e => setTrocaForm({ ...trocaForm, motivo: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
              </>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button onClick={() => setShowTroca(false)} className="px-4 py-2 text-sm ">Cancelar</button>
              <button onClick={salvarTroca} disabled={trocaSalvando || !trocaCli} className="px-4 py-2 text-sm font-semibold bg-violet-600 text-white rounded-lg disabled:opacity-50">{trocaSalvando ? 'Processando…' : 'Confirmar troca de CNPJ'}</button>
            </div>
          </div>
        </div>
      )}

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
