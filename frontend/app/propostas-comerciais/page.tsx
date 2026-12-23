'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { useAuth, podeVerTudo } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { apiClient } from '@/lib/api-client';
import ExportButton from '@/components/ui/ExportButton';
import { SeloVisitas, type ResumoVisitas } from '@/components/propostas/ComportamentoCliente';
import dynamic from 'next/dynamic';
import { carregandoSobreposto } from '@/components/ui/CarregandoParte';
import { ClipboardList, Plus, Search, Eye, Trash2, Edit3, Copy, MessageSquare, LayoutGrid, List } from 'lucide-react';
import { BLANK_FORM, sortearIndice, COMUNICACAO_BLANK, grupoSegmento, telefoneVendedor, tplDoSegmento, variacaoDoSegmento, slugify, fmtBRL, ST_FECHADAS, ST_PERDIDAS, COR_SEGMENTO, LABEL_SEGMENTO, fmtDias, STATUS_CONFIG, SEGMENTOS, COLUNA_DO_STATUS } from './_partes/comum';
import type { PropostaComercial, LojaProjeto, ComunicacaoProjeto } from './_partes/comum';

// Janelas baixadas só quando abertas (23/12/2026, cartão #155 do Satelis Central).
const FormularioProposta = dynamic(() => import('./_partes/FormularioProposta'), { ssr: false, loading: carregandoSobreposto });
const PreviaProposta = dynamic(() => import('./_partes/PreviaProposta'), { ssr: false, loading: carregandoSobreposto });

