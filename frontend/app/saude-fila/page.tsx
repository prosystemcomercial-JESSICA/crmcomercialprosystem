'use client';

// Saúde da fila: cópia diária da foto que o sistema de suporte (crm.prosystemnet.com) calcula para cada grupo técnico.
// Só leitura. Pedido da Jessica, 23/12/2026. Dados: GET /saude-fila (backend/src/routes/saude-fila.ts).

import { useEffect, useMemo, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Activity, Loader2, ChevronDown, ChevronRight } from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { useAuth } from '@/lib/auth-context';
import { apiClient } from '@/lib/api-client';

interface Indicador { chave: string; nome: string; peso: number | null; score: number | null; ok: number | null; total: number | null; itens: any[] }
interface Grupo {
  grupo_id: number; grupo_nome: string; score: number | null; cobertura: number | null; provisorio: boolean; clientes: number;
  processado_em: string | null; indicadores: Indicador[];
  rentabilidade: null | { custo_hora: number; receita: number; horas: number; custo: number; resultado: number; positivos: number; negativos: number; sem_dados: number; itens: any[] };
}
interface Resposta { datas: string[]; data: string | null; grupos: Grupo[]; historico: { data: string; grupo_id: number; grupo_nome: string; score: number | null }[] }

const cor = (s: number | null | undefined) => s == null ? 'var(--t-text-muted)' : s >= 80 ? '#16a34a' : s >= 60 ? '#d97706' : '#dc2626';
const brl = (v: number | null | undefined) => v == null ? '-' : `R$ ${Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dataBR = (s?: string | null) => s ? new Date(s.length === 10 ? `${s}T12:00:00Z` : s).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '-';
const dataHoraBR = (s?: string | null) => s ? new Date(s).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '-';
const LINHAS = ['#2E6EAB', '#16a34a', '#d97706', '#dc2626', '#7c3aed', '#0891b2', '#db2777', '#65a30d', '#ea580c', '#475569', '#9333ea'];

const ESTADO: Record<string, string> = { pendente: 'pendente', sem_historico: 'sem histórico', atrasado: 'atrasado', sem_acesso: 'sem acesso hoje', ok: 'ok' };
const SENTIMENTO: Record<string, string> = { very_negative: 'muito negativo', negative: 'negativo', neutral: 'neutro', positive: 'positivo' };

/** O que mostrar de cada item, conforme o indicador. */
function detalhe(chave: string, it: any): string {
  switch (chave) {
    case 'queue': return [it.protocol && `protocolo ${it.protocol}`, it.priority, it.deadline && `prazo ${dataHoraBR(it.deadline)}`, it.answered ? 'respondido' : 'sem resposta', it.open ? 'aberto' : 'fechado'].filter(Boolean).join(' · ');
    case 'contingency': return [it.count != null && `${it.count} nota(s) em contingência`, it.since && `desde ${dataBR(it.since)}`, it.days != null && `${it.days} dia(s)`, ESTADO[it.state] || it.state].filter(Boolean).join(' · ');
    case 'imendes': case 'avant': return it.lastRun ? `última execução ${dataHoraBR(it.lastRun)}` : 'nunca executou';
    case 'contact': return [it.lastContact ? `último contato ${dataBR(it.lastContact)}` : 'sem contato registrado', it.days != null && `${it.days} dia(s)`].filter(Boolean).join(' · ');
    case 'mood': return [it.protocol && `protocolo ${it.protocol}`, SENTIMENTO[it.sentiment] || it.sentiment, it.createdAt && dataBR(it.createdAt)].filter(Boolean).join(' · ');
    case 'punctuality': return [it.workStart && `entra ${it.workStart}`, it.firstAccess ? `primeiro acesso ${dataHoraBR(it.firstAccess)}` : null, it.delayMin != null && `${it.delayMin} min de atraso`, ESTADO[it.state] || it.state].filter(Boolean).join(' · ');
    default: return '';
  }
}

function NomeCliente({ it }: { it: any }) {
  const nome = it.name || `Empresa ${it.companyId ?? ''}`;
  const codigo = it.code ? <span style={{ color: 'var(--t-text-muted)', fontWeight: 400 }}> ({it.code})</span> : null;
  if (it.cliente_id) return <Link href={`/clientes/${it.cliente_id}`} style={{ color: 'var(--t-primary)', fontWeight: 600 }}>{nome}{codigo}</Link>;
  return <span style={{ fontWeight: 600, color: 'var(--t-text-primary)' }}>{nome}{codigo}</span>;
}

function CartaoGrupo({ g }: { g: Grupo }) {
  const [aberto, setAberto] = useState(false);
  const [indAberto, setIndAberto] = useState<string | null>(null);
  const [rentAberta, setRentAberta] = useState(false);
  const r = g.rentabilidade;
  return (
    <div style={{ background: 'var(--t-card-bg)', border: '1px solid var(--t-card-border)', borderRadius: 14, padding: 16 }}>
      <button type="button" onClick={() => setAberto(a => !a)} style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 12, textAlign: 'left', background: 'none', border: 0, cursor: 'pointer', padding: 0 }}>
        <span style={{ fontSize: 28, fontWeight: 800, color: cor(g.score), minWidth: 64 }}>{g.score == null ? '-' : g.score.toFixed(1)}</span>
        <span style={{ flex: 1 }}>
          <span style={{ display: 'block', fontSize: 15, fontWeight: 700, color: 'var(--t-text-primary)' }}>{g.grupo_nome}</span>
          <span style={{ fontSize: 12, color: 'var(--t-text-secondary)' }}>
            {g.clientes} clientes · cobertura {g.cobertura == null ? '-' : `${g.cobertura}%`}{g.provisorio ? ' · provisória' : ''}
            {r ? <> · resultado <b style={{ color: r.resultado >= 0 ? '#16a34a' : '#dc2626' }}>{brl(r.resultado)}</b></> : null}
          </span>
        </span>
        {aberto ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
      </button>

      {aberto && (
        <div style={{ marginTop: 12, borderTop: '1px solid var(--t-card-border)', paddingTop: 8 }}>
          {g.indicadores.map(ind => (
            <div key={ind.chave} style={{ padding: '6px 0' }}>
              <button type="button" disabled={!ind.itens.length} onClick={() => setIndAberto(x => x === ind.chave ? null : ind.chave)}
                style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 10, background: 'none', border: 0, padding: 0, cursor: ind.itens.length ? 'pointer' : 'default', textAlign: 'left' }}>
                <span style={{ width: 48, fontWeight: 700, color: cor(ind.score) }}>{ind.score == null ? '-' : Math.round(ind.score)}</span>
                <span style={{ flex: 1, fontSize: 13, color: 'var(--t-text-primary)' }}>{ind.nome}{ind.peso != null && <span style={{ color: 'var(--t-text-muted)' }}> · peso {ind.peso}</span>}</span>
                <span style={{ fontSize: 12, color: 'var(--t-text-secondary)' }}>{ind.ok ?? '-'}/{ind.total ?? '-'} ok{ind.itens.length ? ` · ${ind.itens.length} com problema` : ''}</span>
                {ind.itens.length ? (indAberto === ind.chave ? <ChevronDown size={14} /> : <ChevronRight size={14} />) : <span style={{ width: 14 }} />}
              </button>
              {indAberto === ind.chave && (
                <ul style={{ margin: '6px 0 4px 58px', padding: 0, listStyle: 'none', display: 'grid', gap: 4 }}>
                  {ind.itens.map((it, i) => (
                    <li key={i} style={{ fontSize: 12.5 }}>
                      {ind.chave === 'punctuality' ? <span style={{ fontWeight: 600, color: 'var(--t-text-primary)' }}>{it.name}</span> : <NomeCliente it={it} />}
                      <span style={{ color: 'var(--t-text-secondary)' }}> · {detalhe(ind.chave, it)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}

          {r && (
            <div style={{ padding: '8px 0 0' }}>
              <button type="button" onClick={() => setRentAberta(x => !x)} style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 10, background: 'none', border: 0, padding: 0, cursor: 'pointer', textAlign: 'left' }}>
                <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: 'var(--t-text-primary)' }}>Rentabilidade do grupo</span>
                <span style={{ fontSize: 12, color: 'var(--t-text-secondary)' }}>receita {brl(r.receita)} · {Math.round(r.horas)} h · custo {brl(r.custo)} ({brl(r.custo_hora)}/h) · {r.negativos} cliente(s) no prejuízo</span>
                {rentAberta ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </button>
              {rentAberta && (
                <ul style={{ margin: '6px 0 4px 0', padding: 0, listStyle: 'none', display: 'grid', gap: 4 }}>
                  {[...r.itens].sort((a, b) => (a.result ?? 0) - (b.result ?? 0)).map((it, i) => (
                    <li key={i} style={{ fontSize: 12.5 }}>
                      <NomeCliente it={it} />
                      <span style={{ color: 'var(--t-text-secondary)' }}> · mensalidade {brl(it.revenue)} · {it.hours != null ? `${Number(it.hours).toFixed(1)} h` : 'sem horas'} · custo {brl(it.cost)} · </span>
                      <b style={{ color: (it.result ?? 0) >= 0 ? '#16a34a' : '#dc2626' }}>{brl(it.result)}</b>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <p style={{ fontSize: 11.5, color: 'var(--t-text-muted)', marginTop: 10 }}>Calculado pelo sistema de suporte em {dataHoraBR(g.processado_em)}.</p>
        </div>
      )}
    </div>
  );
}

export default function SaudeFilaPage() {
  const { isAuthenticated, loading } = useAuth();
  const router = useRouter();
  const [dados, setDados] = useState<Resposta | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');

  useEffect(() => { if (!isAuthenticated && !loading) router.push('/'); }, [isAuthenticated, loading, router]);

  const carregar = useCallback(async (data?: string) => {
    setCarregando(true); setErro('');
    try {
      const res = await apiClient.client.get('/saude-fila', { params: data ? { data } : {} });
      setDados(res.data.data);
    } catch (e: any) {
      setErro(e?.response?.data?.message || 'Não foi possível carregar a saúde da fila.');
    } finally { setCarregando(false); }
  }, []);
  useEffect(() => { if (isAuthenticated) carregar(); }, [isAuthenticated, carregar]);

  // Histórico em formato de gráfico: uma linha por grupo.
  const { serie, nomes } = useMemo(() => {
    const porData = new Map<string, any>(); const nomes = new Map<number, string>();
    for (const h of dados?.historico || []) {
      nomes.set(h.grupo_id, h.grupo_nome);
      if (!porData.has(h.data)) porData.set(h.data, { data: dataBR(h.data).slice(0, 5) });
      porData.get(h.data)[`g${h.grupo_id}`] = h.score;
    }
    return { serie: [...porData.values()], nomes: [...nomes.entries()] };
  }, [dados]);

  if (loading || !isAuthenticated) return null;
  const media = dados?.grupos.length ? dados.grupos.reduce((s, g) => s + (g.score || 0), 0) / dados.grupos.length : null;

  return (
    <DashboardLayout>
      <div style={{ padding: 24, maxWidth: 1100 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <Activity size={18} color="var(--t-primary)" />
          <h1 style={{ fontSize: 18, fontWeight: 800, color: 'var(--t-text-primary)' }}>Saúde da fila</h1>
        </div>
        <p style={{ fontSize: 12.5, color: 'var(--t-text-secondary)', marginBottom: 16 }}>
          A nota que o sistema de suporte calcula para cada grupo técnico todo dia útil, copiada para cá todo dia às 6h. Clique no grupo para ver os clientes de cada problema.
        </p>

        {carregando ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}><Loader2 size={24} className="animate-spin" /></div>
        ) : erro ? (
          <p style={{ fontSize: 13, color: '#dc2626' }}>{erro}</p>
        ) : !dados?.data ? (
          <p style={{ fontSize: 13, color: 'var(--t-text-secondary)' }}>Ainda não há foto da saúde da fila. Ela chega na próxima rodada do radar (todo dia às 6h).</p>
        ) : (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, marginBottom: 16 }}>
              <label style={{ fontSize: 12.5, color: 'var(--t-text-secondary)' }}>
                Dia{' '}
                <select value={dados.data} onChange={e => carregar(e.target.value)} className="ps-input" style={{ marginLeft: 6 }}>
                  {dados.datas.map(d => <option key={d} value={d}>{dataBR(d)}</option>)}
                </select>
              </label>
              {media != null && <span style={{ fontSize: 12.5, color: 'var(--t-text-secondary)' }}>Média dos grupos: <b style={{ color: cor(media) }}>{media.toFixed(1)}</b></span>}
            </div>

            <div style={{ display: 'grid', gap: 10, marginBottom: 24 }}>
              {dados.grupos.map(g => <CartaoGrupo key={g.grupo_id} g={g} />)}
            </div>

            {serie.length > 1 && (
              <div style={{ background: 'var(--t-card-bg)', border: '1px solid var(--t-card-border)', borderRadius: 14, padding: 16 }}>
                <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--t-text-primary)', marginBottom: 8 }}>Nota de cada grupo nos últimos 30 dias</p>
                <div style={{ width: '100%', height: 280 }}>
                  <ResponsiveContainer>
                    <LineChart data={serie}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--t-card-border)" />
                      <XAxis dataKey="data" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} width={32} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      {nomes.map(([id, nome], i) => <Line key={id} type="monotone" dataKey={`g${id}`} name={nome} stroke={LINHAS[i % LINHAS.length]} strokeWidth={2} dot={false} connectNulls />)}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
