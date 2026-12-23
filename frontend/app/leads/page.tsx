'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useAuth, podeVerTudo } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { apiClient } from '@/lib/api-client';
import ExportButton from '@/components/ui/ExportButton';
import { showToast } from '@/components/ui/Toast';
import { MOTIVOS_PERDA } from '@/lib/motivos-perda';
import dynamic from 'next/dynamic';
import { carregandoSobreposto } from '@/components/ui/CarregandoParte';
import { Plus, Search, X, RefreshCw, Loader2, Tag, BarChart3, Wrench, Trash2, MoreHorizontal, ChevronLeft, ChevronRight } from 'lucide-react';
import { reguaMotivacional, TIPO_OP_MAP, fmtBRL2, Inp, Txt } from './_partes/comum';
import type { KanbanColuna, Lead, Etiqueta, Observacao, Metricas, EtapaFunil } from './_partes/comum';
import { LeadCard } from './_partes/LeadCard';

// ── Main Page ──────────────────────────────────────────────────────────────────

// Partes da tela baixadas só quando abertas (23/12/2026, cartão #155): no celular o funil abre mais leve.
const PainelLead = dynamic(() => import('./_partes/PainelLead'), { ssr: false, loading: carregandoSobreposto });
const NovoLeadModal = dynamic(() => import('./_partes/NovoLeadModal'), { ssr: false, loading: carregandoSobreposto });
const FecharLeadModal = dynamic(() => import('@/components/ui/FecharLeadModal').then((m) => m.FecharLeadModal), { ssr: false, loading: carregandoSobreposto });
const JanelasFunil = dynamic(() => import('./_partes/JanelasFunil'), { ssr: false, loading: carregandoSobreposto });

