'use client';

// Painel de gestão da implantação: números da equipe, indicadores e para onde vai o tempo.

import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { Loader2 } from 'lucide-react';
import { fmtDur, NOME_ESPERA } from '../Cronometro';
import { erroDe, cartao, btn, Mini, fmtData } from './comum';

/** Indicadores em planilha (CSV com ; e vírgula decimal, abre direto no Excel). */
function exportarCsv(r: any) {
  const n = (v: any) => (v == null ? '' : String(v).replace('.', ','));
  const a = r.atual, b = r.anterior;
  const linhas = [
    ['Indicador', `Mês ${r.mes}`, 'Mês anterior', 'Meta'],
    ['Dias até a virada (conversão)', n(a.dias_conversao), n(b.dias_conversao), n(r.metas.virada_conversao_dias)],
    ['Dias até a virada (banco zerado)', n(a.dias_zerado), n(b.dias_zerado), n(r.metas.virada_zerado_dias)],
    ['Viradas no prazo (%)', n(a.no_prazo_pct), n(b.no_prazo_pct), n(r.metas.viradas_no_prazo_pct)],
    ['Viradas no mês', n(a.viradas), n(b.viradas), ''],
    ['Retrabalho por virada', n(a.retrabalho_por_virada), n(b.retrabalho_por_virada), n(r.metas.retrabalho_por_virada)],
    ['Horas por implantação', n(a.horas_por_implantacao), n(b.horas_por_implantacao), n(r.metas.horas_por_implantacao)],
    ['Satisfação (1 a 5)', n(a.satisfacao), n(b.satisfacao), n(r.metas.satisfacao_min)],
    ['Viradas remarcadas', n(a.remarcacoes), n(b.remarcacoes), n(r.metas.remarcacoes_max)],
    ['Horas com o desenvolvimento (Sinval)', n(a.espera_horas?.PROGRAMACAO), n(b.espera_horas?.PROGRAMACAO), ''],
    ['Horas com o N3', n(a.espera_horas?.N3), n(b.espera_horas?.N3), ''],
    ['Horas esperando cliente', n(a.espera_horas?.CLIENTE), n(b.espera_horas?.CLIENTE), ''],
    ['Horas esperando pré-requisitos do cliente', n(a.espera_horas?.PRE_REQUISITO), n(b.espera_horas?.PRE_REQUISITO), ''],
    [], ['Por técnico', 'Viradas', 'Dias conversão', 'Dias banco zerado', 'No prazo (%)', 'Retrabalho', 'Horas por implantação'],
    ...a.por_tecnico.map((t: any) => [t.nome, n(t.viradas), n(t.dias_conversao), n(t.dias_zerado), n(t.no_prazo_pct), n(t.retrabalho), n(t.horas_por_implantacao)]),
  ];
  const csv = '\uFEFF' + linhas.map((l: any[]) => l.map((c: any) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const el = document.createElement('a'); el.href = url; el.download = `indicadores-implantacao-${r.mes}.csv`; el.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ─── Portal completo (05/10/2026): indicadores, metas, marcos, barra do celular, preferências ───

/** Indicadores do mês (supervisão): valor, comparação com o mês anterior, meta e detalhe por técnico. */
function PainelIndicadores() {
  const mesAtual = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 7);
  const [mes, setMes] = useState(mesAtual);
  const [r, setR] = useState<any | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  useEffect(() => { setR(null); apiClient.getIndicadoresImplantacao(mes).then(x => setR(x.data.data)).catch(e => alert(erroDe(e))); }, [mes]);
  const mover = (n: number) => { const [y, m] = mes.split('-').map(Number); setMes(new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7)); };
  const nomeMes = new Date(`${mes}-15T12:00:00Z`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  if (!r) return <div style={{ ...cartao, padding: 20, color: 'var(--t-text-muted)', fontSize: 13 }}><Loader2 size={14} className="animate-spin" /> Calculando os indicadores…</div>;
  const a = r.atual, b = r.anterior, mt = r.metas;
  // menor é melhor? (dias, retrabalho, horas, remarcações) — define a cor da variação e da meta.
  const KPIS: { k: string; l: string; v: any; ant: any; un: string; meta: number | null; menor: boolean; sub: string; col?: string }[] = [
    { k: 'conv', l: 'Até a virada · conversão', v: a.dias_conversao, ant: b.dias_conversao, un: ' dias', meta: mt.virada_conversao_dias, menor: true, sub: 'da assinatura à loja virada, sem a espera do cliente', col: 'dias_conversao' },
    { k: 'zer', l: 'Até a virada · banco zerado', v: a.dias_zerado, ant: b.dias_zerado, un: ' dias', meta: mt.virada_zerado_dias, menor: true, sub: 'da assinatura à loja virada, sem a espera do cliente', col: 'dias_zerado' },
    { k: 'prazo', l: 'Viradas no prazo', v: a.no_prazo_pct, ant: b.no_prazo_pct, un: '%', meta: mt.viradas_no_prazo_pct, menor: false, sub: `${a.viradas} virada(s) no mês`, col: 'no_prazo_pct' },
    { k: 'retrab', l: 'Retrabalho por virada', v: a.retrabalho_por_virada, ant: b.retrabalho_por_virada, un: '', meta: mt.retrabalho_por_virada, menor: true, sub: `${a.retrabalho} correção(ões) até 30 dias depois da virada`, col: 'retrabalho' },
    { k: 'horas', l: 'Horas por implantação', v: a.horas_por_implantacao, ant: b.horas_por_implantacao, un: 'h', meta: mt.horas_por_implantacao, menor: true, sub: `${a.concluidas} concluída(s) no mês (cronômetro)`, col: 'horas_por_implantacao' },
    { k: 'sat', l: 'Satisfação', v: a.satisfacao, ant: b.satisfacao, un: '', meta: mt.satisfacao_min, menor: false, sub: `${a.pesquisas} pesquisa(s) de clientes validados (1 a 5)` },
    { k: 'rem', l: 'Viradas remarcadas', v: a.remarcacoes, ant: b.remarcacoes, un: '', meta: mt.remarcacoes_max, menor: true, sub: 'remarcações registradas no mês' },
  ];
  const cor = (k: typeof KPIS[number]) => k.v == null || k.meta == null ? 'var(--t-text-primary)' : (k.menor ? k.v <= k.meta : k.v >= k.meta) ? '#16a34a' : '#b45309';
  const delta = (k: typeof KPIS[number]) => {
    if (k.v == null || k.ant == null || k.v === k.ant) return null;
    const melhor = k.menor ? k.v < k.ant : k.v > k.ant;
    return <span style={{ fontSize: 12, fontWeight: 600, color: melhor ? '#16a34a' : '#b45309' }}>{k.v > k.ant ? '↑' : '↓'} {Math.abs(Math.round((k.v - k.ant) * 10) / 10)}{k.un} vs mês anterior</span>;
  };
  const esp = a.espera_horas || {};
  const totalEsp = Object.values(esp).reduce((t: number, v: any) => t + v, 0) as number;
  const kpiAberto = KPIS.find(k => k.k === aberto);
  return (
    <section style={{ ...cartao, padding: 16, display: 'grid', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <b style={{ fontSize: 15, color: 'var(--t-text-primary)' }}>Indicadores do mês</b>
        <span style={{ flex: 1 }} />
        <button onClick={() => mover(-1)} aria-label="Mês anterior" style={{ ...btn('#64748b', false), minHeight: 32 }}>‹</button>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--t-text-secondary)', minWidth: 130, textAlign: 'center', textTransform: 'capitalize' }}>{nomeMes}</span>
        <button onClick={() => exportarCsv(r)} style={{ ...btn('#286397', false), minHeight: 32 }}>Exportar planilha</button>
        <button onClick={() => mover(1)} disabled={mes >= mesAtual} aria-label="Próximo mês" style={{ ...btn('#64748b', false), minHeight: 32, opacity: mes >= mesAtual ? 0.4 : 1 }}>›</button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {KPIS.map(k => (
          <button key={k.k} onClick={() => setAberto(x => (x === k.k ? null : k.k))} disabled={!k.col}
            style={{ textAlign: 'left', border: `1px solid ${aberto === k.k ? '#28639766' : 'var(--t-card-border)'}`, borderRadius: 6, padding: '12px 14px', background: 'transparent', cursor: k.col ? 'pointer' : 'default', display: 'grid', gap: 4 }}>
            <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--t-text-muted)' }}>{k.l}</span>
            <span style={{ fontSize: 22, fontWeight: 600, color: cor(k), fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.01em' }}>{k.v == null ? '—' : `${String(k.v).replace('.', ',')}${k.un}`}</span>
            <span style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>{k.meta != null ? `meta ${k.menor ? 'até' : 'pelo menos'} ${String(k.meta).replace('.', ',')}${k.un} · ` : ''}{k.sub}</span>
            {delta(k)}
          </button>
        ))}
        <div style={{ border: '1px solid var(--t-card-border)', borderRadius: 6, padding: '12px 14px', display: 'grid', gap: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--t-text-muted)' }}>Horas de espera por causa</span>
          {[['PROGRAMACAO', 'Desenvolvimento (Sinval)', '#7c3aed'], ['N3', 'N3', '#a855f7'], ['CLIENTE', 'Cliente', '#b45309'], ['PRE_REQUISITO', 'Pré-requisitos do cliente', '#d97706'], ['PROCESSAMENTO', 'Processamento', '#64748b']].map(([k, l, c]) => (
            <div key={k} style={{ display: 'grid', gap: 2 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--t-text-secondary)' }}><span>{l}</span><span style={{ fontVariantNumeric: 'tabular-nums' }}>{esp[k] || 0}h</span></div>
              <div style={{ height: 6, borderRadius: 99, background: 'var(--t-content-bg)' }}><div style={{ height: 6, borderRadius: 99, width: `${totalEsp ? Math.round(((esp[k] || 0) / totalEsp) * 100) : 0}%`, background: c }} /></div>
            </div>
          ))}
        </div>
      </div>
      {kpiAberto?.col && (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 520, fontSize: 13 }}>
            <thead><tr style={{ borderBottom: '1px solid var(--t-card-border)' }}>{['Técnico', 'Viradas', 'Conversão', 'Banco zerado', 'No prazo', 'Retrabalho', 'Horas/implantação'].map(h => <th key={h} style={{ textAlign: 'left', padding: '8px 10px', fontSize: 12, fontWeight: 600, color: 'var(--t-text-secondary)' }}>{h}</th>)}</tr></thead>
            <tbody>
              {a.por_tecnico.map((t: any) => (
                <tr key={t.tecnico_id} style={{ borderTop: '1px solid var(--t-card-border)' }}>
                  <td style={{ padding: '8px 10px', fontWeight: 600 }}>{t.nome}</td>
                  <td style={{ padding: '8px 10px', fontVariantNumeric: 'tabular-nums' }}>{t.viradas}</td>
                  <td style={{ padding: '8px 10px', fontVariantNumeric: 'tabular-nums' }}>{t.dias_conversao ?? '—'}{t.dias_conversao != null ? ' d' : ''}</td>
                  <td style={{ padding: '8px 10px', fontVariantNumeric: 'tabular-nums' }}>{t.dias_zerado ?? '—'}{t.dias_zerado != null ? ' d' : ''}</td>
                  <td style={{ padding: '8px 10px', fontVariantNumeric: 'tabular-nums' }}>{t.no_prazo_pct ?? '—'}{t.no_prazo_pct != null ? '%' : ''}</td>
                  <td style={{ padding: '8px 10px', fontVariantNumeric: 'tabular-nums' }}>{t.retrabalho}</td>
                  <td style={{ padding: '8px 10px', fontVariantNumeric: 'tabular-nums' }}>{t.horas_por_implantacao ?? '—'}{t.horas_por_implantacao != null ? 'h' : ''}</td>
                </tr>
              ))}
              {a.por_tecnico.length === 0 && <tr><td colSpan={7} style={{ padding: 14, color: 'var(--t-text-muted)' }}>Sem viradas nem conclusões neste mês.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <div style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>Contam só as demandas que entraram a partir de 02/10/2026. Metas em Configurações. Toque num indicador para ver por técnico.</div>
    </section>
  );
}

// ─── Painel da gestão ────────────────────────────────────────────────────────

export function PainelGestaoImplantacao() {
  const hoje = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
  const [de, setDe] = useState(new Date(Date.now() - 3 * 3600000 - 6 * 864e5).toISOString().slice(0, 10));
  const [ate, setAte] = useState(hoje);
  const [p, setP] = useState<any | null>(null);
  const [cobrancas, setCobrancas] = useState<any[]>([]);
  const carregar = useCallback(async () => {
    try { const [r, c] = await Promise.all([apiClient.getPainelImplantacao({ de, ate }), apiClient.getCobrancasPendentes()]); setP(r.data.data); setCobrancas(c.data.data || []); } catch (e) { alert(erroDe(e)); }
  }, [de, ate]);
  useEffect(() => { carregar(); }, [carregar]);
  const lancar = async (id: string) => { if (!confirm('Confirmar que a cobrança foi lançada?')) return; try { await apiClient.cobrancaLancada(id); carregar(); } catch (e) { alert(erroDe(e)); } };
  if (!p) return <div style={{ padding: 30 }}><Loader2 className="animate-spin" size={18} /></div>;
  const pct = (x: number | null) => (x == null ? '—' : `${Math.round(x * 100)}%`);
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <PainelIndicadores />
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <input type="date" value={de} max={ate} onChange={e => setDe(e.target.value)} className="ps-input" style={{ width: 'auto' }} /> até
        <input type="date" value={ate} max={hoje} onChange={e => setAte(e.target.value)} className="ps-input" style={{ width: 'auto' }} />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Mini l="No prazo" v={String(p.sla.NO_PRAZO || 0)} cor="#16a34a" />
        <Mini l="Prazo em risco" v={String(p.sla.EM_RISCO || 0)} cor="#d97706" />
        <Mini l="Prazo estourado" v={String(p.sla.ESTOURADO || 0)} cor="#dc2626" />
        <Mini l="Cobranças a lançar" v={String(p.cobrancas_pendentes)} cor="#7c3aed" />
        <Mini l="Repasses ao desenvolvimento" v={String(p.esperas.programacao.qtd)} s={`${fmtDur(p.esperas.programacao.ms)} parado · ${p.esperas.programacao.abertas} aberto(s)`} cor="#a16207" />
        <Mini l="Repasses ao N3" v={String(p.esperas.n3?.qtd || 0)} s={`${fmtDur(p.esperas.n3?.ms || 0)} parado · ${p.esperas.n3?.abertas || 0} aberto(s)`} cor="#a16207" />
        <Mini l="Esperas do cliente" v={String(p.esperas.cliente.qtd + (p.esperas.pre_requisito?.qtd || 0))} s={fmtDur(p.esperas.cliente.ms + (p.esperas.pre_requisito?.ms || 0))} />
        <Mini l="Viradas no período" v={String(p.viradas.length)} />
        <Mini l="Prazo médio de entrega" v={p.prazo_medio_ms.implantacao ? `${Math.round(p.prazo_medio_ms.implantacao / 864e5)} dias` : '—'} s={p.prazo_medio_ms.servico ? `serviços: ${(p.prazo_medio_ms.servico / 864e5).toFixed(1)} dias` : `${p.concluidas} concluída(s)`} />
      </div>
      {p.tempo && <ParaOndeVaiOTempo t={p.tempo} tc={p.tarefas_cliente} />}
      <div style={cartao}>
        <div style={{ padding: '10px 14px' }}><b style={{ fontSize: 13 }}>Técnicos · trabalho e aproveitamento</b></div>
        {p.tecnicos.length === 0 && <div style={{ padding: 14, fontSize: 13, color: 'var(--t-text-muted)' }}>Nenhum play no período.</div>}
        {p.tecnicos.map((t: any) => (
          <div key={t.id} style={{ padding: '10px 14px', borderTop: '1px solid var(--t-card-border)', display: 'grid', gap: 6 }}>
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 13, alignItems: 'baseline' }}>
              <b style={{ minWidth: 140 }}>{t.nome}</b>
              <span>Trabalhado <b>{fmtDur(t.trabalhado)}</b></span><span>Na jornada <b>{fmtDur(t.dentro)}</b> de {fmtDur(t.jornada)}</span>
              <span>Aproveitamento <b style={{ color: (t.aproveitamento || 0) >= 0.75 ? '#16a34a' : (t.aproveitamento || 0) >= 0.5 ? '#d97706' : '#dc2626' }}>{pct(t.aproveitamento)}</b></span>
              <span>Hora extra <b style={{ color: '#7c3aed' }}>{fmtDur(t.extra)}</b></span>
            </div>
            <div style={{ display: 'flex', gap: 4, alignItems: 'flex-end', height: 46 }}>
              {t.dias.map((d: any) => (
                <div key={d.dia} title={`${d.dia.split('-').reverse().join('/')}: ${fmtDur(d.trabalhado_ms)} (${pct(d.aproveitamento)})`} style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%' }}>
                  <div style={{ height: `${Math.min(100, (d.trabalhado_ms / (10 * 3600000)) * 100)}%`, background: d.extra_ms ? 'linear-gradient(#7c3aed, #286397)' : '#286397', borderRadius: 3, minHeight: d.trabalhado_ms ? 2 : 0 }} />
                </div>
              ))}
            </div>
            <div style={{ fontSize: 11, color: 'var(--t-text-muted)' }}>{Object.entries(t.por_tipo).map(([k, v]) => `${({ DEMANDA: 'Demandas', SUPORTE: 'Suporte', REUNIAO: 'Reuniões', INTERNO: 'Interno' } as any)[k] || k}: ${fmtDur(v as number)}`).join(' · ')}</div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div style={cartao}>
          <div style={{ padding: '10px 14px' }}><b style={{ fontSize: 13 }}>O que mais repassamos (desenvolvimento e N3)</b></div>
          {p.esperas.motivos.length === 0 && <div style={{ padding: 14, fontSize: 13, color: 'var(--t-text-muted)' }}>Nenhuma no período.</div>}
          {p.esperas.motivos.map((m: any) => <div key={m.motivo} style={{ padding: '6px 14px', borderTop: '1px solid var(--t-card-border)', fontSize: 13, display: 'flex' }}><span style={{ flex: 1 }}>{m.motivo}</span><b>{m.qtd}</b></div>)}
        </div>
        <div style={cartao}>
          <div style={{ padding: '10px 14px' }}><b style={{ fontSize: 13 }}>Horas por cliente no período</b></div>
          {p.por_cliente.map((c: any) => <div key={c.cliente} style={{ padding: '6px 14px', borderTop: '1px solid var(--t-card-border)', fontSize: 13, display: 'flex', gap: 8 }}><span style={{ flex: 1 }}>{c.cliente}</span><span style={{ color: 'var(--t-text-muted)' }}>trein. {fmtDur(c.treinamento)} · corr. {fmtDur(c.correcao)}</span><b>{fmtDur(c.trabalho)}</b></div>)}
        </div>
      </div>
      <div style={cartao}>
        <div style={{ padding: '10px 14px' }}><b style={{ fontSize: 13 }}>💰 Cobranças da mensalidade a lançar</b></div>
        {cobrancas.length === 0 && <div style={{ padding: 14, fontSize: 13, color: 'var(--t-text-muted)' }}>Tudo lançado.</div>}
        {cobrancas.map(c => (
          <div key={c.id} style={{ padding: '8px 14px', borderTop: '1px solid var(--t-card-border)', fontSize: 13, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <b style={{ flex: 1 }}>{c.cliente_razao_social}</b>
            <span>virada {fmtData(c.virada_fim_em)}</span><span>1º vencimento <b>{fmtData(c.data_primeiro_vencimento)}</b></span>
            {c.mensalidade ? <span>R$ {Number(c.mensalidade).toFixed(2).replace('.', ',')}</span> : null}
            <button onClick={() => lancar(c.id)} style={btn('#7c3aed')}>Cobrança lançada</button>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Para onde vai o tempo (30/10/2026, pedido da Jessica): horas executando x esperando o cliente x com outros setores,
 * e quanto cada repasse demora para voltar. Esperas em horas úteis (jornada do portal); execução a qualquer hora.
 */
function ParaOndeVaiOTempo({ t, tc }: { t: any; tc?: any }) {
  const h = (ms: number | null | undefined) => (ms == null ? '—' : fmtDur(ms));
  const total = t.executando_ms + t.cliente_uteis_ms + t.interno_uteis_ms;
  const pct = (ms: number) => (total ? Math.round((ms / total) * 100) : 0);
  const partes: [string, number, string][] = [['Executando', t.executando_ms, '#286397'], ['Esperando o cliente', t.cliente_uteis_ms, '#b45309'], ['Com outros setores', t.interno_uteis_ms, '#7c3aed']];
  const DESTINOS: [string, string][] = [['PROGRAMACAO', 'Desenvolvimento (Sinval)'], ['N3', 'N3'], ['CLIENTE', 'Cliente (no meio do trabalho)'], ['PRE_REQUISITO', 'Cliente (pré-requisitos para começar)'], ['PROCESSAMENTO', 'Processamento']];
  const th: React.CSSProperties = { padding: '8px 12px', fontSize: 11, fontWeight: 700, color: 'var(--t-text-muted)', textAlign: 'left', whiteSpace: 'nowrap' };
  const td: React.CSSProperties = { padding: '8px 12px', fontSize: 13, borderTop: '1px solid var(--t-card-border)', fontVariantNumeric: 'tabular-nums' };
  return (
    <div style={cartao}>
      <div style={{ padding: '12px 14px', display: 'grid', gap: 4 }}>
        <b style={{ fontSize: 14 }}>Para onde vai o nosso tempo</b>
        <span style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>Executando: tudo o que o cronômetro marcou, a qualquer hora. Esperas: horas úteis (dias úteis da jornada, sem noite nem fim de semana).</span>
      </div>
      <div style={{ padding: '0 14px 12px', display: 'grid', gap: 8 }}>
        <div style={{ display: 'flex', height: 14, borderRadius: 4, overflow: 'hidden', background: 'var(--t-card-border)' }}>
          {partes.map(([l, ms, c]) => ms > 0 && <div key={l} title={`${l}: ${h(ms)} (${pct(ms)}%)`} style={{ width: `${pct(ms)}%`, background: c }} />)}
        </div>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 13 }}>
          {partes.map(([l, ms, c]) => <span key={l}><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: c, marginRight: 6 }} />{l} <b>{h(ms)}</b> <span style={{ color: 'var(--t-text-muted)' }}>({pct(ms)}%)</span></span>)}
        </div>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={th}>Esperando por</th><th style={th}>Vezes</th><th style={th}>Abertas agora</th><th style={th}>Horas úteis paradas</th><th style={th}>Voltaram</th><th style={th}>Tempo médio para voltar</th><th style={th}>Maior demora</th><th style={th}>Chamados (devolvidos)</th></tr></thead>
          <tbody>
            {DESTINOS.map(([k, l]) => { const x = t.por_tipo[k] || {}; return (
              <tr key={k}>
                <td style={{ ...td, fontWeight: 600 }}>{l}</td><td style={td}>{x.qtd || 0}</td><td style={{ ...td, color: x.abertas ? '#b45309' : undefined, fontWeight: x.abertas ? 700 : 400 }}>{x.abertas || 0}</td>
                <td style={td}>{h(x.uteis_ms)} <span style={{ color: 'var(--t-text-muted)', fontSize: 11 }}>({h(x.ms)} corridas)</span></td>
                <td style={td}>{x.voltaram || 0}</td><td style={td}>{h(x.retorno_medio_uteis_ms)}{x.retorno_medio_ms != null && <span style={{ color: 'var(--t-text-muted)', fontSize: 11 }}> ({h(x.retorno_medio_ms)} corridas)</span>}</td><td style={td}>{h(x.retorno_max_uteis_ms)}</td>
                <td style={td}>{k === 'PROGRAMACAO' || k === 'N3' ? `${x.chamados || 0} (${x.devolvidos || 0}${x.taxa_devolucao_pct != null ? ` · ${x.taxa_devolucao_pct}%` : ''})` : '—'}</td>
              </tr>
            ); })}
          </tbody>
        </table>
      </div>
      {tc && (
        <div style={{ padding: '12px 14px', borderTop: '1px solid var(--t-card-border)', fontSize: 13, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <b>Chamados do cliente (tarefas pedidas no período)</b>
          <span>Pedidas <b>{tc.pedidas}</b></span><span>Entregues <b>{tc.entregues}</b></span><span>Pendentes <b>{tc.pendentes}</b></span>
          <span>Pré-requisitos <b>{tc.pre_requisitos}</b></span><span>Devolvidas <b>{tc.devolvidas}</b>{tc.taxa_devolucao_pct != null ? ` (${tc.taxa_devolucao_pct}%)` : ''}</span>
          <span>Tempo médio para entregar <b>{h(tc.entrega_media_uteis_ms)}</b> úteis</span>
        </div>
      )}
      <div style={{ padding: '14px 14px 6px' }}><b style={{ fontSize: 13 }}>Por demanda no período</b></div>
      {t.por_demanda.length === 0 && <div style={{ padding: '6px 14px 14px', fontSize: 13, color: 'var(--t-text-muted)' }}>Nada no período.</div>}
      {t.por_demanda.length > 0 && (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr><th style={th}>Cliente</th><th style={th}>Executando</th><th style={th}>Esperando o cliente</th><th style={th}>Desenvolvimento</th><th style={th}>N3</th><th style={th}>Chamados</th><th style={th}>Parada agora</th></tr></thead>
            <tbody>
              {t.por_demanda.slice(0, 40).map((x: any) => (
                <tr key={x.implantacao_id}>
                  <td style={{ ...td, fontWeight: 600 }}>{x.cliente}</td><td style={td}>{h(x.executando_ms)}</td>
                  <td style={td}>{h(x.cliente_uteis_ms)}{x.pre_requisito_uteis_ms ? <span style={{ color: 'var(--t-text-muted)', fontSize: 11 }}> ({h(x.pre_requisito_uteis_ms)} pré-requisitos)</span> : null}</td>
                  <td style={td}>{h(x.desenvolvimento_uteis_ms)}</td><td style={td}>{h(x.n3_uteis_ms)}</td><td style={td}>{x.chamados}{x.devolucoes ? ` (${x.devolucoes} dev.)` : ''}</td>
                  <td style={{ ...td, color: '#b45309' }}>{x.paradas_agora.map((k: string) => NOME_ESPERA[k] || k).join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