export default function PropostasComerciais() {
  const { user } = useAuth();
  const router = useRouter();
  // Só gestão exclui proposta (sai dos resultados, fica na auditoria).
  const isGestor = podeVerTudo(user?.role);

  const [propostas, setPropostas] = useState<PropostaComercial[]>([]);
  const [loading, setLoading] = useState(true);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...BLANK_FORM });
  const [versaoConteudo, setVersaoConteudo] = useState(() => sortearIndice());
  const [activeSection, setActiveSection] = useState(0);

  const [filterStatus, setFilterStatus] = useState('');
  const [filterVendedor, setFilterVendedor] = useState('');
  const [filterSegmento, setFilterSegmento] = useState('');
  const [search, setSearch] = useState('');
  // Filtro de data: modo MES (padrão = mês atual) ou PERIODO (intervalo). TODOS = sem filtro.
  const mesAtualYM = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; })();
  const [dataModo, setDataModo] = useState<'MES' | 'PERIODO' | 'TODOS'>('MES');
  const [filtroMes, setFiltroMes] = useState(mesAtualYM); // "YYYY-MM"
  const [periodoIni, setPeriodoIni] = useState('');
  const [periodoFim, setPeriodoFim] = useState('');

  const [previewProposta, setPreviewProposta] = useState<PropostaComercial | null>(null);
  // Comportamento do cliente no link (23/10/2026): aberturas e tempo por proposta.
  const [visitas, setVisitas] = useState<Record<string, ResumoVisitas>>({});
  const [copied, setCopied] = useState(false);

  // Métricas do período (SLA e tempos). Os tempos vêm do backend porque dependem do
  // histórico de mudanças de status — o front só tem o estado atual da proposta.
  const [metricas, setMetricas] = useState<any>(null);

  // Perfil completo do vendedor logado (nome + telefone) p/ auto-preencher a proposta
  const [meuPerfil, setMeuPerfil] = useState<{ nome?: string; telefone?: string } | null>(null);
  const [vendedores, setVendedores] = useState<{ id: string; nome: string }[]>([]);
  useEffect(() => {
    apiClient.getMeuPerfil().then(r => setMeuPerfil(r.data?.data || null)).catch(() => {});
  }, []);
  // Gestor pode gerar proposta em nome de outro vendedor — carrega a lista real
  // (evita atribuir por texto livre, que sempre caía no usuário logado no backend).
  useEffect(() => {
    if (!isGestor) return;
    apiClient.getVendedores().then(r => setVendedores(r.data?.data || [])).catch(() => setVendedores([]));
  }, [isGestor]);

  const [viewMode, setViewMode] = useState<'lista' | 'kanban'>('kanban');
  const [draggingProposta, setDraggingProposta] = useState<PropostaComercial | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);

  // Multi-loja
  const [modoMultiLoja, setModoMultiLoja] = useState(false);
  const [lojasProjeto, setLojasProjeto] = useState<LojaProjeto[]>([]);
  const [comunicacao, setComunicacao] = useState<ComunicacaoProjeto>({ ...COMUNICACAO_BLANK });

  // Domínio do link do cliente: usa o domínio onde o CRM está aberto (online),
  // depois a env, e só por último localhost (dev). Evita link "localhost" em produção.
  const BASE_URL = (typeof window !== 'undefined' && window.location?.origin)
    || process.env.NEXT_PUBLIC_APP_URL
    || 'http://localhost:3000';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // limit alto: o kanban e o painel do período precisam de TODAS as propostas.
      // Sem isso o backend pagina em 20 e os totais da tela sairiam truncados.
      const res = await apiClient.getPropostasComerciais({
        status: filterStatus || undefined,
        vendedor: filterVendedor || undefined,
        limit: 1000,
      });
      setPropostas(res.data.data.propostas || []);
      apiClient.getVisitasPropostas().then(r => setVisitas(r.data?.data || {})).catch(() => {});
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [filterStatus, filterVendedor]);

  useEffect(() => { load(); }, [load]);

  // Métricas seguem exatamente os filtros da tela (mês/período, status, segmento).
  useEffect(() => {
    const params: any = {};
    if (dataModo === 'MES' && filtroMes) params.mes = filtroMes;
    if (dataModo === 'PERIODO') { if (periodoIni) params.de = periodoIni; if (periodoFim) params.ate = periodoFim; }
    if (filterStatus) params.status = filterStatus;
    if (filterSegmento) params.segmento = grupoSegmento(filterSegmento);
    if (filterVendedor) params.vendedor = filterVendedor;
    apiClient.getMetricasPropostas(params)
      .then(r => setMetricas(r.data?.data || null))
      .catch(() => setMetricas(null));
  }, [dataModo, filtroMes, periodoIni, periodoFim, filterStatus, filterSegmento, filterVendedor]);

  const openNew = () => {
    setEditingId(null);
    setForm({
      ...BLANK_FORM,
      vendedor_id: isGestor ? '' : (user?.id || ''),
      vendedor_nome: meuPerfil?.nome || user?.nome || '',
      vendedor_telefone: telefoneVendedor(user?.id, meuPerfil?.telefone || ''),
    });
    setModoMultiLoja(false);
    setLojasProjeto([]);
    setComunicacao({ ...COMUNICACAO_BLANK });
    setActiveSection(0);
    setShowForm(true);
  };

  // Pré-preenchimento vindo de outra tela (ex.: "Gerar proposta" a partir de um Lead).
  // Os dados do lead são gravados em sessionStorage e consumidos aqui — assim existe
  // uma ÚNICA tela de proposta no sistema (sempre a aprimorada), sem código duplicado.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const raw = sessionStorage.getItem('prefill_proposta');
    if (!raw) return;
    sessionStorage.removeItem('prefill_proposta');
    try {
      const dados = JSON.parse(raw);
      const seg = dados.segmento as string;
      const tpl = seg ? tplDoSegmento(seg) : null;
      setEditingId(null);
      setModoMultiLoja(false);
      setLojasProjeto([]);
      setComunicacao({ ...COMUNICACAO_BLANK });
      setForm({
        ...BLANK_FORM,
        ...dados,
        vendedor_nome: dados.vendedor_nome || meuPerfil?.nome || user?.nome || '',
        vendedor_telefone: telefoneVendedor(dados.vendedor_id || user?.id, dados.vendedor_telefone || meuPerfil?.telefone || ''),
        titulo_proposta: dados.titulo_proposta || (tpl ? tpl.titulo : ''),
        frase_hero:      dados.frase_hero      || variacaoDoSegmento(seg, versaoConteudo, dados.nome_fantasia || dados.razao_social)?.hero  || (tpl ? tpl.hero  : ''),
        texto_valor:     dados.texto_valor     || variacaoDoSegmento(seg, versaoConteudo, dados.nome_fantasia || dados.razao_social)?.valor || (tpl ? tpl.valor : ''),
      });
      setActiveSection(0);
      setShowForm(true);
    } catch {
      // ignora prefill inválido
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meuPerfil]);

  const openEdit = (p: PropostaComercial) => {
    setEditingId(p.id);
    // Recupera lojas do projeto multi-loja se existirem. A Comunicação entre
    // Empresas fica gravada no MESMO array como item marcado (_tipo: 'COMUNICACAO').
    const arrSalvo: any[] = Array.isArray((p as any).lojas_projeto) ? (p as any).lojas_projeto : [];
    const comSalva = arrSalvo.find((x: any) => x && x._tipo === 'COMUNICACAO');
    const lojasExistentes: LojaProjeto[] = arrSalvo.filter((x: any) => !x || x._tipo !== 'COMUNICACAO');
    setLojasProjeto(lojasExistentes);
    setModoMultiLoja(lojasExistentes.length > 0);
    setComunicacao(comSalva
      ? { ativo: true, valor_implantacao: comSalva.valor_implantacao || '', entrada: comSalva.entrada || '', parcelas: comSalva.parcelas || '', valor_parcela: comSalva.valor_parcela || '', acrescimo_por_loja: comSalva.acrescimo_por_loja || '' }
      : { ...COMUNICACAO_BLANK });
    setForm({
      razao_social: p.razao_social || '',
      nome_fantasia: p.nome_fantasia || '',
      cnpj: p.cnpj || '',
      segmento: p.segmento || '',
      cidade: p.cidade || '',
      estado: p.estado || '',
      maquinas: p.maquinas?.toString() || '',
      tipo_loja: p.tipo_loja || '',
      sistema_atual: p.sistema_atual || '',
      data_virada: p.data_virada || '',
      responsavel_nome: p.responsavel_nome || '',
      responsavel_telefone: p.responsavel_telefone || '',
      responsavel_email: p.responsavel_email || '',
      responsavel_cpf: p.responsavel_cpf || '',
      responsavel_cargo: p.responsavel_cargo || '',
      responsavel_horario: p.responsavel_horario || '',
      vendedor_id: p.vendedor_id || '',
      vendedor_nome: p.vendedor_nome || '',
      vendedor_telefone: p.vendedor_telefone || '',
      supervisor_nome: p.supervisor_nome || '',
      campanha: p.campanha || '',
      validade: p.validade ? p.validade.split('T')[0] : '',
      origem: p.origem || '',
      // plano_selecionado espelha o recomendado (campo único agora). Em propostas
      // antigas, usa o que houver preenchido como recomendado.
      plano_recomendado: p.plano_recomendado || p.plano_selecionado || '',
      plano_selecionado: p.plano_recomendado || p.plano_selecionado || '',
      mensalidade_basic: (p as any).mensalidade_basic?.toString() || '',
      mensalidade_pro: p.mensalidade_pro?.toString() || '',
      mensalidade_plus: p.mensalidade_plus?.toString() || '',
      modulos_inclusos: Array.isArray(p.modulos_inclusos) ? p.modulos_inclusos : [],
      servicos_adicionais: Array.isArray(p.servicos_adicionais) ? p.servicos_adicionais : [],
      valor_implantacao: p.valor_implantacao?.toString() || '',
      valor_conversao: p.valor_conversao?.toString() || '',
      desconto: p.desconto?.toString() || '',
      valor_final: p.valor_final?.toString() || '',
      entrada: p.entrada?.toString() || '',
      parcelas: p.parcelas?.toString() || '',
      valor_parcela: p.valor_parcela?.toString() || '',
      data_vencimento: p.data_vencimento || '',
      observacao_cobranca: p.observacao_cobranca || '',
      condicao_especial: p.condicao_especial || '',
      titulo_proposta: p.titulo_proposta || '',
      frase_hero: p.frase_hero || '',
      texto_valor: p.texto_valor || '',
      observacoes: p.observacoes || '',
      status: p.status || 'RASCUNHO',
    });
    setActiveSection(0);
    setShowForm(true);
  };



  const handleDelete = async (id: string) => {
    const motivo = prompt('Excluir esta proposta?\n\nEla sai de TODOS os resultados (Dashboard, Metas, Ciclo) e o fechamento ligado a ela é revertido — mas fica registrada na auditoria.\n\nMotivo da exclusão (opcional):');
    if (motivo === null) return;  // cancelou
    await apiClient.deletePropostaComercial(id, motivo || undefined);
    load();
  };


  const moveStatus = async (proposta: PropostaComercial, novoStatus: string) => {
    if (proposta.status === novoStatus) return;
    setPropostas(prev => prev.map(p => p.id === proposta.id ? { ...p, status: novoStatus } : p));
    try {
      await apiClient.updatePropostaComercial(proposta.id, { status: novoStatus });
      if (novoStatus === 'ACEITA') {
        try { await apiClient.createContratoFromProposta(proposta.id); } catch { /* já existe */ }
      }
    } catch {
      load();
    }
  };

  // Monta o link da proposta. modo: 'cliente' (travado, auto-serviço) | 'apresentador' | undefined (automático)
  // versao: 'simples' | 'completa' (só faz sentido no modo cliente). Inclui o nome do cliente (slug).
  const propostaLink = (p: PropostaComercial, modo?: 'cliente' | 'apresentador' | 'express', versao?: 'simples' | 'completa') => {
    const qs = [modo ? `modo=${modo}` : '', versao ? `v=${versao}` : ''].filter(Boolean).join('&');
    return `${BASE_URL}/p/${p.public_token}/${slugify(p.razao_social || p.nome_fantasia)}${qs ? `?${qs}` : ''}`;
  };

  const handleCopyLink = async (p: PropostaComercial, modo?: 'cliente' | 'apresentador' | 'express', versao?: 'simples' | 'completa') => {
    if (!p.public_token) return;
    await navigator.clipboard.writeText(propostaLink(p, modo, versao));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Resumo da proposta para WhatsApp, COM negrito (*texto*) e SEM emojis.
  // Para o negrito do WhatsApp nao quebrar: o * cola no texto e tem espaco/inicio
  // de linha do lado de fora; o NBSP do fmtBRL (entre "R$" e o valor) vira espaco normal.
  const resumoPropostaWhats = (p: PropostaComercial): string => {
    const nome = p.responsavel_nome ? p.responsavel_nome.split(' ')[0] : '';
    const mensalidade = (p.mensalidade_plus && p.mensalidade_plus > 0) ? p.mensalidade_plus
      : (p.mensalidade_pro && p.mensalidade_pro > 0 ? p.mensalidade_pro : undefined);
    const validade = p.validade ? new Date(p.validade).toLocaleDateString('pt-BR') : null;
    // Moeda com espaco NORMAL (fmtBRL gera NBSP entre "R$" e o valor).
    const brl = (v?: number | null) => fmtBRL(v).replace(/ /g, ' ');
    const b = (t: string) => `*${t}:*`;

    const linhas: (string | null)[] = [
      nome ? `Olá, ${nome}! Tudo bem?` : 'Olá! Tudo bem?',
      '',
      `Segue o resumo da proposta da Prosystem para ${p.razao_social}:`,
      '',
      p.plano_selecionado ? `${b('Plano')} ${p.plano_selecionado}` : null,
      mensalidade != null ? `${b('Mensalidade')} ${brl(mensalidade)}/mês` : null,
      p.valor_final != null ? `${b('Implantação')} ${brl(p.valor_final)}` : null,
      (p.parcelas && p.valor_parcela)
        ? `${b('Parcelamento')} ${p.parcelas}x de ${brl(p.valor_parcela)}`
        : (p.entrada ? `${b('Entrada')} ${brl(p.entrada)}` : null),
      validade ? `${b('Validade')} ${validade}` : null,
      '',
      'Acesse a proposta completa pelo link:',
      p.public_token ? propostaLink(p, 'cliente') : null,
      '',
      'Qualquer dúvida, estou à disposição!',
      p.vendedor_nome ? p.vendedor_nome : null,
    ];
    return linhas.filter(l => l !== null).join('\n');
  };

  // Envia o resumo da proposta para o WhatsApp DO CLIENTE.
  const handleWppCliente = (p: PropostaComercial) => {
    const tel = (p.responsavel_telefone || '').replace(/\D/g, '');
    if (!tel) {
      console.warn('Cliente sem telefone/WhatsApp cadastrado na proposta.');
      return;
    }
    const msg = encodeURIComponent(resumoPropostaWhats(p));
    window.open(`https://wa.me/55${tel}?text=${msg}`, '_blank');
  };





  const filtered = propostas.filter(p => {
    const s = search.toLowerCase();
    const okBusca = !s || p.razao_social.toLowerCase().includes(s) || (p.vendedor_nome || '').toLowerCase().includes(s);
    if (!okBusca) return false;
    if (filterSegmento && p.segmento !== filterSegmento) return false;
    // Filtro por data de criação.
    const dt = (p as any).created_at ? new Date((p as any).created_at) : null;
    if (dataModo === 'MES' && filtroMes) {
      if (!dt) return false;
      const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      return ym === filtroMes;
    }
    if (dataModo === 'PERIODO') {
      if (!dt) return false;
      if (periodoIni && dt < new Date(periodoIni + 'T00:00:00')) return false;
      if (periodoFim && dt > new Date(periodoFim + 'T23:59:59')) return false;
      return true;
    }
    return true; // TODOS
  });

  // ── Resumo do período ──
  // Derivado de `filtered` (e não do backend) para o painel bater EXATAMENTE com os
  // cards que estão na tela. Os tempos/SLA vêm de `metricas` (dependem do histórico).
  const resumo = useMemo(() => {
    const total = filtered.length;
    const fechadas = filtered.filter(p => ST_FECHADAS.includes(p.status));
    const perdidas = filtered.filter(p => ST_PERDIDAS.includes(p.status));
    const valorFechado = fechadas.reduce((a, p) => a + (Number((p as any).valor_final) || 0), 0);
    const porSegmento = (['FARMACIA', 'PADARIA', 'VAREJO'] as const).map(seg => {
      const doSeg = filtered.filter(p => grupoSegmento(p.segmento) === seg);
      const fech = doSeg.filter(p => ST_FECHADAS.includes(p.status));
      return {
        seg,
        total: doSeg.length,
        fechadas: fech.length,
        valor: fech.reduce((a, p) => a + (Number((p as any).valor_final) || 0), 0),
        taxa: doSeg.length ? Math.round((fech.length / doSeg.length) * 1000) / 10 : 0,
      };
    });
    return {
      total,
      fechadas: fechadas.length,
      perdidas: perdidas.length,
      emAberto: total - fechadas.length - perdidas.length,
      valorFechado,
      // % de fechamento sobre o total produzido no período.
      taxa: total ? Math.round((fechadas.length / total) * 1000) / 10 : 0,
      porSegmento,
    };
  }, [filtered]);




  return (
    <DashboardLayout>
      <div className="ios-tela" style={{ maxWidth: 1200 }}>

        {/* Header */}
        <div className="ios-topo flex items-center justify-between mb-6">
          <div>
            <h1 className="ios-large-title" style={{ fontSize: 22, fontWeight: 800, color: 'var(--t-text-primary)' }}>
              Gerador de Proposta Comercial
            </h1>
            <p style={{ fontSize: 13, color: 'var(--t-text-muted)', marginTop: 2 }}>
              Crie propostas profissionais para novos clientes
            </p>
          </div>
          <div className="flex items-center gap-2">
            {/* Toggle Lista / Kanban */}
            <div className="ios-seg-inline flex rounded-lg overflow-hidden" style={{ border: '1.5px solid var(--t-card-border)' }}>
              <button
                onClick={() => setViewMode('lista')}
                title="Visualização em lista"
                style={{
                  padding: '6px 10px', display: 'flex', alignItems: 'center', gap: 5,
                  fontSize: 12, fontWeight: 600, border: 'none', cursor: 'pointer',
                  background: viewMode === 'lista' ? 'var(--t-primary)' : 'var(--t-card-bg)',
                  color: viewMode === 'lista' ? '#fff' : 'var(--t-text-muted)',
                }}
              >
                <List size={13} /> Lista
              </button>
              <button
                onClick={() => setViewMode('kanban')}
                title="Visualização Kanban"
                style={{
                  padding: '6px 10px', display: 'flex', alignItems: 'center', gap: 5,
                  fontSize: 12, fontWeight: 600, border: 'none', cursor: 'pointer',
                  borderLeft: '1.5px solid var(--t-card-border)',
                  background: viewMode === 'kanban' ? 'var(--t-primary)' : 'var(--t-card-bg)',
                  color: viewMode === 'kanban' ? '#fff' : 'var(--t-text-muted)',
                }}
              >
                <LayoutGrid size={13} /> Kanban
              </button>
            </div>
            <ExportButton
              nome="propostas" titulo="Propostas Comerciais — ProSystem CRM"
              linhas={propostas}
              colunas={[
                { header: 'Cliente', value: (p: PropostaComercial) => p.razao_social },
                { header: 'CNPJ', value: (p: PropostaComercial) => p.cnpj || '' },
                { header: 'Segmento', value: (p: PropostaComercial) => p.segmento || '' },
                { header: 'Plano', value: (p: PropostaComercial) => p.plano_selecionado || '' },
                { header: 'Vendedor', value: (p: PropostaComercial) => p.vendedor_nome || '' },
                { header: 'Status', value: (p: PropostaComercial) => p.status },
                { header: 'Valor final (R$)', value: (p: PropostaComercial) => (p as any).valor_final ?? '' },
                { header: 'Mensalidade Plus (R$)', value: (p: PropostaComercial) => (p as any).mensalidade_plus ?? '' },
                { header: 'Criada em', value: (p: PropostaComercial) => (p as any).created_at ? new Date((p as any).created_at).toLocaleDateString('pt-BR') : '' },
              ]}
            />
            <button
              onClick={openNew}
              className="ios-btn-principal flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white"
              style={{ background: 'var(--t-primary)' }}
            >
              <Plus size={15} /> Nova Proposta
            </button>
          </div>
        </div>

        {/* ── RESULTADO DO PERÍODO — tudo abaixo obedece aos filtros da tela ── */}
        {/* Produção e fechamento */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-3">
          {[
            { label: 'Produzidas', value: resumo.total, color: 'var(--t-text-primary)' },
            { label: 'Fechadas', value: resumo.fechadas, color: '#16a34a' },
            { label: 'Em aberto', value: resumo.emAberto, color: '#d97706' },
            { label: 'Perdidas', value: resumo.perdidas, color: '#dc2626' },
            { label: '% Fechamento', value: `${resumo.taxa}%`, color: '#2563eb' },
          ].map(s => (
            <div key={s.label} className="ps-card p-3 rounded-xl text-center">
              <div style={{ fontSize: 22, fontWeight: 800, color: s.color }}>{s.value}</div>
              <div style={{ fontSize: 11, color: 'var(--t-text-muted)', marginTop: 2 }}>{s.label}</div>
            </div>
          ))}
        </div>

        {/* Receita em negociação + ticket médio + follow-up — vêm do backend
            (metricas.producao), que já cruza CNPJ×Atividade p/ o follow-up. */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
          <div className="ps-card p-3 rounded-xl">
            <div style={{ fontSize: 11, color: 'var(--t-text-muted)' }}>Receita em negociação</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: '#d97706', marginTop: 2 }}>
              {fmtBRL(metricas?.producao?.receita_em_negociacao || 0)}
            </div>
          </div>
          <div className="ps-card p-3 rounded-xl">
            <div style={{ fontSize: 11, color: 'var(--t-text-muted)' }}>Ticket médio (fechadas)</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: '#16a34a', marginTop: 2 }}>
              {fmtBRL(metricas?.producao?.ticket_medio || 0)}
            </div>
          </div>
          <div className="ps-card p-3 rounded-xl">
            <div style={{ fontSize: 11, color: 'var(--t-text-muted)' }}>Follow-up realizado</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: '#2563eb', marginTop: 2 }}>
              {metricas?.producao?.taxa_follow_up_pct != null ? `${metricas.producao.taxa_follow_up_pct}%` : '—'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-6">
          {/* Segmentos: Farmácia | Padaria | Varejo */}
          <div className="ps-card p-4 rounded-xl">
            <div className="flex items-baseline justify-between mb-2">
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--t-text-primary)' }}>Por segmento</span>
              <span style={{ fontSize: 11, color: 'var(--t-text-muted)' }}>
                {fmtBRL(resumo.valorFechado)} fechado
              </span>
            </div>
            <table className="w-full" style={{ fontSize: 12 }}>
              <thead>
                <tr style={{ color: 'var(--t-text-muted)', fontSize: 11 }}>
                  <th style={{ textAlign: 'left', fontWeight: 500, paddingBottom: 4 }}>Segmento</th>
                  <th style={{ textAlign: 'right', fontWeight: 500 }}>Produzidas</th>
                  <th style={{ textAlign: 'right', fontWeight: 500 }}>Fechadas</th>
                  <th style={{ textAlign: 'right', fontWeight: 500 }}>%</th>
                  <th style={{ textAlign: 'right', fontWeight: 500 }}>Valor</th>
                </tr>
              </thead>
              <tbody>
                {resumo.porSegmento.map(s => (
                  <tr key={s.seg} style={{ borderTop: '1px solid var(--t-card-border)' }}>
                    <td style={{ padding: '6px 0' }}>
                      <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 99, background: COR_SEGMENTO[s.seg], marginRight: 6 }} />
                      <span style={{ color: 'var(--t-text-primary)', fontWeight: 600 }}>{LABEL_SEGMENTO[s.seg]}</span>
                    </td>
                    <td style={{ textAlign: 'right', color: 'var(--t-text-secondary)' }}>{s.total}</td>
                    <td style={{ textAlign: 'right', color: '#16a34a', fontWeight: 700 }}>{s.fechadas}</td>
                    <td style={{ textAlign: 'right', color: 'var(--t-text-secondary)' }}>{s.taxa}%</td>
                    <td style={{ textAlign: 'right', color: 'var(--t-text-secondary)' }}>{s.valor ? fmtBRL(s.valor) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Tempos / SLA — vêm do histórico de status (backend) */}
          <div className="ps-card p-4 rounded-xl">
            <div className="flex items-baseline justify-between mb-2">
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--t-text-primary)' }}>Tempos (SLA)</span>
              <span style={{ fontSize: 11, color: 'var(--t-text-muted)' }}>média em dias</span>
            </div>

            <div className="grid grid-cols-3 gap-2 mb-3">
              {[
                { l: 'Envio → decisão', v: metricas?.tempos?.ate_decisao_dias, c: 'var(--t-text-primary)' },
                { l: 'Envio → fechamento', v: metricas?.tempos?.ate_fechamento_dias, c: '#16a34a' },
                { l: 'Envio → declínio', v: metricas?.tempos?.ate_declinio_dias, c: '#dc2626' },
              ].map(t => (
                <div key={t.l} style={{ background: 'var(--t-primary-light)', borderRadius: 8, padding: '8px 6px', textAlign: 'center' }}>
                  <div style={{ fontSize: 16, fontWeight: 800, color: t.c }}>{fmtDias(t.v)}</div>
                  <div style={{ fontSize: 10, color: 'var(--t-text-secondary)', marginTop: 2 }}>{t.l}</div>
                </div>
              ))}
            </div>

            <div style={{ fontSize: 11, color: 'var(--t-text-muted)', marginBottom: 4 }}>Tempo parado em cada etapa</div>
            {metricas?.tempos?.por_etapa?.length ? (
              <div className="space-y-1">
                {metricas.tempos.por_etapa.slice(0, 5).map((e: any) => {
                  const cfg = STATUS_CONFIG[e.etapa];
                  const max = metricas.tempos.por_etapa[0]?.media_dias || 1;
                  return (
                    <div key={e.etapa} className="flex items-center gap-2" style={{ fontSize: 11 }}>
                      <span style={{ width: 96, color: 'var(--t-text-secondary)' }}>{cfg?.label || e.etapa}</span>
                      <div style={{ flex: 1, height: 6, background: 'var(--t-card-border)', borderRadius: 99, overflow: 'hidden' }}>
                        <div style={{ width: `${Math.max(3, (e.media_dias / max) * 100)}%`, height: '100%', background: cfg?.color || '#2563eb', borderRadius: 99 }} />
                      </div>
                      <span style={{ width: 38, textAlign: 'right', fontWeight: 700, color: 'var(--t-text-primary)' }}>{fmtDias(e.media_dias)}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p style={{ fontSize: 11, color: 'var(--t-text-muted)', padding: '8px 0' }}>
                Sem histórico de etapas no período.
              </p>
            )}
          </div>
        </div>

        {/* Filtros */}
        <div className="ios-filtros flex flex-wrap gap-3 mb-5">
          <div className="ios-filtros-busca relative">
            <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--t-text-muted)' }} />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar empresa ou vendedor..." type="search" enterKeyHint="search"
              className="ios-busca-campo ps-input pl-8 text-sm"
              style={{ width: 240, paddingLeft: 30 }}
            />
          </div>
          <select
            value={filterStatus}
            onChange={e => setFilterStatus(e.target.value)}
            className="ps-input text-sm"
            style={{ width: 160 }}
          >
            <option value="">Todos os status</option>
            {Object.entries(STATUS_CONFIG).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
          <select
            value={filterSegmento}
            onChange={e => setFilterSegmento(e.target.value)}
            className="ps-input text-sm"
            style={{ width: 180 }}
          >
            <option value="">Todos os segmentos</option>
            {SEGMENTOS.map(s => <option key={s} value={s}>{s}</option>)}
          </select>

          {/* Filtro de data: Mês (padrão) / Período / Todos */}
          <select value={dataModo} onChange={e => setDataModo(e.target.value as any)} className="ps-input text-sm" style={{ width: 130 }}>
            <option value="MES">Por mês</option>
            <option value="PERIODO">Por período</option>
            <option value="TODOS">Todos</option>
          </select>
          {dataModo === 'MES' && (
            <input type="month" value={filtroMes} onChange={e => setFiltroMes(e.target.value)} className="ps-input text-sm" style={{ width: 150 }} />
          )}
          {dataModo === 'PERIODO' && (
            <>
              <input type="date" value={periodoIni} onChange={e => setPeriodoIni(e.target.value)} className="ps-input text-sm" style={{ width: 150 }} title="De" />
              <input type="date" value={periodoFim} onChange={e => setPeriodoFim(e.target.value)} className="ps-input text-sm" style={{ width: 150 }} title="Até" />
            </>
          )}
          <span className="text-xs self-center" style={{ color: 'var(--t-text-muted)' }}>{filtered.length} proposta(s)</span>
        </div>

        {/* ── Vista Lista ─────────────────────────────────────── */}
        {viewMode === 'lista' && (
          <div className="ios-lista-cartoes ps-card rounded-xl overflow-hidden">
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--t-table-header)', borderBottom: '1px solid var(--t-card-border)' }}>
                  {['Empresa', 'Segmento', 'Plano', 'Valor Final', 'Vendedor', 'Validade', 'Status', 'Ações'].map(h => (
                    <th key={h} style={{ padding: '10px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: 'var(--t-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={8} style={{ textAlign: 'center', padding: 32, color: 'var(--t-text-muted)' }}>Carregando...</td></tr>
                ) : filtered.length === 0 ? (
                  <tr><td colSpan={8} style={{ textAlign: 'center', padding: 40, color: 'var(--t-text-muted)' }}>
                    <ClipboardList size={32} style={{ margin: '0 auto 8px', opacity: 0.3, display: 'block' }} />
                    Nenhuma proposta encontrada
                  </td></tr>
                ) : filtered.map(p => {
                  const st = STATUS_CONFIG[p.status] || STATUS_CONFIG[COLUNA_DO_STATUS(p.status)] || STATUS_CONFIG.RASCUNHO;
                  const validade = p.validade ? new Date(p.validade).toLocaleDateString('pt-BR') : '—';
                  return (
                    <tr key={p.id} style={{ borderBottom: '1px solid var(--t-card-border)' }}>
                      <td style={{ padding: '10px 12px' }}>
                        <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--t-text-primary)' }}>
                          {p.razao_social}
                        </div>
                        {p.nome_fantasia && <div style={{ fontSize: 11, color: 'var(--t-text-muted)' }}>{p.nome_fantasia}</div>}
                        {visitas[p.id] && <div style={{ marginTop: 3 }}><SeloVisitas r={visitas[p.id]} /></div>}
                      </td>
                      <td style={{ padding: '10px 12px', fontSize: 12, color: 'var(--t-text-muted)' }}>{p.segmento || '—'}</td>
                      <td style={{ padding: '10px 12px', fontSize: 12, color: 'var(--t-text-primary)', fontWeight: 600 }}>{p.plano_selecionado || '—'}</td>
                      <td style={{ padding: '10px 12px', fontSize: 13, fontWeight: 700, color: 'var(--t-link)' }}>{fmtBRL(p.valor_final)}</td>
                      <td style={{ padding: '10px 12px', fontSize: 12, color: 'var(--t-text-muted)' }}>{p.vendedor_nome || '—'}</td>
                      <td style={{ padding: '10px 12px', fontSize: 12, color: 'var(--t-text-muted)' }}>{validade}</td>
                      <td style={{ padding: '10px 12px' }}>
                        <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: 11, fontWeight: 600, color: st.color, background: st.bg }}>
                          {st.label}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <div className="flex items-center gap-1">
                          <button onClick={() => setPreviewProposta(p)} title="Ver proposta"
                            style={{ padding: 5, borderRadius: 6, color: 'var(--t-link)', background: 'var(--t-primary-light)', border: 'none', cursor: 'pointer' }}>
                            <Eye size={13} />
                          </button>
                          <button onClick={() => openEdit(p)} title="Editar"
                            style={{ padding: 5, borderRadius: 6, color: 'var(--t-text-muted)', background: 'var(--t-card-bg)', border: '1px solid var(--t-card-border)', cursor: 'pointer' }}>
                            <Edit3 size={13} />
                          </button>
                          {p.public_token && (
                            <button onClick={() => handleCopyLink(p, 'cliente')} title="Copiar link do cliente (auto-serviço)"
                              style={{ padding: 5, borderRadius: 6, color: '#16a34a', background: '#dcfce7', border: 'none', cursor: 'pointer' }}>
                              <Copy size={13} />
                            </button>
                          )}
                          {p.responsavel_telefone && (
                            <button onClick={() => handleWppCliente(p)} title="Enviar resumo da proposta no WhatsApp do cliente"
                              style={{ padding: 5, borderRadius: 6, color: '#16a34a', background: '#dcfce7', border: 'none', cursor: 'pointer' }}>
                              <MessageSquare size={13} />
                            </button>
                          )}
                          {isGestor && (
                            <button onClick={() => handleDelete(p.id)} title="Excluir (só gestão)"
                              style={{ padding: 5, borderRadius: 6, color: '#dc2626', background: '#fee2e2', border: 'none', cursor: 'pointer' }}>
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* ── Vista Kanban ─────────────────────────────────────── */}
        {viewMode === 'kanban' && (
          <div style={{ display: 'flex', gap: 12, overflowX: 'auto', paddingBottom: 12, alignItems: 'flex-start' }}>
            {Object.entries(STATUS_CONFIG).map(([statusKey, statusCfg]) => {
              const colCards = filtered.filter(p => COLUNA_DO_STATUS(p.status) === statusKey);
              const isOver = dragOverCol === statusKey;
              const isDraggingToSame = draggingProposta?.status === statusKey;
              return (
                <div
                  key={statusKey}
                  onDragOver={e => { e.preventDefault(); setDragOverCol(statusKey); }}
                  onDragEnter={e => { e.preventDefault(); setDragOverCol(statusKey); }}
                  onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOverCol(null); }}
                  onDrop={e => {
                    e.preventDefault();
                    setDragOverCol(null);
                    if (draggingProposta && draggingProposta.status !== statusKey) {
                      moveStatus(draggingProposta, statusKey);
                    }
                    setDraggingProposta(null);
                  }}
                  style={{
                    minWidth: 220, width: 220, flexShrink: 0,
                    borderRadius: 12,
                    border: isOver && !isDraggingToSame ? `2px solid ${statusCfg.color}` : `1px solid ${statusCfg.color}33`,
                    background: isOver && !isDraggingToSame ? `${statusCfg.color}08` : 'var(--t-content-bg)',
                    transition: 'border 0.15s, background 0.15s, transform 0.1s',
                    transform: isOver && !isDraggingToSame ? 'scale(1.01)' : 'scale(1)',
                    boxShadow: isOver && !isDraggingToSame ? `0 0 0 4px ${statusCfg.color}18` : 'none',
                    display: 'flex', flexDirection: 'column',
                  }}
                >
                  {/* Cabeçalho da coluna */}
                  <div style={{
                    padding: '10px 12px 8px',
                    borderBottom: `2px solid ${statusCfg.color}`,
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    borderRadius: '12px 12px 0 0',
                    background: `${statusCfg.color}12`,
                  }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: statusCfg.color }}>{statusCfg.label}</span>
                    <span style={{
                      fontSize: 11, fontWeight: 700, minWidth: 20, height: 20, borderRadius: 999,
                      background: statusCfg.color, color: '#fff',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 5px',
                    }}>{colCards.length}</span>
                  </div>

                  {/* Cards */}
                  <div style={{ padding: 8, flex: 1, display: 'flex', flexDirection: 'column', gap: 8, minHeight: 80 }}>
                    {colCards.length === 0 && (
                      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 60 }}>
                        <p style={{ fontSize: 11, color: 'var(--t-text-muted)', textAlign: 'center', opacity: 0.5 }}>
                          Arraste aqui
                        </p>
                      </div>
                    )}
                    {colCards.map(p => (
                      <div
                        key={p.id}
                        draggable
                        onDragStart={() => setDraggingProposta(p)}
                        onDragEnd={() => { setDraggingProposta(null); setDragOverCol(null); }}
                        onClick={() => setPreviewProposta(p)}
                        style={{
                          background: 'var(--t-card-bg)',
                          border: `1px solid var(--t-card-border)`,
                          borderRadius: 10,
                          padding: '10px 11px',
                          cursor: 'grab',
                          opacity: draggingProposta?.id === p.id ? 0.4 : 1,
                          transition: 'opacity 0.15s, box-shadow 0.15s',
                          boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                        }}
                        onMouseEnter={e => (e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.12)')}
                        onMouseLeave={e => (e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.06)')}
                      >
                        {/* Nome da empresa */}
                        <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--t-text-primary)', marginBottom: 2, lineHeight: 1.3 }}>
                          {p.razao_social}
                        </p>
                        {p.nome_fantasia && (
                          <p style={{ fontSize: 10, color: 'var(--t-text-muted)', marginBottom: 4 }}>{p.nome_fantasia}</p>
                        )}

                        {/* Segmento + plano */}
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
                          <SeloVisitas r={visitas[p.id]} />
                          {p.segmento && (
                            <span style={{ fontSize: 9, fontWeight: 600, padding: '1px 6px', borderRadius: 999, background: 'var(--t-primary-light)', color: 'var(--t-link)' }}>
                              {p.segmento}
                            </span>
                          )}
                          {p.plano_selecionado && (
                            <span style={{ fontSize: 9, fontWeight: 600, padding: '1px 6px', borderRadius: 999, background: `${statusCfg.color}18`, color: statusCfg.color }}>
                              {p.plano_selecionado}
                            </span>
                          )}
                        </div>

                        {/* Valor */}
                        {p.valor_final != null && (
                          <p style={{ fontSize: 13, fontWeight: 800, color: 'var(--t-link)', marginBottom: 4 }}>
                            {fmtBRL(p.valor_final)}
                          </p>
                        )}

                        {/* Vendedor */}
                        {p.vendedor_nome && (
                          <p style={{ fontSize: 10, color: 'var(--t-text-muted)', marginBottom: 4 }}>👤 {p.vendedor_nome}</p>
                        )}

                        {/* Footer: data + ações */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, paddingTop: 6, borderTop: '1px solid var(--t-card-border)' }}>
                          <span style={{ fontSize: 9, color: 'var(--t-text-muted)' }}>
                            {new Date(p.created_at).toLocaleDateString('pt-BR')}
                          </span>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <button
                              onClick={e => { e.stopPropagation(); openEdit(p); }}
                              title="Editar"
                              style={{ padding: 4, borderRadius: 6, color: 'var(--t-text-muted)', background: 'var(--t-content-bg)', border: '1px solid var(--t-card-border)', cursor: 'pointer', display: 'flex' }}>
                              <Edit3 size={11} />
                            </button>
                            {p.public_token && (
                              <button
                                onClick={e => { e.stopPropagation(); handleCopyLink(p, 'cliente'); }}
                                title="Copiar link do cliente (auto-serviço)"
                                style={{ padding: 4, borderRadius: 6, color: '#16a34a', background: '#dcfce7', border: 'none', cursor: 'pointer', display: 'flex' }}>
                                <Copy size={11} />
                              </button>
                            )}
                            {p.responsavel_telefone && (
                              <a
                                href={`/whatsapp?numero=${p.responsavel_telefone.replace(/\D/g, '')}&nome=${encodeURIComponent(p.razao_social || p.nome_fantasia || '')}`}
                                onClick={e => e.stopPropagation()}
                                title="WhatsApp"
                                style={{ padding: 4, borderRadius: 6, background: '#25D366', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <svg width="11" height="11" viewBox="0 0 24 24" fill="white">
                                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
                                  <path d="M12 0C5.373 0 0 5.373 0 12c0 2.127.559 4.122 1.532 5.847L.057 23.617a.75.75 0 0 0 .921.921l5.696-1.489A11.945 11.945 0 0 0 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.893 0-3.667-.523-5.181-1.432l-.371-.218-3.383.885.898-3.285-.237-.385A9.958 9.958 0 0 1 2 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z"/>
                                </svg>
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ── Modal formulário (carregado sob demanda: _partes/FormularioProposta.tsx) ── */}
        {showForm && <FormularioProposta isGestor={isGestor} propostas={propostas} showForm={showForm} setShowForm={setShowForm} editingId={editingId} form={form} setForm={setForm} versaoConteudo={versaoConteudo} setVersaoConteudo={setVersaoConteudo} activeSection={activeSection} setActiveSection={setActiveSection} vendedores={vendedores} modoMultiLoja={modoMultiLoja} setModoMultiLoja={setModoMultiLoja} lojasProjeto={lojasProjeto} setLojasProjeto={setLojasProjeto} comunicacao={comunicacao} setComunicacao={setComunicacao} load={load} />}

        {/* ── Modal preview/ações (carregado sob demanda: _partes/PreviaProposta.tsx) ── */}
        {previewProposta && <PreviaProposta isGestor={isGestor} previewProposta={previewProposta} setPreviewProposta={setPreviewProposta} copied={copied} load={load} openEdit={openEdit} handleDelete={handleDelete} propostaLink={propostaLink} handleCopyLink={handleCopyLink} handleWppCliente={handleWppCliente} />}

      </div>
    </DashboardLayout>
  );
}