export default function LeadsPage() {
  const { isAuthenticated, loading, user } = useAuth();
  const router = useRouter();

  // Atribuição de vendedor (só supervisão) — isGestor já é declarado mais abaixo
  const [vendedores, setVendedores] = useState<{ id: string; nome: string }[]>([]);
  // Filtro do quadro: '' = Total (todos), ou id de um vendedor (só gestor).
  const [filtroVendedor, setFiltroVendedor] = useState('');

  // Filtros estruturados adicionais (aplicados no front, sobre o kanban já
  // carregado — não pedem nada novo ao backend).
  const [filtroOrigem, setFiltroOrigem] = useState('');
  const [filtroSegmento, setFiltroSegmento] = useState('');
  const [filtroTemperatura, setFiltroTemperatura] = useState('');
  const [filtroPeriodo, setFiltroPeriodo] = useState(''); // '7' | '30' | '90' dias, criado nos últimos N
  const [filtroRisco, setFiltroRisco] = useState(false); // parado 15+ dias sem interação

  const [colunas, setColunas]     = useState<KanbanColuna[]>([]);
  const [kanban, setKanban]       = useState<Record<string, Lead[]>>({});
  // Quadros comerciais (Pipeline + Follow-up + customizados)
  const [quadros, setQuadros]       = useState<any[]>([]);
  const [quadroAtivo, setQuadroAtivo] = useState<any | null>(null); // null = Pipeline (kanban legado)
  const [showNewQuadro, setShowNewQuadro] = useState(false);
  const [newQuadro, setNewQuadro] = useState<{ nome: string; cor: string; colunas: string; visibilidade: 'PRIVADO' | 'PUBLICO' }>({ nome: '', cor: 'var(--t-primary)', colunas: 'A fazer, Em andamento, Concluído', visibilidade: 'PRIVADO' });
  const [showCompartilhar, setShowCompartilhar] = useState(false);
  const [compartilhamentos, setCompartilhamentos] = useState<any[]>([]);
  const [novoCompartilhadoId, setNovoCompartilhadoId] = useState('');
  const [etiquetas, setEtiquetas] = useState<Etiqueta[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [search, setSearch]       = useState('');

  // Detail panel
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [detailTab, setDetailTab] = useState<'dados'|'atendimento'|'proposta'|'arquivos'|'trilha'>('dados');
  // Trilha / auditoria do lead (só supervisão)
  const [trilha, setTrilha] = useState<any | null>(null);
  const [trilhaLoading, setTrilhaLoading] = useState(false);
  const [editForm, setEditForm]   = useState<any>({});
  const [savedLeadOk, setSavedLeadOk] = useState(false);

  // Observações
  const [observacoes, setObservacoes] = useState<Observacao[]>([]);
  const [obsLoading, setObsLoading] = useState(false);

  // Modals
  const [showNewLead, setShowNewLead]     = useState(false);
  const [showNewCol, setShowNewCol]       = useState(false);
  const [showNewEtiq, setShowNewEtiq]     = useState(false);
  const [showPerda, setShowPerda]         = useState(false);
  const [showMoreActions, setShowMoreActions] = useState(false);
  const moreActionsRef = useRef<HTMLDivElement>(null);

  const [newLeadForm, setNewLeadForm] = useState<any>({ temperatura: 'FRIO', origem: '', modulos_inclusos: [], servicos_adicionais: [] });
  const [newLeadSection, setNewLeadSection] = useState(0);
  const [newLeadError, setNewLeadError] = useState<string | null>(null);

  const [newColForm, setNewColForm]   = useState({ nome: '', cor: '#6b7280' });
  const [newEtiqForm, setNewEtiqForm] = useState({ nome: '', cor: '#4B8EC8', descricao: '' });
  const [perdaMotivo, setPerdaMotivo] = useState('');
  const [perdaTextoOutro, setPerdaTextoOutro] = useState('');
  const [movingToPerda, setMovingToPerda] = useState<Lead | null>(null);

  // Modal de fechamento (lead movido para ACEITO/FECHADO)
  const [showFechamento, setShowFechamento] = useState(false);
  const [movingToFechamento, setMovingToFechamento] = useState<Lead | null>(null);

  // Pop-up de opt-in na campanha de e-mail marketing p/ leads de Padaria
  const [popupPadaria, setPopupPadaria] = useState<{ leadId: string; nome: string } | null>(null);
  const SEQUENCIA_PADARIAS_ID = 'seq-padarias-2026';

  // Drag-and-drop
  const [draggingLead, setDraggingLead] = useState<Lead | null>(null);
  const [dragOverCol, setDragOverCol]   = useState<string | null>(null);

  // Navegação entre colunas do kanban (setas, dots, teclado) — um funil de 9
  // etapas fica invisível só com scroll horizontal manual, sem indicação de
  // quantas colunas existem nem onde o usuário está.
  const boardScrollRef = useRef<HTMLDivElement>(null);
  const [colunaAtiva, setColunaAtiva] = useState(0);
  // Desempenho: cada etapa desenha só os primeiros cartões (com "Mostrar mais"). Desenhar
  // milhares de cartões de uma vez travava a tela e o resto do CRM. A busca e os filtros
  // continuam valendo sobre TODOS os leads carregados.
  const CARTOES_POR_ETAPA = 30;
  const [limiteEtapa, setLimiteEtapa] = useState<Record<string, number>>({});
  // Passo entre colunas = largura real da coluna + gap (12). No computador 224+12;
  // no celular cada etapa ocupa a tela inteira (páginas no padrão iOS).
  const colWidth = () => {
    const c = boardScrollRef.current?.querySelector('.ios-coluna') as HTMLElement | null;
    return c ? c.offsetWidth + 12 : 236;
  };

  const irParaColuna = useCallback((idx: number, total: number) => {
    const alvo = Math.max(0, Math.min(total - 1, idx));
    setColunaAtiva(alvo);
    boardScrollRef.current?.scrollTo({ left: alvo * colWidth(), behavior: 'smooth' });
  }, []);

  // Mantém colunaAtiva sincronizada quando o usuário rola manualmente (trackpad/arrastar a barra).
  const onBoardScroll = useCallback(() => {
    const el = boardScrollRef.current;
    if (!el) return;
    const idx = Math.round(el.scrollLeft / colWidth());
    setColunaAtiva(prev => (prev === idx ? prev : idx));
  }, []);

  // Busca só filtra dentro de cada coluna já renderizada — com várias etapas
  // (ex.: 17 no funil comercial), o resultado pode estar numa coluna fora da
  // área visível e parecer que o lead "sumiu". Ao digitar uma busca, pula
  // automaticamente pra primeira coluna (a partir da atual) que tem match.
  useEffect(() => {
    if (!search.trim() || colunas.length === 0) return;
    const termo = search.toLowerCase();
    const temMatch = (chave: string) => (kanban[chave] || []).some(
      l => [l.nome, l.razao_social, l.responsavel_nome, l.segmento].some(v => v?.toLowerCase().includes(termo))
    );
    if (temMatch(colunas[colunaAtiva]?.chave)) return; // já está numa coluna com resultado
    const idx = colunas.findIndex(c => temMatch(c.chave));
    if (idx >= 0) irParaColuna(idx, colunas.length);
  }, [search, kanban, colunas]);

  // Exclusão de lead (com motivo obrigatório)
  const [excluindoLead, setExcluindoLead] = useState<Lead | null>(null);
  const [motivoExclusao, setMotivoExclusao] = useState('');
  const [excluindoSaving, setExcluindoSaving] = useState(false);

  // Funil — métricas, etapas, controle total
  const [metricas, setMetricas]     = useState<Metricas | null>(null);
  const [etapasFunil, setEtapasFunil] = useState<EtapaFunil[]>([]);
  const [showConfigFunil, setShowConfigFunil] = useState(false);
  const [showControle, setShowControle] = useState(false);
  const [controleData, setControleData] = useState<any[]>([]);

  const isGestor   = user?.role === 'CEO' || user?.role?.includes('SUPERVISAO') || user?.role === 'ADMIN';
  const isVendedor = user?.role === 'VENDEDOR';
  const regua      = metricas ? reguaMotivacional(metricas.meta_pct) : null;

  // Proposta form inside lead detail
  const [propostaForm, setPropostaForm] = useState<any>({});
  const [propostaSection, setPropostaSection] = useState(0);
  const [pModeloSeg, setPModeloSeg]     = useState('');
  const [pModeloIdx, setPModeloIdx]     = useState('');
  const [propostaGerada, setPropostaGerada] = useState<any>(null);

  useEffect(() => { if (!isAuthenticated && !loading) router.push('/'); }, [isAuthenticated, loading]);

  const loadData = useCallback(async () => {
    setDataLoading(true);
    try {
      // Quando há um quadro não-pipeline ativo, o kanban vem dele; senão, o legado.
      const kanbanPromise = (quadroAtivo && quadroAtivo.tipo !== 'PIPELINE')
        ? apiClient.getQuadroKanban(quadroAtivo.id)
        : apiClient.getLeadsKanban(filtroVendedor || undefined);
      const [kanbanRes, etiqRes, metricasRes, boardRes] = await Promise.all([
        kanbanPromise,
        apiClient.getEtiquetas(),
        apiClient.client.get('/funil/metricas').catch(() => null),
        apiClient.client.get('/funil/board').catch(() => null),
      ]);
      const kd = kanbanRes.data.data;
      setColunas(kd.colunas || []);
      setKanban(kd.leads || {});
      setEtiquetas(etiqRes.data.data || []);
      if (metricasRes) setMetricas(metricasRes.data.data || null);
      if (boardRes) setEtapasFunil((boardRes.data.data.etapas || []).map((e: any) => ({
        id: e.id, codigo: e.codigo, nome: e.nome, cor: e.cor, ordem: e.ordem,
        tipo: e.tipo, conta_pipeline: e.conta_pipeline,
        visivel_vendedor: e.visivel_vendedor, ativa: e.ativa, fixo: e.fixo,
      })));
    } catch (e) { console.error(e); }
    // (vendedores p/ atribuição carregados à parte abaixo)
    finally { setDataLoading(false); }
  }, [quadroAtivo, filtroVendedor]);

  // Carrega a lista de quadros disponíveis (Pipeline, Follow-up, customizados).
  useEffect(() => {
    if (!isAuthenticated) return;
    apiClient.getQuadros().then(r => setQuadros(r.data?.data || [])).catch(() => {});
  }, [isAuthenticated]);

  // Carrega vendedores p/ o dropdown de atribuição (supervisão)
  useEffect(() => {
    if (isGestor) apiClient.getVendedores().then(r => setVendedores(r.data?.data || [])).catch(() => {});
  }, [isGestor]);

  // Atribui o lead aberto a um vendedor (cria alerta no sininho dele)
  // Cria um novo quadro (gestor). Colunas separadas por vírgula.
  const criarQuadro = async () => {
    if (!newQuadro.nome.trim()) { console.warn('Informe o nome do quadro'); return; }
    const colunas = newQuadro.colunas.split(',').map(s => s.trim()).filter(Boolean).map(nome => ({ nome }));
    try {
      const r = await apiClient.criarQuadro({ nome: newQuadro.nome.trim(), cor: newQuadro.cor, colunas, visibilidade: newQuadro.visibilidade });
      setShowNewQuadro(false);
      setNewQuadro({ nome: '', cor: 'var(--t-primary)', colunas: 'A fazer, Em andamento, Concluído', visibilidade: 'PRIVADO' });
      const lista = await apiClient.getQuadros();
      setQuadros(lista.data?.data || []);
      const criado = (lista.data?.data || []).find((q: any) => q.id === r.data?.data?.id);
      if (criado) setQuadroAtivo(criado);
    } catch (e: any) {
      console.error('Erro ao criar quadro.', e);
    }
  };

  // Abre o modal de compartilhamento do quadro ativo, carregando quem já tem acesso.
  const abrirCompartilhar = async () => {
    if (!quadroAtivo) return;
    try {
      const r = await apiClient.getCompartilhamentosQuadro(quadroAtivo.id);
      setCompartilhamentos(r.data?.data || []);
    } catch (e) {
      setCompartilhamentos([]);
    }
    setShowCompartilhar(true);
  };

  const alternarVisibilidadeQuadro = async (visibilidade: 'PRIVADO' | 'PUBLICO') => {
    if (!quadroAtivo) return;
    try {
      const r = await apiClient.editarQuadro(quadroAtivo.id, { visibilidade });
      setQuadroAtivo(r.data?.data || { ...quadroAtivo, visibilidade });
      const lista = await apiClient.getQuadros();
      setQuadros(lista.data?.data || []);
    } catch (e) {
      console.error('Erro ao alterar visibilidade do quadro.', e);
    }
  };

  const adicionarCompartilhado = async () => {
    if (!quadroAtivo || !novoCompartilhadoId) return;
    try {
      await apiClient.compartilharQuadro(quadroAtivo.id, novoCompartilhadoId);
      setNovoCompartilhadoId('');
      const r = await apiClient.getCompartilhamentosQuadro(quadroAtivo.id);
      setCompartilhamentos(r.data?.data || []);
    } catch (e) {
      console.error('Erro ao compartilhar quadro.', e);
    }
  };

  const removerCompartilhado = async (usuarioId: string) => {
    if (!quadroAtivo) return;
    try {
      await apiClient.removerCompartilhamentoQuadro(quadroAtivo.id, usuarioId);
      setCompartilhamentos(prev => prev.filter((c: any) => c.usuario_id !== usuarioId));
    } catch (e) {
      console.error('Erro ao remover compartilhamento.', e);
    }
  };




  const abrirControle = async () => {
    try {
      const res = await apiClient.client.get('/funil/controle-total');
      setControleData(res.data.data.por_vendedor || []);
      setShowControle(true);
    } catch (e: any) { console.error('Erro ao carregar controle total', e); }
  };

  // Recarrega ao trocar de quadro (Pipeline/Follow-up) ou de filtro — senão a aba
  // do Follow-up mostrava os leads antigos do Pipeline (parecia duplicado).
  useEffect(() => { if (isAuthenticated) loadData(); }, [isAuthenticated, quadroAtivo, filtroVendedor]);

  const openLead = async (lead: Lead) => {
    setSelectedLead(lead);
    setDetailTab('dados');
    setEditForm({ ...lead });
    setSavedLeadOk(false);
    setObservacoes([]);
    setObsLoading(true);
    // Carrega o lead completo do servidor (o objeto do kanban é resumido e pode
    // não ter todos os campos editáveis — causaria perda de dados ao reabrir).
    try {
      const [leadRes, obsRes] = await Promise.all([
        apiClient.getLeadById(lead.id),
        apiClient.getLeadObservacoes(lead.id),
      ]);
      const leadCompleto = leadRes.data?.data || leadRes.data || lead;
      setSelectedLead(leadCompleto);
      setEditForm({ ...leadCompleto });
      setObservacoes(obsRes.data.data || []);
    } catch {
      // Fallback: usa os dados do kanban
    } finally { setObsLoading(false); }
  };



  const moveColumn = async (lead: Lead, etapa: string) => {
    // Em quadros não-pipeline (ex.: Follow-up), a posição é por quadro (não mexe no pipeline).
    if (quadroAtivo && quadroAtivo.tipo !== 'PIPELINE') {
      try {
        await apiClient.moverLeadNoQuadro(quadroAtivo.id, lead.id, etapa);
        await loadData();
      } catch { /* ignore */ }
      return;
    }
    if (etapa === 'PERDIDO') {
      setMovingToPerda(lead);
      setShowPerda(true);
      return;
    }
    // Lead movido para ACEITO/FECHADO/GANHO → abre modal de fechamento
    if (etapa === 'ACEITO' || etapa === 'FECHADO') {
      setMovingToFechamento(lead);
      setShowFechamento(true);
      return;
    }
    try {
      await apiClient.updateLead(lead.id, { etapa_comercial: etapa });
      await loadData();
      if (selectedLead?.id === lead.id) {
        setSelectedLead(p => p ? { ...p, etapa_comercial: etapa } : p);
        const res = await apiClient.getLeadObservacoes(lead.id);
        setObservacoes(res.data.data || []);
      }
    } catch (e) { console.error(e); }
  };

  const confirmPerda = async () => {
    if (!movingToPerda || !perdaMotivo) return;
    if (perdaMotivo === 'OUTRO' && !perdaTextoOutro.trim()) return;
    const motivoFinal = perdaMotivo === 'OUTRO'
      ? `OUTRO: ${perdaTextoOutro.trim()}`
      : MOTIVOS_PERDA.find(m => m.value === perdaMotivo)?.value || perdaMotivo;
    try {
      await apiClient.updateLead(movingToPerda.id, { etapa_comercial: 'PERDIDO', motivo_perda: motivoFinal, status_atendimento: 'PERDIDO' });
      await loadData();
    } catch (e) { console.error(e); }
    setShowPerda(false); setMovingToPerda(null); setPerdaMotivo(''); setPerdaTextoOutro('');
  };





  const initPropostaForm = useCallback((lead: Lead) => {
    setPropostaForm({
      razao_social:         (lead as any).razao_social || lead.nome || '',
      nome_fantasia:        lead.nome_fantasia || '',
      cnpj:                 lead.cnpj || '',
      segmento:             lead.segmento || '',
      cidade:               lead.cidade || '',
      estado:               lead.estado || '',
      maquinas:             lead.qtd_caixas?.toString() || '',
      tipo_loja:            TIPO_OP_MAP[(lead as any).tipo_oportunidade || ''] || '',
      sistema_atual:        lead.sistema_atual || '',
      data_virada:          '',
      responsavel_nome:     lead.responsavel_nome || '',
      responsavel_telefone: lead.responsavel_telefone || '',
      responsavel_email:    lead.responsavel_email || '',
      responsavel_cpf:      '',
      responsavel_cargo:    lead.responsavel_cargo || '',
      responsavel_horario:  lead.responsavel_horario || '',
      vendedor_nome:        lead.vendedor_nome || '',
      vendedor_telefone:    '',
      supervisor_nome:      lead.supervisor_nome || '',
      campanha:             (lead as any).campanha_nome || lead.utm_campaign || '',
      validade:             '',
      origem:               lead.origem || '',
      plano_selecionado:    (lead as any).plano_indicado || (lead as any).plano_interesse || '',
      plano_recomendado:    (lead as any).plano_recomendado || '',
      mensalidade_pro:      '',
      mensalidade_plus:     (lead as any).mensalidade_estimada?.toString() || '',
      modulos_inclusos:     Array.isArray((lead as any).modulos_inclusos) ? (lead as any).modulos_inclusos : [],
      servicos_adicionais:  Array.isArray((lead as any).servicos_adicionais) ? (lead as any).servicos_adicionais : [],
      valor_implantacao:    (lead as any).valor_setup?.toString() || '',
      valor_conversao:      (lead as any).valor_conversao?.toString() || '',
      desconto:             '',
      entrada:              (lead as any).entrada?.toString() || '',
      parcelas:             (lead as any).parcelamento?.toString() || '',
      data_vencimento:      '',
      observacao_cobranca:  '',
      condicao_especial:    (lead as any).condicao_especial || '',
      titulo_proposta:      '',
      frase_hero:           (lead as any).frase_hero || '',
      texto_valor:          (lead as any).texto_valor || '',
      observacoes:          (lead as any).observacoes_comerciais || lead.observacoes || '',
      status:               'RASCUNHO',
    });
    setPropostaSection(0);
    setPModeloSeg('');
    setPModeloIdx('');
    setPropostaGerada(null);
  }, []);

  useEffect(() => {
    if (detailTab === 'proposta' && selectedLead) initPropostaForm(selectedLead);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailTab, selectedLead?.id]);

  // Carrega a trilha/auditoria ao abrir a aba (só supervisão)
  useEffect(() => {
    if (detailTab === 'trilha' && selectedLead && isGestor) {
      setTrilha(null); setTrilhaLoading(true);
      apiClient.getLeadAuditoria(selectedLead.id)
        .then(r => setTrilha(r.data.data))
        .catch(() => setTrilha(null))
        .finally(() => setTrilhaLoading(false));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailTab, selectedLead?.id]);

  // Fecha o menu "Mais ações" ao clicar fora dele.
  useEffect(() => {
    if (!showMoreActions) return;
    const onClick = (e: MouseEvent) => {
      if (moreActionsRef.current && !moreActionsRef.current.contains(e.target as Node)) setShowMoreActions(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [showMoreActions]);

  // Atalhos de teclado do quadro: ← → navega uma coluna, 1–9 pula direto pra
  // ela (como abas de navegador). Ignora quando o foco está em um campo de
  // texto/formulário (inclui qualquer modal aberto) para não interceptar digitação.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      const editing = tag === 'input' || tag === 'textarea' || tag === 'select' || (document.activeElement as HTMLElement)?.isContentEditable;
      if (editing || selectedLead) return;
      if (e.key === 'ArrowRight') { irParaColuna(colunaAtiva + 1, colunas.length); }
      else if (e.key === 'ArrowLeft') { irParaColuna(colunaAtiva - 1, colunas.length); }
      else if (/^[1-9]$/.test(e.key)) { irParaColuna(Number(e.key) - 1, colunas.length); }
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colunaAtiva, colunas.length, selectedLead]);


  const handleExcluirLead = async () => {
    if (!excluindoLead || !motivoExclusao.trim()) return;
    setExcluindoSaving(true);
    try {
      await apiClient.deleteLead(excluindoLead.id, motivoExclusao.trim());
      setExcluindoLead(null);
      setMotivoExclusao('');
      await loadData();
    } catch (e: any) {
      console.error('Erro ao excluir lead.', e?.response?.data?.message || e);
    } finally {
      setExcluindoSaving(false);
    }
  };


  const createNewCol = async () => {
    if (!newColForm.nome) return;
    try {
      await apiClient.createKanbanColuna(newColForm);
      await loadData();
      setShowNewCol(false); setNewColForm({ nome: '', cor: '#6b7280' });
    } catch (e) { console.error(e); }
  };

  const createNewEtiq = async () => {
    if (!newEtiqForm.nome) return;
    try {
      await apiClient.createEtiqueta(newEtiqForm);
      const res = await apiClient.getEtiquetas();
      setEtiquetas(res.data.data || []);
      setShowNewEtiq(false); setNewEtiqForm({ nome: '', cor: '#4B8EC8', descricao: '' });
    } catch (e) { console.error(e); }
  };


  // Opções de origem/segmento derivadas dos leads carregados — evita lista
  // hardcoded que desatualiza quando surge um valor novo.
  const origensDisponiveis = Array.from(new Set(Object.values(kanban).flat().map(l => l.origem).filter(Boolean))) as string[];
  const segmentosDisponiveis = Array.from(new Set(Object.values(kanban).flat().map(l => l.segmento).filter(Boolean))) as string[];

  const RISCO_DIAS = 15;
  const leadEmRisco = (l: Lead) => {
    const referencia = l.ultima_obs_at || l.created_at;
    if (!referencia) return false;
    const dias = (Date.now() - new Date(referencia).getTime()) / 86_400_000;
    return dias >= RISCO_DIAS;
  };

  // Filtered kanban — busca de texto + filtros estruturados, todos aplicados
  // sobre o kanban já carregado (sem round-trip novo ao backend).
  const filtered = Object.fromEntries(Object.entries(kanban).map(([col, leads]) => [
    col, leads.filter(l => {
      if (search && ![l.nome, l.razao_social, l.responsavel_nome, l.segmento].some(v => v?.toLowerCase().includes(search.toLowerCase()))) return false;
      if (filtroOrigem && l.origem !== filtroOrigem) return false;
      if (filtroSegmento && l.segmento !== filtroSegmento) return false;
      if (filtroTemperatura && l.temperatura !== filtroTemperatura) return false;
      if (filtroPeriodo && l.created_at) {
        const dias = (Date.now() - new Date(l.created_at).getTime()) / 86_400_000;
        if (dias > Number(filtroPeriodo)) return false;
      }
      if (filtroRisco && !leadEmRisco(l)) return false;
      return true;
    }),
  ]));


  if (loading || !isAuthenticated) {
    return <div className="flex items-center justify-center min-h-screen" style={{ background: 'var(--t-sidebar-grad-from)' }}><Loader2 size={28} className="animate-spin" style={{ color: 'var(--t-link)' }} /></div>;
  }

  const totalLeads = Object.values(kanban).reduce((s, a) => s + a.length, 0);

  return (
    <DashboardLayout>
      <div className="ios-leads w-full space-y-4" style={{ background: 'var(--t-content-bg)', minHeight: 'calc(100vh - 56px)' }}>

        {/* ═══ 1. HEADER ═══════════════════════════════════════════════════ */}
        <div className="ios-leads-topo flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="ios-large-title text-xl font-bold tracking-tight" style={{ color: 'var(--t-text-primary)' }}>Central de Leads</h1>
            <p className="text-xs mt-0.5" style={{ color: 'var(--t-text-muted)' }}>
              {isVendedor ? 'Seus leads, metas e bônus' : 'Performance da equipe comercial'}
              {' · '}<span style={{ color: 'var(--t-link)' }}>{totalLeads} leads</span> no funil
            </p>
          </div>
          <div className="ios-leads-filtros flex items-center gap-2 flex-wrap">
            <div className="ios-leads-busca relative">
              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--t-text-muted)' }} />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar lead ou empresa..." type="search" enterKeyHint="search" className="ios-search-leads pl-8 pr-3 h-8 text-xs rounded-lg outline-none" style={{ border: '1px solid var(--t-card-border)', width: 210, color: 'var(--t-text-primary)', background: 'var(--t-card-bg)' }} />
              {search.trim() && Object.values(filtered).every(l => l.length === 0) && (
                <span className="absolute left-0 top-full mt-1 text-[11px] whitespace-nowrap" style={{ color: 'var(--t-error, #dc2626)' }}>
                  Nenhum lead encontrado para "{search}"
                </span>
              )}
            </div>
            {/* Filtro vendedor */}
            {isGestor && (
              <select value={filtroVendedor} onChange={e => setFiltroVendedor(e.target.value)}
                className="h-8 px-3 text-xs rounded-lg outline-none"
                style={{ border: '1px solid var(--t-card-border)', color: 'var(--t-text-primary)', background: filtroVendedor ? 'var(--t-primary-light)' : 'var(--t-card-bg)', maxWidth: 160 }}>
                <option value="">Todos (Total)</option>
                {vendedores.map(v => <option key={v.id} value={v.id}>{v.nome}</option>)}
              </select>
            )}
            {/* Filtros estruturados: origem, segmento, temperatura, período, risco */}
            <select value={filtroOrigem} onChange={e => setFiltroOrigem(e.target.value)}
              className="h-8 px-2.5 text-xs rounded-lg outline-none"
              style={{ border: '1px solid var(--t-card-border)', color: 'var(--t-text-primary)', background: filtroOrigem ? 'var(--t-primary-light)' : 'var(--t-card-bg)', maxWidth: 130 }}>
              <option value="">Origem (todas)</option>
              {origensDisponiveis.map(o => <option key={o} value={o}>{o}</option>)}
            </select>
            <select value={filtroSegmento} onChange={e => setFiltroSegmento(e.target.value)}
              className="h-8 px-2.5 text-xs rounded-lg outline-none"
              style={{ border: '1px solid var(--t-card-border)', color: 'var(--t-text-primary)', background: filtroSegmento ? 'var(--t-primary-light)' : 'var(--t-card-bg)', maxWidth: 130 }}>
              <option value="">Segmento (todos)</option>
              {segmentosDisponiveis.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            <select value={filtroTemperatura} onChange={e => setFiltroTemperatura(e.target.value)}
              className="h-8 px-2.5 text-xs rounded-lg outline-none"
              style={{ border: '1px solid var(--t-card-border)', color: 'var(--t-text-primary)', background: filtroTemperatura ? 'var(--t-primary-light)' : 'var(--t-card-bg)', maxWidth: 120 }}>
              <option value="">Temperatura</option>
              <option value="QUENTE">Quente</option>
              <option value="MORNO">Morno</option>
              <option value="FRIO">Frio</option>
            </select>
            <select value={filtroPeriodo} onChange={e => setFiltroPeriodo(e.target.value)}
              className="h-8 px-2.5 text-xs rounded-lg outline-none"
              style={{ border: '1px solid var(--t-card-border)', color: 'var(--t-text-primary)', background: filtroPeriodo ? 'var(--t-primary-light)' : 'var(--t-card-bg)', maxWidth: 130 }}>
              <option value="">Período (todos)</option>
              <option value="7">Últimos 7 dias</option>
              <option value="30">Últimos 30 dias</option>
              <option value="90">Últimos 90 dias</option>
            </select>
            <button onClick={() => setFiltroRisco(v => !v)}
              title={`Leads parados há ${RISCO_DIAS}+ dias sem interação`}
              className="h-8 px-2.5 text-xs rounded-lg outline-none font-medium"
              style={{ border: '1px solid var(--t-card-border)', color: filtroRisco ? '#dc2626' : 'var(--t-text-secondary)', background: filtroRisco ? 'rgba(220,38,38,0.08)' : 'var(--t-card-bg)' }}>
              Em risco
            </button>
            <button onClick={loadData} title="Atualizar" className="h-8 w-8 flex items-center justify-center rounded-lg transition-colors flex-shrink-0" style={{ border: '1px solid var(--t-card-border)', background: 'var(--t-card-bg)' }}
              onMouseEnter={e => (e.currentTarget.style.background = 'var(--t-primary-light)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'var(--t-card-bg)')}>
              <RefreshCw size={12} className={dataLoading ? 'animate-spin' : ''} style={{ color: 'var(--t-link)' }} />
            </button>

            {/* Ações secundárias — agrupadas num único menu para não competir com "Novo Lead" */}
            <div className="relative" ref={moreActionsRef}>
              <button onClick={() => setShowMoreActions(v => !v)} title="Mais ações"
                className="h-8 w-8 flex items-center justify-center rounded-lg transition-colors"
                style={{ border: '1px solid var(--t-card-border)', background: showMoreActions ? 'var(--t-primary-light)' : 'var(--t-card-bg)' }}>
                <MoreHorizontal size={14} style={{ color: 'var(--t-text-secondary)' }} />
              </button>
              {showMoreActions && (
                <div className="absolute right-0 top-full mt-1.5 rounded-xl overflow-hidden z-50" style={{ minWidth: 220, background: 'var(--t-card-bg)', border: '1px solid var(--t-card-border)', boxShadow: '0 14px 36px rgba(13,34,56,0.16)' }}>
                  <div className="px-1 py-1" onClick={() => setShowMoreActions(false)}>
                    <ExportButton nome="leads" titulo="Central de Leads" small
                      linhas={Object.values(kanban).flat()}
                      colunas={[
                        { header: 'Lead', value: (l: Lead) => l.razao_social || l.nome_fantasia || l.nome },
                        { header: 'CNPJ', value: (l: Lead) => (l as any).cnpj || '' },
                        { header: 'Segmento', value: (l: Lead) => l.segmento || '' },
                        { header: 'Etapa', value: (l: Lead) => l.etapa_comercial },
                        { header: 'Temperatura', value: (l: Lead) => l.temperatura },
                        { header: 'Vendedor', value: (l: Lead) => l.vendedor_nome || '' },
                        { header: 'Valor estimado (R$)', value: (l: Lead) => (l as any).valor_estimado ?? '' },
                        { header: 'Origem', value: (l: Lead) => l.origem || '' },
                      ]}
                    />
                  </div>
                  <button onClick={() => { setShowNewEtiq(true); setShowMoreActions(false); }} className="w-full flex items-center gap-2 px-4 py-2.5 text-xs text-left transition-colors" style={{ color: 'var(--t-text-primary)' }}
                    onMouseEnter={e => (e.currentTarget.style.background = 'var(--t-primary-light)')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                    <Tag size={13} style={{ color: 'var(--t-text-secondary)' }} /> Gerenciar etiquetas
                  </button>
                  {!quadroAtivo && (
                    <button onClick={() => { setShowNewCol(true); setShowMoreActions(false); }} className="w-full flex items-center gap-2 px-4 py-2.5 text-xs text-left transition-colors" style={{ color: 'var(--t-text-primary)' }}
                      onMouseEnter={e => (e.currentTarget.style.background = 'var(--t-primary-light)')}
                      onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                      <Plus size={13} style={{ color: 'var(--t-text-secondary)' }} /> Nova coluna
                    </button>
                  )}
                  {isGestor && !quadroAtivo && (
                    <>
                      <button onClick={() => { setShowConfigFunil(true); setShowMoreActions(false); }} className="w-full flex items-center gap-2 px-4 py-2.5 text-xs text-left transition-colors" style={{ color: 'var(--t-text-primary)' }}
                        onMouseEnter={e => (e.currentTarget.style.background = 'var(--t-primary-light)')}
                        onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                        <Wrench size={13} style={{ color: 'var(--t-text-secondary)' }} /> Configurar funil
                      </button>
                      <button onClick={() => { abrirControle(); setShowMoreActions(false); }} className="w-full flex items-center gap-2 px-4 py-2.5 text-xs text-left transition-colors" style={{ color: 'var(--t-text-primary)' }}
                        onMouseEnter={e => (e.currentTarget.style.background = 'var(--t-primary-light)')}
                        onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                        <BarChart3 size={13} style={{ color: 'var(--t-text-secondary)' }} /> Controle total
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            <button onClick={() => { setNewLeadForm({ temperatura: 'FRIO', origem: '', modulos_inclusos: [], servicos_adicionais: [], vendedor_nome: (user as any)?.nome || '' }); setNewLeadError(null); setNewLeadSection(0); setShowNewLead(true); }}
              className="ios-btn-novo ps-btn-primary h-8 flex items-center gap-1.5 px-4 rounded-lg text-xs font-semibold text-white">
              <Plus size={13} /> Novo Lead
            </button>
          </div>
        </div>

        {/* ═══ SELETOR DE QUADROS (Pipeline · Follow-up · customizados) ═════ */}
        {quadros.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
            {quadros.map((q: any) => {
              const ativo = (q.tipo === 'PIPELINE' && !quadroAtivo) || quadroAtivo?.id === q.id;
              return (
                <button key={q.id}
                  onClick={() => setQuadroAtivo(q.tipo === 'PIPELINE' ? null : q)}
                  className="px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all"
                  style={{
                    background: ativo ? q.cor : 'var(--t-card-bg)',
                    color: ativo ? '#fff' : 'var(--t-text-secondary)',
                    border: `1.5px solid ${ativo ? q.cor : 'var(--t-card-border)'}`,
                  }}>
                  {q.nome}
                </button>
              );
            })}
            {isGestor && (
              <button onClick={() => setShowNewQuadro(true)}
                className="flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold"
                style={{ border: '1.5px dashed #D8E8F5', color: 'var(--t-link)' }}>
                <Plus size={12} /> Novo quadro
              </button>
            )}
          </div>
        )}
        {quadroAtivo?.tipo === 'CUSTOM' && (
          <div className="flex items-center gap-2 px-1">
            {quadroAtivo?.descricao && (
              <p className="text-xs" style={{ color: 'var(--t-text-secondary)' }}>{quadroAtivo.descricao}</p>
            )}
            <button onClick={abrirCompartilhar}
              className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold"
              style={{ border: '1px solid var(--t-card-border)', color: 'var(--t-text-secondary)' }}>
              {quadroAtivo.visibilidade === 'PUBLICO' ? '🌐 Público — todos veem' : '🔒 Privado — só quem você liberar'}
            </button>
          </div>
        )}
        {quadroAtivo?.tipo !== 'CUSTOM' && quadroAtivo?.descricao && (
          <p className="text-xs px-1" style={{ color: 'var(--t-text-secondary)' }}>{quadroAtivo.descricao}</p>
        )}

        {/* ═══ 2. FAIXA DE MÉTRICAS ═══════════════════════════════════════ */}
        {/* Uma única barra dividida por linhas finas, não cards separados —
            menos "caixa dentro de caixa"; Pipeline em destaque por ser a
            métrica que mais orienta a decisão do dia a dia. */}
        {metricas && (() => {
          const celulas: { label: string; value: string; color?: string; destaque?: boolean }[] = [
            { label: 'Pipeline', value: fmtBRL2(metricas.pipeline_total), destaque: true },
            { label: 'Vendido no mês', value: fmtBRL2(metricas.vendido_mes), color: '#16a34a', destaque: true },
            { label: 'Conversão', value: `${metricas.taxa_conversao.toFixed(1)}%` },
            { label: 'Leads ativos', value: metricas.leads_ativos.toString() },
          ];
          if (isVendedor && metricas.meta_valor > 0) celulas.push({ label: 'Meta do mês', value: fmtBRL2(metricas.meta_valor) });
          if (isVendedor && metricas.meta_valor > 0) celulas.push({ label: '% Meta', value: `${metricas.meta_pct.toFixed(1)}%`, color: metricas.meta_pct >= 100 ? '#16a34a' : metricas.meta_pct >= 60 ? '#eab308' : '#ef4444' });
          if (isVendedor && metricas.meta_trim_valor > 0) celulas.push({ label: 'Bônus trim.', value: `${metricas.bonus_pct.toFixed(0)}%`, color: '#7c3aed' });
          celulas.push({ label: 'Perdidos mês', value: metricas.perdidos_mes.toString(), color: metricas.perdidos_mes > 0 ? '#dc2626' : '#16a34a' });

          return (
            <div
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-px ps-card rounded-xl overflow-hidden"
              style={{ border: '1px solid var(--t-card-border)', background: 'var(--t-card-border)' }}
            >
              {celulas.map(c => (
                <div key={c.label} style={{ background: 'var(--t-card-bg)' }}>
                  <KpiCell {...c} />
                </div>
              ))}
            </div>
          );
        })()}

        {/* ═══ 3. BLOCO MOTIVACIONAL (vendedor com meta) ══════════════════ */}
        {isVendedor && metricas && metricas.meta_valor > 0 && regua && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Meta mensal */}
            <div className="rounded-2xl ps-cardp-5" style={{ border: '1px solid var(--t-card-border)' }}>
              <div className="flex items-center justify-between mb-3">
                <div>
                  <p className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: 'var(--t-text-secondary)' }}>Minha meta do mês</p>
                  <p className="text-2xl font-extrabold mt-0.5" style={{ color: 'var(--t-text-primary)' }}>{fmtBRL2(metricas.meta_valor)}</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px]" style={{ color: 'var(--t-text-secondary)' }}>Falta</p>
                  <p className="text-lg font-bold" style={{ color: regua.cor }}>{fmtBRL2(metricas.meta_falta)}</p>
                </div>
              </div>
              <div className="h-3 rounded-full overflow-hidden mb-2" style={{ background: 'var(--t-content-bg)' }}>
                <div className="h-full transition-all" style={{ width: `${Math.min(100, metricas.meta_pct)}%`, background: regua.cor }} />
              </div>
              <p className="text-xs mb-3" style={{ color: 'var(--t-text-secondary)' }}>
                Vendido: <strong style={{ color: 'var(--t-text-primary)' }}>{fmtBRL2(metricas.vendido_mes)}</strong> · {metricas.meta_pct.toFixed(1)}% da meta
              </p>
              <div className="rounded-xl p-3 border-l-4" style={{ background: 'var(--t-content-bg)', borderLeftColor: regua.cor }}>
                <p className="text-sm font-bold" style={{ color: regua.cor }}>{regua.titulo}</p>
                <p className="text-xs mt-0.5" style={{ color: '#4A6E8A' }}>{regua.texto}</p>
              </div>
            </div>
            {/* Bônus trimestral */}
            {metricas.meta_trim_valor > 0 && (
              <div className="rounded-2xl ps-cardp-5" style={{ border: '1px solid var(--t-card-border)' }}>
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: 'var(--t-text-secondary)' }}>Meu bônus trimestral</p>
                    <p className="text-2xl font-extrabold mt-0.5" style={{ color: 'var(--t-text-primary)' }}>{fmtBRL2(metricas.bonus_valor)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px]" style={{ color: 'var(--t-text-secondary)' }}>Progresso</p>
                    <p className="text-lg font-bold" style={{ color: '#7c3aed' }}>{metricas.bonus_pct.toFixed(1)}%</p>
                  </div>
                </div>
                <div className="h-3 rounded-full overflow-hidden mb-2" style={{ background: 'var(--t-content-bg)' }}>
                  <div className="h-full transition-all" style={{ width: `${Math.min(100, metricas.bonus_pct)}%`, background: '#7c3aed' }} />
                </div>
                <p className="text-xs mb-3" style={{ color: 'var(--t-text-secondary)' }}>
                  Meta tri.: <strong style={{ color: 'var(--t-text-primary)' }}>{fmtBRL2(metricas.meta_trim_valor)}</strong> · Vendido: <strong style={{ color: 'var(--t-text-primary)' }}>{fmtBRL2(metricas.vendido_trim)}</strong> · Falta: <strong style={{ color: 'var(--t-text-primary)' }}>{fmtBRL2(metricas.bonus_falta)}</strong>
                </p>
                <div className="rounded-xl p-3 border-l-4" style={{ background: 'var(--t-content-bg)', borderLeftColor: '#7c3aed' }}>
                  <p className="text-xs" style={{ color: '#4A6E8A' }}>
                    {metricas.bonus_pct >= 100 ? '🎉 Bônus liberado! Mantenha o ritmo para superar.' : 'Você está no caminho certo para liberar seu bônus. Mantenha o ritmo!'}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ═══ 4. KANBAN PRINCIPAL ════════════════════════════════════════ */}
        <div className="ios-kanban rounded-2xl ps-card overflow-hidden"
          style={{ border: '1px solid var(--t-card-border)', boxShadow: '0 1px 3px rgba(13,34,56,.05)' }}>
          {/* Toolbar de navegação: setas + posição atual + dots clicáveis */}
          <div className="ios-kanban-nav flex items-center justify-between gap-3 px-4 py-2.5 flex-wrap" style={{ borderBottom: '1px solid var(--t-card-border)', background: 'var(--t-content-bg)' }}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex items-center gap-1 flex-shrink-0">
                <button onClick={() => irParaColuna(colunaAtiva - 1, colunas.length)} disabled={colunaAtiva === 0}
                  title="Coluna anterior (←)"
                  className="w-[26px] h-[26px] flex items-center justify-center rounded-md transition-colors disabled:opacity-35"
                  style={{ border: '1px solid var(--t-card-border)', background: 'var(--t-card-bg)', color: 'var(--t-link)' }}>
                  <ChevronLeft size={13} />
                </button>
                <button onClick={() => irParaColuna(colunaAtiva + 1, colunas.length)} disabled={colunaAtiva >= colunas.length - 1}
                  title="Próxima coluna (→)"
                  className="w-[26px] h-[26px] flex items-center justify-center rounded-md transition-colors disabled:opacity-35"
                  style={{ border: '1px solid var(--t-card-border)', background: 'var(--t-card-bg)', color: 'var(--t-link)' }}>
                  <ChevronRight size={13} />
                </button>
              </div>
              <span className="text-xs font-bold truncate" style={{ color: 'var(--t-text-primary)' }}>
                {colunas[colunaAtiva]?.nome || 'Quadro de Leads'}
                <span className="font-semibold ml-1.5" style={{ color: 'var(--t-text-muted)' }}>{colunaAtiva + 1} de {colunas.length}</span>
              </span>
            </div>
            <div className="flex items-center gap-1 flex-shrink-0">
              {colunas.map((col, i) => (
                <button key={col.chave} onClick={() => irParaColuna(i, colunas.length)} title={col.nome}
                  className="rounded-full transition-all"
                  style={{ width: i === colunaAtiva ? 16 : 6, height: 6, background: i === colunaAtiva ? 'var(--t-primary-dark)' : 'var(--t-card-border)' }} />
              ))}
            </div>
            <p className="text-[10px] hidden lg:block flex-shrink-0" style={{ color: 'var(--t-text-secondary)' }}>
              <kbd className="px-1 py-0.5 rounded" style={{ background: 'var(--t-card-bg)', border: '1px solid var(--t-card-border)' }}>←→</kbd>
              {' '}navega ·{' '}
              <kbd className="px-1 py-0.5 rounded" style={{ background: 'var(--t-card-bg)', border: '1px solid var(--t-card-border)' }}>1–9</kbd>
              {' '}pula etapa
            </p>
          </div>
          <div ref={boardScrollRef} onScroll={onBoardScroll}
            className="overflow-x-auto overflow-y-hidden"
            style={{ height: 'min(72vh, 720px)', scrollSnapType: 'x mandatory' }}
            onDragEnd={() => { setDraggingLead(null); setDragOverCol(null); }}>
          <div className="ios-kanban-trilho flex h-full gap-3 p-4" style={{ minWidth: `${colunas.length * 230}px` }}>
            {colunas.map(col => {
              const colLeads = filtered[col.chave] || [];
              const isOver   = dragOverCol === col.chave;
              const isDraggingToSame = draggingLead?.etapa_comercial === col.chave;
              return (
                <div key={col.chave}
                  className="ios-coluna flex flex-col rounded-xl flex-shrink-0 transition-colors"
                  style={{
                    width: 224,
                    scrollSnapAlign: 'start',
                    background: isOver && !isDraggingToSame ? `${col.cor}08` : 'var(--t-card-bg)',
                    border: `1px solid ${isOver && !isDraggingToSame ? col.cor : `${col.cor}22`}`,
                    outline: isOver && !isDraggingToSame ? `3px solid ${col.cor}18` : 'none',
                    outlineOffset: -1,
                  }}
                  onDragOver={e => { e.preventDefault(); setDragOverCol(col.chave); }}
                  onDragEnter={e => { e.preventDefault(); setDragOverCol(col.chave); }}
                  onDragLeave={e => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOverCol(null);
                  }}
                  onDrop={e => {
                    e.preventDefault();
                    setDragOverCol(null);
                    if (draggingLead && draggingLead.etapa_comercial !== col.chave) {
                      moveColumn(draggingLead, col.chave);
                    }
                    setDraggingLead(null);
                  }}
                >
                  <div className="px-3 py-2.5 flex items-center justify-between flex-shrink-0" style={{ borderBottom: `1px solid var(--t-card-border)` }}
                    title='Arraste os cards para mover entre etapas · mover para "Perdido" exige justificativa'>
                    <div className="flex items-center gap-1.5">
                      <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: col.cor }} />
                      <span className="text-[11px] font-bold truncate" style={{ color: 'var(--t-text-primary)' }}>{col.nome}</span>
                    </div>
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full flex-shrink-0 ml-1" style={{ background: 'var(--t-content-bg)', color: 'var(--t-text-muted)' }}>{colLeads.length}</span>
                  </div>
                  <div className="flex-1 overflow-y-auto p-2 space-y-2">
                    {colLeads.slice(0, limiteEtapa[col.chave] || CARTOES_POR_ETAPA).map(lead => (
                      <div key={lead.id} style={{ opacity: draggingLead?.id === lead.id ? 0.4 : 1, transition: 'opacity 0.15s' }}>
                        <LeadCard
                          lead={lead}
                          onClick={() => openLead(lead)}
                          onDragStart={e => {
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', lead.id);
                            // Adia a atualização de estado (opacity do card) para depois do
                            // navegador capturar a imagem fantasma do drag — setState síncrono
                            // aqui dentro do dragstart altera o próprio elemento sendo arrastado
                            // e o Chrome/Edge cancela o drag silenciosamente (sem erro, o card
                            // só "volta" pro lugar, e nenhum onDrop das colunas chega a disparar).
                            setTimeout(() => setDraggingLead(lead), 0);
                          }}
                          onExcluir={() => { setExcluindoLead(lead); setMotivoExclusao(''); }}
                          podeExcluir={podeVerTudo((user as any)?.role) || lead.responsavel_id === (user as any)?.id || (lead as any).created_by === (user as any)?.id}
                        />
                      </div>
                    ))}
                    {colLeads.length > (limiteEtapa[col.chave] || CARTOES_POR_ETAPA) && (
                      <button type="button"
                        onClick={() => setLimiteEtapa(s => ({ ...s, [col.chave]: (s[col.chave] || CARTOES_POR_ETAPA) + CARTOES_POR_ETAPA * 2 }))}
                        className="w-full py-2.5 rounded-lg text-[12px] font-semibold"
                        style={{ minHeight: 40, background: 'var(--t-primary-light)', color: 'var(--t-link)', border: '1px dashed var(--t-card-border)' }}>
                        Mostrar mais ({colLeads.length - (limiteEtapa[col.chave] || CARTOES_POR_ETAPA)} restantes)
                      </button>
                    )}
                    {colLeads.length === 0 && (
                      <p className="text-center text-[10px] py-5" style={{ color: isOver ? col.cor : `${col.cor}66` }}>
                        {isOver && draggingLead ? '⬇ Soltar aqui' : 'Vazio'}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          </div>
        </div>

      </div>

      {/* ── Painel do lead (carregado sob demanda: _partes/PainelLead.tsx) ── */}
      {selectedLead && (
        <PainelLead user={user} router={router} vendedores={vendedores} colunas={colunas} etiquetas={etiquetas} selectedLead={selectedLead} setSelectedLead={setSelectedLead} detailTab={detailTab} setDetailTab={setDetailTab} trilha={trilha} trilhaLoading={trilhaLoading} editForm={editForm} setEditForm={setEditForm} savedLeadOk={savedLeadOk} setSavedLeadOk={setSavedLeadOk} observacoes={observacoes} setObservacoes={setObservacoes} obsLoading={obsLoading} setShowNewEtiq={setShowNewEtiq} setPopupPadaria={setPopupPadaria} isGestor={isGestor} propostaForm={propostaForm} setPropostaForm={setPropostaForm} propostaSection={propostaSection} setPropostaSection={setPropostaSection} pModeloSeg={pModeloSeg} setPModeloSeg={setPModeloSeg} pModeloIdx={pModeloIdx} setPModeloIdx={setPModeloIdx} propostaGerada={propostaGerada} setPropostaGerada={setPropostaGerada} loadData={loadData} moveColumn={moveColumn} initPropostaForm={initPropostaForm} />
      )}

      {/* ── Novo lead (carregado sob demanda: _partes/NovoLeadModal.tsx) ── */}
      {showNewLead && <NovoLeadModal setSelectedLead={setSelectedLead} showNewLead={showNewLead} setShowNewLead={setShowNewLead} newLeadForm={newLeadForm} setNewLeadForm={setNewLeadForm} newLeadSection={newLeadSection} setNewLeadSection={setNewLeadSection} newLeadError={newLeadError} setNewLeadError={setNewLeadError} setPopupPadaria={setPopupPadaria} loadData={loadData} />}

      {/* ── New Column Modal ─────────────────────────────────────────────── */}
      {showNewCol && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(13,34,56,.6)' }}>
          <div className="ps-card rounded-2xl shadow-2xl p-6" style={{ width: 380 }}>
            <div className="flex justify-between mb-4">
              <h3 className="font-extrabold text-sm" style={{ color: 'var(--t-text-primary)' }}>Nova Coluna do Kanban</h3>
              <button onClick={() => setShowNewCol(false)}><X size={16} style={{ color: 'var(--t-text-secondary)' }} /></button>
            </div>
            <div className="space-y-3">
              <Inp label="Nome da coluna *" value={newColForm.nome} onChange={(e: any) => setNewColForm(p => ({ ...p, nome: e.target.value }))} />
              <div>
                <label className="block text-[13px] font-medium mb-1.5" style={{ color: 'var(--t-text-secondary)' }}>Cor</label>
                <div className="flex items-center gap-3">
                  <input type="color" value={newColForm.cor} onChange={e => setNewColForm(p => ({ ...p, cor: e.target.value }))} className="w-10 h-10 rounded cursor-pointer" style={{ border: '1px solid var(--t-card-border)' }} />
                  {['#6b7280','#2563eb','#7c3aed','#d97706','#dc2626','#16a34a','#0891b2','#db2777'].map(c => (
                    <button key={c} onClick={() => setNewColForm(p => ({ ...p, cor: c }))} className="w-6 h-6 rounded-full" style={{ background: c, outline: newColForm.cor === c ? `2px solid ${c}` : 'none', outlineOffset: 2 }} />
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button onClick={() => setShowNewCol(false)} className="px-4 py-2 rounded-xl text-xs font-semibold" style={{ border: '1px solid var(--t-card-border)', color: 'var(--t-text-secondary)' }}>Cancelar</button>
                <button onClick={createNewCol} disabled={!newColForm.nome}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-40" style={{ background: '#4B8EC8' }}>
                  Criar Coluna
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Novo Quadro Modal ────────────────────────────────────────────── */}
      {showNewQuadro && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(13,34,56,.6)' }}>
          <div className="ps-card rounded-2xl shadow-2xl p-6" style={{ width: 440 }}>
            <div className="flex justify-between mb-4">
              <h3 className="font-extrabold text-sm" style={{ color: 'var(--t-text-primary)' }}>Novo Quadro</h3>
              <button onClick={() => setShowNewQuadro(false)}><X size={16} style={{ color: 'var(--t-text-secondary)' }} /></button>
            </div>
            <div className="space-y-3">
              <Inp label="Nome do quadro *" value={newQuadro.nome} onChange={(e: any) => setNewQuadro(p => ({ ...p, nome: e.target.value }))} />
              <div>
                <label className="block text-[13px] font-medium mb-1.5" style={{ color: 'var(--t-text-secondary)' }}>Colunas (separadas por vírgula)</label>
                <input value={newQuadro.colunas} onChange={e => setNewQuadro(p => ({ ...p, colunas: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} />
                <p className="text-[10px] mt-1" style={{ color: '#9ca3af' }}>Ex: A fazer, Em andamento, Concluído</p>
              </div>
              <div>
                <label className="block text-[13px] font-medium mb-1.5" style={{ color: 'var(--t-text-secondary)' }}>Cor</label>
                <div className="flex items-center gap-3">
                  <input type="color" value={newQuadro.cor} onChange={e => setNewQuadro(p => ({ ...p, cor: e.target.value }))} className="w-10 h-10 rounded cursor-pointer" style={{ border: '1px solid var(--t-card-border)' }} />
                  {['var(--t-primary)','#d97706','#7c3aed','#16a34a','#dc2626','#0891b2'].map(c => (
                    <button key={c} onClick={() => setNewQuadro(p => ({ ...p, cor: c }))} className="w-6 h-6 rounded-full" style={{ background: c, outline: newQuadro.cor === c ? `2px solid ${c}` : 'none', outlineOffset: 2 }} />
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-[13px] font-medium mb-1.5" style={{ color: 'var(--t-text-secondary)' }}>Quem pode ver este quadro</label>
                <div className="flex gap-2">
                  <button onClick={() => setNewQuadro(p => ({ ...p, visibilidade: 'PRIVADO' }))}
                    className="flex-1 px-3 py-2 rounded-lg text-xs font-semibold"
                    style={{ border: `1.5px solid ${newQuadro.visibilidade === 'PRIVADO' ? 'var(--t-primary)' : 'var(--t-card-border)'}`, color: newQuadro.visibilidade === 'PRIVADO' ? 'var(--t-primary)' : 'var(--t-text-secondary)' }}>
                    🔒 Só eu (e quem eu liberar)
                  </button>
                  <button onClick={() => setNewQuadro(p => ({ ...p, visibilidade: 'PUBLICO' }))}
                    className="flex-1 px-3 py-2 rounded-lg text-xs font-semibold"
                    style={{ border: `1.5px solid ${newQuadro.visibilidade === 'PUBLICO' ? 'var(--t-primary)' : 'var(--t-card-border)'}`, color: newQuadro.visibilidade === 'PUBLICO' ? 'var(--t-primary)' : 'var(--t-text-secondary)' }}>
                    🌐 Todo mundo
                  </button>
                </div>
                <p className="text-[10px] mt-1" style={{ color: '#9ca3af' }}>Você sempre pode mudar isso depois, no botão de visibilidade do quadro.</p>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button onClick={() => setShowNewQuadro(false)} className="px-4 py-2 rounded-xl text-xs font-semibold" style={{ border: '1px solid var(--t-card-border)', color: 'var(--t-text-secondary)' }}>Cancelar</button>
                <button onClick={criarQuadro} disabled={!newQuadro.nome.trim()}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-40" style={{ background: '#4B8EC8' }}>
                  Criar Quadro
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Compartilhar Quadro Modal ────────────────────────────────────── */}
      {showCompartilhar && quadroAtivo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(13,34,56,.6)' }}>
          <div className="ps-card rounded-2xl shadow-2xl p-6" style={{ width: 460 }}>
            <div className="flex justify-between mb-4">
              <h3 className="font-extrabold text-sm" style={{ color: 'var(--t-text-primary)' }}>Quem pode ver "{quadroAtivo.nome}"</h3>
              <button onClick={() => setShowCompartilhar(false)}><X size={16} style={{ color: 'var(--t-text-secondary)' }} /></button>
            </div>
            <div className="space-y-4">
              <div className="flex gap-2">
                <button onClick={() => alternarVisibilidadeQuadro('PRIVADO')}
                  className="flex-1 px-3 py-2 rounded-lg text-xs font-semibold"
                  style={{ border: `1.5px solid ${quadroAtivo.visibilidade === 'PRIVADO' ? 'var(--t-primary)' : 'var(--t-card-border)'}`, color: quadroAtivo.visibilidade === 'PRIVADO' ? 'var(--t-primary)' : 'var(--t-text-secondary)' }}>
                  🔒 Privado
                </button>
                <button onClick={() => alternarVisibilidadeQuadro('PUBLICO')}
                  className="flex-1 px-3 py-2 rounded-lg text-xs font-semibold"
                  style={{ border: `1.5px solid ${quadroAtivo.visibilidade === 'PUBLICO' ? 'var(--t-primary)' : 'var(--t-card-border)'}`, color: quadroAtivo.visibilidade === 'PUBLICO' ? 'var(--t-primary)' : 'var(--t-text-secondary)' }}>
                  🌐 Público (todos veem)
                </button>
              </div>

              {quadroAtivo.visibilidade === 'PRIVADO' && (
                <>
                  <div>
                    <label className="block text-[13px] font-medium mb-1.5" style={{ color: 'var(--t-text-secondary)' }}>Liberar para</label>
                    <div className="flex gap-2">
                      <select value={novoCompartilhadoId} onChange={e => setNovoCompartilhadoId(e.target.value)}
                        className="flex-1 px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }}>
                        <option value="">Selecione uma pessoa…</option>
                        {vendedores
                          .filter(v => !compartilhamentos.some((c: any) => c.usuario_id === v.id))
                          .map(v => <option key={v.id} value={v.id}>{v.nome}</option>)}
                      </select>
                      <button onClick={adicionarCompartilhado} disabled={!novoCompartilhadoId}
                        className="px-4 py-2 rounded-lg text-xs font-semibold text-white disabled:opacity-40" style={{ background: '#4B8EC8' }}>
                        Adicionar
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[13px] font-medium mb-1.5" style={{ color: 'var(--t-text-secondary)' }}>Já têm acesso</label>
                    {compartilhamentos.length === 0 ? (
                      <p className="text-xs" style={{ color: '#9ca3af' }}>Ninguém além de você ainda.</p>
                    ) : (
                      <div className="space-y-1.5 max-h-48 overflow-y-auto">
                        {compartilhamentos.map((c: any) => {
                          const v = vendedores.find(x => x.id === c.usuario_id);
                          return (
                            <div key={c.usuario_id} className="flex items-center justify-between px-3 py-1.5 rounded-lg" style={{ background: 'var(--t-card-bg)', border: '1px solid var(--t-card-border)' }}>
                              <span className="text-xs">{v?.nome || c.usuario_id}</span>
                              <button onClick={() => removerCompartilhado(c.usuario_id)} className="text-[11px] font-semibold" style={{ color: '#dc2626' }}>Remover</button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              )}

              <div className="flex justify-end pt-2">
                <button onClick={() => setShowCompartilhar(false)} className="px-4 py-2 rounded-xl text-xs font-semibold" style={{ border: '1px solid var(--t-card-border)', color: 'var(--t-text-secondary)' }}>Fechar</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── New Etiqueta Modal ───────────────────────────────────────────── */}
      {showNewEtiq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(13,34,56,.6)' }}>
          <div className="ps-card rounded-2xl shadow-2xl p-6" style={{ width: 380 }}>
            <div className="flex justify-between mb-4">
              <h3 className="font-extrabold text-sm" style={{ color: 'var(--t-text-primary)' }}>Nova Etiqueta</h3>
              <button onClick={() => setShowNewEtiq(false)}><X size={16} style={{ color: 'var(--t-text-secondary)' }} /></button>
            </div>
            <div className="space-y-3">
              <Inp label="Nome da etiqueta *" value={newEtiqForm.nome} onChange={(e: any) => setNewEtiqForm(p => ({ ...p, nome: e.target.value }))} />
              <div>
                <label className="block text-[13px] font-medium mb-1.5" style={{ color: 'var(--t-text-secondary)' }}>Cor</label>
                <div className="flex items-center gap-3">
                  <input type="color" value={newEtiqForm.cor} onChange={e => setNewEtiqForm(p => ({ ...p, cor: e.target.value }))} className="w-10 h-10 rounded cursor-pointer" style={{ border: '1px solid var(--t-card-border)' }} />
                  {['#0891b2','#d97706','#7c3aed','#2563eb','#dc2626','#16a34a','#1877f2','#f59e0b'].map(c => (
                    <button key={c} onClick={() => setNewEtiqForm(p => ({ ...p, cor: c }))} className="w-6 h-6 rounded-full" style={{ background: c, outline: newEtiqForm.cor === c ? `2px solid ${c}` : 'none', outlineOffset: 2 }} />
                  ))}
                </div>
              </div>
              <Txt label="Descrição (opcional)" value={newEtiqForm.descricao} onChange={(e: any) => setNewEtiqForm(p => ({ ...p, descricao: e.target.value }))} rows={2} />
              <div className="flex justify-end gap-2 pt-2">
                <button onClick={() => setShowNewEtiq(false)} className="px-4 py-2 rounded-xl text-xs font-semibold" style={{ border: '1px solid var(--t-card-border)', color: 'var(--t-text-secondary)' }}>Cancelar</button>
                <button onClick={createNewEtiq} disabled={!newEtiqForm.nome}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-40" style={{ background: '#4B8EC8' }}>
                  Criar Etiqueta
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Funil do gestor (carregado sob demanda: _partes/JanelasFunil.tsx) ── */}
      {(showConfigFunil || showControle) && <JanelasFunil etapasFunil={etapasFunil} setEtapasFunil={setEtapasFunil} showConfigFunil={showConfigFunil} setShowConfigFunil={setShowConfigFunil} showControle={showControle} setShowControle={setShowControle} controleData={controleData} loadData={loadData} />}

      {/* ── Motivo de Perda Modal ────────────────────────────────────────── */}
      {showPerda && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(13,34,56,.7)' }}>
          <div className="ps-card rounded-2xl shadow-2xl p-6" style={{ width: 400 }}>
            <div className="flex justify-between mb-4">
              <h3 className="font-extrabold text-sm" style={{ color: '#dc2626' }}>⚠️ Motivo da Perda</h3>
              <button onClick={() => { setShowPerda(false); setMovingToPerda(null); setPerdaMotivo(''); setPerdaTextoOutro(''); }}><X size={16} style={{ color: 'var(--t-text-secondary)' }} /></button>
            </div>
            <p className="text-xs mb-4" style={{ color: 'var(--t-text-secondary)' }}>Informe o motivo da perda para melhorar a estratégia comercial.</p>
            <div className="mb-4">
              <select value={perdaMotivo} onChange={e => setPerdaMotivo(e.target.value)}
                className="ps-input w-full">
                <option value="">Selecione...</option>
                {MOTIVOS_PERDA.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
              {perdaMotivo === 'OUTRO' && (
                <textarea value={perdaTextoOutro} onChange={e => setPerdaTextoOutro(e.target.value)} rows={3}
                  placeholder="Descreva o motivo..."
                  className="w-full px-3 py-2 mt-2 rounded-lg border text-sm outline-none resize-none"
                  style={{ borderColor: 'var(--t-card-border)', color: 'var(--t-text-primary)' }} />
              )}
            </div>
            <div className="flex gap-2 justify-end">
              <button onClick={() => { setShowPerda(false); setMovingToPerda(null); setPerdaMotivo(''); setPerdaTextoOutro(''); }} className="px-4 py-2 rounded-xl text-xs font-semibold" style={{ border: '1px solid var(--t-card-border)', color: 'var(--t-text-secondary)' }}>Cancelar</button>
              <button onClick={confirmPerda} disabled={!perdaMotivo || (perdaMotivo === 'OUTRO' && !perdaTextoOutro.trim())}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-40" style={{ background: '#dc2626' }}>
                Confirmar Perda
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal de Fechamento — lead movido para ACEITO ──────────────── */}
      {showFechamento && movingToFechamento && (
        <FecharLeadModal
          leadId={movingToFechamento.id}
          leadNome={movingToFechamento.nome || movingToFechamento.razao_social || 'Lead'}
          onClose={() => { setShowFechamento(false); setMovingToFechamento(null); }}
          onSuccess={async () => {
            await loadData();
            if (selectedLead?.id === movingToFechamento.id) {
              setSelectedLead(p => p ? { ...p, etapa_comercial: 'ACEITO', status: 'GANHO' } : p);
            }
            setShowFechamento(false);
            setMovingToFechamento(null);
          }}
        />
      )}

      {/* ── Modal de confirmação de exclusão de lead ────────────────────── */}
      {excluindoLead && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setExcluindoLead(null)}>
          <div className="ps-card rounded-2xl shadow-xl w-full max-w-md" onClick={e => e.stopPropagation()}>
            <div className="px-5 py-3 border-b flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2"><Trash2 size={16} style={{ color: '#dc2626' }} /> Excluir lead</h3>
              <button onClick={() => setExcluindoLead(null)} className="text-gray-400 hover:text-gray-700">✕</button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm" style={{ color: 'var(--t-text-secondary)' }}>
                Você está prestes a excluir <strong>{excluindoLead.razao_social || excluindoLead.nome_fantasia || excluindoLead.nome}</strong> do pipeline comercial. O lead sai de todos os quadros e relatórios, mas fica registrado na auditoria.
              </p>
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--t-text-secondary)' }}>Por que está excluindo este lead? *</label>
                <textarea
                  value={motivoExclusao}
                  onChange={e => setMotivoExclusao(e.target.value)}
                  rows={3}
                  autoFocus
                  placeholder="Descreva o motivo da exclusão…"
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                  style={{ borderColor: 'var(--t-card-border)', background: 'var(--t-card-bg)', color: 'var(--t-text-primary)' }}
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 p-5 border-t">
              <button onClick={() => setExcluindoLead(null)} className="px-4 py-2 border rounded-lg text-sm" style={{ borderColor: 'var(--t-card-border)', color: 'var(--t-text-secondary)' }}>
                Cancelar
              </button>
              <button
                onClick={handleExcluirLead}
                disabled={excluindoSaving || !motivoExclusao.trim()}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50"
              >
                {excluindoSaving ? 'Excluindo…' : 'Confirmar exclusão'}
              </button>
            </div>
          </div>
        </div>
      )}

      {popupPadaria && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(13,34,56,.6)' }}>
          <div className="ps-card rounded-2xl shadow-2xl p-6" style={{ width: 420 }}>
            <h2 className="text-sm font-extrabold mb-2" style={{ color: 'var(--t-text-primary)' }}>Incluir na campanha de padarias?</h2>
            <p className="text-xs mb-4" style={{ color: 'var(--t-text-secondary)' }}>
              <b>{popupPadaria.nome}</b> foi classificado como Padaria. Deseja incluir este lead na sequência de e-mail marketing (12 e-mails, D+0 a D+45)?
            </p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setPopupPadaria(null)} className="px-4 py-2 rounded-xl text-xs font-semibold" style={{ border: '1px solid var(--t-card-border)', color: 'var(--t-link)' }}>
                Agora não
              </button>
              <button
                onClick={async () => {
                  await apiClient.entrarNaSequenciaEmail(SEQUENCIA_PADARIAS_ID, popupPadaria.leadId).catch((e: any) => {
                    console.error('Erro ao incluir lead na sequência de e-mail.', e);
                    showToast.error('Não foi possível incluir o lead na campanha', 'Tente novamente em instantes.');
                  });
                  setPopupPadaria(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white"
                style={{ background: '#16a34a' }}
              >
                Sim, incluir
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}

// ─── Componentes auxiliares (KPI Card) ────────────────────────────────────────
// Sem ícone/gradiente decorativo: em uma fileira de várias métricas, uma
// caixinha colorida por card não distingue nada — só repete o mesmo template.
// Célula de métrica dentro de uma faixa única (não um card isolado) — evita
// "caixa dentro de caixa" quando várias métricas ficam lado a lado.
function KpiCell({ label, value, color, destaque }: {
  label: string; value: string; color?: string; destaque?: boolean;
}) {
  return (
    <div className="px-4 py-2.5 flex flex-col justify-center gap-0.5 min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-wider truncate" style={{ color: 'var(--t-text-muted)' }}>{label}</p>
      <p
        className={`font-bold leading-tight truncate ${destaque ? 'text-[19px]' : 'text-[15px]'}`}
        style={{ color: color || (destaque ? 'var(--t-primary-dark)' : 'var(--t-text-primary)') }}
      >
        {value}
      </p>
    </div>
  );
}
