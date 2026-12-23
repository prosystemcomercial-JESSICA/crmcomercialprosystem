'use client';

// Abas da ficha do card sobre o cliente: resumo, contatos, tarefas, testes, anexos, inventário, observações e ficha do cliente.

import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import { X, Loader2, CheckCircle, Hourglass, AlertTriangle, FileText, Link2, Copy, Mail, MessageSquare, Phone } from 'lucide-react';
import { BotoesChamado, fmtDur, NOME_ESPERA } from '../Cronometro';
import { cartao, fmtDataHora, fmtData, erroDe, paraInputData, avisarCronometro, btn, Mini, rotulo, contatosDoCliente, fmtFone, os, AVISO_WPP, lerArquivo, soDigitos, NOME_MARCO, Etq } from './comum';
import { EnviarAviso } from './avisos';

/**
 * Chamados da demanda (30/10/2026, ideia da Jessica): os repasses ao desenvolvimento (Sinval) e ao N3, com rodadas
 * (devoluções), tempo com o setor e em teste; e os chamados do cliente (tarefas do cliente), num lugar só.
 */
const SIT_CHAMADO: Record<string, [string, string]> = { COM_SETOR: ['Com o setor', '#7c3aed'], EM_TESTE: ['Voltou: testar', '#286397'], FECHADO: ['Fechado', '#16a34a'] };
function ChamadosDaDemanda({ d, recarregar }: { d: any; recarregar: () => void }) {
  const chamados: any[] = d.chamados || [];
  const tarefas: any[] = d.tarefas_cliente || [];
  if (!chamados.length && !tarefas.length) return null;
  const abertos = chamados.filter(c => c.situacao !== 'FECHADO').length + tarefas.filter(t => t.status !== 'CONCLUIDA').length;
  const devol = chamados.reduce((t, c) => t + c.devolucoes, 0) + tarefas.reduce((t, x) => t + (x.devolucoes || 0), 0);
  return (
    <div style={{ ...cartao }}>
      <div style={{ padding: '10px 14px', display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <b style={{ fontSize: 13, flex: 1 }}>Chamados desta demanda</b>
        <span style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>{chamados.length + tarefas.length} aberto(s) no total · {abertos} em andamento · {devol} devolução(ões)</span>
      </div>
      {chamados.map(c => {
        const [rot, cor] = SIT_CHAMADO[c.situacao];
        return (
          <div key={c.id} style={{ padding: '10px 14px', borderTop: '1px solid var(--t-card-border)', display: 'grid', gap: 6, fontSize: 13 }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
              <b style={{ flex: 1, minWidth: 200 }}>{c.setor}: {c.motivo}</b>
              <span style={{ fontSize: 12, fontWeight: 700, color: cor }}>{rot}</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>
              Aberto em {fmtDataHora(c.aberto_em)}{c.aberto_por ? ` por ${c.aberto_por}` : ''} · {fmtDur(c.com_setor_ms)} com o setor · {fmtDur(c.em_teste_ms)} em teste
              {c.devolucoes ? ` · ${c.devolucoes} devolução(ões)` : ''}{c.fechado_em ? ` · fechado em ${fmtDataHora(c.fechado_em)}` : ''}
            </div>
            {c.rodadas.length > 1 && (
              <div style={{ display: 'grid', gap: 2, fontSize: 12, color: 'var(--t-text-secondary)' }}>
                {c.rodadas.map((r: any, k: number) => <span key={r.id}>{k + 1}ª: {fmtDataHora(r.inicio)} → {r.fim ? fmtDataHora(r.fim) : 'no setor'} · {r.motivo}{r.resposta ? ` · ✅ ${r.resposta}` : ''}</span>)}
              </div>
            )}
            {c.situacao !== 'FECHADO' && <BotoesChamado chamadoId={c.id} onFeito={recarregar} />}
          </div>
        );
      })}
      {tarefas.map(t => (
        <div key={t.id} style={{ padding: '8px 14px', borderTop: '1px solid var(--t-card-border)', display: 'flex', gap: 10, fontSize: 13, alignItems: 'baseline', flexWrap: 'wrap' }}>
          <span style={{ flex: 1, minWidth: 200 }}><b>Cliente:</b> {t.titulo}{t.bloqueia_inicio ? ' 🔒' : ''}</span>
          <span style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>pedido em {fmtData(t.created_at)}{t.enviada_em ? ` · entregue em ${fmtData(t.enviada_em)}` : ''}{t.devolucoes ? ` · ${t.devolucoes} devolução(ões)` : ''}</span>
          <span style={{ fontSize: 12, fontWeight: 700, color: t.status === 'CONCLUIDA' ? '#16a34a' : t.status === 'ENVIADA' ? '#286397' : t.vencida ? '#dc2626' : '#b45309' }}>{t.status === 'CONCLUIDA' ? 'Fechado' : t.status === 'ENVIADA' ? 'Entregue: conferir' : t.vencida ? 'Vencido' : 'Com o cliente'}</span>
        </div>
      ))}
    </div>
  );
}

export function AbaResumo({ d, gestao, recarregar }: { d: any; gestao: boolean; recarregar: () => void }) {
  const i = d.implantacao;
  const baixarPdf = async (termo: boolean) => {
    try { const r = await apiClient.baixarRelatorioImplantacao(i.id, termo); const url = URL.createObjectURL(r.data); const el = document.createElement('a'); el.href = url; el.download = termo ? `termo-de-aceite-${i.cliente_razao_social}.pdf` : `relatorio-${i.cliente_razao_social}.pdf`; el.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); }
    catch (e) { alert(erroDe(e)); }
  };
  const [prazos, setPrazos] = useState({ v: paraInputData(i.prazo_virada), f: paraInputData(i.prazo_finalizacao) });
  // Chamados internos (desenvolvimento/N3) ficam na lista de chamados; aqui só as outras paradas (cliente, processamento).
  const abertas = d.esperas.filter((e: any) => !e.fim && e.tipo !== 'PROGRAMACAO' && e.tipo !== 'N3');
  const resolver = async (eid: string) => { const r = prompt('O que foi feito para resolver? (opcional)'); if (r === null) return; try { await apiClient.resolverEspera(eid, r || undefined); avisarCronometro(); recarregar(); } catch (e) { alert(erroDe(e)); } };
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <ResumoDemanda d={d} />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button onClick={() => baixarPdf(false)} style={{ ...btn('#286397', false), minHeight: 36 }}><FileText size={13} /> Relatório final (PDF)</button>
        {i.modulo === 'IMPLANTACAO' && <button onClick={() => baixarPdf(true)} style={{ ...btn('#286397', false), minHeight: 36 }}><FileText size={13} /> Prévia do termo de aceite</button>}
        {(d.pos_venda || []).length > 0 && <span style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>Pós-implantação: {(d.pos_venda as any[]).map(p => `${p.marco}d ${p.feita_em ? (p.risco ? '⚠️' : '✓') : fmtData(p.prevista_em)}`).join(' · ')}</span>}
        {i.aceite_status && <span style={{ fontSize: 12, color: i.aceite_status === 'ASSINADO' ? '#16a34a' : i.aceite_status === 'RECUSADO' ? '#dc2626' : '#b45309' }}>Termo de aceite: {i.aceite_status === 'ASSINADO' ? `assinado em ${fmtData(i.aceite_assinado_em)}` : i.aceite_status === 'RECUSADO' ? 'recusado pelo cliente' : `aguardando assinatura desde ${fmtData(i.aceite_enviado_em)}`}</span>}
      </div>
      {d.prazo_nao_comecou && (
        <div style={{ ...cartao, padding: '10px 14px', fontSize: 13, borderColor: '#d9770655', background: '#d977060a', color: 'var(--t-text-primary)' }}>
          🔒 <b>O prazo ainda não começou:</b> o cliente não entregou os pré-requisitos (aba Tarefas do cliente). Os dias contam a partir da entrega.
        </div>
      )}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <Mini l="Executando (trabalho efetivo)" v={fmtDur(d.tempos.trabalho_ms)} />
        <Mini l="Pré-requisitos do cliente" v={fmtDur(d.tempos.esperas.PRE_REQUISITO?.ms || 0)} s={d.tempos.esperas.PRE_REQUISITO?.abertas ? 'ainda faltando' : 'antes de começar'} cor="#a16207" />
        <Mini l="Esperando o cliente" v={fmtDur(d.tempos.esperas.CLIENTE?.ms || 0)} s={`${d.tempos.esperas.CLIENTE?.qtd || 0} vez(es)`} cor="#a16207" />
        <Mini l="Com o desenvolvimento (Sinval)" v={fmtDur(d.tempos.esperas.PROGRAMACAO?.ms || 0)} s={`${d.tempos.esperas.PROGRAMACAO?.qtd || 0} repasse(s)`} cor="#7c3aed" />
        <Mini l="Com o N3" v={fmtDur(d.tempos.esperas.N3?.ms || 0)} s={`${d.tempos.esperas.N3?.qtd || 0} repasse(s)`} cor="#7c3aed" />
        <Mini l="Prazo total até agora" v={d.tempos.prazo_total_ms != null ? `${Math.floor(d.tempos.prazo_total_ms / 864e5)} dias` : '—'} />
      </div>
      {abertas.length > 0 && (
        <div style={{ ...cartao, padding: 12, borderColor: '#d9770655', background: '#d977060a' }}>
          <div style={rotulo}>Paradas agora</div>
          {abertas.map((e: any) => (
            <div key={e.id} style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 8, fontSize: 13 }}>
              <Hourglass size={14} color="#d97706" />
              <span style={{ flex: 1 }}><b>{NOME_ESPERA[e.tipo]}</b>{e.responsavel_nome ? ` (${e.responsavel_nome})` : ''}: {e.motivo}{e.o_que_resolver ? ` · Precisa: ${e.o_que_resolver}` : ''} <span style={{ color: 'var(--t-text-muted)' }}>· desde {fmtDataHora(e.inicio)}</span></span>
              {e.tipo !== 'PRE_REQUISITO' && <button onClick={() => resolver(e.id)} style={btn('#16a34a')}><CheckCircle size={12} /> Resolvido</button>}
            </div>
          ))}
        </div>
      )}
      <ChamadosDaDemanda d={d} recarregar={recarregar} />
      <div style={{ ...cartao, padding: 14, display: 'grid', gap: 10 }}>
        <div style={rotulo}>Prazos (SLA)</div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          {i.modulo !== 'SERVICO' && (
            <label style={{ fontSize: 12, color: 'var(--t-text-secondary)' }}>Virada até<br />
              <input type="date" disabled={!gestao} value={prazos.v} onChange={e => setPrazos(p => ({ ...p, v: e.target.value }))} className="ps-input" /></label>
          )}
          <label style={{ fontSize: 12, color: 'var(--t-text-secondary)' }}>{i.modulo === 'SERVICO' ? 'Concluir até' : 'Finalização até'}<br />
            <input type="date" disabled={!gestao} value={prazos.f} onChange={e => setPrazos(p => ({ ...p, f: e.target.value }))} className="ps-input" /></label>
          {gestao && <button style={btn('#286397')} onClick={async () => { try { await apiClient.ajustarPrazos(i.id, { prazo_virada: prazos.v || null, prazo_finalizacao: prazos.f || null }); recarregar(); } catch (e) { alert(erroDe(e)); } }}>Salvar prazos</button>}
        </div>
        {!gestao && <span style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>Só a gestão altera os prazos.</span>}
      </div>
      {gestao && <DesignarTecnico id={i.id} tecnicoId={i.tecnico_id} recarregar={recarregar} />}
      {gestao && i.tecnico_id && <DesignarApoio id={i.id} tecnicoId={i.tecnico_id} apoioId={i.tecnico_apoio_id} recarregar={recarregar} />}
      {gestao && <EnviarAviso implantacaoId={i.id} tecnicoId={i.tecnico_id} />}
    </div>
  );
}

