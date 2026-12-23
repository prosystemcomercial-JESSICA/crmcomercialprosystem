'use client';
// Resumo 360 e linha do tempo da ficha do cliente (auditoria 22/12/2026, cartões #145 e #146).
// Dados de GET /clientes/:id/linha-do-tempo (backend/src/lib/cliente-linha-tempo.ts).
import { useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';

type Item = { em: string; tipo: string; titulo: string; detalhe?: string | null; link?: string | null; alerta?: boolean };
type Resumo = {
  cliente_desde: string | null; meses_de_casa: number | null; mensalidade_base: number | null; adicionais_confirmados: number;
  ultimo_contato: { em: string; direcao: string | null; quem: string | null } | null; dias_sem_contato: number | null;
  pendencias: string[]; oportunidades: string[];
};

const ICONE: Record<string, string> = {
  conversa: '💬', proposta: '📄', contrato: '✍️', implantacao: '🛠️', venda: '➕', churn: '⚠️', pesquisa: '⭐', evento: '📌', documento: '📎', cnpj: '🔁',
};
const NOME: Record<string, string> = {
  conversa: 'Conversas', proposta: 'Propostas', contrato: 'Contratos', implantacao: 'Implantação', venda: 'Vendas', churn: 'Churn', pesquisa: 'Pesquisas', evento: 'Eventos', documento: 'Documentos', cnpj: 'CNPJ',
};

const dataBR = (s?: string | null) => (s ? new Date(s).toLocaleDateString('pt-BR') : '—');
const tempoCasa = (m: number | null) => (m == null ? '—' : m < 12 ? `${m} ${m === 1 ? 'mês' : 'meses'}` : `${Math.floor(m / 12)} ano(s)${m % 12 ? ` e ${m % 12} m` : ''}`);

export function useLinhaDoTempo(id?: string) {
  const [dados, setDados] = useState<{ itens: Item[]; resumo: Resumo } | null>(null);
  const [erro, setErro] = useState('');
  useEffect(() => {
    if (!id) return;
    let vivo = true;
    apiClient.getLinhaTempoCliente(id)
      .then(r => { if (vivo) setDados(r.data.data); })
      .catch((e: any) => { if (vivo) setErro(e?.response?.data?.message || 'Não foi possível carregar o histórico.'); });
    return () => { vivo = false; };
  }, [id]);
  return { dados, erro };
}

function Caixa({ rotulo, valor, dica, cor }: { rotulo: string; valor: string; dica?: string; cor?: string }) {
  return (
    <div className="rounded-xl border px-3 py-2 min-w-0" style={{ borderColor: 'var(--t-card-border)', background: 'var(--t-card-bg)' }} title={dica}>
      <div className="text-[11px] uppercase tracking-wide" style={{ color: 'var(--t-text-muted)' }}>{rotulo}</div>
      <div className="text-sm font-semibold truncate" style={{ color: cor || 'var(--t-text-primary)' }}>{valor}</div>
    </div>
  );
}

export function ResumoCliente360({ resumo, erro }: { resumo?: Resumo | null; erro?: string }) {
  if (erro) return <div className="text-xs px-1" style={{ color: 'var(--t-text-muted)' }}>{erro}</div>;
  if (!resumo) return <div className="h-16 rounded-xl animate-pulse" style={{ background: 'var(--t-card-bg)' }} />;
  const sem = resumo.dias_sem_contato;
  const corContato = sem == null ? undefined : sem > 90 ? '#dc2626' : sem > 30 ? '#d97706' : '#16a34a';
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Caixa rotulo="Cliente há" valor={tempoCasa(resumo.meses_de_casa)} dica={`Desde ${dataBR(resumo.cliente_desde)}`} />
        <Caixa rotulo="Mensalidade base" valor={resumo.mensalidade_base != null ? resumo.mensalidade_base.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '—'}
          dica={`${resumo.adicionais_confirmados} venda(s) adicional(is) confirmada(s)`} />
        <Caixa rotulo="Último contato" valor={resumo.ultimo_contato ? `${dataBR(resumo.ultimo_contato.em)}${sem != null ? ` · ${sem} d` : ''}` : 'Sem conversa'}
          dica={resumo.ultimo_contato ? `${resumo.ultimo_contato.direcao === 'ENTRADA' ? 'Cliente escreveu' : 'Nós escrevemos'} · ${resumo.ultimo_contato.quem || ''}` : 'Nenhuma conversa de WhatsApp ligada a este cliente'}
          cor={corContato} />
        <Caixa rotulo="Pendências" valor={resumo.pendencias.length ? `${resumo.pendencias.length} em aberto` : 'Nenhuma'} cor={resumo.pendencias.length ? '#dc2626' : '#16a34a'} dica={resumo.pendencias.join('\n')} />
      </div>
      {(resumo.pendencias.length > 0 || resumo.oportunidades.length > 0) && (
        <div className="flex flex-wrap gap-1.5">
          {resumo.pendencias.map(p => <span key={p} className="text-xs px-2 py-0.5 rounded-full font-medium" style={{ background: '#fee2e2', color: '#b91c1c' }}>⚠ {p}</span>)}
          {resumo.oportunidades.map(o => <span key={o} className="text-xs px-2 py-0.5 rounded-full font-medium" style={{ background: '#dbeafe', color: '#1d4ed8' }} title="Oportunidade de apresentação ou upgrade">💡 {o}</span>)}
        </div>
      )}
    </div>
  );
}

