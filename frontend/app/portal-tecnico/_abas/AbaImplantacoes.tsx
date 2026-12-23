'use client';

// Aba antiga "Implantações" com o onboarding técnico (fora do menu; abre só por link ?tab=implantacoes).
// Antes os dados dela eram buscados toda vez que o portal abria, mesmo sem ninguém usar.
// Separada da página do Portal Técnico em 23/12/2026 (cartão #155): só é baixada quando a aba é aberta.

import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import {
  Wrench, Rocket, Headphones, CalendarCheck, Clock,
  CheckCircle, X, Loader2, FileText, Briefcase, Coins, BookOpen,
  Copy, Check, AlertTriangle, User, MessageSquare, Send, ChevronDown,
  BarChart2, Timer, ShieldAlert, PhoneCall, Mail, Zap,
  LayoutGrid, RefreshCw, Printer, Building2, ArrowRight, Plus,
  Star, Database, BookMarked, ThumbsUp, ThumbsDown, Edit3, Trash2, FolderOpen, Eye, Globe,
} from 'lucide-react';
import { BotoesDemanda } from '@/components/implantacao/Cronometro';
import { Campo, GRUPO_LABEL, IMPL_STATUS, Implantacao, Kpi, OB_STATUS_COLOR, Onboarding, PrazoBadge, TrilhaCard, fmtBRL, fmtData, fmtMes } from './comum';
import { useTecnicos } from './useTecnicos';

// O onboarding antigo (lia Licenca, sempre vazia) já estava fora de uso na página, numa condição que nunca era
// verdadeira. Fica guardado aqui, desligado, como estava.
const ONBOARDING_ANTIGO_VISIVEL = false;