// "O que fazer" no topo da Visão geral: a demanda em uma frase, o de/para e com quem falar.
function ResumoDemanda({ d }: { d: any }) {
  const r = d.resumo_demanda;
  const [copiado, setCopiado] = useState(false);
  if (!r) return null;
  const col = d.implantacao.coleta || {};
  const contato = col.decisor_telefone ? { nome: col.decisor_nome || null, fone: col.decisor_telefone } : contatosDoCliente(d)[0];
  const nomeContato = contato?.nome || d.cliente_ficha?.contato || col.contato_nome || null;
  const texto = [
    r.acao, ...r.detalhes.map(([l, v]: [string, string]) => `${l}: ${v}`),
    ...(r.grupos || []).flatMap((g: any) => ['', g.titulo.toUpperCase(), ...g.itens.map(([l, v]: [string, string]) => `${l}: ${v}`)]),
    r.aviso ? `⚠ ${r.aviso}` : null,
    contato ? `Falar com ${nomeContato || 'o responsável da loja'} · Tel: ${fmtFone(contato.fone)}` : null,
    r.autorizador ? `Autorizado por: ${r.autorizador}` : null,
    r.observacao ? `Observação da venda: ${r.observacao}` : null,
  ].filter(x => x != null).join('\n');
  const copiar = async () => { try { await navigator.clipboard.writeText(texto); setCopiado(true); setTimeout(() => setCopiado(false), 1800); } catch { alert(texto); } };
  return (
    <section style={{ display: 'grid', gap: 8 }}>
      <style>{`.pt-dl-linha{display:grid;grid-template-columns:170px 1fr;gap:16px;padding:11px 14px;align-items:baseline}@media (max-width:560px){.pt-dl-linha{grid-template-columns:1fr;gap:2px}}.pt-de-para{display:grid;grid-template-columns:1fr 1fr}@media (max-width:560px){.pt-de-para{grid-template-columns:1fr}.pt-de-para-novo{border-left:none!important;border-top:1px solid var(--t-card-border)}}`}</style>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={os.secao}>O que fazer</div>
        <button onClick={copiar} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 500, color: copiado ? '#16a34a' : '#286397', background: 'transparent', border: 'none', cursor: 'pointer', padding: '10px 4px', minHeight: 44 }}>
          {copiado ? <CheckCircle size={13} /> : <Copy size={13} />} {copiado ? 'Copiado' : 'Copiar resumo'}
        </button>
      </div>
      <div style={{ ...os.painel, overflow: 'hidden', borderColor: '#28639740' }}>
        <p style={{ margin: 0, padding: '14px 14px 12px', fontSize: 15, fontWeight: 600, lineHeight: 1.45, color: 'var(--t-text-primary)', textWrap: 'pretty' as any }}>{r.acao}</p>
        {r.detalhes.length > 0 && (
          <dl style={{ margin: 0, borderTop: `1px solid ${os.linha}` }}>
            {r.detalhes.map(([l, v]: [string, string], k: number) => (
              <div key={k} className="pt-dl-linha" style={{ borderTop: k ? `1px solid ${os.linha}` : 'none' }}>
                <dt style={os.rotulo}>{l}</dt>
                <dd style={{ ...os.valor, margin: 0, wordBreak: 'break-word', fontVariantNumeric: 'tabular-nums' }}>{v}</dd>
              </div>
            ))}
          </dl>
        )}
        {(r.grupos || []).length > 0 && (
          <div className="pt-de-para" style={{ borderTop: `1px solid ${os.linha}` }}>
            {r.grupos.map((g: any, gi: number) => {
              const novo = gi > 0;
              return (
                <div key={gi} style={{ padding: '12px 14px', display: 'grid', gap: 8, alignContent: 'start', background: novo ? '#28639708' : 'transparent', borderLeft: novo ? `1px solid ${os.linha}` : 'none' }} className={novo ? 'pt-de-para-novo' : undefined}>
                  <div style={{ ...os.secao, color: novo ? '#286397' : 'var(--t-text-secondary)' }}>{g.titulo}</div>
                  <dl style={{ margin: 0, display: 'grid', gap: 8 }}>
                    {g.itens.map(([l, v]: [string, string], k: number) => (
                      <div key={k}>
                        <dt style={os.rotulo}>{l}</dt>
                        <dd style={{ margin: 0, fontSize: 14, fontWeight: novo ? 600 : 500, lineHeight: 1.45, color: novo ? 'var(--t-text-primary)' : 'var(--t-text-secondary)', wordBreak: 'break-word', fontVariantNumeric: 'tabular-nums' }}>{v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              );
            })}
          </div>
        )}
        {r.aviso && <div style={{ borderTop: `1px solid ${os.linha}`, padding: '10px 14px', fontSize: 13, color: '#b45309', display: 'flex', gap: 8, alignItems: 'center' }}><AlertTriangle size={14} /> {r.aviso}</div>}
        <div style={{ borderTop: `1px solid ${os.linha}` }}>
          {contato
            ? <LinhaContato papel={col.decisor_telefone ? 'Falar com · responsável da empresa' : 'Falar com'} nome={nomeContato} fone={contato.fone} />
            : <div style={{ padding: 14, fontSize: 13, color: '#b45309' }}>Cliente sem telefone cadastrado: confira a ficha do cliente.</div>}
        </div>
        {(r.autorizador || r.observacao) && (
          <div style={{ borderTop: `1px solid ${os.linha}`, padding: '11px 14px', display: 'grid', gap: 6 }}>
            {r.autorizador && <div style={{ fontSize: 13, color: 'var(--t-text-secondary)' }}><span style={os.rotulo}>Autorizado por </span>{r.autorizador}</div>}
            {r.observacao && <div style={{ fontSize: 13, lineHeight: 1.55, color: 'var(--t-text-secondary)', whiteSpace: 'pre-wrap' }}><span style={{ ...os.rotulo, display: 'block', marginBottom: 2 }}>Observação da venda</span>{r.observacao}</div>}
          </div>
        )}
      </div>
    </section>
  );
}

// Gestão escolhe o técnico responsável: só depois disso o card aparece no Quadro dele.
// A lista vem dos usuários ativos com cargo técnico (cadastrou, já aparece aqui).
export function DesignarTecnico({ id, tecnicoId, recarregar, embutido }: { id: string; tecnicoId?: string | null; recarregar: () => void; embutido?: boolean }) {
  const [tecnicos, setTecnicos] = useState<any[]>([]);
  // Com a carga de cada um (só a supervisão recebe os números), para designar com justiça.
  useEffect(() => { apiClient.getTecnicosImplantacao(true).then(r => setTecnicos(r.data.data || [])).catch(() => {}); }, []);
  const designar = async (tid: string) => {
    if (!tid) return;
    try {
      const r = await apiClient.designarTecnico(id, tid);
      recarregar();
      const w = r.data?.aviso_whatsapp;
      if (w && AVISO_WPP[w]) alert(AVISO_WPP[w]);
    } catch (e) { alert(erroDe(e)); }
  };
  const carga = (t: any) => (t.ativas == null ? '' : ` · ${t.ativas} ativas${t.em_virada ? ` · ${t.em_virada} em virada` : ''} · ${t.horas_mes}h no mês`);
  const seletor = (
    <select value={tecnicoId || ''} onChange={e => designar(e.target.value)} className="ps-input" style={{ width: 'auto', maxWidth: '100%', minHeight: 40 }}>
      <option value="">Escolha o técnico…</option>
      {tecnicos.map(t => <option key={t.id} value={t.id}>{t.nome}{carga(t)}</option>)}
    </select>
  );
  if (embutido) return seletor;
  return (
    <div style={{ ...cartao, padding: 14, display: 'grid', gap: 8 }}>
      <div style={rotulo}>Técnico responsável</div>
      {seletor}
    </div>
  );
}

// Técnico de apoio (pedido da Jessica, 08/12/2026): trabalha junto com o responsável no card, vê o card e recebe os avisos.
function DesignarApoio({ id, tecnicoId, apoioId, recarregar }: { id: string; tecnicoId?: string | null; apoioId?: string | null; recarregar: () => void }) {
  const [tecnicos, setTecnicos] = useState<any[]>([]);
  useEffect(() => { apiClient.getTecnicosImplantacao(true).then(r => setTecnicos(r.data.data || [])).catch(() => {}); }, []);
  const salvar = async (tid: string) => {
    try {
      const r = await apiClient.designarApoio(id, tid || null);
      recarregar();
      const w = r.data?.aviso_whatsapp;
      if (w && AVISO_WPP[w]) alert(AVISO_WPP[w]);
    } catch (e) { alert(erroDe(e)); }
  };
  const carga = (t: any) => (t.ativas == null ? '' : ` · ${t.ativas} ativas${t.em_virada ? ` · ${t.em_virada} em virada` : ''} · ${t.horas_mes}h no mês`);
  return (
    <div style={{ ...cartao, padding: 14, display: 'grid', gap: 8 }}>
      <div style={rotulo}>Técnico de apoio</div>
      <select value={apoioId || ''} onChange={e => salvar(e.target.value)} className="ps-input" style={{ width: 'auto', maxWidth: '100%', minHeight: 40 }}>
        <option value="">Sem apoio</option>
        {tecnicos.filter(t => t.id !== tecnicoId).map(t => <option key={t.id} value={t.id}>{t.nome}{carga(t)}</option>)}
      </select>
      <span style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>Trabalha junto com o responsável: vê o card, mexe nele e recebe os avisos.</span>
    </div>
  );
}

/** Tarefas do cliente: o que a loja precisa entregar; o cliente envia pela página de acompanhamento. */
export function AbaTarefasCliente({ d, recarregar }: { d: any; recarregar: () => void }) {
  const i = d.implantacao;
  const lista: any[] = d.tarefas_cliente || [];
  const NOVA = { titulo: '', descricao: '', prazo: '', exige_arquivo: true, bloqueia_inicio: false };
  const [nova, setNova] = useState(NOVA);
  const [ocupado, setOcupado] = useState(false);
  const run = async (f: () => Promise<any>) => { setOcupado(true); try { await f(); recarregar(); } catch (e) { alert(erroDe(e)); } finally { setOcupado(false); } };
  const bloqueantes = lista.filter(t => t.bloqueia_inicio);
  const faltam = bloqueantes.filter(t => t.status === 'PENDENTE');
  const baixar = async (t: any) => {
    try {
      const r = await apiClient.baixarArquivoTarefaCliente(t.id);
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a'); a.href = url; a.download = t.arquivo_nome || 'arquivo'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) { alert(erroDe(e)); }
  };
  const devolver = (t: any) => { const m = prompt(`O que o cliente precisa corrigir em "${t.titulo}"? Ele recebe esta mensagem no WhatsApp.`); if (m && m.trim().length >= 3) run(() => apiClient.acaoTarefaCliente(t.id, 'DEVOLVER', m.trim())); };
  const STATUS: Record<string, [string, string]> = { PENDENTE: ['Aguardando o cliente', '#b45309'], ENVIADA: ['Enviado, conferir', '#286397'], CONCLUIDA: ['Conferido', '#16a34a'] };
  return (
    <div style={{ display: 'grid', gap: 16, maxWidth: 820 }}>
      <div style={{ fontSize: 13, color: 'var(--t-text-secondary)', lineHeight: 1.5 }}>
        O cliente vê esta lista na página de acompanhamento, em "O que precisamos de você", e envia por lá. Ele é avisado no WhatsApp e lembrado a cada 2 dias úteis depois do prazo (até 3 vezes). Enquanto houver item vencido, o card fica em espera "Cliente".
        Itens marcados com <b>Impede começar</b> são pré-requisitos: o prazo da demanda só começa a contar quando o cliente entregar todos.
      </div>
      {bloqueantes.length > 0 && (
        <div style={{ ...cartao, padding: '10px 14px', fontSize: 13, borderColor: faltam.length ? '#d9770655' : '#16a34a55', background: faltam.length ? '#d977060a' : '#16a34a0a', color: 'var(--t-text-primary)' }}>
          {faltam.length
            ? <><b>O prazo ainda não começou.</b> Falta o cliente entregar: {faltam.map(t => t.titulo).join('; ')}.</>
            : <><b>Pré-requisitos entregues.</b> O prazo conta a partir da última entrega.</>}
        </div>
      )}
      {lista.length === 0 ? (
        <div style={{ ...cartao, padding: 16, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span style={{ flex: 1, minWidth: 200, fontSize: 13, color: 'var(--t-text-muted)' }}>Nenhum item pedido ao cliente ainda.</span>
          {i.modulo === 'IMPLANTACAO' && <button disabled={ocupado} onClick={() => run(() => apiClient.criarTarefaCliente(i.id, { padrao: true }))} style={{ ...btn('#286397'), minHeight: 36 }}>Pedir os itens padrão</button>}
        </div>
      ) : (
        <div style={{ ...cartao }}>
          {lista.map((t, k) => {
            const [rot, cor] = STATUS[t.status] || [t.status, 'var(--t-text-muted)'];
            return (
              <div key={t.id} style={{ padding: '12px 14px', borderTop: k ? '1px solid var(--t-card-border)' : 'none', display: 'grid', gap: 6 }}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
                  <span style={{ flex: 1, minWidth: 220, fontSize: 14, fontWeight: 600, color: 'var(--t-text-primary)' }}>{t.titulo}</span>
                  {t.bloqueia_inicio && <span title="Pré-requisito: o prazo só começa quando o cliente entregar" style={{ fontSize: 11, fontWeight: 700, color: '#b45309', background: '#b4530914', padding: '2px 6px', borderRadius: 4 }}>🔒 Impede começar</span>}
                  <span style={{ fontSize: 12, fontWeight: 600, color: t.vencida ? '#dc2626' : cor }}>{t.vencida ? 'Vencida' : rot}</span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>
                  {t.prazo ? `Prazo ${fmtData(t.prazo)}` : 'Sem prazo'}{t.lembretes > 1 ? ` · ${t.lembretes - 1} lembrete(s)` : t.lembretes === 1 ? ' · cliente avisado' : ' · aviso sai no próximo horário comercial'}
                  {t.enviada_em ? ` · enviado em ${fmtDataHora(t.enviada_em)}` : ''}{t.devolvida_motivo && t.status === 'PENDENTE' ? ` · devolvido: ${t.devolvida_motivo}` : ''}
                </div>
                {t.resposta_texto && <div style={{ fontSize: 13, color: 'var(--t-text-primary)', whiteSpace: 'pre-wrap' }}>{t.resposta_texto}</div>}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {t.tem_arquivo && <button onClick={() => baixar(t)} style={{ ...btn('#286397', false), minHeight: 32 }}><FileText size={12} /> {t.arquivo_nome || 'Baixar arquivo'}</button>}
                  {t.status === 'ENVIADA' && <button disabled={ocupado} onClick={() => run(() => apiClient.acaoTarefaCliente(t.id, 'CONCLUIR'))} style={{ ...btn('#16a34a'), minHeight: 32 }}><CheckCircle size={12} /> Conferido</button>}
                  {t.status === 'ENVIADA' && <button disabled={ocupado} onClick={() => devolver(t)} style={{ ...btn('#b45309', false), minHeight: 32 }}>Pedir para reenviar</button>}
                  {t.status === 'CONCLUIDA' && <button disabled={ocupado} onClick={() => run(() => apiClient.acaoTarefaCliente(t.id, 'REABRIR'))} style={{ ...btn('#64748b', false), minHeight: 32 }}>Reabrir</button>}
                  {t.status !== 'CONCLUIDA' && <button disabled={ocupado} onClick={() => confirm(`Remover "${t.titulo}"?`) && run(() => apiClient.acaoTarefaCliente(t.id, 'EXCLUIR'))} style={{ ...btn('#64748b', false), minHeight: 32 }}>Remover</button>}
                  <button disabled={ocupado} onClick={() => run(() => apiClient.acaoTarefaCliente(t.id, t.bloqueia_inicio ? 'NAO_BLOQUEIA' : 'BLOQUEIA'))} style={{ ...btn('#b45309', false), minHeight: 32 }}
                    title={t.bloqueia_inicio ? 'O prazo deixa de esperar por este item' : 'O prazo só começa quando o cliente entregar este item'}>{t.bloqueia_inicio ? 'Não impede começar' : 'Impede começar'}</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {i.modulo === 'IMPLANTACAO' && !lista.some(t => t.titulo === 'Lista de quem vai usar o sistema') && (
        <div style={{ ...cartao, padding: 14, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span style={{ flex: 1, minWidth: 220, fontSize: 13, color: 'var(--t-text-secondary)', lineHeight: 1.5 }}>
            <b style={{ color: 'var(--t-text-primary)' }}>Lista de usuários.</b> Depois do primeiro contato, peça ao cliente: ele recebe no WhatsApp um formulário para preencher nome e função de cada pessoa, e a resposta chega aqui, uma pessoa por linha.
          </span>
          <button disabled={ocupado} onClick={() => run(() => apiClient.criarTarefaCliente(i.id, { lista_usuarios: true }))} style={{ ...btn('#286397'), minHeight: 36 }}>Pedir a lista de usuários</button>
        </div>
      )}
      <div style={{ ...cartao, padding: 14, display: 'grid', gap: 8 }}>
        <div style={rotulo}>Pedir mais um item ao cliente</div>
        <input value={nova.titulo} onChange={e => setNova(p => ({ ...p, titulo: e.target.value }))} placeholder="O que o cliente precisa enviar (ex.: planilha de preços)" className="ps-input w-full" style={{ minHeight: 40 }} />
        <input value={nova.descricao} onChange={e => setNova(p => ({ ...p, descricao: e.target.value }))} placeholder="Explicação para o cliente (opcional)" className="ps-input w-full" style={{ minHeight: 40 }} />
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ fontSize: 12, color: 'var(--t-text-secondary)' }}>Prazo <input type="date" value={nova.prazo} onChange={e => setNova(p => ({ ...p, prazo: e.target.value }))} className="ps-input" style={{ minHeight: 36 }} /></label>
          <label style={{ fontSize: 13, color: 'var(--t-text-secondary)', display: 'inline-flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={nova.exige_arquivo} onChange={e => setNova(p => ({ ...p, exige_arquivo: e.target.checked }))} /> Precisa de arquivo</label>
          <label title="Sem isto o técnico não consegue começar (ex.: equipamento, certificado, contador). O prazo só conta depois da entrega." style={{ fontSize: 13, color: 'var(--t-text-secondary)', display: 'inline-flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={nova.bloqueia_inicio} onChange={e => setNova(p => ({ ...p, bloqueia_inicio: e.target.checked }))} /> Impede começar (o prazo espera a entrega)</label>
          <button disabled={ocupado || nova.titulo.trim().length < 3} onClick={() => run(async () => { await apiClient.criarTarefaCliente(i.id, { titulo: nova.titulo.trim(), descricao: nova.descricao.trim() || undefined, prazo: nova.prazo || undefined, exige_arquivo: nova.exige_arquivo, bloqueia_inicio: nova.bloqueia_inicio || undefined }); setNova(NOVA); })}
            style={{ ...btn('#286397'), minHeight: 36, opacity: nova.titulo.trim().length < 3 ? 0.5 : 1 }}>Adicionar</button>
        </div>
      </div>
    </div>
  );
}

/** Testes de conversão: conferir cada cadastro convertido. Na conversão, pendente ou divergente trava a virada. */
export function AbaTestes({ d, recarregar }: { d: any; recarregar: () => void }) {
  const i = d.implantacao;
  const testes: any[] = d.testes || [];
  const [novo, setNovo] = useState('');
  const [obs, setObs] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState<string | null>(null);
  const salvar = async (t: any, resultado: string) => {
    const o = (obs[t.id] ?? t.observacao ?? '').trim();
    if (resultado === 'DIVERGENTE' && !o) return alert('Conte qual foi a divergência no campo de observação.');
    setOcupado(t.id);
    try { await apiClient.atualizarTesteConversao(t.id, { resultado, observacao: o || undefined }); recarregar(); } catch (e) { alert(erroDe(e)); } finally { setOcupado(null); }
  };
  const R: Record<string, [string, string]> = { PENDENTE: ['Sem conferir', '#b45309'], OK: ['Ok', '#16a34a'], DIVERGENTE: ['Divergência', '#dc2626'], NAO_APLICA: ['Não se aplica', '#64748b'] };
  const pend = testes.filter(t => t.resultado === 'PENDENTE').length, div = testes.filter(t => t.resultado === 'DIVERGENTE').length;
  return (
    <div style={{ display: 'grid', gap: 14, maxWidth: 820 }}>
      <div style={{ fontSize: 13, color: 'var(--t-text-secondary)', lineHeight: 1.5 }}>
        Confira no sistema novo se cada cadastro veio certo do sistema anterior. {i.tipo_base === 'CONVERSAO' ? <b style={{ color: pend || div ? '#b45309' : '#16a34a' }}>{pend || div ? `A virada só libera com tudo conferido (${pend} sem conferir, ${div} com divergência).` : 'Tudo conferido: a virada está liberada por aqui.'}</b> : 'No banco zerado, os testes são opcionais.'}
      </div>
      <div style={{ ...cartao }}>
        {testes.length === 0 && <div style={{ padding: 14, fontSize: 13, color: 'var(--t-text-muted)' }}>Nenhum teste ainda. Eles são criados quando o técnico é designado; adicione abaixo se precisar.</div>}
        {testes.map((t, k) => {
          const [rot, cor] = R[t.resultado] || [t.resultado, 'var(--t-text-muted)'];
          return (
            <div key={t.id} style={{ padding: '12px 14px', borderTop: k ? '1px solid var(--t-card-border)' : 'none', display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
                <span style={{ flex: 1, minWidth: 160, fontSize: 14, fontWeight: 600, color: 'var(--t-text-primary)' }}>{t.item}</span>
                <span style={{ fontSize: 12, fontWeight: 600, color: cor }}>{rot}{t.testado_por && t.resultado !== 'PENDENTE' ? ` · ${String(t.testado_por).split(' ')[0]} ${fmtData(t.testado_em)}` : ''}</span>
              </div>
              <input value={obs[t.id] ?? t.observacao ?? ''} onChange={e => setObs(p => ({ ...p, [t.id]: e.target.value }))} placeholder="Observação (obrigatória se houver divergência)" className="ps-input w-full" style={{ minHeight: 36, fontSize: 13 }} />
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {([['OK', 'Ok', '#16a34a'], ['DIVERGENTE', 'Divergência', '#dc2626'], ['NAO_APLICA', 'Não se aplica', '#64748b'], ['PENDENTE', 'Reabrir', '#64748b']] as [string, string, string][]).filter(([k2]) => k2 !== t.resultado && !(k2 === 'PENDENTE' && t.resultado === 'PENDENTE')).map(([k2, l, c]) => (
                  <button key={k2} disabled={ocupado === t.id} onClick={() => salvar(t, k2)} style={{ ...btn(c, k2 === 'OK'), minHeight: 32 }}>{l}</button>
                ))}
                {t.resultado === 'PENDENTE' && <button onClick={() => confirm(`Remover o teste "${t.item}"?`) && apiClient.atualizarTesteConversao(t.id, { excluir: true }).then(recarregar).catch(e => alert(erroDe(e)))} style={{ ...btn('#64748b', false), minHeight: 32 }}>Remover</button>}
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <input value={novo} onChange={e => setNovo(e.target.value)} placeholder="Novo teste (ex.: Convênios)" className="ps-input" style={{ flex: 1, minHeight: 40 }} />
        <button disabled={novo.trim().length < 2} onClick={async () => { try { await apiClient.criarTesteConversao(i.id, novo.trim()); setNovo(''); recarregar(); } catch (e) { alert(erroDe(e)); } }} style={{ ...btn('#286397'), minHeight: 40, opacity: novo.trim().length < 2 ? 0.5 : 1 }}>Adicionar</button>
      </div>
    </div>
  );
}

/** Arquivos e links do card (planilhas, prints, documentos). Arquivo até 15 MB. */
export function AbaAnexos({ d, recarregar }: { d: any; recarregar: () => void }) {
  const i = d.implantacao;
  const lista: any[] = d.anexos || [];
  const [link, setLink] = useState({ nome: '', url: '' });
  const [enviando, setEnviando] = useState(false);
  const enviarArquivo = async (f: File) => {
    if (f.size > 15 * 1024 * 1024) return alert('O arquivo passa de 15 MB. Envie compactado (.zip) ou como link.');
    setEnviando(true);
    try { await apiClient.anexarImplantacao(i.id, { nome: f.name, arquivo: await lerArquivo(f) }); recarregar(); } catch (e) { alert(erroDe(e)); } finally { setEnviando(false); }
  };
  const baixar = async (a: any) => {
    try { const r = await apiClient.baixarAnexoImplantacao(a.id); const url = URL.createObjectURL(r.data); const el = document.createElement('a'); el.href = url; el.download = a.nome; el.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); } catch (e) { alert(erroDe(e)); }
  };
  return (
    <div style={{ display: 'grid', gap: 14, maxWidth: 820 }}>
      <div style={{ ...cartao }}>
        {lista.length === 0 && <div style={{ padding: 14, fontSize: 13, color: 'var(--t-text-muted)' }}>Nenhum arquivo ou link ainda.</div>}
        {lista.map((a, k) => (
          <div key={a.id} style={{ padding: '10px 14px', borderTop: k ? '1px solid var(--t-card-border)' : 'none', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            {a.tipo === 'LINK' ? <Link2 size={15} color="#286397" /> : <FileText size={15} color="#286397" />}
            <div style={{ flex: 1, minWidth: 180 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--t-text-primary)', wordBreak: 'break-word' }}>{a.nome}{a.tela_suporte ? <span style={{ fontSize: 11, color: 'var(--t-text-muted)', fontWeight: 500 }}> · tela do Suporte</span> : null}</div>
              <div style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>{a.enviado_por ? `${String(a.enviado_por).split(' ')[0]} · ` : ''}{fmtDataHora(a.created_at)}{a.descricao ? ` · ${a.descricao}` : ''}</div>
            </div>
            {a.tipo === 'LINK' ? <a href={a.url} target="_blank" rel="noreferrer" style={{ ...btn('#286397', false), minHeight: 32, textDecoration: 'none' }}>Abrir</a>
              : <button onClick={() => baixar(a)} style={{ ...btn('#286397', false), minHeight: 32 }}>Baixar</button>}
            {!a.tela_suporte && <button aria-label="Remover" onClick={() => confirm(`Remover "${a.nome}"?`) && apiClient.removerAnexoImplantacao(a.id).then(recarregar).catch(e => alert(erroDe(e)))} style={{ ...btn('#64748b', false), minHeight: 32 }}><X size={12} /></button>}
          </div>
        ))}
      </div>
      <div style={{ ...cartao, padding: 14, display: 'grid', gap: 10 }}>
        <div style={rotulo}>Adicionar</div>
        <label style={{ ...btn('#286397'), minHeight: 40, justifySelf: 'start', cursor: enviando ? 'wait' : 'pointer', opacity: enviando ? 0.6 : 1 }}>
          {enviando ? 'Enviando…' : 'Escolher arquivo (até 15 MB)'}
          <input type="file" disabled={enviando} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) enviarArquivo(f); }} style={{ display: 'none' }} />
        </label>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input value={link.nome} onChange={e => setLink(p => ({ ...p, nome: e.target.value }))} placeholder="Nome do link" className="ps-input" style={{ flex: '1 1 160px', minHeight: 40 }} />
          <input value={link.url} onChange={e => setLink(p => ({ ...p, url: e.target.value }))} placeholder="https://…" className="ps-input" style={{ flex: '2 1 240px', minHeight: 40 }} />
          <button disabled={!link.nome.trim() || !/^https?:\/\//.test(link.url.trim())} onClick={async () => { try { await apiClient.anexarImplantacao(i.id, { nome: link.nome.trim(), link: link.url.trim() }); setLink({ nome: '', url: '' }); recarregar(); } catch (e) { alert(erroDe(e)); } }}
            style={{ ...btn('#286397', false), minHeight: 40 }}>Adicionar link</button>
        </div>
      </div>
    </div>
  );
}

const TIPOS_EQUIPAMENTO = ['Servidor', 'Caixa (PDV)', 'Terminal', 'Impressora NFC-e', 'Impressora de etiquetas', 'Balança', 'TEF / Pinpad', 'Gaveta', 'Leitor de código', 'Roteador / rede', 'Outro'];
/** Inventário técnico da loja: fica no cliente e aparece também nos tickets do suporte. Sem senhas. */
export function AbaInventario({ d }: { d: any }) {
  const i = d.implantacao;
  const [inv, setInv] = useState<{ itens: any[]; versao_sistema: string; observacoes: string } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [ok, setOk] = useState(false);
  useEffect(() => { apiClient.getInventarioImplantacao(i.id).then(r => { const x = r.data.data; setInv({ itens: x?.itens || [], versao_sistema: x?.versao_sistema || '', observacoes: x?.observacoes || '' }); }).catch(e => alert(erroDe(e))); }, [i.id]);
  if (!inv) return <div style={{ padding: 20 }}><Loader2 size={16} className="animate-spin" /></div>;
  const set = (k: number, campo: string, v: string) => setInv(p => p && ({ ...p, itens: p.itens.map((x, j) => (j === k ? { ...x, [campo]: v } : x)) }));
  const daColeta = () => {
    const c = i.coleta || {};
    const itens: any[] = [{ tipo: 'Servidor', descricao: '', acesso_remoto: '', observacao: '' }];
    const caixas = Math.min(20, Number(String(c.caixas || '').replace(/\D/g, '')) || 0);
    for (let k = 1; k <= caixas; k++) itens.push({ tipo: 'Caixa (PDV)', descricao: `Caixa ${k}`, acesso_remoto: '', observacao: '' });
    if (c.impressora_nfce) itens.push({ tipo: 'Impressora NFC-e', descricao: String(c.impressora_nfce), acesso_remoto: '', observacao: '' });
    if (c.balanca === 'Sim') itens.push({ tipo: 'Balança', descricao: '', acesso_remoto: '', observacao: '' });
    if (c.gaveta === 'Sim') itens.push({ tipo: 'Gaveta', descricao: '', acesso_remoto: '', observacao: '' });
    if (c.etiquetas === 'Sim') itens.push({ tipo: 'Impressora de etiquetas', descricao: '', acesso_remoto: '', observacao: '' });
    if (c.tef && !/n[aã]o/i.test(String(c.tef))) itens.push({ tipo: 'TEF / Pinpad', descricao: String(c.tef), acesso_remoto: '', observacao: '' });
    setInv(p => p && ({ ...p, itens }));
  };
  const salvar = async () => {
    setSalvando(true);
    try { await apiClient.salvarInventarioImplantacao(i.id, { itens: inv.itens.filter(x => x.tipo), versao_sistema: inv.versao_sistema.trim() || undefined, observacoes: inv.observacoes.trim() || undefined }); setOk(true); setTimeout(() => setOk(false), 2000); }
    catch (e) { alert(erroDe(e)); } finally { setSalvando(false); }
  };
  return (
    <div style={{ display: 'grid', gap: 14, maxWidth: 900 }}>
      <div style={{ fontSize: 13, color: 'var(--t-text-secondary)', lineHeight: 1.5 }}>Equipamentos da loja e IDs de acesso remoto (AnyDesk, TeamViewer). Fica no cliente: o suporte vê nos tickets depois da implantação. <b style={{ color: 'var(--t-text-primary)' }}>Nunca anote senhas aqui.</b></div>
      <div style={{ ...cartao, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 680 }}>
          <thead><tr style={{ borderBottom: '1px solid var(--t-card-border)' }}>{['Equipamento', 'Descrição / modelo', 'ID de acesso remoto', 'Observação', ''].map(h => <th key={h} style={{ textAlign: 'left', padding: '8px 10px', fontSize: 12, fontWeight: 600, color: 'var(--t-text-secondary)' }}>{h}</th>)}</tr></thead>
          <tbody>
            {inv.itens.map((x, k) => (
              <tr key={k} style={{ borderTop: '1px solid var(--t-card-border)' }}>
                <td style={{ padding: 6 }}><select value={x.tipo} onChange={e => set(k, 'tipo', e.target.value)} className="ps-input" style={{ minHeight: 36, width: '100%' }}>{TIPOS_EQUIPAMENTO.map(t => <option key={t}>{t}</option>)}</select></td>
                <td style={{ padding: 6 }}><input value={x.descricao} onChange={e => set(k, 'descricao', e.target.value)} className="ps-input w-full" style={{ minHeight: 36 }} /></td>
                <td style={{ padding: 6 }}><input value={x.acesso_remoto} onChange={e => set(k, 'acesso_remoto', e.target.value)} placeholder="ex.: 123 456 789" className="ps-input w-full" style={{ minHeight: 36, fontVariantNumeric: 'tabular-nums' }} /></td>
                <td style={{ padding: 6 }}><input value={x.observacao} onChange={e => set(k, 'observacao', e.target.value)} className="ps-input w-full" style={{ minHeight: 36 }} /></td>
                <td style={{ padding: 6 }}><button aria-label="Remover linha" onClick={() => setInv(p => p && ({ ...p, itens: p.itens.filter((_, j) => j !== k) }))} style={{ ...btn('#64748b', false), minHeight: 32 }}><X size={12} /></button></td>
              </tr>
            ))}
            {inv.itens.length === 0 && <tr><td colSpan={5} style={{ padding: 14, fontSize: 13, color: 'var(--t-text-muted)' }}>Nenhum equipamento. {i.coleta ? 'Comece pela ficha de coleta.' : ''}</td></tr>}
          </tbody>
        </table>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button onClick={() => setInv(p => p && ({ ...p, itens: [...p.itens, { tipo: 'Caixa (PDV)', descricao: '', acesso_remoto: '', observacao: '' }] }))} style={{ ...btn('#286397', false), minHeight: 36 }}>+ Equipamento</button>
        {inv.itens.length === 0 && i.coleta && <button onClick={daColeta} style={{ ...btn('#286397', false), minHeight: 36 }}>Preencher pela ficha de coleta</button>}
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <label style={{ fontSize: 12, color: 'var(--t-text-secondary)', display: 'grid', gap: 4, flex: '0 1 220px' }}>Versão do Prosystem instalada<input value={inv.versao_sistema} onChange={e => setInv(p => p && ({ ...p, versao_sistema: e.target.value }))} className="ps-input" style={{ minHeight: 40 }} /></label>
        <label style={{ fontSize: 12, color: 'var(--t-text-secondary)', display: 'grid', gap: 4, flex: '1 1 300px' }}>Observações (rede, backup, particularidades)<input value={inv.observacoes} onChange={e => setInv(p => p && ({ ...p, observacoes: e.target.value }))} className="ps-input" style={{ minHeight: 40 }} /></label>
      </div>
      <div><button disabled={salvando} onClick={salvar} style={{ ...btn('#286397'), minHeight: 40 }}>{salvando ? 'Salvando…' : ok ? 'Salvo' : 'Salvar inventário'}</button></div>
    </div>
  );
}

/** Botão de ícone redondo (44px de toque) para ligar / WhatsApp. */
function AcaoContato({ href, titulo, children, externo }: { href: string; titulo: string; children: React.ReactNode; externo?: boolean }) {
  return (
    <a href={href} title={titulo} aria-label={titulo} {...(externo ? { target: '_blank', rel: 'noreferrer' } : {})} className="pt-acao-contato"
      style={{ width: 36, height: 36, borderRadius: 999, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: `1px solid ${os.linha}`, color: 'var(--t-text-secondary)', textDecoration: 'none', position: 'relative' }}>
      {children}
    </a>
  );
}

function LinhaContato({ papel, nome, fone, acao }: { papel: string; nome: string | null; fone: string | null; acao?: React.ReactNode }) {
  const n = soDigitos(fone), wa = n.length >= 10 ? (n.startsWith('55') ? n : `55${n}`) : null;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', minHeight: 56 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={os.rotulo}>{papel}</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--t-text-primary)' }}>{nome || 'Sem nome'}</span>
          {n ? <a href={`tel:${n}`} style={{ fontSize: 15, fontWeight: 600, color: '#286397', textDecoration: 'none', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{fmtFone(fone)}</a>
            : <span style={{ fontSize: 13, color: '#b45309' }}>sem telefone</span>}
        </div>
      </div>
      {acao}
      {n && <AcaoContato href={`tel:${n}`} titulo="Ligar"><Phone size={15} /></AcaoContato>}
      {wa && <AcaoContato href={`https://wa.me/${wa}`} titulo="WhatsApp" externo><MessageSquare size={15} color="#16a34a" /></AcaoContato>}
    </div>
  );
}

/** Faixa de contatos do card: decisor (informado pela supervisão) e contato do dia a dia, prontos para discar. */
export function PainelContatos({ d, gestao, recarregar }: { d: any; gestao: boolean; recarregar: () => void }) {
  const col = d.implantacao.coleta || {};
  const contatos = contatosDoCliente(d);
  const principal = contatos[0];
  const nomeContato = principal?.nome || d.cliente_ficha?.contato || col.contato_nome || null;
  const temDecisor = !!(col.decisor_nome || col.decisor_telefone);
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState(col.decisor_nome || '');
  const [fone, setFone] = useState(col.decisor_telefone || '');
  const salvar = async () => {
    try { await apiClient.salvarDecisorImplantacao(d.implantacao.id, nome.trim(), fone.trim()); setEditando(false); recarregar(); } catch (e) { alert(erroDe(e)); }
  };
  const editar = () => { setNome(col.decisor_nome || ''); setFone(col.decisor_telefone || ''); setEditando(true); };
  const linkEditar = (txt: string) => <button onClick={editar} style={{ fontSize: 12, fontWeight: 500, color: '#286397', background: 'transparent', border: 'none', cursor: 'pointer', padding: '10px 4px' }}>{txt}</button>;
  return (
    <div style={{ ...os.painel, overflow: 'hidden' }}>
      <style>{`.pt-acao-contato{transition:background-color .15s,border-color .15s,transform .12s}.pt-acao-contato:hover{background:var(--t-content-bg);border-color:#28639755}.pt-acao-contato:active{transform:scale(.96)}.pt-acao-contato::after{content:'';position:absolute;inset:-4px}`}</style>
      {editando ? (
        <div style={{ padding: 14, display: 'grid', gap: 10 }}>
          <div style={os.rotulo}>Responsável da empresa (decisor)</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input value={nome} onChange={e => setNome(e.target.value)} placeholder="Nome" className="ps-input" style={{ flex: '1 1 200px', minHeight: 40 }} autoFocus />
            <input value={fone} onChange={e => setFone(e.target.value)} placeholder="Telefone" inputMode="tel" className="ps-input" style={{ flex: '1 1 160px', minHeight: 40 }} />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={salvar} style={{ ...btn('#286397'), minHeight: 36 }}>Salvar</button>
            <button onClick={() => setEditando(false)} style={{ ...btn('#64748b', false), minHeight: 36, border: `1px solid ${os.linha}` }}>Cancelar</button>
          </div>
        </div>
      ) : temDecisor ? (
        <LinhaContato papel="Decisor · responsável da empresa" nome={col.decisor_nome} fone={col.decisor_telefone} acao={gestao ? linkEditar('Editar') : undefined} />
      ) : gestao ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '4px 14px', minHeight: 48 }}>
          <span style={{ fontSize: 13, color: 'var(--t-text-muted)' }}>Decisor da empresa não informado</span>
          {linkEditar('Informar decisor')}
        </div>
      ) : null}
      {(temDecisor || gestao || editando) && <div style={{ height: 1, background: os.linha }} />}
      {principal
        ? <LinhaContato papel={contatos.length > 1 ? `Contato · +${contatos.length - 1} número(s) na ficha` : 'Contato'} nome={nomeContato} fone={principal.fone} />
        : <div style={{ padding: '14px', fontSize: 13, color: '#b45309' }}>{nomeContato ? `${nomeContato}: sem telefone cadastrado` : 'Cliente sem contato cadastrado'}</div>}
    </div>
  );
}

// ─── Observações do card: compartilhadas (técnico + supervisão) e pessoais (só minhas) ───

export function AbaObservacoes({ id }: { id: string }) {
  const [obs, setObs] = useState<{ compartilhadas: any[]; pessoais: any[] }>({ compartilhadas: [], pessoais: [] });
  const eu = useAuth().user?.id || null;
  const carregar = useCallback(async () => { try { const r = await apiClient.getObservacoesImplantacao(id); setObs(r.data.data); } catch { /* ignore */ } }, [id]);
  useEffect(() => { carregar(); }, [carregar]);
  return (
    <div style={{ display: 'grid', gap: 24, maxWidth: 760 }}>
      <BlocoObservacoes titulo="Equipe" dica="Técnico e supervisão leem e escrevem aqui." lista={obs.compartilhadas} privada={false} id={id} eu={eu} recarregar={carregar} />
      <BlocoObservacoes titulo="Só para mim" dica="Anotação pessoal. Ninguém mais vê." lista={obs.pessoais} privada id={id} eu={eu} recarregar={carregar} />
    </div>
  );
}

function BlocoObservacoes({ titulo, dica, lista, privada, id, eu, recarregar }: { titulo: string; dica: string; lista: any[]; privada: boolean; id: string; eu: string | null; recarregar: () => void }) {
  const [texto, setTexto] = useState('');
  const [salvando, setSalvando] = useState(false);
  const salvar = async () => {
    if (!texto.trim()) return;
    setSalvando(true);
    try { await apiClient.addObservacaoImplantacao(id, texto.trim(), privada); setTexto(''); recarregar(); } catch (e) { alert(erroDe(e)); } finally { setSalvando(false); }
  };
  const apagar = async (oid: string) => { if (!confirm('Apagar esta observação?')) return; try { await apiClient.delObservacaoImplantacao(oid); recarregar(); } catch (e) { alert(erroDe(e)); } };
  return (
    <section style={{ display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <span style={os.secao}>{privada ? '🔒 ' : ''}{titulo}</span>
        <span style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>{dica}</span>
      </div>
      <div style={{ ...os.painel, padding: 4 }}>
        <textarea rows={2} value={texto} onChange={e => setTexto(e.target.value)} placeholder={privada ? 'Escreva algo só para você…' : 'Escreva uma observação para a equipe…'}
          style={{ width: '100%', border: 'none', outline: 'none', resize: 'vertical', background: 'transparent', padding: '8px 10px', fontSize: 14, color: 'var(--t-text-primary)', fontFamily: 'inherit' }} />
        <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '0 6px 6px' }}>
          <button onClick={salvar} disabled={salvando || !texto.trim()} style={{ ...btn('#286397'), minHeight: 32, opacity: texto.trim() ? 1 : 0.45 }}>{salvando ? 'Salvando…' : 'Adicionar'}</button>
        </div>
      </div>
      {lista.length === 0
        ? <div style={{ fontSize: 13, color: 'var(--t-text-muted)', padding: '2px 2px' }}>Nada escrito ainda.</div>
        : <div style={{ display: 'grid' }}>
          {lista.map((o, k) => (
            <div key={o.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '12px 2px', borderTop: k ? `1px solid ${os.linha}` : 'none' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12, color: 'var(--t-text-muted)', marginBottom: 3 }}><span style={{ fontWeight: 600, color: 'var(--t-text-secondary)' }}>{privada ? 'Você' : o.autor_nome || 'Equipe'}</span> · {fmtDataHora(o.created_at)}</div>
                <div style={{ fontSize: 14, lineHeight: 1.55, color: 'var(--t-text-primary)', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{o.texto}</div>
              </div>
              {o.autor_id === eu && <button onClick={() => apagar(o.id)} title="Apagar" aria-label="Apagar observação" style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--t-text-muted)', padding: 8, borderRadius: 6 }}><X size={14} /></button>}
            </div>
          ))}
        </div>}
    </section>
  );
}

export function AbaFichaCliente({ d }: { d: any }) {
  const c = d.cliente_ficha, i = d.implantacao;
  const resumoSuporte = i.resumo_suporte ? (
    <section style={{ display: 'grid', gap: 8 }}>
      <div style={os.secao}>Resumo enviado ao suporte {i.validado_em ? `(${fmtData(i.validado_em)})` : ''}</div>
      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: 'var(--t-text-primary)', whiteSpace: 'pre-wrap' }}>{i.resumo_suporte}</p>
    </section>
  ) : null;
  const dataBR = (s?: string | null) => (s ? new Date(s).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : null);
  const vendido = d.servico_descricao || (i.modulo === 'SERVICO' ? i.observacoes : null);
  // Lista de definição: rótulo à esquerda, valor à direita, linhas finas. Campos vazios não aparecem.
  const secao = (titulo: string, itens: [string, any][]) => {
    const cheios = itens.filter(([, v]) => v !== null && v !== undefined && v !== '');
    if (!cheios.length) return null;
    return (
      <section style={{ display: 'grid', gap: 8 }}>
        <div style={os.secao}>{titulo}</div>
        <dl style={{ ...os.painel, margin: 0 }}>
          {cheios.map(([l, v], k) => (
            <div key={l} className="pt-dl-linha" style={{ borderTop: k ? `1px solid ${os.linha}` : 'none' }}>
              <dt style={os.rotulo}>{l}</dt>
              <dd style={{ ...os.valor, margin: 0, wordBreak: 'break-word' }}>{v}</dd>
            </div>
          ))}
        </dl>
      </section>
    );
  };
  const fone = (t?: string | null) => (t ? <a href={`tel:${soDigitos(t)}`} style={{ color: '#286397', textDecoration: 'none', fontVariantNumeric: 'tabular-nums' }}>{fmtFone(t)}</a> : null);
  const end = c ? [c.endereco, c.numero_end, c.complemento].filter(Boolean).join(', ') : '';
  return (
    <div style={{ display: 'grid', gap: 24, maxWidth: 820 }}>
      <style>{`.pt-dl-linha{display:grid;grid-template-columns:170px 1fr;gap:16px;padding:11px 14px;align-items:baseline}@media (max-width:560px){.pt-dl-linha{grid-template-columns:1fr;gap:2px}}`}</style>

      {/* O que foi vendido: o texto que o técnico mais precisa ler, solto, sem caixa. */}
      <section style={{ display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={os.secao}>Demanda</span>
          <span style={{ fontSize: 12, fontWeight: 500, color: '#286397', border: '1px solid #28639740', borderRadius: 999, padding: '2px 10px' }}>{d.tipo_demanda}</span>
        </div>
        {vendido && <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, color: 'var(--t-text-primary)', textWrap: 'pretty' as any, whiteSpace: 'pre-wrap' }}>{vendido}</p>}
        <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: 28, rowGap: 10 }}>
          {([['Plano', i.plano || c?.plano], ['Vendedor', i.vendedor_nome], ['Técnico', i.tecnico_nome], ...(i.tecnico_apoio_nome ? [['Apoio', i.tecnico_apoio_nome]] : []), ['Entrou em', dataBR(i.data_assinatura)]] as [string, any][]).map(([l, v]) => (
            <div key={l}>
              <div style={os.rotulo}>{l}</div>
              <div style={{ fontSize: 14, fontWeight: 600, color: l === 'Técnico' && !v ? '#b45309' : 'var(--t-text-primary)' }}>{v || (l === 'Técnico' ? 'não designado' : '—')}</div>
            </div>
          ))}
        </div>
      </section>

      {!c && <div style={{ fontSize: 13, color: 'var(--t-text-muted)' }}>Cliente não encontrado no cadastro pelo CNPJ. Os dados abaixo vêm só do card.</div>}

      {secao('Empresa', [
        ['Razão social', c?.razao_social || i.cliente_razao_social],
        ['Nome fantasia', c?.nome_fantasia],
        ['CNPJ', c?.cnpj || i.cliente_cnpj],
        ['Inscrição estadual', c?.inscricao_estadual],
        ['Código do cliente', c?.codigo],
        ['Segmento', c?.segmento],
        ['Regime tributário', c?.regime_tributario || i.coleta?.regime_tributario],
        ['Grupo técnico', c?.grupo_tecnico],
        ['Situação', c?.situacao],
        ['Cliente desde', dataBR(c?.data_entrada)],
      ])}
      {secao('Contatos', [
        ['Decisor', i.coleta?.decisor_nome || i.coleta?.decisor_telefone ? <>{i.coleta?.decisor_nome || 'Sem nome'}{i.coleta?.decisor_telefone ? <> · {fone(i.coleta.decisor_telefone)}</> : null}</> : null],
        ['Contato principal', c?.contato || i.coleta?.contato_nome ? <>{c?.contato || i.coleta?.contato_nome}{c?.tel_contato ? <> · {fone(c.tel_contato)}</> : null}</> : null],
        ['Segundo contato', c?.contato2 ? <>{c.contato2}{c?.tel_contato2 ? <> · {fone(c.tel_contato2)}</> : null}</> : null],
        ['Responsável legal', c?.responsavel_nome],
        ['Telefone 1', fone(c?.telefone1)],
        ['Telefone 2', fone(c?.telefone2)],
        ['Telefone', fone(c?.telefone)],
        ['WhatsApp dos avisos', fone(i.contato_whatsapp)],
        ['E-mail', c?.email || i.contato_email],
      ])}
      {secao('Endereço', [
        ['Endereço', end],
        ['Bairro', c?.bairro],
        ['Cidade', c ? [c.cidade, c.estado].filter(Boolean).join(' / ') : null],
        ['CEP', c?.cep],
        ['Região', c?.regiao],
      ])}
      {resumoSuporte}
      {c?.observacoes && (
        <section style={{ display: 'grid', gap: 8 }}>
          <div style={os.secao}>Observações do cadastro</div>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: 'var(--t-text-primary)', whiteSpace: 'pre-wrap' }}>{c.observacoes}</p>
        </section>
      )}
    </div>
  );
}

export function AbaCliente({ d, recarregar }: { d: any; recarregar: () => void }) {
  const [copiado, setCopiado] = useState(false);
  const gerar = async () => { try { await apiClient.gerarPaginaCliente(d.implantacao.id); recarregar(); } catch (e) { alert(erroDe(e)); } };
  const copiar = async () => { await navigator.clipboard.writeText(d.link_cliente); setCopiado(true); setTimeout(() => setCopiado(false), 1500); };
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div style={{ ...cartao, padding: 14, display: 'grid', gap: 8 }}>
        <div style={rotulo}>Página de acompanhamento do cliente</div>
        <div style={{ fontSize: 13, color: 'var(--t-text-secondary)' }}>O cliente vê o passo a passo padrão, o percentual e o tempo dedicado. Não vê esperas nem descrições internas.</div>
        {d.link_cliente ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <code style={{ fontSize: 12, background: 'var(--t-content-bg)', padding: '6px 10px', borderRadius: 6, wordBreak: 'break-all' }}>{d.link_cliente}</code>
            <button onClick={copiar} style={btn('#286397', false)}><Copy size={12} /> {copiado ? 'Copiado' : 'Copiar'}</button>
            <a href={d.link_cliente} target="_blank" rel="noreferrer" style={btn('#286397')}><Link2 size={12} /> Abrir</a>
          </div>
        ) : (
          <div><button onClick={gerar} style={btn('#286397')}><Link2 size={12} /> Criar página do cliente</button><div style={{ fontSize: 12, color: 'var(--t-text-muted)', marginTop: 6 }}>Demanda antiga: ao criar, o cliente só recebe os próximos avisos (nada atrasado).</div></div>
        )}
        <div style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>Avisos vão para: WhatsApp {d.implantacao.contato_whatsapp || (d.implantacao.coleta?.contato_telefone) || <b style={{ color: '#dc2626' }}>sem número</b>} · e-mail {d.implantacao.contato_email || <b style={{ color: '#dc2626' }}>sem e-mail</b>} (ajuste na Ficha de coleta).</div>
      </div>
      <div style={{ ...cartao, padding: 14 }}>
        <div style={{ ...rotulo, marginBottom: 8 }}>Mensagens enviadas ao cliente</div>
        {d.comunicacoes.length === 0 && <span style={{ fontSize: 13, color: 'var(--t-text-muted)' }}>Nenhuma ainda. Saem sozinhas nos marcos: contrato, 30%, 50%, 80%, loja virada e cada fase do treinamento (dias úteis, 8h às 18h).</span>}
        {d.comunicacoes.map((c: any) => (
          <div key={c.id} style={{ padding: '8px 0', borderTop: '1px solid var(--t-card-border)', fontSize: 13 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              {c.canal === 'EMAIL' ? <Mail size={13} /> : <MessageSquare size={13} />}
              <b>{NOME_MARCO(c.marco)}</b>
              <Etq cor={c.status === 'ENVIADO' ? '#16a34a' : c.status === 'PULADO' ? '#64748b' : '#dc2626'}>{c.status === 'PULADO' ? 'não enviado (já tinha passado)' : c.status === 'SEM_DESTINO' ? 'sem contato' : c.status.toLowerCase()}</Etq>
              <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--t-text-muted)' }}>{fmtDataHora(c.created_at)}</span>
            </div>
            {c.texto && <div style={{ fontSize: 12, color: 'var(--t-text-secondary)', whiteSpace: 'pre-wrap', marginTop: 4 }}>{c.texto}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
