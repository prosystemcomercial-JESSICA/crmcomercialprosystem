'use client';

// Sino e painel de avisos do portal.

import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { AlertTriangle, Bell, Send } from 'lucide-react';
import { ConfirmarLeitura } from '../ConfirmarLeitura';
import { erroDe, cartao, rotulo, btn, fmtDataHora } from './comum';

/** Preferência de aviso no WhatsApp (o portal recebe tudo sempre). */
function PreferenciaAvisos() {
  const [v, setV] = useState<string | null>(null);
  useEffect(() => { apiClient.getMinhasPreferencias().then(r => setV(r.data.data.whatsapp)).catch(() => setV('URGENTES')); }, []);
  const salvar = async (x: string) => { setV(x); try { await apiClient.salvarMinhasPreferencias({ whatsapp: x }); } catch (e) { alert(erroDe(e)); } };
  if (!v) return null;
  return (
    <div style={{ padding: '10px 14px', borderTop: '1px solid var(--t-card-border)', display: 'grid', gap: 6 }}>
      <span style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>Também no meu WhatsApp</span>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {[['URGENTES', 'Só urgentes'], ['TODOS', 'Tudo'], ['NENHUM', 'Nada']].map(([k, l]) => (
          <button key={k} onClick={() => salvar(k)} style={{ fontSize: 12, fontWeight: v === k ? 600 : 500, padding: '5px 10px', minHeight: 30, borderRadius: 999, cursor: 'pointer', border: `1px solid ${v === k ? '#286397' : 'var(--t-card-border)'}`, background: v === k ? '#2863970f' : 'transparent', color: v === k ? '#286397' : 'var(--t-text-secondary)' }}>{l}</button>
        ))}
      </div>
    </div>
  );
}

// ─── Avisos para o técnico ───────────────────────────────────────────────────

export function EnviarAviso({ implantacaoId, tecnicoId }: { implantacaoId?: string | null; tecnicoId?: string | null }) {
  const [tecnicos, setTecnicos] = useState<any[]>([]);
  const [para, setPara] = useState(tecnicoId || '');
  const [texto, setTexto] = useState('');
  const [prioridade, setPrioridade] = useState('NORMAL');
  const [ok, setOk] = useState(false);
  useEffect(() => { apiClient.getTecnicosImplantacao().then(r => setTecnicos(r.data.data || [])).catch(() => {}); }, []);
  const enviar = async () => {
    if (!para || texto.trim().length < 2) return alert('Escolha o técnico e escreva o aviso.');
    try { await apiClient.enviarAvisoTecnico({ para_id: para, texto: texto.trim(), prioridade, implantacao_id: implantacaoId || null }); setTexto(''); setOk(true); setTimeout(() => setOk(false), 2000); } catch (e) { alert(erroDe(e)); }
  };
  return (
    <div style={{ ...cartao, padding: 14, display: 'grid', gap: 8 }}>
      <div style={rotulo}>Enviar aviso para o técnico</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <select value={para} onChange={e => setPara(e.target.value)} className="ps-input" style={{ width: 'auto' }}><option value="">Técnico…</option>{tecnicos.map(t => <option key={t.id} value={t.id}>{t.nome}</option>)}</select>
        <select value={prioridade} onChange={e => setPrioridade(e.target.value)} className="ps-input" style={{ width: 'auto' }}><option value="NORMAL">Normal</option><option value="URGENTE">Urgente (também no WhatsApp)</option></select>
      </div>
      <textarea rows={2} value={texto} onChange={e => setTexto(e.target.value)} className="ps-input w-full" placeholder="Ex.: prioridade hoje é a virada da Drogaria X" />
      <div><button onClick={enviar} style={btn(prioridade === 'URGENTE' ? '#dc2626' : '#286397')}><Send size={12} /> {ok ? 'Enviado' : 'Enviar aviso'}</button></div>
    </div>
  );
}

