'use client';

// Resumo da implantação e inventário mostrados dentro de um ticket de suporte.

import { useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { fmtData } from './comum';

/** Resumo da implantação no topo do ticket do suporte (o mais recente validado deste cliente). */
export function ResumoImplantacaoTicket({ clienteId }: { clienteId?: string | null }) {
  const [r, setR] = useState<any | null>(null);
  const [aberto, setAberto] = useState(false);
  useEffect(() => { setR(null); if (clienteId) apiClient.getResumoSuporte(clienteId).then(x => setR(x.data.data)).catch(() => {}); }, [clienteId]);
  if (!r) return null;
  const linhas: string[] = (r.resumo_suporte || '').split('\n');
  return (
    <div style={{ border: '1px solid #28639740', background: '#28639708', borderRadius: 6, padding: '12px 14px', display: 'grid', gap: 6 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: '#286397' }}>Resumo da {r.modulo === 'SERVICO' ? 'demanda' : 'implantação'}</span>
        <span style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>validada em {fmtData(r.validado_em)}{r.tecnico_nome ? ` · ${r.tecnico_nome.split(' ')[0]}` : ''}</span>
      </div>
      <div style={{ fontSize: 13, lineHeight: 1.55, color: 'var(--t-text-primary)', whiteSpace: 'pre-wrap' }}>{(aberto ? linhas : linhas.slice(0, 4)).join('\n')}</div>
      {linhas.length > 4 && <button onClick={() => setAberto(v => !v)} style={{ justifySelf: 'start', fontSize: 12, fontWeight: 600, color: '#286397', background: 'transparent', border: 'none', cursor: 'pointer', padding: 0 }}>{aberto ? 'Mostrar menos' : 'Ver o resumo completo'}</button>}
    </div>
  );
}

/** Inventário técnico no ticket do suporte (só leitura). */
export function InventarioTicket({ clienteId }: { clienteId?: string | null }) {
  const [inv, setInv] = useState<any | null>(null);
  useEffect(() => { setInv(null); if (clienteId) apiClient.getInventarioCliente(clienteId).then(r => setInv(r.data.data)).catch(() => {}); }, [clienteId]);
  if (!inv || !(inv.itens || []).length) return null;
  return (
    <div style={{ border: '1px solid var(--t-card-border)', borderRadius: 6, padding: '12px 14px', display: 'grid', gap: 6 }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--t-text-secondary)' }}>Inventário técnico{inv.versao_sistema ? ` · Prosystem ${inv.versao_sistema}` : ''}</div>
      {(inv.itens as any[]).map((x, k) => (
        <div key={k} style={{ fontSize: 13, color: 'var(--t-text-primary)', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <b style={{ fontWeight: 600 }}>{x.tipo}</b>{x.descricao && <span style={{ color: 'var(--t-text-secondary)' }}>{x.descricao}</span>}{x.acesso_remoto && <span style={{ color: '#286397', fontVariantNumeric: 'tabular-nums' }}>acesso {x.acesso_remoto}</span>}{x.observacao && <span style={{ color: 'var(--t-text-muted)' }}>· {x.observacao}</span>}
        </div>
      ))}
      {inv.observacoes && <div style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>{inv.observacoes}</div>}
    </div>
  );
}