export default function AbaImplantacoes() {
  const [implLista, setImplLista] = useState<Implantacao[]>([]);
  const [implResumo, setImplResumo] = useState<any>(null);
  const [implLoading, setImplLoading] = useState(true);
  const [implSel, setImplSel] = useState<Implantacao | null>(null);
  const [implForm, setImplForm] = useState<any>({});
  const [implSaving, setImplSaving] = useState(false);
  const [exec, setExec] = useState<any | null>(null);
  const [execTab, setExecTab] = useState<'trilha' | 'atividades' | 'testes' | 'arquivos' | 'checklist'>('trilha');
  const [novaNota, setNovaNota] = useState('');
  const [novoArq, setNovoArq] = useState<{ nome: string; tipo: string; url: string }>({ nome: '', tipo: 'LINK', url: '' });
  const [novoChk, setNovoChk] = useState('');
  const [novoChkGrupo, setNovoChkGrupo] = useState('');

  // ── Onboarding state ──
  const [onboardings, setOnboardings] = useState<Onboarding[]>([]);
  const [obLoading, setObLoading] = useState(true);
  const [obFilter, setObFilter] = useState('');
  const [obExpandido, setObExpandido] = useState<string | null>(null);
  const [obSaving, setObSaving] = useState(false);

  const tecnicos = useTecnicos();

  const loadImpl = useCallback(async () => {
    setImplLoading(true);
    try {
      const r = await apiClient.getImplantacoes();
      setImplLista(r.data.data.implantacoes || []);
      setImplResumo(r.data.data.resumo || null);
    } catch { /* ignore */ } finally { setImplLoading(false); }
  }, []);

  const loadOnboarding = useCallback(() => {
    setObLoading(true);
    const params: any = {};
    if (obFilter) params.status = obFilter;
    apiClient.getOnboardings(params)
      .then(res => setOnboardings(res.data.data))
      .catch(console.error)
      .finally(() => setObLoading(false));
  }, [obFilter]);

  useEffect(() => { loadImpl(); }, [loadImpl]);
  useEffect(() => { loadOnboarding(); }, [loadOnboarding]);

  const abrirImpl = (i: Implantacao) => {
    setImplSel(i);
    setImplForm({
      data_instalacao: i.data_instalacao?.split('T')[0] || '',
      data_primeiro_vencimento: i.data_primeiro_vencimento?.split('T')[0] || '',
      data_agendada: i.data_agendada?.split('T')[0] || '',
      status: i.status,
      observacoes: i.observacoes || '',
    });
  };

  const abrirExec = async (i: Implantacao) => {
    setExecTab('trilha');
    try { const r = await apiClient.getImplantacao(i.id); setExec(r.data.data); } catch { /* ignore */ }
  };

  const recarregarExec = async () => {
    if (!exec) return;
    const r = await apiClient.getImplantacao(exec.id);
    setExec(r.data.data);
    loadImpl();
  };

  const designar   = async (tecnicoId: string) => { if (!exec || !tecnicoId) return; try { await apiClient.designarTecnico(exec.id, tecnicoId); await recarregarExec(); } catch { /* ignore */ } };
  const moverEtapa = async (etapa: string)    => { if (exec) { await apiClient.moverEtapaImplantacao(exec.id, etapa); await recarregarExec(); } };
  const treinamento= async (acao: 'INICIAR' | 'ENCERRAR') => { if (exec) { await apiClient.treinamentoImplantacao(exec.id, acao); await recarregarExec(); } };
  const addNota    = async () => { if (exec && novaNota.trim()) { await apiClient.addAtividadeImplantacao(exec.id, novaNota.trim()); setNovaNota(''); await recarregarExec(); } };
  const setTeste   = async (id: string, resultado: string) => { await apiClient.updateTesteImplantacao(id, { resultado }); await recarregarExec(); };
  const addArquivo = async () => { if (exec && novoArq.nome && novoArq.url) { await apiClient.addArquivoImplantacao(exec.id, novoArq); setNovoArq({ nome: '', tipo: 'LINK', url: '' }); await recarregarExec(); } };
  const delArquivo = async (aid: string) => { await apiClient.delArquivoImplantacao(aid); await recarregarExec(); };
  const addChk     = async (grupo: string) => { if (exec && novoChk.trim()) { await apiClient.addChecklistImplantacao(exec.id, novoChk.trim(), grupo); setNovoChk(''); setNovoChkGrupo(''); await recarregarExec(); } };
  const toggleChk  = async (itemId: string, feito: boolean) => { await apiClient.toggleChecklistImplantacao(itemId, feito); await recarregarExec(); };

  const salvarImpl = async () => {
    if (!implSel) return;
    setImplSaving(true);
    try {
      await apiClient.atualizarImplantacao(implSel.id, {
        data_instalacao: implForm.data_instalacao || undefined,
        data_primeiro_vencimento: implForm.data_primeiro_vencimento || undefined,
        data_agendada: implForm.data_agendada || undefined,
        status: implForm.status || undefined,
        observacoes: implForm.observacoes || undefined,
      });
      setImplSel(null);
      await loadImpl();
    } catch { /* ignore */ } finally { setImplSaving(false); }
  };

  const previewMesPag = (() => {
    if (!implForm.data_primeiro_vencimento) return null;
    const d = new Date(implForm.data_primeiro_vencimento + 'T00:00:00');
    const alvo = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    return `${alvo.getFullYear()}-${String(alvo.getMonth() + 1).padStart(2, '0')}`;
  })();

  // ── onboarding actions ────────────────────────────────────────────────────

  const toggleEtapa = async (ob: Onboarding, idx: number) => {
    setObSaving(true);
    const etapas = ob.etapas.map((e, i) =>
      i === idx ? { ...e, concluido: !e.concluido, data_conclusao: !e.concluido ? new Date().toISOString() : null } : e
    );
    try { await apiClient.updateOnboarding(ob.id, { etapas }); loadOnboarding(); }
    catch { /* ignore */ } finally { setObSaving(false); }
  };

  const obStats = {
    total:        onboardings.length,
    pendentes:    onboardings.filter(o => o.status === 'PENDENTE').length,
    em_andamento: onboardings.filter(o => o.status === 'EM_ANDAMENTO').length,
    concluidos:   onboardings.filter(o => o.status === 'CONCLUIDO').length,
  };

  return (
    <>
    <div>
      {implResumo && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
          <Kpi label="Aguardando instalação" value={implResumo.aguardando} color="#d97706" icon={Clock} />
          <Kpi label="Agendadas"              value={implResumo.agendada}  color="#2563eb" icon={CalendarCheck} />
          <Kpi label="Instaladas"             value={implResumo.instalado} color="#16a34a" icon={CheckCircle} />
          <Kpi label="Total"                  value={implResumo.total}     color="#6b7280" icon={Wrench} />
        </div>
      )}

      <div className="ps-card rounded-xl overflow-hidden" style={{ border: '1px solid var(--t-card-border)' }}>
        {implLoading ? (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--t-text-muted)' }}>Carregando…</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr style={{ background: 'var(--t-content-bg)', textAlign: 'left' }}>
                {['Cliente', 'Plano', 'Vendedor', 'Status', 'Prazo', 'Instalação', '1º Vencimento', 'Comissão paga em', ''].map(h => (
                  <th key={h} style={{ padding: '10px 12px', fontSize: 11, color: 'var(--t-text-muted)', fontWeight: 700 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {implLista.length === 0 && (
                <tr><td colSpan={9} style={{ padding: 24, textAlign: 'center', color: 'var(--t-text-muted)' }}>
                  Nenhuma implantação ainda. Elas aparecem aqui quando um contrato é assinado.
                </td></tr>
              )}
              {implLista.map(i => {
                const cfg = IMPL_STATUS[i.status] || IMPL_STATUS.AGUARDANDO_INSTALACAO;
                return (
                  <tr key={i.id} style={{ borderTop: '1px solid var(--t-card-border)' }}>
                    <td style={{ padding: '10px 12px' }}>
                      <div style={{ fontWeight: 700, color: 'var(--t-text-primary)' }}>{i.cliente_razao_social}</div>
                      {i.cliente_cnpj && <div style={{ fontSize: 11, color: 'var(--t-text-muted)' }}>{i.cliente_cnpj}</div>}
                    </td>
                    <td style={{ padding: '10px 12px', color: 'var(--t-text-muted)' }}>{i.plano || '—'}</td>
                    <td style={{ padding: '10px 12px', color: 'var(--t-text-muted)' }}>{i.vendedor_nome || '—'}</td>
                    <td style={{ padding: '10px 12px' }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: cfg.color, background: cfg.bg, padding: '2px 8px', borderRadius: 999 }}>{cfg.label}</span>
                    </td>
                    <td style={{ padding: '10px 12px' }}><PrazoBadge prazos={(i as any).prazos} /></td>
                    <td style={{ padding: '10px 12px', color: 'var(--t-text-muted)' }}>{fmtData(i.data_instalacao)}</td>
                    <td style={{ padding: '10px 12px', color: 'var(--t-text-muted)' }}>{fmtData(i.data_primeiro_vencimento)}</td>
                    <td style={{ padding: '10px 12px', fontWeight: 700, color: i.mes_pagamento_comissao ? '#286397' : 'var(--t-text-muted)' }}>{fmtMes(i.mes_pagamento_comissao)}</td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button onClick={() => abrirImpl(i)} style={{ fontSize: 12, fontWeight: 600, color: 'var(--t-link)', background: 'transparent', border: '1px solid #c7d8ec', borderRadius: 6, padding: '5px 10px', cursor: 'pointer', marginRight: 6 }}>Datas</button>
                      <button onClick={() => abrirExec(i)} style={{ fontSize: 12, fontWeight: 700, color: '#fff', background: '#286397', border: 'none', borderRadius: 6, padding: '5px 12px', cursor: 'pointer' }}>Executar</button>
                      <div style={{ marginTop: 6 }}><BotoesDemanda implantacao={i as any} /></div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal datas */}
      {implSel && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }} onClick={() => setImplSel(null)}>
          <div style={{ background: 'var(--t-card-bg)', borderRadius: 6, width: '100%', maxWidth: 480 }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--t-card-border)', display: 'flex', justifyContent: 'space-between' }}>
              <div style={{ fontWeight: 700, color: 'var(--t-text-primary)' }}>{implSel.cliente_razao_social}</div>
              <button onClick={() => setImplSel(null)}><X size={16} style={{ color: 'var(--t-text-muted)' }} /></button>
            </div>
            <div style={{ padding: 20 }} className="space-y-3">
              <Campo label="Data de instalação">
                <input type="date" value={implForm.data_instalacao} onChange={e => setImplForm((p: any) => ({ ...p, data_instalacao: e.target.value }))} className="ps-input w-full" />
              </Campo>
              <Campo label="1º vencimento da mensalidade">
                <input type="date" value={implForm.data_primeiro_vencimento} onChange={e => setImplForm((p: any) => ({ ...p, data_primeiro_vencimento: e.target.value }))} className="ps-input w-full" />
              </Campo>
              {previewMesPag && (
                <div style={{ background: 'var(--t-primary-light)', border: '1px solid #c7d8ec', borderRadius: 6, padding: '8px 12px', fontSize: 12, color: 'var(--t-link)' }}>
                  Comissão será paga em <strong>{fmtMes(previewMesPag)}</strong>
                </div>
              )}
              <Campo label="Status">
                <select value={implForm.status} onChange={e => setImplForm((p: any) => ({ ...p, status: e.target.value }))} className="ps-input w-full">
                  {Object.keys(IMPL_STATUS).map(k => <option key={k} value={k}>{IMPL_STATUS[k].label}</option>)}
                </select>
              </Campo>
              <Campo label="Observações">
                <textarea value={implForm.observacoes} onChange={e => setImplForm((p: any) => ({ ...p, observacoes: e.target.value }))} className="ps-input w-full" rows={2} />
              </Campo>
              <div className="flex justify-end gap-2 pt-1">
                <button onClick={() => setImplSel(null)} style={{ padding: '8px 14px', borderRadius: 6, fontSize: 12, fontWeight: 600, border: '1px solid var(--t-card-border)', color: 'var(--t-text-muted)', background: 'transparent', cursor: 'pointer' }}>Cancelar</button>
                <button onClick={salvarImpl} disabled={implSaving} style={{ padding: '8px 16px', borderRadius: 6, fontSize: 12, fontWeight: 700, background: '#286397', color: '#fff', border: 'none', cursor: 'pointer', opacity: implSaving ? .7 : 1 }}>
                  {implSaving ? 'Salvando…' : 'Salvar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Drawer execução */}
      {exec && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(0,0,0,.55)', display: 'flex', justifyContent: 'flex-end' }} onClick={() => setExec(null)}>
          <div style={{ background: 'var(--t-card-bg)', width: '100%', maxWidth: 640, height: '100%', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--t-card-border)', position: 'sticky', top: 0, background: 'var(--t-card-bg)', zIndex: 1 }}>
              <div className="flex items-center justify-between">
                <div>
                  <div style={{ fontWeight: 700, color: 'var(--t-text-primary)', fontSize: 16 }}>{exec.cliente_razao_social}</div>
                  <div style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>{exec.plano || '—'} · Setup {fmtBRL(exec.valor_setup)}</div>
                  <div className="mt-1 flex items-center gap-2 flex-wrap">
                    {exec.tipo_base && (
                      <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999,
                        background: exec.tipo_base === 'CONVERSAO' ? '#fef3c7' : '#dcfce7',
                        color: exec.tipo_base === 'CONVERSAO' ? '#d97706' : '#16a34a' }}>
                        {exec.tipo_base === 'CONVERSAO' ? `Conversão${exec.sistema_anterior ? ` · de ${exec.sistema_anterior}` : ''}` : 'Banco zerado'}
                      </span>
                    )}
                    {exec.prazos && <PrazoBadge prazos={exec.prazos} />}
                  </div>
                  {exec.prazos && (
                    <div style={{ fontSize: 10.5, color: 'var(--t-text-muted)', marginTop: 4 }}>
                      Prazo virada: {fmtData(exec.prazo_virada)}{exec.prazos.virada?.dias_restantes != null && !exec.data_instalacao && ` (${exec.prazos.virada.dias_restantes}d)`}
                      {'  ·  '}Finalização: {fmtData(exec.prazo_finalizacao)}{exec.prazos.finalizacao?.dias_restantes != null && !exec.data_conclusao && ` (${exec.prazos.finalizacao.dias_restantes}d)`}
                    </div>
                  )}
                </div>
                <button onClick={() => setExec(null)}><X size={18} style={{ color: 'var(--t-text-muted)' }} /></button>
              </div>

              <div className="flex items-center gap-2 flex-wrap mt-3">
                <span style={{ fontSize: 11, color: 'var(--t-text-muted)' }}>Técnico:</span>
                <select value={exec.tecnico_id || ''} onChange={e => designar(e.target.value)} className="ps-input" style={{ fontSize: 12, padding: '4px 8px' }}>
                  <option value="">Designar técnico…</option>
                  {tecnicos.map(t => <option key={t.id} value={t.id}>{t.nome} ({t.cargo})</option>)}
                </select>
                <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--t-link)', background: 'var(--t-primary-light)', padding: '3px 8px', borderRadius: 999 }}>{exec.etapa_execucao}</span>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap mt-2">
                {['EM_ANALISE', 'EM_CONVERSAO', 'EM_CONFIGURACAO', 'FINALIZADO'].map(et => (
                  <button key={et} onClick={() => moverEtapa(et)} disabled={!exec.tecnico_id}
                    style={{ fontSize: 10, fontWeight: 600, padding: '3px 8px', borderRadius: 6, cursor: exec.tecnico_id ? 'pointer' : 'not-allowed',
                      border: '1px solid var(--t-card-border)', background: exec.etapa_execucao === et ? '#286397' : 'transparent', color: exec.etapa_execucao === et ? '#fff' : 'var(--t-text-muted)' }}>
                    {et.replace('EM_', '').replace('_', ' ')}
                  </button>
                ))}
                {!exec.treinamento_inicio
                  ? <button onClick={() => treinamento('INICIAR')} disabled={!exec.tecnico_id} style={{ fontSize: 10, fontWeight: 700, padding: '3px 10px', borderRadius: 6, border: 'none', background: '#7c3aed', color: '#fff', cursor: 'pointer' }}>▶ Iniciar treinamento</button>
                  : !exec.treinamento_fim
                    ? <button onClick={() => treinamento('ENCERRAR')} style={{ fontSize: 10, fontWeight: 700, padding: '3px 10px', borderRadius: 6, border: 'none', background: '#d97706', color: '#fff', cursor: 'pointer' }}>■ Encerrar treinamento</button>
                    : <span style={{ fontSize: 10, fontWeight: 700, color: '#16a34a' }}>✓ Treinamento concluído</span>}
              </div>

              <div className="flex gap-1 mt-3" style={{ borderBottom: '1px solid var(--t-card-border)' }}>
                {([['trilha', 'Trilha'], ['atividades', 'Atividades'], ['testes', 'Testes'], ['arquivos', 'Arquivos'], ['checklist', 'Checklist']] as const).map(([k, label]) => (
                  <button key={k} onClick={() => setExecTab(k)} style={{ fontSize: 12, fontWeight: 600, padding: '6px 10px', background: 'transparent', border: 'none', cursor: 'pointer',
                    borderBottom: execTab === k ? '2px solid #286397' : '2px solid transparent', color: execTab === k ? '#286397' : 'var(--t-text-muted)' }}>{label}</button>
                ))}
              </div>
            </div>

            <div style={{ padding: 20 }}>
              {execTab === 'trilha' && exec.trilha && (
                <div className="grid grid-cols-2 gap-3">
                  <TrilhaCard label="Negociação → assinatura" dias={exec.trilha.negociacao_dias} cor="#2563eb" />
                  <TrilhaCard label="Implantação (assinatura → instalado)" dias={exec.trilha.implantacao_dias} cor="#d97706" />
                  <TrilhaCard label="Treinamento (início → fim)" dias={exec.trilha.treinamento_dias} cor="#7c3aed" />
                  <TrilhaCard label="Tempo total do ciclo" dias={exec.trilha.total_dias} cor="#16a34a" />
                </div>
              )}
              {execTab === 'atividades' && (
                <div>
                  <div className="flex gap-2 mb-3">
                    <input value={novaNota} onChange={e => setNovaNota(e.target.value)} placeholder="Registrar atividade/nota…" className="ps-input flex-1" />
                    <button onClick={addNota} style={{ padding: '6px 14px', borderRadius: 6, fontSize: 12, fontWeight: 700, background: '#286397', color: '#fff', border: 'none', cursor: 'pointer' }}>Registrar</button>
                  </div>
                  <div className="space-y-2">
                    {(exec.atividades || []).map((a: any) => (
                      <div key={a.id} style={{ padding: 10, borderRadius: 6, border: '1px solid var(--t-card-border)', background: 'var(--t-content-bg)' }}>
                        <div style={{ fontSize: 13, color: 'var(--t-text-primary)' }}>{a.descricao}</div>
                        <div style={{ fontSize: 10, color: 'var(--t-text-muted)', marginTop: 2 }}>{a.autor_nome || '—'} · {new Date(a.created_at).toLocaleString('pt-BR')}</div>
                      </div>
                    ))}
                    {(!exec.atividades || exec.atividades.length === 0) && <p style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>Nenhuma atividade ainda.</p>}
                  </div>
                </div>
              )}
              {execTab === 'testes' && (
                <div className="space-y-2">
                  {(exec.testes || []).map((t: any) => (
                    <div key={t.id} className="flex items-center justify-between" style={{ padding: 8, borderRadius: 6, border: '1px solid var(--t-card-border)' }}>
                      <span style={{ fontSize: 13, color: 'var(--t-text-primary)' }}>{t.item}</span>
                      <div className="flex gap-1">
                        {[['OK', '#16a34a'], ['DIVERGENTE', '#dc2626'], ['NAO_APLICA', '#9ca3af'], ['PENDENTE', '#d97706']].map(([r, c]) => (
                          <button key={r} onClick={() => setTeste(t.id, r as string)}
                            style={{ fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 6, cursor: 'pointer', border: `1px solid ${c}`,
                              background: t.resultado === r ? c as string : 'transparent', color: t.resultado === r ? '#fff' : c as string }}>
                            {r === 'NAO_APLICA' ? 'N/A' : r}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {execTab === 'arquivos' && (
                <div>
                  <div className="grid grid-cols-12 gap-2 mb-3">
                    <input value={novoArq.nome} onChange={e => setNovoArq(p => ({ ...p, nome: e.target.value }))} placeholder="Nome" className="ps-input col-span-4" />
                    <select value={novoArq.tipo} onChange={e => setNovoArq(p => ({ ...p, tipo: e.target.value }))} className="ps-input col-span-3">
                      <option value="LINK">Link</option><option value="ANEXO">Anexo (URL)</option>
                    </select>
                    <input value={novoArq.url} onChange={e => setNovoArq(p => ({ ...p, url: e.target.value }))} placeholder="URL" className="ps-input col-span-4" />
                    <button onClick={addArquivo} style={{ borderRadius: 6, fontSize: 12, fontWeight: 700, background: '#286397', color: '#fff', border: 'none', cursor: 'pointer' }} className="col-span-1">+</button>
                  </div>
                  <div className="space-y-2">
                    {(exec.arquivos || []).map((a: any) => (
                      <div key={a.id} className="flex items-center justify-between" style={{ padding: 8, borderRadius: 6, border: '1px solid var(--t-card-border)' }}>
                        <a href={a.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 13, color: 'var(--t-link)', fontWeight: 600 }}>📎 {a.nome} ↗</a>
                        <button onClick={() => delArquivo(a.id)} style={{ fontSize: 11, color: '#dc2626', background: 'transparent', border: 'none', cursor: 'pointer' }}>remover</button>
                      </div>
                    ))}
                    {(!exec.arquivos || exec.arquivos.length === 0) && <p style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>Nenhum arquivo. Adicione anexos (URL) ou links.</p>}
                  </div>
                </div>
              )}
              {execTab === 'checklist' && (
                <div className="space-y-5">
                  {(exec.grupos || []).map((g: any) => (
                    <div key={g.grupo}>
                      <div className="flex items-center justify-between mb-1">
                        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--t-text-primary)' }}>{GRUPO_LABEL[g.grupo] || g.grupo}</span>
                        <span style={{ fontSize: 12, fontWeight: 700, color: g.progresso === 100 ? '#16a34a' : '#286397' }}>{g.progresso}% · {g.feitos}/{g.total}</span>
                      </div>
                      <div style={{ height: 6, borderRadius: 999, background: 'var(--t-card-border)', marginBottom: 8, overflow: 'hidden' }}>
                        <div style={{ width: `${g.progresso}%`, height: '100%', background: g.progresso === 100 ? '#16a34a' : '#286397' }} />
                      </div>
                      <div className="space-y-1">
                        {g.itens.map((c: any) => (
                          <label key={c.id} className="flex items-start gap-2" style={{ cursor: 'pointer', padding: '3px 4px' }}>
                            <input type="checkbox" checked={c.feito} onChange={e => toggleChk(c.id, e.target.checked)} style={{ marginTop: 3 }} />
                            <span style={{ fontSize: 12.5, color: 'var(--t-text-primary)', textDecoration: c.feito ? 'line-through' : 'none', opacity: c.feito ? .55 : 1 }}>{c.titulo}</span>
                          </label>
                        ))}
                        <div className="flex gap-2 mt-1.5">
                          <input value={novoChkGrupo === g.grupo ? novoChk : ''} onFocus={() => setNovoChkGrupo(g.grupo)} onChange={e => { setNovoChkGrupo(g.grupo); setNovoChk(e.target.value); }}
                            placeholder="Adicionar item…" className="ps-input flex-1" style={{ fontSize: 12 }} />
                          <button onClick={() => addChk(g.grupo)} style={{ padding: '5px 12px', borderRadius: 6, fontSize: 12, fontWeight: 700, background: '#286397', color: '#fff', border: 'none', cursor: 'pointer' }}>+</button>
                        </div>
                      </div>
                    </div>
                  ))}
                  {(!exec.grupos || exec.grupos.length === 0) && <p style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>Designe um técnico para gerar a trilha de implantação.</p>}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>

    {/* ── TAB: ONBOARDING ── */}
    {/* Onboarding antigo (dependia de Licenca, sempre vazia): mantido no código, fora de uso. */}
    {ONBOARDING_ANTIGO_VISIVEL && (
      <div className="space-y-5">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: 'Total',        value: obStats.total,        color: '#6b7280' },
            { label: 'Pendentes',    value: obStats.pendentes,    color: '#6b7280' },
            { label: 'Em Andamento', value: obStats.em_andamento, color: '#1d4ed8' },
            { label: 'Concluídos',   value: obStats.concluidos,   color: '#15803d' },
          ].map(c => (
            <div key={c.label} className="ps-card rounded-xl p-4" style={{ border: '1px solid var(--t-card-border)' }}>
              <p style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>{c.label}</p>
              <p style={{ fontSize: 22, fontWeight: 700, color: c.color, marginTop: 2 }}>{c.value}</p>
            </div>
          ))}
        </div>

        <div className="flex gap-2 flex-wrap">
          {['', 'PENDENTE', 'EM_ANDAMENTO', 'CONCLUIDO', 'PAUSADO'].map(s => (
            <button key={s} onClick={() => setObFilter(s)}
              style={{ padding: '6px 12px', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer',
                border: obFilter === s ? 'none' : '1px solid var(--t-card-border)',
                background: obFilter === s ? '#286397' : 'var(--t-card-bg)',
                color: obFilter === s ? '#fff' : 'var(--t-text-muted)' }}>
              {s === '' ? 'Todos' : s.replace('_', ' ')}
            </button>
          ))}
        </div>

        {obLoading ? (
          <div style={{ textAlign: 'center', padding: 32, color: 'var(--t-text-muted)' }}>Carregando…</div>
        ) : onboardings.length === 0 ? (
          <div className="ps-card rounded-xl p-12 text-center" style={{ border: '1px solid var(--t-card-border)' }}>
            <Rocket size={40} style={{ color: 'var(--t-text-muted)', margin: '0 auto 12px' }} />
            <p style={{ color: 'var(--t-text-muted)' }}>Nenhum onboarding em andamento</p>
            <p style={{ fontSize: 12, color: 'var(--t-text-muted)', marginTop: 4 }}>Os onboardings são criados automaticamente quando uma licença é ativada</p>
          </div>
        ) : (
          <div className="space-y-3">
            {onboardings.filter(o => !obFilter || o.status === obFilter).map(ob => {
              const [cssFrag] = OB_STATUS_COLOR[ob.status]?.split(';') ?? ['color:#6b7280'];
              const styleMap = Object.fromEntries((OB_STATUS_COLOR[ob.status] || '').split(';').map(p => { const [k, v] = p.split(':'); return [k?.trim(), v?.trim()]; }));
              return (
                <div key={ob.id} className="ps-card rounded-xl overflow-hidden" style={{ border: '1px solid var(--t-card-border)' }}>
                  <div className="flex items-center gap-4 p-4 cursor-pointer" onClick={() => setObExpandido(obExpandido === ob.id ? null : ob.id)}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span style={{ fontWeight: 700, color: 'var(--t-text-primary)', fontSize: 14 }}>{ob.licenca.cliente.nome}</span>
                        {ob.licenca.cliente.empresa && <span style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>· {ob.licenca.cliente.empresa}</span>}
                        {ob.licenca.plano && <span style={{ fontSize: 11, color: 'var(--t-text-muted)', border: '1px solid var(--t-card-border)', padding: '1px 6px', borderRadius: 6 }}>{ob.licenca.plano.nome}</span>}
                      </div>
                      <p style={{ fontSize: 12, color: 'var(--t-text-muted)', marginTop: 2 }}>Iniciado em {new Date(ob.created_at).toLocaleDateString('pt-BR')}</p>
                    </div>
                    <div className="flex items-center gap-4 flex-shrink-0">
                      <div style={{ textAlign: 'right' }}>
                        <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--t-text-primary)' }}>{ob.progresso}%</p>
                        <div style={{ width: 96, background: 'var(--t-card-border)', borderRadius: 999, height: 6, marginTop: 4, overflow: 'hidden' }}>
                          <div style={{ width: `${ob.progresso}%`, height: '100%', background: ob.progresso === 100 ? '#16a34a' : '#286397' }} />
                        </div>
                      </div>
                      <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 999, ...styleMap }}>{ob.status.replace('_', ' ')}</span>
                      <span style={{ color: 'var(--t-text-muted)', fontSize: 12 }}>{obExpandido === ob.id ? '▲' : '▼'}</span>
                    </div>
                  </div>
                  {obExpandido === ob.id && (
                    <div style={{ borderTop: '1px solid var(--t-card-border)', padding: 16 }}>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {ob.etapas.map((etapa, idx) => (
                          <button key={idx} onClick={() => toggleEtapa(ob, idx)} disabled={obSaving}
                            style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 12, borderRadius: 6, cursor: 'pointer',
                              border: `1px solid ${etapa.concluido ? 'rgba(22,163,74,0.35)' : 'var(--t-card-border)'}`,
                              background: etapa.concluido ? 'rgba(22,163,74,0.10)' : 'var(--t-card-bg)', textAlign: 'left' }}>
                            <div style={{ width: 20, height: 20, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                              background: etapa.concluido ? '#16a34a' : 'transparent', border: etapa.concluido ? 'none' : '2px solid #d1d5db', color: '#fff', fontSize: 11 }}>
                              {etapa.concluido && '✓'}
                            </div>
                            <div>
                              <p style={{ fontSize: 13, fontWeight: 500, color: etapa.concluido ? '#15803d' : 'var(--t-text-primary)', textDecoration: etapa.concluido ? 'line-through' : 'none' }}>{etapa.titulo}</p>
                              {etapa.data_conclusao && <p style={{ fontSize: 11, color: '#16a34a', marginTop: 1 }}>{new Date(etapa.data_conclusao).toLocaleDateString('pt-BR')}</p>}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    )}
    </>
  );
}