/** Sino do topo: abre a caixa de novidades. Recado não lido abre o popup de confirmação de leitura. */
export function SinoAvisos({ onAbrir, onAbrirDemanda }: { onAbrir: () => void; onAbrirDemanda?: (id: string) => void }) {
  const [n, setN] = useState(0);
  const [aberto, setAberto] = useState(false);
  const [itens, setItens] = useState<any[]>([]);
  const [lendo, setLendo] = useState<any | null>(null);
  const abrir = async () => {
    if (aberto) { setAberto(false); return; }
    try {
      const r = await apiClient.getAvisosTecnico();
      setItens((r.data.data.avisos || []).slice(0, 20));
      setAberto(true);
    } catch { onAbrir(); }
  };
  useEffect(() => {
    let anterior = -1;
    const ver = async () => {
      try {
        const r = await apiClient.getAvisosTecnico();
        const atual = r.data.data.nao_lidos || 0;
        if (anterior >= 0 && atual > anterior) {
          try { const ctx = new (window.AudioContext || (window as any).webkitAudioContext)(); const o = ctx.createOscillator(); const g = ctx.createGain(); o.frequency.value = 880; o.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(0.15, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5); o.start(); o.stop(ctx.currentTime + 0.5); } catch { /* sem som */ }
        }
        anterior = atual; setN(atual);
      } catch { /* sem login */ }
    };
    ver(); const t = setInterval(ver, 45000); window.addEventListener('avisos:mudou', ver);
    return () => { clearInterval(t); window.removeEventListener('avisos:mudou', ver); };
  }, []);
  // Novidades do mesmo card ficam juntas ("Farmácia X: 3 novidades"), na ordem da mais recente.
  const agrupados: { chave: string; lista: any[] }[] = [];
  for (const it of itens) {
    const chave = it.implantacao?.id || 'avulso';
    const g = chave === 'avulso' ? null : agrupados.find(x => x.chave === chave);
    if (g) g.lista.push(it); else agrupados.push({ chave: chave === 'avulso' ? `avulso-${it.id}` : chave, lista: [it] });
  }
  const icone = (a: any) => a.tipo === 'TAREFA' ? '📋' : a.prioridade === 'URGENTE' ? '🚨' : /implanta/i.test(a.texto) && /nova/i.test(a.texto) ? '🚀' : /servi[cç]o/i.test(a.texto) && /novo/i.test(a.texto) ? '🧰' : /prazo/i.test(a.texto) ? '⏰' : '📌';
  return (
    <div style={{ position: 'relative' }}>
      <button onClick={abrir} title="Novidades" aria-expanded={aberto} style={{ position: 'relative', width: 32, height: 32, borderRadius: 6, border: '1px solid var(--t-card-border)', background: aberto ? 'var(--t-content-bg)' : 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--t-text-secondary)' }}>
        <Bell size={15} />
        {n > 0 && <span style={{ position: 'absolute', top: -5, right: -5, minWidth: 17, height: 17, borderRadius: 99, background: '#dc2626', color: '#fff', fontSize: 10, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 4px' }}>{n}</span>}
      </button>
      {aberto && (
        <>
          <div onClick={() => setAberto(false)} style={{ position: 'fixed', inset: 0, zIndex: 70 }} />
          <div role="dialog" aria-label="Novidades" style={{ position: 'absolute', right: 0, top: 40, zIndex: 71, width: 'min(380px, calc(100vw - 24px))', maxHeight: '70vh', overflowY: 'auto', background: 'var(--t-card-bg)', border: '1px solid var(--t-card-border)', borderRadius: 6, boxShadow: '0 16px 40px rgba(13,34,56,.18)' }}>
            <div style={{ padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--t-card-border)' }}>
              <b style={{ fontSize: 14, color: 'var(--t-text-primary)' }}>Novidades</b>
              <button onClick={() => { setAberto(false); onAbrir(); }} style={{ fontSize: 12, fontWeight: 700, color: '#286397', background: 'transparent', border: 'none', cursor: 'pointer' }}>Ver todas</button>
            </div>
            {itens.length === 0 && <div style={{ padding: 16, fontSize: 13, color: 'var(--t-text-muted)' }}>Nada novo por aqui.</div>}
            {agrupados.map(g => g.lista.length > 1 && !g.chave.startsWith('avulso') ? (
              <button key={g.chave} onClick={() => { setAberto(false); if (onAbrirDemanda) onAbrirDemanda(g.chave); else onAbrir(); }}
                style={{ display: 'flex', gap: 10, width: '100%', textAlign: 'left', padding: '10px 14px', border: 'none', borderBottom: '1px solid var(--t-card-border)', background: g.lista.some((x: any) => !x.lido_em) ? '#2863970d' : 'transparent', cursor: 'pointer' }}>
                <span style={{ fontSize: 16, lineHeight: '20px' }}>{icone(g.lista[0])}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--t-text-primary)' }}>{g.lista[0].implantacao?.cliente_razao_social}: {g.lista.length} novidades</span>
                  <span style={{ display: 'block', fontSize: 12, color: 'var(--t-text-secondary)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g.lista[0].texto}</span>
                  <span style={{ display: 'block', fontSize: 11, color: 'var(--t-text-muted)', marginTop: 2 }}>{fmtDataHora(g.lista[0].created_at)}</span>
                </span>
              </button>
            ) : g.lista.map((a: any) => (
              <button key={a.id} onClick={() => { setAberto(false); if (!a.lido_em) setLendo(a); else if (a.implantacao?.id && onAbrirDemanda) onAbrirDemanda(a.implantacao.id); else onAbrir(); }}
                style={{ display: 'flex', gap: 10, width: '100%', textAlign: 'left', padding: '10px 14px', border: 'none', borderBottom: '1px solid var(--t-card-border)', background: a.lido_em ? 'transparent' : '#2863970d', cursor: 'pointer' }}>
                <span style={{ fontSize: 16, lineHeight: '20px' }}>{icone(a)}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 13, color: 'var(--t-text-primary)', fontWeight: a.lido_em ? 400 : 700 }}>{a.texto}</span>
                  <span style={{ display: 'block', fontSize: 11, color: 'var(--t-text-muted)', marginTop: 2 }}>{a.de_nome || 'Sistema'} · {fmtDataHora(a.created_at)}</span>
                </span>
              </button>
            )))}
            <PreferenciaAvisos />
          </div>
        </>
      )}
      <ConfirmarLeitura aviso={lendo} onFechar={() => setLendo(null)} />
    </div>
  );
}

export function PainelAvisos({ gestao }: { gestao: boolean }) {
  const [meus, setMeus] = useState<any[]>([]);
  const [enviados, setEnviados] = useState<any[]>([]);
  const carregar = useCallback(async () => {
    try {
      const r = await apiClient.getAvisosTecnico(); setMeus(r.data.data.avisos || []);
      if (gestao) { const e = await apiClient.getAvisosTecnico(true); setEnviados((e.data.data.avisos || []).filter((a: any) => a.origem === 'GESTAO')); }
    } catch { /* ignore */ }
  }, [gestao]);
  useEffect(() => { carregar(); }, [carregar]);
  const [lendo, setLendo] = useState<any | null>(null);
  const item = (a: any, meu: boolean) => (
    <div key={a.id} style={{ display: 'flex', gap: 10, padding: '10px 14px', borderTop: '1px solid var(--t-card-border)', alignItems: 'flex-start', background: meu && !a.lido_em ? '#2863970a' : 'transparent' }}>
      {a.prioridade === 'URGENTE' ? <AlertTriangle size={15} color="#dc2626" /> : <Bell size={15} color="#286397" />}
      <div style={{ flex: 1, fontSize: 13 }}>
        <div style={{ color: 'var(--t-text-primary)', fontWeight: meu && !a.lido_em ? 700 : 400 }}>{a.texto}</div>
        <div style={{ fontSize: 11, color: 'var(--t-text-muted)' }}>{meu ? `de ${a.de_nome || 'Gestão'}` : `para ${a.para_nome}`}{a.implantacao ? ` · ${a.implantacao.cliente_razao_social}` : ''} · {fmtDataHora(a.created_at)}{!meu ? (a.lido_em ? ` · ✅ lido ${fmtDataHora(a.lido_em)}` : ' · ainda não lido') : ''}</div>
      </div>
      {meu && <button onClick={() => setLendo(a)} style={{ ...btn('#286397', false), minHeight: 36 }}>{a.lido_em ? 'Ver' : 'Ler'}</button>}
    </div>
  );
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {gestao && <EnviarAviso />}
      <div style={cartao}>
        <div style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><b style={{ fontSize: 13 }}>Meus avisos</b></div>
        {meus.length === 0 && <div style={{ padding: 14, fontSize: 13, color: 'var(--t-text-muted)' }}>Nenhum aviso.</div>}
        {meus.map(a => item(a, true))}
      </div>
      {gestao && (
        <div style={cartao}>
          <div style={{ padding: '10px 14px' }}><b style={{ fontSize: 13 }}>Avisos enviados pela gestão</b></div>
          {enviados.length === 0 && <div style={{ padding: 14, fontSize: 13, color: 'var(--t-text-muted)' }}>Nenhum.</div>}
          {enviados.map(a => item(a, false))}
        </div>
      )}
      <ConfirmarLeitura aviso={lendo} onFechar={() => { setLendo(null); carregar(); }} />
    </div>
  );
}