export function LinhaDoTempoCliente({ itens, erro }: { itens?: Item[] | null; erro?: string }) {
  const [filtro, setFiltro] = useState<string>('todos');
  if (erro) return <div className="p-6 text-sm text-center" style={{ color: 'var(--t-text-muted)' }}>{erro}</div>;
  if (!itens) return <div className="p-6 text-sm text-center" style={{ color: 'var(--t-text-muted)' }}>Carregando…</div>;
  const tipos = Array.from(new Set(itens.map(i => i.tipo)));
  const lista = filtro === 'todos' ? itens : itens.filter(i => i.tipo === filtro);
  if (!itens.length) return <div className="p-6 text-sm text-center" style={{ color: 'var(--t-text-muted)' }}>Ainda não há histórico ligado a este cliente.</div>;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {['todos', ...tipos].map(t => (
          <button key={t} onClick={() => setFiltro(t)} className="text-xs px-3 py-1 rounded-full border"
            style={filtro === t ? { background: 'var(--t-primary)', color: '#fff', borderColor: 'var(--t-primary)' } : { borderColor: 'var(--t-card-border)', color: 'var(--t-text-secondary)' }}>
            {t === 'todos' ? `Tudo (${itens.length})` : `${ICONE[t] || '•'} ${NOME[t] || t} (${itens.filter(i => i.tipo === t).length})`}
          </button>
        ))}
      </div>
      <ol className="relative border-l ml-3" style={{ borderColor: 'var(--t-card-border)' }}>
        {lista.map((i, k) => (
          <li key={k} className="ml-5 mb-4">
            <span className="absolute -left-3 flex items-center justify-center w-6 h-6 rounded-full text-xs"
              style={{ background: i.alerta ? '#fee2e2' : 'var(--t-card-bg)', border: `1px solid ${i.alerta ? '#fca5a5' : 'var(--t-card-border)'}` }}>{ICONE[i.tipo] || '•'}</span>
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-sm font-semibold" style={{ color: i.alerta ? '#b91c1c' : 'var(--t-text-primary)' }}>{i.titulo}</span>
              <time className="text-xs" style={{ color: 'var(--t-text-muted)' }}>{new Date(i.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</time>
              {i.link && <a href={i.link} className="text-xs underline" style={{ color: 'var(--t-link)' }}>abrir</a>}
            </div>
            {i.detalhe && <p className="text-xs mt-0.5" style={{ color: 'var(--t-text-secondary)' }}>{i.detalhe}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}
