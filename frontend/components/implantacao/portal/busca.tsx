'use client';

// Busca global de cards do portal (topo da tela).

import { useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { Loader2, Search } from 'lucide-react';

/** Busca global do portal (Ctrl+K / ⌘K): cliente, CNPJ, técnico ou vendedor; abre o card. */
export function BuscaGlobal({ onAbrir }: { onAbrir: (id: string) => void }) {
  const [aberta, setAberta] = useState(false);
  const [q, setQ] = useState('');
  const [res, setRes] = useState<any[]>([]);
  const [sel, setSel] = useState(0);
  const [buscando, setBuscando] = useState(false);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setAberta(true); } };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);
  useEffect(() => {
    if (!aberta) { setQ(''); setRes([]); setSel(0); return; }
    if (q.trim().length < 2) { setRes([]); return; }
    setBuscando(true);
    const t = setTimeout(() => {
      apiClient.buscarDemandas(q.trim()).then(r => { setRes(r.data.data || []); setSel(0); }).catch(() => setRes([])).finally(() => setBuscando(false));
    }, 200);
    return () => clearTimeout(t);
  }, [q, aberta]);
  const escolher = (id: string) => { setAberta(false); onAbrir(id); };
  const teclas = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') setAberta(false);
    else if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(s + 1, res.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(s - 1, 0)); }
    else if (e.key === 'Enter' && res.length) { const r = res.at(sel); if (r) escolher(r.id); }
  };
  return (
    <>
      <button onClick={() => setAberta(true)} title="Buscar cliente, CNPJ ou técnico (Ctrl+K)" aria-label="Buscar"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 8, height: 32, padding: '0 10px', borderRadius: 6, border: '1px solid var(--t-card-border)', background: 'transparent', color: 'var(--t-text-muted)', fontSize: 13, cursor: 'pointer' }}>
        <Search size={14} /><span className="pt-topo-extra">Buscar</span>
        <kbd className="pt-topo-extra" style={{ fontSize: 11, fontFamily: 'inherit', border: '1px solid var(--t-card-border)', borderRadius: 4, padding: '0 5px', color: 'var(--t-text-muted)' }}>Ctrl K</kbd>
      </button>
      {aberta && (
        <div onClick={() => setAberta(false)} style={{ position: 'fixed', inset: 0, zIndex: 95, background: 'rgba(13,34,56,.35)', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', padding: '12vh 16px 16px' }}>
          <div role="dialog" aria-label="Buscar demanda" onClick={e => e.stopPropagation()}
            style={{ width: 'min(560px, 100%)', background: 'var(--t-card-bg)', borderRadius: 6, boxShadow: '0 0 0 1px rgba(13,34,56,.08), 0 16px 40px rgba(13,34,56,.22)', overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 14px', borderBottom: '1px solid var(--t-card-border)' }}>
              <Search size={16} color="var(--t-text-muted)" />
              <input autoFocus value={q} onChange={e => setQ(e.target.value)} onKeyDown={teclas} placeholder="Cliente, CNPJ, técnico ou vendedor"
                style={{ flex: 1, height: 48, border: 'none', outline: 'none', background: 'transparent', fontSize: 15, color: 'var(--t-text-primary)' }} />
              {buscando && <Loader2 size={14} className="animate-spin" color="var(--t-text-muted)" />}
            </div>
            <div style={{ maxHeight: '50vh', overflowY: 'auto', padding: 6 }}>
              {q.trim().length < 2 && <div style={{ padding: '14px 10px', fontSize: 13, color: 'var(--t-text-muted)' }}>Digite pelo menos 2 letras. Use ↑ ↓ e Enter para abrir.</div>}
              {q.trim().length >= 2 && !buscando && res.length === 0 && <div style={{ padding: '14px 10px', fontSize: 13, color: 'var(--t-text-muted)' }}>Nada encontrado.</div>}
              {res.map((r, k) => (
                <button key={r.id} onClick={() => escolher(r.id)} onMouseEnter={() => setSel(k)}
                  style={{ display: 'flex', width: '100%', textAlign: 'left', gap: 12, alignItems: 'center', padding: '10px', minHeight: 44, borderRadius: 6, border: 'none', cursor: 'pointer', background: k === sel ? 'var(--t-content-bg)' : 'transparent' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--t-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.cliente}</div>
                    <div style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>{[r.tipo, r.cnpj, r.tecnico || 'sem técnico'].filter(Boolean).join(' · ')}</div>
                  </div>
                  <span style={{ fontSize: 11, color: 'var(--t-text-secondary)', border: '1px solid var(--t-card-border)', borderRadius: 999, padding: '2px 8px', whiteSpace: 'nowrap' }}>{r.coluna}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
