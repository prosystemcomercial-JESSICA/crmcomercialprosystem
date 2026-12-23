'use client';

// Painel do lead (abre ao clicar num card do funil): dados, atendimento, proposta, arquivos e trilha.
// Separado da tela de Leads em 23/12/2026 (cartão #155 do Satelis Central): só é baixado quando um lead é aberto.

import React, { useCallback, useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import { apiClient } from '@/lib/api-client';
import { Plus, X, Building2, FileText, MessageSquare, Loader2, Clock, ChevronDown, Paperclip, Save, CheckCircle2, Trash2, Pin } from 'lucide-react';
import { KanbanColuna, Etiqueta, Lead, Observacao, TEMP_CONFIG, ORIGENS_MANUAL, SEGMENTOS, ESTADOS_BR, OBS_TIPOS, OBS_ICON, OBS_STATUS_MAP, fmtDateTime, fmtBRL, ETAPA_TRILHA_LABEL, buildTrilhaItens, MODULOS_PROP, SERVICOS_PROP, TIPOS_LOJA_PROP, ORIGENS_PROP, SEGMENTOS_PROP, MENSAGENS_PROP, TIPO_OP_MAP, Inp, Sel, Txt, FormField, corCompletude } from './comum';

export type AbaDetalhe = 'dados' | 'atendimento' | 'proposta' | 'arquivos' | 'trilha';

export interface PainelLeadProps {
  user: ReturnType<typeof useAuth>['user'];
  router: ReturnType<typeof useRouter>;
  vendedores: { id: string; nome: string }[];
  colunas: KanbanColuna[];
  etiquetas: Etiqueta[];
  selectedLead: Lead;
  setSelectedLead: React.Dispatch<React.SetStateAction<Lead | null>>;
  detailTab: AbaDetalhe;
  setDetailTab: React.Dispatch<React.SetStateAction<AbaDetalhe>>;
  trilha: any;
  trilhaLoading: boolean;
  editForm: any;
  setEditForm: React.Dispatch<React.SetStateAction<any>>;
  savedLeadOk: boolean;
  setSavedLeadOk: React.Dispatch<React.SetStateAction<boolean>>;
  observacoes: Observacao[];
  setObservacoes: React.Dispatch<React.SetStateAction<Observacao[]>>;
  obsLoading: boolean;
  setShowNewEtiq: React.Dispatch<React.SetStateAction<boolean>>;
  setPopupPadaria: React.Dispatch<React.SetStateAction<{ leadId: string; nome: string } | null>>;
  isGestor: boolean | undefined;
  propostaForm: any;
  setPropostaForm: React.Dispatch<React.SetStateAction<any>>;
  propostaSection: number;
  setPropostaSection: React.Dispatch<React.SetStateAction<number>>;
  pModeloSeg: string;
  setPModeloSeg: React.Dispatch<React.SetStateAction<string>>;
  pModeloIdx: string;
  setPModeloIdx: React.Dispatch<React.SetStateAction<string>>;
  propostaGerada: any;
  setPropostaGerada: React.Dispatch<React.SetStateAction<any>>;
  loadData: () => Promise<void>;
  moveColumn: (lead: Lead, etapa: string) => Promise<void>;
  initPropostaForm: (lead: Lead) => void;
}

export default function PainelLead(p: PainelLeadProps) {
  const { user, router, vendedores, colunas, etiquetas, selectedLead, setSelectedLead, detailTab, setDetailTab, trilha, trilhaLoading, editForm, setEditForm, savedLeadOk, setSavedLeadOk, observacoes, setObservacoes, obsLoading, setShowNewEtiq, setPopupPadaria, isGestor, propostaForm, setPropostaForm, propostaSection, setPropostaSection, pModeloSeg, setPModeloSeg, pModeloIdx, setPModeloIdx, propostaGerada, setPropostaGerada, loadData, moveColumn, initPropostaForm } = p;
  const [atribuindo, setAtribuindo] = useState(false);
  const [savingLead, setSavingLead] = useState(false);
  const [obsForm, setObsForm] = useState({ tipo: '', descricao: '', proxima_acao: '', data_proximo_retorno: '' });
  const [addingObs, setAddingObs] = useState(false);
  const [agendaForm, setAgendaForm] = useState({ titulo: '', tipo: 'LIGACAO', data: '', hora: '' });
  const [showAgendaForm, setShowAgendaForm] = useState(false);
  const [savingProposta, setSavingProposta] = useState(false);
  // Exclusão lógica: o lead sai de todos os resultados e fica só na auditoria.
  const excluirLead = async (lead: Lead) => {
    const motivo = prompt(`Excluir o lead "${lead.nome}"?\nEle sairá de TODAS as listas, quadro, dashboard e metas — ficando apenas na auditoria.\n\nMotivo da exclusão (opcional):`) ?? undefined;
    // prompt cancelado retorna null → não exclui
    if (motivo === undefined) return;
    try {
      await apiClient.deleteLead(lead.id, motivo || undefined);
      setSelectedLead(null);
      await loadData();
    } catch (e: any) {
      console.error('Erro ao excluir o lead.', e);
    }
  };
  const atribuirVendedor = async (leadId: string, vendedorId: string) => {
    if (!vendedorId) return;
    setAtribuindo(true);
    try {
      await apiClient.atribuirLeads([leadId], vendedorId);
      const v = vendedores.find(x => x.id === vendedorId);
      setSelectedLead(prev => prev && prev.id === leadId
        ? { ...prev, responsavel_id: vendedorId, vendedor_nome: v?.nome } as Lead : prev);
      await loadData();
    } catch (e: any) { console.error('Erro ao atribuir vendedor.', e); }
    finally { setAtribuindo(false); }
  };
  const setF = (k: string, v: any) => setEditForm((p: any) => ({ ...p, [k]: v }));
  const saveLead = async () => {
    if (!selectedLead) return;
    setSavingLead(true);
    try {
      // NÃO reenviar o objeto inteiro: campos de sistema/relacionamento e datas
      // serializadas derrubavam a validação no backend (400 → dados não salvavam).
      const NAO_ENVIAR = new Set([
        'id', 'created_at', 'updated_at', 'createdAt', 'updatedAt', 'created_by',
        'atribuido_em', 'ultima_obs_at', 'deleted_at', 'deleted_by', 'deletado_motivo',
        '_count', 'observacoes', 'etiquetas', 'etiquetas_lead', 'atividades', 'quadros',
        'criado_por', 'responsavel', 'vendedor', 'supervisor',
      ]);
      const payload: any = {};
      for (const [k, v] of Object.entries(editForm as any)) {
        if (NAO_ENVIAR.has(k)) continue;
        if (v === null || v === undefined) continue;
        payload[k] = v;
      }
      if (payload.valor_estimado !== undefined && payload.valor_estimado !== '') payload.valor_estimado = parseFloat(payload.valor_estimado);
      else delete payload.valor_estimado;
      if (!payload.responsavel_email) delete payload.responsavel_email;
      const segmentoAnterior = selectedLead.segmento;
      await apiClient.updateLead(selectedLead.id, payload);
      await loadData();
      setSelectedLead(p => p ? { ...p, ...payload } : p);
      setSavedLeadOk(true);
      setTimeout(() => setSavedLeadOk(false), 2000);
      // Lead mudou para o segmento Padaria: oferece incluir na sequência de e-mail
      // marketing. Só dispara na TRANSIÇÃO, senão reabriria a cada salvamento de
      // um lead que já era Padaria antes.
      if (editForm.segmento === 'Padaria' && segmentoAnterior !== 'Padaria') {
        setPopupPadaria({ leadId: selectedLead.id, nome: editForm.razao_social || editForm.nome });
      }
    } catch (e: any) {
      const msg = e?.response?.data?.detalhes?.join('\n') || e?.response?.data?.message || e?.message || 'Erro desconhecido';
      console.error('Não foi possível salvar a ficha:', msg);
      console.error('[saveLead]', e?.response?.data || e);
    } finally { setSavingLead(false); }
  };
  const addObs = async () => {
    if (!selectedLead || !obsForm.tipo || !obsForm.descricao) return;
    setAddingObs(true);
    try {
      const statusApos = OBS_STATUS_MAP[obsForm.tipo];
      await apiClient.addLeadObservacao(selectedLead.id, {
        ...obsForm,
        status_apos: statusApos,
        created_by_name: (user as any)?.nome || 'Usuário',
        data_proximo_retorno: obsForm.data_proximo_retorno || undefined,
      });

      // Se preencheu próxima ação → Agenda, cria a atividade
      if (showAgendaForm && agendaForm.titulo && agendaForm.data && agendaForm.hora) {
        const dataPrevista = new Date(`${agendaForm.data}T${agendaForm.hora}:00`).toISOString();
        await apiClient.createAtividade({
          titulo: agendaForm.titulo,
          tipo: agendaForm.tipo,
          lead_id: selectedLead.id,
          data_prevista: dataPrevista,
          descricao: obsForm.proxima_acao || undefined,
          responsavel_id: (user as any)?.id || undefined,
          vinculo_tipo: 'LEAD',
        });
      }

      const res = await apiClient.getLeadObservacoes(selectedLead.id);
      setObservacoes(res.data.data || []);
      setObsForm({ tipo: '', descricao: '', proxima_acao: '', data_proximo_retorno: '' });
      setAgendaForm({ titulo: '', tipo: 'LIGACAO', data: '', hora: '' });
      setShowAgendaForm(false);
      await loadData();
    } catch (e: any) {
      console.error(e);
      console.error('Não foi possível registrar o contato. Tente novamente.', e);
    } finally { setAddingObs(false); }
  };
  const toggleEtiqueta = async (etiquetaId: string) => {
    if (!selectedLead) return;
    const aplicadas = selectedLead.etiquetas_lead?.map(e => e.etiqueta.id) || [];
    try {
      if (aplicadas.includes(etiquetaId)) {
        await apiClient.removeEtiquetaFromLead(selectedLead.id, etiquetaId);
      } else {
        await apiClient.addEtiquetaToLead(selectedLead.id, etiquetaId);
      }
      await loadData();
      // Refresh selected lead's etiquetas optimistically
      const etq = etiquetas.find(e => e.id === etiquetaId);
      if (!etq) return;
      if (aplicadas.includes(etiquetaId)) {
        setSelectedLead(p => p ? { ...p, etiquetas_lead: (p.etiquetas_lead || []).filter(e => e.etiqueta.id !== etiquetaId) } : p);
      } else {
        setSelectedLead(p => p ? { ...p, etiquetas_lead: [...(p.etiquetas_lead || []), { etiqueta: etq }] } : p);
      }
    } catch (e) { console.error(e); }
  };
  // Mapeia os dados do lead para o formato do formulário de proposta (mesma estrutura
  // usada pela tela aprimorada /propostas-comerciais).
  const mapLeadParaProposta = useCallback((lead: Lead) => ({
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
  }), []);
  // Gera proposta a partir do lead: leva os dados para a tela ÚNICA de proposta
  // (a aprimorada), pré-preenchida. Evita duplicação de telas de proposta.
  const gerarPropostaDoLead = useCallback((lead: Lead) => {
    try {
      sessionStorage.setItem('prefill_proposta', JSON.stringify(mapLeadParaProposta(lead)));
    } catch { /* ignore */ }
    router.push('/propostas-comerciais');
  }, [mapLeadParaProposta, router]);
  const setPF = (k: string, v: any) => setPropostaForm((p: any) => ({ ...p, [k]: v }));
  const togglePF = (k: 'modulos_inclusos' | 'servicos_adicionais', val: string) =>
    setPropostaForm((p: any) => {
      // Garante array: o banco podia devolver {} (objeto) nesses campos Json.
      const atual: string[] = Array.isArray(p[k]) ? p[k] : [];
      return { ...p, [k]: atual.includes(val) ? atual.filter((x: string) => x !== val) : [...atual, val] };
    });
  const handleSaveProposta = async () => {
    if (!selectedLead) return;
    if (!propostaForm.razao_social?.trim()) { console.warn('Razão social é obrigatória'); return; }
    setSavingProposta(true);
    try {
      // Nunca retorna NaN (NaN passa no z.number() mas o Prisma rejeita Float NaN
      // → 500). Aceita "1.234,56".
      const pNum = (v: any): number | undefined => {
        if (v === undefined || v === null || `${v}`.trim() === '') return undefined;
        let s = `${v}`.trim().replace(/[^\d.,-]/g, '');
        if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
        const n = parseFloat(s);
        return Number.isFinite(n) ? n : undefined;
      };
      const toIso = (v?: string): string | undefined => {
        if (!v) return undefined;
        const d = new Date(v);
        return isNaN(d.getTime()) ? undefined : d.toISOString();
      };
      const impl = pNum(propostaForm.valor_implantacao) || 0;
      const conv = pNum(propostaForm.valor_conversao) || 0;
      const desc = pNum(propostaForm.desconto) || 0;
      const vFinal = impl + conv - desc;
      const ent  = pNum(propostaForm.entrada) || 0;
      const parc = pNum(propostaForm.parcelas) ? Math.round(pNum(propostaForm.parcelas)!) : 0;
      const parcVal = parc > 0 ? parseFloat(((vFinal - ent) / parc).toFixed(2)) : undefined;

      const payload: any = {
        ...propostaForm,
        lead_id:          selectedLead.id,
        maquinas:         pNum(propostaForm.maquinas),
        mensalidade_pro:  pNum(propostaForm.mensalidade_pro),
        mensalidade_plus: pNum(propostaForm.mensalidade_plus),
        valor_implantacao:pNum(propostaForm.valor_implantacao),
        valor_conversao:  pNum(propostaForm.valor_conversao),
        desconto:         pNum(propostaForm.desconto),
        valor_final:      vFinal || undefined,
        entrada:          pNum(propostaForm.entrada),
        parcelas:         parc || undefined,
        valor_parcela:    parcVal,
        validade:         toIso(propostaForm.validade),
      };
      Object.keys(payload).forEach(k => {
        const v = payload[k];
        if (v === '' || v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v))) delete payload[k];
      });

      const res = await apiClient.createPropostaComercial(payload);
      setPropostaGerada(res.data.data);

      // Move o lead automaticamente para "Proposta Enviada" no kanban
      await apiClient.updateLead(selectedLead.id, {
        etapa_comercial: 'PROPOSTA_ENVIADA',
        status_atendimento: 'PROPOSTA_ENVIADA',
      });
      setSelectedLead(p => p ? { ...p, etapa_comercial: 'PROPOSTA_ENVIADA', status_atendimento: 'PROPOSTA_ENVIADA' } : p);

      const obsRes = await apiClient.getLeadObservacoes(selectedLead.id);
      setObservacoes(obsRes.data.data || []);
      await loadData();
    } catch (e: any) {
      console.error('Erro ao salvar proposta', e);
    } finally {
      setSavingProposta(false);
    }
  };
  const colConfig = (chave: string) => colunas.find(c => c.chave === chave) || { nome: chave, cor: '#6b7280' };

  return (
    <div className="fixed inset-0 z-40 flex" style={{ background: 'rgba(13,34,56,.5)' }} onClick={() => setSelectedLead(null)}>
      <div className="ml-auto flex h-full" style={{ width: '94vw', maxWidth: 1320 }} onClick={e => e.stopPropagation()}>

        {/* LEFT: ficha */}
        <div className="flex flex-col flex-1 ps-card ps-card--padded-none overflow-hidden" style={{ borderLeft: '1px solid var(--t-card-border)' }}>

          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 flex-shrink-0" style={{ borderBottom: '1px solid var(--t-card-border)' }}>
            <div className="flex-1 min-w-0">
              <h2 className="text-lg font-bold truncate" style={{ color: 'var(--t-text-primary)' }}>
                {selectedLead.razao_social || selectedLead.nome_fantasia || selectedLead.nome}
              </h2>
              <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                {selectedLead.segmento && <span className="text-xs px-1.5 py-0.5 rounded font-semibold" style={{ background: 'var(--t-primary-light)', color: 'var(--t-link)' }}>{selectedLead.segmento}</span>}
                {(() => {
                  const col = colConfig(selectedLead.etapa_comercial);
                  return <span className="text-xs px-1.5 py-0.5 rounded font-semibold" style={{ background: `${col.cor}18`, color: col.cor }}>{col.nome}</span>;
                })()}
                {(() => {
                  const t = TEMP_CONFIG[selectedLead.temperatura as keyof typeof TEMP_CONFIG] || TEMP_CONFIG.FRIO;
                  return <span className="text-xs px-1.5 py-0.5 rounded font-semibold" style={{ background: t.bg, color: t.color }}>{t.label}</span>;
                })()}
                {typeof selectedLead.completude_pct === 'number' && (
                  <span className="text-white font-bold text-[13px]"
                    style={{ background: corCompletude(selectedLead.completude_pct), borderRadius: 999, padding: '3px 10px' }}
                    title="Completude do cadastro">
                    {selectedLead.completude_pct}% completo
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1.5 ml-3 flex-shrink-0">
              <button onClick={() => gerarPropostaDoLead(selectedLead)} className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-semibold text-white" style={{ background: '#16a34a' }}>
                <FileText size={11} /> Gerar Proposta
              </button>
              {(() => {
                const tel = selectedLead.responsavel_telefone;
                if (!tel) return null;
                return (
                  <a
                    href={`/whatsapp?numero=${tel.replace(/\D/g, '')}&nome=${encodeURIComponent(selectedLead.razao_social || selectedLead.nome || '')}${selectedLead.id ? `&lead=${selectedLead.id}` : ''}`}
                    title={`Abrir WhatsApp no CRM: ${tel}`}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-semibold text-white"
                    style={{ background: '#25D366' }}
                  >
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="white" style={{ flexShrink: 0 }}>
                      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
                      <path d="M12 0C5.373 0 0 5.373 0 12c0 2.127.559 4.122 1.532 5.847L.057 23.617a.75.75 0 0 0 .921.921l5.696-1.489A11.945 11.945 0 0 0 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.893 0-3.667-.523-5.181-1.432l-.371-.218-3.383.885.898-3.285-.237-.385A9.958 9.958 0 0 1 2 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z"/>
                    </svg>
                    WhatsApp
                  </a>
                );
              })()}
              {isGestor && vendedores.length > 0 && (
                <select
                  value={selectedLead.responsavel_id || ''}
                  disabled={atribuindo}
                  onChange={e => atribuirVendedor(selectedLead.id, e.target.value)}
                  title="Atribuir a um vendedor"
                  className="text-sm border rounded-lg px-2 py-1.5"
                  style={{ borderColor: 'var(--t-card-border)', background: 'var(--t-card-bg)', color: 'var(--t-text-primary)' }}
                >
                  <option value="">👤 Atribuir vendedor…</option>
                  {vendedores.map(v => <option key={v.id} value={v.id}>{v.nome}</option>)}
                </select>
              )}
              {isGestor && (
                <button onClick={() => excluirLead(selectedLead)} title="Excluir lead (mantido só na auditoria)"
                  className="p-1.5 rounded-lg hover:bg-red-50"><Trash2 size={15} style={{ color: '#dc2626' }} /></button>
              )}
              <button onClick={() => setSelectedLead(null)} className="p-1.5 rounded-lg hover:opacity-80"><X size={15} style={{ color: 'var(--t-text-secondary)' }} /></button>
            </div>
          </div>

          {/* Stage mover */}
          <div className="flex items-center gap-1.5 px-6 py-2.5 overflow-x-auto flex-shrink-0" style={{ borderBottom: '1px solid var(--t-card-border)', background: 'var(--t-content-bg)' }}>
            {colunas.map(col => (
              <button key={col.chave} onClick={() => moveColumn(selectedLead, col.chave)}
                className="flex-shrink-0 text-xs font-bold px-3 py-1.5 rounded-full transition-all"
                style={{ background: selectedLead.etapa_comercial === col.chave ? col.cor : `${col.cor}15`, color: selectedLead.etapa_comercial === col.chave ? 'white' : col.cor }}>
                {col.nome}
              </button>
            ))}
          </div>

          {/* Tabs */}
          <div className="flex px-6 gap-1 flex-shrink-0" style={{ borderBottom: '1px solid var(--t-card-border)' }}>
            {([
              { key: 'dados',       label: 'Dados',       icon: Building2 },
              { key: 'atendimento', label: 'Atendimento',  icon: MessageSquare },
              { key: 'arquivos',    label: 'Arquivos',     icon: Paperclip },
              // Trilha de auditoria — só para a supervisão
              ...(isGestor ? [{ key: 'trilha', label: 'Trilha / Auditoria', icon: Clock }] : []),
            ] as any[]).map(({ key, label, icon: Icon }) => (
              <button key={key} onClick={() => setDetailTab(key)}
                className="flex items-center gap-2 px-4 py-3.5 text-sm font-semibold border-b-2"
                style={{ borderColor: detailTab === key ? '#4B8EC8' : 'transparent', color: detailTab === key ? '#4B8EC8' : '#7AAACB' }}>
                <Icon size={12} /> {label}
              </button>
            ))}
          </div>

          {/* Tab content */}
          <div className="flex-1 overflow-y-auto px-7 pt-6 pb-8">

            {/* Dados */}
            {detailTab === 'dados' && (
              <div className="space-y-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--t-link)' }}>Empresa</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-4">
                    <Inp label="Razão Social" value={editForm.razao_social} onChange={(e: any) => setF('razao_social', e.target.value)} />
                    <Inp label="Nome Fantasia" value={editForm.nome_fantasia} onChange={(e: any) => setF('nome_fantasia', e.target.value)} />
                    <Inp label="CNPJ" value={editForm.cnpj} onChange={(e: any) => setF('cnpj', e.target.value)} />
                    <Sel label="Segmento" value={editForm.segmento} onChange={(e: any) => setF('segmento', e.target.value)} options={SEGMENTOS} />
                    <Inp label="Cidade" value={editForm.cidade} onChange={(e: any) => setF('cidade', e.target.value)} />
                    <Sel label="Estado" value={editForm.estado} onChange={(e: any) => setF('estado', e.target.value)} options={ESTADOS_BR} />
                    <Inp label="Qtd. Lojas" type="number" value={editForm.qtd_lojas} onChange={(e: any) => setF('qtd_lojas', e.target.value)} />
                    <Inp label="Qtd. Caixas/Terminais" type="number" value={editForm.qtd_caixas} onChange={(e: any) => setF('qtd_caixas', e.target.value)} />
                    <Inp label="Sistema atual" value={editForm.sistema_atual} onChange={(e: any) => setF('sistema_atual', e.target.value)} />
                  </div>
                </div>

                <div>
                  <p className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--t-link)' }}>Responsável</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-4">
                    <Inp label="Nome" value={editForm.responsavel_nome} onChange={(e: any) => setF('responsavel_nome', e.target.value)} />
                    <Inp label="Cargo" value={editForm.responsavel_cargo} onChange={(e: any) => setF('responsavel_cargo', e.target.value)} />
                    <Inp label="Telefone/WhatsApp" value={editForm.responsavel_telefone} onChange={(e: any) => setF('responsavel_telefone', e.target.value)} />
                    <Inp label="E-mail" type="email" value={editForm.responsavel_email} onChange={(e: any) => setF('responsavel_email', e.target.value)} />
                    <Inp label="Melhor horário" value={editForm.responsavel_horario} onChange={(e: any) => setF('responsavel_horario', e.target.value)} />
                  </div>
                </div>

                <div>
                  <p className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--t-link)' }}>Classificação</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-4">
                    <Sel label="Temperatura" value={editForm.temperatura} onChange={(e: any) => setF('temperatura', e.target.value)}
                      options={Object.entries(TEMP_CONFIG).map(([v, c]) => ({ value: v, label: c.label }))} />
                    <Sel label="Origem" value={editForm.origem} onChange={(e: any) => setF('origem', e.target.value)} options={ORIGENS_MANUAL} />
                    <Inp label="Vendedor responsável" value={editForm.vendedor_nome} onChange={(e: any) => setF('vendedor_nome', e.target.value)} />
                    <Inp label="Valor estimado (R$)" type="number" value={editForm.valor_estimado} onChange={(e: any) => setF('valor_estimado', e.target.value)} />
                  </div>
                </div>

                <div>
                  <p className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--t-link)' }}>Etiquetas</p>
                  <div className="flex flex-wrap gap-2">
                    {etiquetas.map(etq => {
                      const aplicada = (selectedLead.etiquetas_lead || []).some(e => e.etiqueta.id === etq.id);
                      return (
                        <button key={etq.id} onClick={() => toggleEtiqueta(etq.id)}
                          className="text-sm px-2.5 py-1 rounded-full font-semibold transition-all"
                          style={{ background: aplicada ? etq.cor : `${etq.cor}15`, color: aplicada ? 'white' : etq.cor, border: `1px solid ${etq.cor}40` }}>
                          {etq.nome}
                        </button>
                      );
                    })}
                    <button onClick={() => setShowNewEtiq(true)}
                      className="text-sm px-2.5 py-1 rounded-full font-semibold"
                      style={{ background: 'var(--t-content-bg)', color: 'var(--t-text-secondary)', border: '1px dashed #D8E8F5' }}>
                      + Nova etiqueta
                    </button>
                  </div>
                </div>

                <div className="sticky -bottom-8 -mx-7 -mb-8 px-7 py-4 flex items-center justify-end gap-3 z-10" style={{ background: 'var(--t-card-bg)', borderTop: '1px solid var(--t-card-border)', boxShadow: '0 -6px 16px rgba(0,0,0,.05)' }}>
                  {savedLeadOk && <span className="text-sm font-semibold" style={{ color: '#16a34a' }}>✓ Salvo com sucesso!</span>}
                  <button onClick={saveLead} disabled={savingLead}
                    className="flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold text-white disabled:opacity-50"
                    style={{ background: savedLeadOk ? 'linear-gradient(135deg,#16a34a,#15803d)' : 'linear-gradient(135deg, #4B8EC8, #2E6EAB)' }}>
                    {savingLead ? <Loader2 size={14} className="animate-spin" /> : null}
                    {savedLeadOk ? '✓ Salvo' : 'Salvar'}
                  </button>
                </div>
              </div>
            )}

            {/* Atendimento */}
            {detailTab === 'atendimento' && (
              <div className="space-y-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--t-link)' }}>Acompanhamento</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-4">
                    <Sel label="Status de atendimento" value={editForm.status_atendimento} onChange={(e: any) => setF('status_atendimento', e.target.value)}
                      options={['NOVO','SEM_CONTATO','CONTATO_TENTADO','EM_CONVERSA','QUALIFICADO','AGUARDANDO_RETORNO','PROPOSTA_NECESSARIA','PROPOSTA_ENVIADA','EM_NEGOCIACAO','ACEITO','FECHADO','PERDIDO'].map(v => ({ value: v, label: v.replace(/_/g, ' ') }))} />
                    <Inp label="Próximo contato" type="datetime-local" value={editForm.proximo_contato?.slice?.(0,16)} onChange={(e: any) => setF('proximo_contato', e.target.value)} />
                    <Inp label="Vendedor responsável" value={editForm.vendedor_nome} onChange={(e: any) => setF('vendedor_nome', e.target.value)} />
                    <Inp label="Supervisora" value={editForm.supervisor_nome} onChange={(e: any) => setF('supervisor_nome', e.target.value)} />
                  </div>
                  <div className="mt-3">
                    <Txt label="Observação comercial principal" value={editForm.observacoes} onChange={(e: any) => setF('observacoes', e.target.value)} rows={3} />
                  </div>
                </div>
                <div className="text-sm p-3 rounded-lg" style={{ background: 'var(--t-content-bg)', border: '1px solid var(--t-card-border)' }}>
                  <p style={{ color: 'var(--t-text-secondary)' }}>Última obs: <span style={{ color: 'var(--t-text-primary)' }}>{fmtDateTime(selectedLead.ultima_obs_at) || '—'}</span></p>
                  <p className="mt-0.5" style={{ color: 'var(--t-text-secondary)' }}>Próximo contato: <span style={{ color: selectedLead.proximo_contato && new Date(selectedLead.proximo_contato) <= new Date() ? '#dc2626' : '#0D2238' }}>{fmtDateTime(selectedLead.proximo_contato) || '—'}</span></p>
                </div>
                <div className="flex items-center justify-end gap-3">
                  {savedLeadOk && <span className="text-sm font-semibold" style={{ color: '#16a34a' }}>✓ Salvo com sucesso!</span>}
                  <button onClick={saveLead} disabled={savingLead}
                    className="flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold text-white disabled:opacity-50"
                    style={{ background: savedLeadOk ? 'linear-gradient(135deg,#16a34a,#15803d)' : 'linear-gradient(135deg, #4B8EC8, #2E6EAB)' }}>
                    {savingLead ? <Loader2 size={14} className="animate-spin" /> : null}
                    {savedLeadOk ? '✓ Salvo' : 'Salvar'}
                  </button>
                </div>
              </div>
            )}

            {/* Proposta */}
            {detailTab === 'proposta' && (() => {
              const pImpl  = propostaForm.valor_implantacao ? parseFloat(propostaForm.valor_implantacao) : 0;
              const pConv  = propostaForm.valor_conversao   ? parseFloat(propostaForm.valor_conversao)   : 0;
              const pDesc  = propostaForm.desconto          ? parseFloat(propostaForm.desconto)          : 0;
              const pFinal = pImpl + pConv - pDesc;
              const pEnt   = propostaForm.entrada ? parseFloat(propostaForm.entrada) : 0;
              const pParc  = parseInt(propostaForm.parcelas) || 0;
              const pPVal  = pParc > 0 ? (pFinal - pEnt) / pParc : 0;
              const SECTIONS = ['Empresa','Responsável','Comercial','Plano & Produtos','Valores','Conteúdo'];

              if (propostaGerada) {
                return (
                  <div className="space-y-4">
                    <div className="rounded-xl p-5 text-center" style={{ background: '#F0FDF4', border: '1px solid #BBF7D0' }}>
                      <CheckCircle2 size={32} style={{ color: '#16a34a', margin: '0 auto 10px' }} />
                      <h3 className="font-bold text-sm mb-1" style={{ color: '#15803d' }}>Proposta criada com sucesso!</h3>
                      <p className="text-sm mb-3" style={{ color: '#4ade80' }}>
                        {propostaGerada.razao_social} — {propostaGerada.plano_selecionado || 'sem plano'}
                      </p>
                      <div className="flex gap-2 justify-center">
                        <button
                          onClick={() => { setPropostaGerada(null); initPropostaForm(selectedLead); }}
                          className="px-4 py-2 text-sm font-semibold rounded-xl"
                          style={{ background: '#F0FDF4', color: '#16a34a', border: '1px solid #BBF7D0' }}>
                          Nova proposta
                        </button>
                        <a href="/propostas-comerciais" target="_blank"
                          className="flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-xl text-white"
                          style={{ background: '#16a34a' }}>
                          <FileText size={12} /> Ver propostas
                        </a>
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div className="space-y-4">
                  {/* Stepper */}
                  <div className="flex gap-0 border-b overflow-x-auto -mx-4 px-4" style={{ borderColor: 'var(--t-card-border)' }}>
                    {SECTIONS.map((s, i) => (
                      <button key={s} onClick={() => setPropostaSection(i)}
                        className="px-3 py-2 text-[13px] font-semibold whitespace-nowrap flex-shrink-0"
                        style={{
                          background: 'transparent', border: 'none', cursor: 'pointer',
                          borderBottom: propostaSection === i ? '2px solid #4B8EC8' : '2px solid transparent',
                          color: propostaSection === i ? '#4B8EC8' : '#7AAACB',
                        }}>
                        {i + 1}. {s}
                      </button>
                    ))}
                  </div>

                  {/* Section 0 — Empresa */}
                  {propostaSection === 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-4">
                      <FormField label="Razão Social *" col={2}>
                        <input value={propostaForm.razao_social || ''} onChange={e => setPF('razao_social', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="Razão social completa" />
                      </FormField>
                      <FormField label="Nome Fantasia">
                        <input value={propostaForm.nome_fantasia || ''} onChange={e => setPF('nome_fantasia', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="Nome fantasia" />
                      </FormField>
                      <FormField label="CNPJ">
                        <input value={propostaForm.cnpj || ''} onChange={e => setPF('cnpj', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="00.000.000/0001-00" />
                      </FormField>
                      <FormField label="Segmento">
                        <select value={propostaForm.segmento || ''} onChange={e => setPF('segmento', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }}>
                          <option value="">Selecione...</option>
                          {SEGMENTOS_PROP.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </FormField>
                      <FormField label="Cidade">
                        <input value={propostaForm.cidade || ''} onChange={e => setPF('cidade', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="Cidade" />
                      </FormField>
                      <FormField label="Estado">
                        <select value={propostaForm.estado || ''} onChange={e => setPF('estado', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }}>
                          <option value="">UF</option>
                          {ESTADOS_BR.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </FormField>
                      <FormField label="Qtd. Máquinas / Terminais">
                        <input type="number" value={propostaForm.maquinas || ''} onChange={e => setPF('maquinas', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="Ex: 3" />
                      </FormField>
                      <FormField label="Tipo de Implantação">
                        <select value={propostaForm.tipo_loja || ''} onChange={e => setPF('tipo_loja', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }}>
                          <option value="">Selecione...</option>
                          {TIPOS_LOJA_PROP.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </FormField>
                      {(propostaForm.tipo_loja === 'Migração' || propostaForm.tipo_loja === 'Upgrade') && (
                        <FormField label="Sistema Atual" col={2}>
                          <input value={propostaForm.sistema_atual || ''} onChange={e => setPF('sistema_atual', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="Sistema que utiliza hoje" />
                        </FormField>
                      )}
                      <FormField label="Data Desejada para Virada" col={2}>
                        <input type="date" value={propostaForm.data_virada || ''} onChange={e => setPF('data_virada', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} />
                      </FormField>
                    </div>
                  )}

                  {/* Section 1 — Responsável */}
                  {propostaSection === 1 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-4">
                      <FormField label="Nome do Responsável" col={2}>
                        <input value={propostaForm.responsavel_nome || ''} onChange={e => setPF('responsavel_nome', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="Nome completo" />
                      </FormField>
                      <FormField label="Telefone / WhatsApp">
                        <input value={propostaForm.responsavel_telefone || ''} onChange={e => setPF('responsavel_telefone', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="(27) 99999-0000" />
                      </FormField>
                      <FormField label="E-mail">
                        <input type="email" value={propostaForm.responsavel_email || ''} onChange={e => setPF('responsavel_email', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="email@empresa.com" />
                      </FormField>
                      <FormField label="CPF">
                        <input value={propostaForm.responsavel_cpf || ''} onChange={e => setPF('responsavel_cpf', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="000.000.000-00" />
                      </FormField>
                      <FormField label="Cargo / Função">
                        <input value={propostaForm.responsavel_cargo || ''} onChange={e => setPF('responsavel_cargo', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="Sócio, Gerente..." />
                      </FormField>
                      <FormField label="Melhor Horário de Contato" col={2}>
                        <input value={propostaForm.responsavel_horario || ''} onChange={e => setPF('responsavel_horario', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="Ex: manhã das 9h às 12h" />
                      </FormField>
                    </div>
                  )}

                  {/* Section 2 — Comercial */}
                  {propostaSection === 2 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-4">
                      <FormField label="Vendedor Responsável">
                        <input value={propostaForm.vendedor_nome || ''} onChange={e => setPF('vendedor_nome', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="Nome do vendedor" />
                      </FormField>
                      <FormField label="Telefone do Vendedor">
                        <input value={propostaForm.vendedor_telefone || ''} onChange={e => setPF('vendedor_telefone', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="(27) 99999-0000" />
                      </FormField>
                      <FormField label="Supervisor Responsável">
                        <input value={propostaForm.supervisor_nome || ''} onChange={e => setPF('supervisor_nome', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="Nome do supervisor" />
                      </FormField>
                      <FormField label="Campanha Comercial">
                        <input value={propostaForm.campanha || ''} onChange={e => setPF('campanha', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="Ex: Campanha Junho 2026" />
                      </FormField>
                      <FormField label="Validade da Proposta">
                        <input type="date" value={propostaForm.validade || ''} onChange={e => setPF('validade', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} />
                      </FormField>
                      <FormField label="Origem do Lead">
                        <select value={propostaForm.origem || ''} onChange={e => setPF('origem', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }}>
                          <option value="">Selecione...</option>
                          {ORIGENS_PROP.map(o => <option key={o} value={o}>{o}</option>)}
                        </select>
                      </FormField>
                      <FormField label="Status da Proposta" col={2}>
                        <select value={propostaForm.status || 'RASCUNHO'} onChange={e => setPF('status', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }}>
                          {['RASCUNHO','ENVIADA','EM_NEGOCIACAO','ACEITA','RECUSADA'].map(s => (
                            <option key={s} value={s}>{s.replace(/_/g,' ')}</option>
                          ))}
                        </select>
                      </FormField>
                    </div>
                  )}

                  {/* Section 3 — Plano & Produtos */}
                  {propostaSection === 3 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-4">
                      <FormField label="Plano Selecionado">
                        <select value={propostaForm.plano_selecionado || ''} onChange={e => setPF('plano_selecionado', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }}>
                          <option value="">Selecione...</option>
                          <option value="Pro">Pro</option>
                          <option value="Plus">Plus</option>
                          <option value="Personalizado">Personalizado</option>
                        </select>
                      </FormField>
                      <FormField label="Plano Recomendado">
                        <select value={propostaForm.plano_recomendado || ''} onChange={e => setPF('plano_recomendado', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }}>
                          <option value="">Selecione...</option>
                          <option value="Pro">Pro</option>
                          <option value="Plus">Plus</option>
                        </select>
                      </FormField>
                      <FormField label="Mensalidade Plano Pro (R$)">
                        <input type="number" value={propostaForm.mensalidade_pro || ''} onChange={e => setPF('mensalidade_pro', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="Ex: 350" />
                      </FormField>
                      <FormField label="Mensalidade Plano Plus (R$)">
                        <input type="number" value={propostaForm.mensalidade_plus || ''} onChange={e => setPF('mensalidade_plus', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="Ex: 520" />
                      </FormField>
                      <FormField label="Módulos Inclusos" col={2}>
                        <div className="flex flex-wrap gap-2 mt-1">
                          {MODULOS_PROP.map(m => {
                            const sel = (Array.isArray(propostaForm.modulos_inclusos) ? propostaForm.modulos_inclusos : []).includes(m);
                            return (
                              <button key={m} type="button" onClick={() => togglePF('modulos_inclusos', m)}
                                className="px-2.5 py-1 rounded-full text-sm font-medium transition-all"
                                style={{ border: `1.5px solid ${sel ? '#4B8EC8' : '#D8E8F5'}`, background: sel ? '#EBF4FF' : 'transparent', color: sel ? '#4B8EC8' : '#7AAACB' }}>
                                {m}
                              </button>
                            );
                          })}
                        </div>
                      </FormField>
                      <FormField label="Serviços Adicionais" col={2}>
                        <div className="flex flex-wrap gap-2 mt-1">
                          {SERVICOS_PROP.map(s => {
                            const sel = (Array.isArray(propostaForm.servicos_adicionais) ? propostaForm.servicos_adicionais : []).includes(s);
                            return (
                              <button key={s} type="button" onClick={() => togglePF('servicos_adicionais', s)}
                                className="px-2.5 py-1 rounded-full text-sm font-medium transition-all"
                                style={{ border: `1.5px solid ${sel ? '#16a34a' : '#D8E8F5'}`, background: sel ? '#dcfce7' : 'transparent', color: sel ? '#16a34a' : '#7AAACB' }}>
                                {s}
                              </button>
                            );
                          })}
                        </div>
                      </FormField>
                    </div>
                  )}

                  {/* Section 4 — Valores */}
                  {propostaSection === 4 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-4">
                      <FormField label="Valor de Implantação / Setup (R$)">
                        <input type="number" value={propostaForm.valor_implantacao || ''} onChange={e => setPF('valor_implantacao', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="0,00" />
                      </FormField>
                      <FormField label="Valor de Conversão de Dados (R$)">
                        <input type="number" value={propostaForm.valor_conversao || ''} onChange={e => setPF('valor_conversao', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="0,00" />
                      </FormField>
                      <FormField label="Desconto (R$)">
                        <input type="number" value={propostaForm.desconto || ''} onChange={e => setPF('desconto', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="0,00" />
                      </FormField>
                      <FormField label="Valor Final (calculado)">
                        <div className="px-3 py-2 rounded-lg text-sm font-bold" style={{ background: 'var(--t-primary-light)', color: 'var(--t-link)', border: '1.5px solid var(--t-card-border)' }}>{fmtBRL(pFinal)}</div>
                      </FormField>
                      <FormField label="Entrada (R$)">
                        <input type="number" value={propostaForm.entrada || ''} onChange={e => setPF('entrada', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="0,00" />
                      </FormField>
                      <FormField label="Número de Parcelas">
                        <input type="number" value={propostaForm.parcelas || ''} onChange={e => setPF('parcelas', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="Ex: 12" />
                      </FormField>
                      <FormField label="Valor da Parcela (calculado)" col={2}>
                        <div className="px-3 py-2 rounded-lg text-sm font-bold" style={{ background: '#dcfce7', color: '#16a34a', border: '1.5px solid #86efac' }}>
                          {pParc > 0 ? `${pParc}x de ${fmtBRL(pPVal)}` : '—'}
                        </div>
                      </FormField>
                      <FormField label="Data de Vencimento das Parcelas">
                        <input value={propostaForm.data_vencimento || ''} onChange={e => setPF('data_vencimento', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="Ex: dia 10 de cada mês" />
                      </FormField>
                      <FormField label="Observação de Cobrança">
                        <input value={propostaForm.observacao_cobranca || ''} onChange={e => setPF('observacao_cobranca', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="Obs. cobrança..." />
                      </FormField>
                      <FormField label="Condição Especial" col={2}>
                        <input value={propostaForm.condicao_especial || ''} onChange={e => setPF('condicao_especial', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="Ex: Desconto especial válido até..." />
                      </FormField>
                    </div>
                  )}

                  {/* Section 5 — Conteúdo */}
                  {propostaSection === 5 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-4">
                      <FormField label="Título Principal da Proposta" col={2}>
                        <input value={propostaForm.titulo_proposta || ''} onChange={e => setPF('titulo_proposta', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="Ex: Proposta Comercial Prosystem — Plano Plus" />
                      </FormField>
                      {/* Message template pickers */}
                      <FormField label="Segmento (modelos de mensagem)">
                        <select value={pModeloSeg} onChange={e => { setPModeloSeg(e.target.value); setPModeloIdx(''); }}
                          className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }}>
                          <option value="">Selecione segmento...</option>
                          <option value="farmacia">Farmácia / Drogaria</option>
                          <option value="padaria">Padaria / Panificadora</option>
                        </select>
                      </FormField>
                      <FormField label="Modelo de mensagem">
                        <select value={pModeloIdx} onChange={e => {
                          const idx = e.target.value;
                          setPModeloIdx(idx);
                          if (idx && idx !== 'outro' && pModeloSeg && MENSAGENS_PROP[pModeloSeg]) {
                            const m = MENSAGENS_PROP[pModeloSeg][Number(idx)];
                            setPF('frase_hero', m.hero);
                            setPF('texto_valor', m.valor);
                            if (!propostaForm.titulo_proposta) setPF('titulo_proposta', m.titulo);
                          } else if (idx === 'outro') {
                            setPF('frase_hero', '');
                            setPF('texto_valor', '');
                          }
                        }} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} disabled={!pModeloSeg}>
                          <option value="">Selecione modelo...</option>
                          {(MENSAGENS_PROP[pModeloSeg] || []).map((m, i) => (
                            <option key={i} value={String(i)}>{m.titulo}</option>
                          ))}
                          <option value="outro">Escrever manualmente</option>
                        </select>
                      </FormField>
                      <FormField label="Frase do Hero (destaque)" col={2}>
                        <input value={propostaForm.frase_hero || ''} onChange={e => setPF('frase_hero', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border outline-none" style={{ borderColor: 'var(--t-card-border)' }} placeholder="Ex: Seu negócio merece um sistema que cresce com ele" readOnly={!!(pModeloIdx && pModeloIdx !== 'outro')} />
                      </FormField>
                      <FormField label="Texto de Valor para o Cliente" col={2}>
                        <textarea value={propostaForm.texto_valor || ''} onChange={e => setPF('texto_valor', e.target.value)} rows={4}
                          className="w-full px-3 py-2 text-sm rounded-lg border outline-none resize-none" style={{ borderColor: 'var(--t-card-border)' }}
                          placeholder="Por que a Prosystem é a melhor escolha para este cliente..."
                          readOnly={!!(pModeloIdx && pModeloIdx !== 'outro')} />
                      </FormField>
                      <FormField label="Observações Comerciais" col={2}>
                        <textarea value={propostaForm.observacoes || ''} onChange={e => setPF('observacoes', e.target.value)} rows={3}
                          className="w-full px-3 py-2 text-sm rounded-lg border outline-none resize-none" style={{ borderColor: 'var(--t-card-border)' }}
                          placeholder="Condições especiais, contexto da negociação..." />
                      </FormField>
                    </div>
                  )}

                  {/* Navigation + Save */}
                  <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: 'var(--t-card-border)' }}>
                    <div className="flex gap-2">
                      {propostaSection > 0 && (
                        <button onClick={() => setPropostaSection(s => s - 1)}
                          className="px-3 py-1.5 text-sm font-medium rounded-lg"
                          style={{ border: '1px solid var(--t-card-border)', color: 'var(--t-text-secondary)', background: 'transparent' }}>
                          ← Anterior
                        </button>
                      )}
                      {propostaSection < SECTIONS.length - 1 && (
                        <button onClick={() => setPropostaSection(s => s + 1)}
                          className="px-3 py-1.5 text-sm font-semibold rounded-lg text-white"
                          style={{ background: '#4B8EC8', border: 'none' }}>
                          Próximo →
                        </button>
                      )}
                    </div>
                    <button onClick={handleSaveProposta} disabled={savingProposta}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold text-white disabled:opacity-50"
                      style={{ background: '#16a34a' }}>
                      {savingProposta ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                      {savingProposta ? 'Salvando...' : 'Salvar Proposta'}
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* Arquivos */}
            {detailTab === 'arquivos' && (
              <div className="text-center py-12" style={{ color: 'var(--t-text-secondary)' }}>
                <Paperclip size={32} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
                <p className="text-sm font-semibold mb-1">Nenhum arquivo anexado</p>
                <p className="text-sm">Funcionalidade de upload em breve.</p>
              </div>
            )}

            {/* Trilha / Auditoria — só supervisão */}
            {detailTab === 'trilha' && isGestor && (
              trilhaLoading ? (
                <div className="text-center py-12 text-sm" style={{ color: 'var(--t-text-secondary)' }}>Carregando trilha...</div>
              ) : !trilha ? (
                <div className="text-center py-12 text-sm" style={{ color: 'var(--t-text-secondary)' }}>Sem trilha disponível.</div>
              ) : (
                <div className="space-y-5">
                  {/* Resumo do ciclo */}
                  {trilha.ciclo && (
                    <div className="rounded-xl border p-4" style={{ borderColor: 'var(--t-card-border)', background: 'var(--t-content-bg)' }}>
                      <div className="flex items-center justify-between mb-3">
                        <p className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--t-link)' }}>Ciclo do lead</p>
                        <span className="text-sm font-bold" style={{ color: trilha.ciclo.em_aberto ? '#ea580c' : '#16a34a' }}>
                          {trilha.ciclo.assinado_em ? `Assinado em ${fmtDateTime(trilha.ciclo.assinado_em)}` : 'Em aberto'}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-3 text-center mb-3">
                        <div><p className="text-xs" style={{ color: 'var(--t-text-muted)' }}>Entrada</p><p className="text-sm font-semibold" style={{ color: 'var(--t-text-primary)' }}>{trilha.ciclo.criado_em ? fmtDateTime(trilha.ciclo.criado_em) : '—'}</p></div>
                        <div><p className="text-xs" style={{ color: 'var(--t-text-muted)' }}>Ciclo total</p><p className="text-lg font-extrabold" style={{ color: 'var(--t-link)' }}>{trilha.ciclo.ciclo_dias ?? '—'} <span className="text-sm font-medium">dias</span></p></div>
                        <div><p className="text-xs" style={{ color: 'var(--t-text-muted)' }}>Etapas</p><p className="text-sm font-semibold" style={{ color: 'var(--t-text-primary)' }}>{trilha.ciclo.etapas?.length || 0}</p></div>
                      </div>
                      <div className="space-y-1.5">
                        {(trilha.ciclo.etapas || []).map((e: any, i: number) => (
                          <div key={i} className="flex items-center justify-between text-sm">
                            <span style={{ color: 'var(--t-text-primary)' }}>{ETAPA_TRILHA_LABEL[e.etapa] || e.etapa}</span>
                            <span className="font-semibold" style={{ color: 'var(--t-text-primary)' }}>{e.dias} dias{e.saiu_em ? '' : ' (atual)'}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Linha do tempo completa (auditoria) */}
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--t-link)' }}>Linha do tempo (auditoria completa)</p>
                    <div className="space-y-3">
                      {buildTrilhaItens(trilha).map((it, i) => (
                        <div key={i} className="flex gap-3">
                          <div className="flex flex-col items-center">
                            <span className="w-2.5 h-2.5 rounded-full mt-1.5" style={{ background: it.cor }} />
                            {i < buildTrilhaItens(trilha).length - 1 && <span className="flex-1 w-px" style={{ background: '#E3E9F0' }} />}
                          </div>
                          <div className="flex-1 pb-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm font-semibold" style={{ color: 'var(--t-text-primary)' }}>{it.titulo}</p>
                              <span className="text-xs shrink-0" style={{ color: 'var(--t-text-muted)' }}>{fmtDateTime(it.data)}</span>
                            </div>
                            {it.descricao && <p className="text-[13px] mt-0.5" style={{ color: 'var(--t-text-secondary)' }}>{it.descricao}</p>}
                            {it.ator && <p className="text-xs mt-0.5" style={{ color: 'var(--t-text-muted)' }}>por {it.ator}</p>}
                          </div>
                        </div>
                      ))}
                      {buildTrilhaItens(trilha).length === 0 && (
                        <p className="text-sm" style={{ color: 'var(--t-text-muted)' }}>Sem eventos registrados ainda.</p>
                      )}
                    </div>
                  </div>
                </div>
              )
            )}
          </div>
        </div>

        {/* RIGHT: Observações */}
        <div className="flex flex-col ps-card flex-shrink-0 overflow-hidden" style={{ width: 310, borderLeft: '1px solid var(--t-card-border)' }}>
          <div className="px-4 py-3 flex-shrink-0" style={{ borderBottom: '1px solid var(--t-card-border)', background: 'var(--t-content-bg)' }}>
            <p className="text-xs font-extrabold uppercase tracking-widest" style={{ color: 'var(--t-link)' }}>Histórico de Contatos</p>
            <p className="text-xs mt-0.5" style={{ color: 'var(--t-text-secondary)' }}>Toda a trilha do atendimento</p>
          </div>

          {/* Add obs form */}
          <div className="p-3 flex-shrink-0 space-y-2" style={{ borderBottom: '1px solid var(--t-card-border)' }}>
            <select value={obsForm.tipo} onChange={e => setObsForm(p => ({ ...p, tipo: e.target.value }))}
              className="w-full text-sm px-2.5 py-2 rounded-lg outline-none" style={{ border: '1px solid var(--t-card-border)', color: 'var(--t-text-primary)' }}>
              <option value="">Tipo de contato...</option>
              {OBS_TIPOS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
            <textarea value={obsForm.descricao} onChange={e => setObsForm(p => ({ ...p, descricao: e.target.value }))}
              placeholder="Atualização de contato — o que aconteceu..." rows={3}
              className="w-full text-sm px-2.5 py-2 rounded-lg resize-none outline-none" style={{ border: '1px solid var(--t-card-border)', color: 'var(--t-text-primary)' }} />
            <input value={obsForm.proxima_acao} onChange={e => setObsForm(p => ({ ...p, proxima_acao: e.target.value }))}
              placeholder="Próxima ação (nota rápida)..."
              className="w-full text-sm px-2.5 py-2 rounded-lg outline-none" style={{ border: '1px solid var(--t-card-border)', color: 'var(--t-text-primary)' }} />

            {/* Toggle próxima ação → Agenda */}
            <button
              onClick={() => setShowAgendaForm(p => !p)}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] font-semibold"
              style={{ border: `1.5px solid ${showAgendaForm ? '#4B8EC8' : '#D8E8F5'}`, color: showAgendaForm ? '#4B8EC8' : '#7AAACB', background: showAgendaForm ? '#EBF4FF' : 'transparent' }}>
              <span>Agendar próxima ação na Agenda</span>
              <ChevronDown size={12} style={{ transform: showAgendaForm ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />
            </button>

            {showAgendaForm && (
              <div className="space-y-2 rounded-lg p-2.5" style={{ background: 'var(--t-primary-light)', border: '1px solid #C3DCFC' }}>
                <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--t-link)' }}>Próxima ação → Agenda</p>
                <input value={agendaForm.titulo} onChange={e => setAgendaForm(p => ({ ...p, titulo: e.target.value }))}
                  placeholder="Título do compromisso..."
                  className="w-full text-sm px-2.5 py-1.5 rounded-lg outline-none" style={{ border: '1px solid #C3DCFC', color: 'var(--t-text-primary)' }} />
                <select value={agendaForm.tipo} onChange={e => setAgendaForm(p => ({ ...p, tipo: e.target.value }))}
                  className="w-full text-sm px-2.5 py-1.5 rounded-lg outline-none" style={{ border: '1px solid #C3DCFC', color: 'var(--t-text-primary)' }}>
                  <option value="LIGACAO">📞 Ligação</option>
                  <option value="WHATSAPP">💬 WhatsApp</option>
                  <option value="REUNIAO">🤝 Reunião</option>
                  <option value="EMAIL">✉️ E-mail</option>
                  <option value="VISITA">📍 Visita</option>
                  <option value="TAREFA">📋 Tarefa</option>
                  <option value="OUTRO">📌 Outro</option>
                </select>
                <div className="flex gap-1.5">
                  <input type="date" value={agendaForm.data} onChange={e => setAgendaForm(p => ({ ...p, data: e.target.value }))}
                    className="flex-1 text-sm px-2 py-1.5 rounded-lg outline-none" style={{ border: '1px solid #C3DCFC', color: 'var(--t-text-primary)' }} />
                  <input type="time" value={agendaForm.hora} onChange={e => setAgendaForm(p => ({ ...p, hora: e.target.value }))}
                    className="w-20 text-sm px-2 py-1.5 rounded-lg outline-none" style={{ border: '1px solid #C3DCFC', color: 'var(--t-text-primary)' }} />
                </div>
                <p className="text-xs" style={{ color: 'var(--t-link)' }}>Será criado automaticamente na Agenda com vínculo a este lead.</p>
              </div>
            )}

            <button onClick={addObs} disabled={addingObs || !obsForm.tipo || !obsForm.descricao}
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-bold text-white disabled:opacity-40"
              style={{ background: '#4B8EC8' }}>
              {addingObs ? <Loader2 size={11} className="animate-spin" /> : <Plus size={11} />}
              {showAgendaForm && agendaForm.titulo && agendaForm.data && agendaForm.hora ? 'Registrar + Agendar' : 'Registrar'}
            </button>
          </div>

          {/* Timeline */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {obsLoading ? (
              <div className="flex justify-center py-4"><Loader2 size={16} className="animate-spin" style={{ color: 'var(--t-link)' }} /></div>
            ) : observacoes.length === 0 ? (
              <p className="text-center text-[13px] py-6" style={{ color: 'var(--t-text-secondary)' }}>Nenhum contato registrado.</p>
            ) : observacoes.map(obs => (
              <div key={obs.id} className="flex gap-2">
                {(() => { const ObsIcon = OBS_ICON[obs.tipo] || Pin; return <span className="flex-shrink-0 mt-0.5" style={{ color: 'var(--t-text-muted)' }}><ObsIcon size={13} /></span>; })()}
                <div className="flex-1 rounded-lg p-2.5" style={{ background: 'var(--t-card-bg)', border: '1px solid var(--t-card-border)' }}>
                  <div className="flex justify-between items-center mb-0.5">
                    <span className="text-xs font-bold" style={{ color: 'var(--t-text-primary)' }}>{obs.created_by_name || 'Sistema'}</span>
                    <span className="text-xs" style={{ color: 'var(--t-text-secondary)' }}>{fmtDateTime(obs.created_at)}</span>
                  </div>
                  <p className="text-[13px] leading-snug" style={{ color: 'var(--t-text-primary)' }}>{obs.descricao}</p>
                  {obs.proxima_acao && <p className="text-xs mt-1 font-semibold" style={{ color: '#d97706' }}>→ {obs.proxima_acao}</p>}
                  {obs.data_proximo_retorno && <p className="text-xs mt-0.5" style={{ color: 'var(--t-text-secondary)' }}>{fmtDateTime(obs.data_proximo_retorno)}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
