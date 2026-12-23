'use client';

// Quadro de demandas (colunas, lista, calendário e equipe). A ficha do card só carrega quando um card é aberto.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import { Loader2 } from 'lucide-react';
import { NOME_ESPERA } from '../Cronometro';
import { erroDe, cartao, Etq, PontoSaude, SlaBadge, Iniciais, fmtData, btn } from './comum';
import dynamic from 'next/dynamic';
import { carregandoSobreposto } from '@/components/ui/CarregandoParte';

// A ficha (com todas as abas) só é baixada quando alguém abre um card.
const FichaDemanda = dynamic(() => import('./ficha').then((m) => m.FichaDemanda), { ssr: false, loading: carregandoSobreposto });

// ─── Quadro ──────────────────────────────────────────────────────────────────

export function QuadroDemandas({ gestao, abrirId, onAberto }: { gestao: boolean; abrirId?: string | null; onAberto?: () => void }) {
  const [dados, setDados] = useState<{ colunas: { key: string; label: string }[]; cards: any[] } | null>(null);
  const [aberta, setAberta] = useState<string | null>(null);
  const [modulo, setModulo] = useState<'' | 'IMPLANTACAO' | 'SERVICO'>('');
  useEffect(() => { if (abrirId) { setAberta(abrirId); onAberto?.(); } }, [abrirId, onAberto]);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [ocultarFinalizados, setOcultarFinalizados] = useState(true);
  const [vista, setVista] = useState<'kanban' | 'lista' | 'calendario' | 'equipe'>('kanban');
  const [rapidos, setRapidos] = useState<string[]>([]);
  const [abertasFinais, setAbertasFinais] = useState<string[]>([]);
  const meuId = useAuth().user?.id;
  const [soRisco, setSoRisco] = useState(false);
  const carregar = useCallback(async () => {
    try { const r = await apiClient.getQuadroImplantacao(null); setDados(r.data.data); } catch { setDados({ colunas: [], cards: [] }); }
  }, []);
  useEffect(() => { carregar(); const t = setInterval(carregar, 60000); window.addEventListener('cronometro:mudou', carregar); return () => { clearInterval(t); window.removeEventListener('cronometro:mudou', carregar); }; }, [carregar]);

  const mover = async (id: string, coluna: string) => {
    const c = dados?.cards.find(x => x.id === id);
    if (!c || c.coluna === coluna) return;
    setDados(d => d && { ...d, cards: d.cards.map(x => (x.id === id ? { ...x, coluna } : x)) });
    try { await apiClient.moverColunaImplantacao(id, coluna); } catch (e) { alert(erroDe(e)); }
    carregar();
  };

  // Finalizado e Cancelados ficam recolhidos (só o contador); toque para abrir.
  const colunas = dados?.colunas || [];
  const filtro = busca.trim().toLowerCase();
  const doModulo = (dados?.cards || []).filter(c => !modulo || c.modulo === modulo);
  const cards = doModulo.filter(c => !filtro || `${c.cliente_razao_social} ${c.cliente_cnpj || ''} ${c.tecnico_nome || ''} ${c.tecnico_apoio_nome || ''}`.toLowerCase().includes(filtro))
    .filter(c => !soRisco || (c.saude && c.saude.nivel !== 'VERDE'))
    .filter(c => !rapidos.includes('meus') || c.tecnico_id === meuId || c.tecnico_apoio_id === meuId)
    .filter(c => !rapidos.includes('virada') || (c.virada_inicio_em && !c.virada_fim_em) || (c.virada_agendada_para && !c.virada_inicio_em && new Date(c.virada_agendada_para).getTime() - Date.now() < 7 * 864e5))
    .filter(c => !rapidos.includes('cliente') || c.esperas_abertas.some((e: any) => e.tipo === 'CLIENTE'));
  const emRisco = doModulo.filter(c => c.saude && c.saude.nivel !== 'VERDE').length;
  const contagem = (m: string) => (dados?.cards || []).filter(c => (!m || c.modulo === m) && !['FINALIZADO', 'CANCELADOS'].includes(c.coluna)).length;
  const resumo = useMemo(() => {
    const ativos = doModulo.filter(c => !['FINALIZADO', 'CANCELADOS'].includes(c.coluna));
    return {
      ativos: ativos.length, risco: ativos.filter(c => c.sla?.situacao === 'EM_RISCO').length, estourado: ativos.filter(c => c.sla?.situacao === 'ESTOURADO').length,
      esperando: ativos.filter(c => c.esperas_abertas.length).length, cobranca: doModulo.filter(c => c.virada_fim_em && !c.cobranca_lancada_em).length,
    };
  }, [doModulo]);

  if (!dados) return <div style={{ padding: 32, color: 'var(--t-text-muted)' }}><Loader2 size={16} className="animate-spin" /> Carregando…</div>;

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {/* Abas sublinhadas, como "Conversas | Fila de Chamados" do WhatsApp (tela sóbria, 16/10/2026). */}
      <div style={{ display: 'flex', gap: 18, alignItems: 'flex-end', borderBottom: '1px solid var(--t-card-border)' }} role="tablist" aria-label="Tipo de demanda">
        {([['', 'Tudo'], ['IMPLANTACAO', 'Implantações'], ['SERVICO', 'Serviços']] as const).map(([k, l]) => (
          <button key={k || 'tudo'} role="tab" aria-selected={modulo === k} onClick={() => setModulo(k)}
            style={{ fontSize: 13, fontWeight: modulo === k ? 600 : 500, padding: '6px 2px 8px', marginBottom: -1, cursor: 'pointer', border: 'none', borderBottom: `2px solid ${modulo === k ? 'var(--t-primary)' : 'transparent'}`, background: 'transparent', color: modulo === k ? 'var(--t-link)' : 'var(--t-text-secondary)' }}>
            {l} <span style={{ color: 'var(--t-text-muted)', fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>{contagem(k)}</span>
          </button>
        ))}
      </div>
      {gestao && <CargaEquipe />}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ ...cartao, display: 'flex', flexWrap: 'wrap' }}>
          {[
            ['Em andamento', resumo.ativos, 'var(--t-text-primary)'], ['Prazo em risco', resumo.risco, '#d97706'], ['Prazo estourado', resumo.estourado, '#dc2626'],
            ['Paradas em espera', resumo.esperando, '#a16207'], ...(modulo !== 'SERVICO' ? [['Cobrança a lançar', resumo.cobranca, '#7c3aed']] : []),
          ].map(([l, v, cor], i) => (
            <div key={l as string} style={{ padding: '6px 14px', display: 'flex', gap: 6, alignItems: 'baseline', borderLeft: i ? '1px solid var(--t-card-border)' : 'none' }}>
              <b style={{ fontSize: 16, fontWeight: 600, color: (v as number) ? cor as string : 'var(--t-text-muted)', fontVariantNumeric: 'tabular-nums' }}>{v as number}</b>
              <span style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>{l}</span>
            </div>
          ))}
        </div>
        <div style={{ flex: 1 }} />
        <button onClick={() => setSoRisco(v => !v)} aria-pressed={soRisco}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, padding: '5px 10px', minHeight: 30, borderRadius: 6, cursor: 'pointer', border: `1px solid ${soRisco ? '#d97706' : 'var(--t-card-border)'}`, background: soRisco ? '#d977060f' : 'transparent', color: soRisco ? '#b45309' : 'var(--t-text-secondary)' }}>
          <span style={{ width: 7, height: 7, borderRadius: 99, background: '#d97706' }} /> Em risco <span style={{ fontVariantNumeric: 'tabular-nums' }}>{emRisco}</span>
        </button>
        {([['meus', 'Meus'], ['virada', 'Virada esta semana'], ['cliente', 'Esperando cliente']] as [string, string][]).map(([k, l]) => (
          <button key={k} onClick={() => setRapidos(r => (r.includes(k) ? r.filter(x => x !== k) : [...r, k]))} aria-pressed={rapidos.includes(k)}
            style={{ fontSize: 12, fontWeight: rapidos.includes(k) ? 600 : 500, padding: '5px 10px', minHeight: 30, borderRadius: 6, cursor: 'pointer', border: `1px solid ${rapidos.includes(k) ? 'var(--t-primary)' : 'var(--t-card-border)'}`, background: rapidos.includes(k) ? 'var(--t-primary-light)' : 'transparent', color: rapidos.includes(k) ? 'var(--t-link)' : 'var(--t-text-secondary)' }}>{l}</button>
        ))}
        <div role="tablist" aria-label="Vista do quadro" style={{ display: 'inline-flex', border: '1px solid var(--t-card-border)', borderRadius: 6, overflow: 'hidden' }}>
          {([['kanban', 'Quadro'], ['lista', 'Lista'], ['calendario', 'Calendário'], ...(gestao ? [['equipe', 'Equipe']] : [])] as [typeof vista, string][]).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={vista === k} onClick={() => setVista(k)}
              style={{ fontSize: 12, fontWeight: vista === k ? 600 : 500, padding: '5px 10px', minHeight: 30, border: 'none', cursor: 'pointer', background: vista === k ? 'var(--t-primary-light)' : 'transparent', color: vista === k ? 'var(--t-link)' : 'var(--t-text-secondary)' }}>{l}</button>
          ))}
        </div>
        <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar cliente ou técnico" className="ps-input" style={{ width: 220 }} />

      </div>
      <div style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>
        Entram aqui sozinhos: <b>implantações</b> quando o contrato é assinado e <b>serviços</b> quando a vendedora move o card para <b>Em execução</b> no kanban de serviços. Mostra os últimos 60 dias e todos os cards ainda abertos.
      </div>
      {cards.filter(c => !['FINALIZADO', 'CANCELADOS'].includes(c.coluna)).length === 0 && (
        <div style={{ ...cartao, padding: 22, textAlign: 'center', color: 'var(--t-text-secondary)', fontSize: 14 }}>
          Nenhuma demanda em andamento{modulo === 'SERVICO' ? ' nos serviços' : modulo === 'IMPLANTACAO' ? ' nas implantações' : ''} agora. As finalizadas ficam na coluna recolhida Finalizado, à direita.
        </div>
      )}
      {vista === 'lista' && <VistaLista cards={cards.filter(c => colunas.some(k => k.key === c.coluna))} abrir={setAberta} />}
      {vista === 'calendario' && <VistaCalendario cards={cards} abrir={setAberta} gestao={gestao} />}
      {vista === 'equipe' && gestao && <VistaEquipe cards={cards} abrir={setAberta} />}
      <div className="pt-kanban" style={{ display: vista === 'kanban' ? 'flex' : 'none', gap: 12, overflowX: 'auto', paddingBottom: 8, alignItems: 'flex-start' }}>
        {colunas.map(col => {
          const doCol = cards.filter(c => c.coluna === col.key);
          const ehFinal = ['FINALIZADO', 'CANCELADOS'].includes(col.key);
          if (ehFinal && !abertasFinais.includes(col.key)) return (
            <button key={col.key} onClick={() => setAbertasFinais(a => [...a, col.key])} title={`Abrir ${col.label}`}
              onDragOver={e => { e.preventDefault(); setSobre(col.key); }} onDragLeave={() => setSobre(s => (s === col.key ? null : s))}
              onDrop={e => { e.preventDefault(); setSobre(null); if (arrastando) mover(arrastando, col.key); setArrastando(null); }}
              style={{ ...cartao, width: 44, minWidth: 44, flexShrink: 0, cursor: 'pointer', background: sobre === col.key ? '#28639710' : 'var(--t-content-bg)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '10px 0' }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: doCol.length ? 'var(--t-text-primary)' : 'var(--t-text-muted)', fontVariantNumeric: 'tabular-nums' }}>{doCol.length}</span>
              <span style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)', fontSize: 11, fontWeight: 600, color: 'var(--t-text-secondary)', letterSpacing: 0.5, whiteSpace: 'nowrap' }}>{col.label}</span>
            </button>
          );
          return (
            <div key={col.key}
              onDragOver={e => { e.preventDefault(); setSobre(col.key); }} onDragLeave={() => setSobre(s => (s === col.key ? null : s))}
              onDrop={e => { e.preventDefault(); setSobre(null); if (arrastando) mover(arrastando, col.key); setArrastando(null); }}
              style={{ ...cartao, minWidth: 250, flex: '1 1 0', background: sobre === col.key ? '#28639710' : 'var(--t-content-bg)', padding: 10, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '2px 4px', gap: 6 }}>
                <b style={{ fontSize: 12, fontWeight: 600, color: 'var(--t-text-secondary)', textTransform: 'uppercase', letterSpacing: 0.3 }}>{col.label}</b>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--t-text-muted)' }}>{doCol.length}</span>
                  {ehFinal && <button onClick={() => setAbertasFinais(a => a.filter(k => k !== col.key))} title="Recolher" style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 14, color: 'var(--t-text-muted)', padding: '0 2px', lineHeight: 1 }}>✕</button>}
                </div>
              </div>
              {doCol.length === 0 && <div style={{ fontSize: 12, color: 'var(--t-text-muted)', textAlign: 'center', padding: '14px 0' }}>Arraste um card para cá</div>}
              {doCol.map(c => (
                <div key={c.id} draggable onDragStart={() => setArrastando(c.id)} onDragEnd={() => setArrastando(null)} onClick={() => setAberta(c.id)}
                  className="pt-card" style={{ ...cartao, padding: 10, cursor: 'pointer', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', minWidth: 0, maxWidth: '100%', overflow: 'hidden', overflowWrap: 'anywhere', gap: 6, opacity: arrastando === c.id ? 0.5 : 1, background: 'var(--t-card-bg)', ...(c.sla?.situacao === 'ESTOURADO' || c.sla?.situacao === 'EM_RISCO' ? { borderLeft: `3px solid ${c.sla.situacao === 'ESTOURADO' ? '#dc2626' : '#d97706'}` } : {}) }}>
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', minWidth: 0 }}>
                    {c.modulo === 'SERVICO' ? <Etq cor="#0891b2">{c.tipo_servico_label || 'Serviço'}</Etq> : <Etq cor={c.tipo_base === 'BANCO_ZERADO' ? '#64748b' : '#16a34a'}>{c.tipo_base === 'BANCO_ZERADO' ? 'Banco zerado' : `Conversão${c.sistema_anterior ? ` ${c.sistema_anterior}` : ''}`}</Etq>}
                    {c.esperas_abertas.length > 0 && <Etq cor="#a16207">⏳ {NOME_ESPERA[c.esperas_abertas[0].tipo]}</Etq>}
                    {c.chamados_em_teste > 0 && <Etq cor="#286397">🧪 {c.chamados_em_teste} chamado(s) voltou: testar</Etq>}
                    {c.ocorrencias_abertas > 0 && <Etq cor="#dc2626">🐞 {c.ocorrencias_abertas} correção</Etq>}
                    {c.virada_agendada_para && !c.virada_inicio_em && <Etq cor="#286397">📅 Virada {new Date(c.virada_agendada_para).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '')}</Etq>}
                    {c.proximo_compromisso && <Etq cor="#0f766e">🗓 {new Date(c.proximo_compromisso.inicio).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '')} · {c.proximo_compromisso.titulo}</Etq>}
                    {c.virada_inicio_em && !c.virada_fim_em && <Etq cor="#7c3aed">🚀 Virada em andamento</Etq>}
                    {c.virada_fim_em && !c.cobranca_lancada_em && <Etq cor="#7c3aed">💰 Cobrança a lançar</Etq>}
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'baseline', minWidth: 0 }}>
                    {c.saude && c.saude.nivel !== 'VERDE' && <span style={{ transform: 'translateY(-1px)', flexShrink: 0 }}><PontoSaude saude={c.saude} /></span>}
                    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--t-text-primary)', lineHeight: 1.3, minWidth: 0, overflowWrap: 'anywhere' }}>{c.cliente_razao_social}</div>
                  </div>
                  {c.proximo_passo && c.proximo_passo.quem !== 'NINGUEM' && (
                    <div style={{ fontSize: 12, lineHeight: 1.35, color: (c.proximo_passo.quem === 'GESTAO') === gestao ? '#286397' : 'var(--t-text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>→ {c.proximo_passo.titulo}</div>
                  )}
                  {c.modulo === 'IMPLANTACAO' && !c.onboarding_ok && !c.legado && <OnboardingNoCard c={c} />}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '4px 8px', flexWrap: 'wrap', minWidth: 0 }}>
                    <span style={{ flex: '0 1 auto', minWidth: 0, maxWidth: '100%', display: 'flex' }}><SlaBadge sla={c.sla} etapa={c.sla_etapa} /></span>
                    <span style={{ marginLeft: 'auto', flexShrink: 0, display: 'inline-flex', gap: 3 }}><Iniciais nome={c.tecnico_nome} />{c.tecnico_apoio_nome && <Iniciais nome={c.tecnico_apoio_nome} apoio />}</span>
                  </div>
                  <div title={`${c.progresso}% concluído`} style={{ height: 3, borderRadius: 99, background: 'var(--t-content-bg)', margin: '2px -2px -4px' }}>
                    <div style={{ height: 3, borderRadius: 99, width: `${c.progresso}%`, background: c.progresso >= 100 ? '#16a34a' : '#286397' }} />
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>
      {aberta && <FichaDemanda id={aberta} gestao={gestao} onClose={() => { setAberta(null); carregar(); }} />}
    </div>
  );
}

const ETAPA_ONB: { key: string; label: string; cor: string; dica: string }[] = [
  { key: 'SEM_TECNICO', label: 'Sem técnico', cor: '#dc2626', dica: 'A gestão designa o técnico' },
  { key: 'PRIMEIRO_CONTATO', label: 'Primeiro contato', cor: '#0369a1', dica: 'Técnico se apresenta ao cliente' },
  { key: 'DIAGNOSTICO', label: 'Diagnóstico', cor: '#286397', dica: 'Levantando a ficha da loja' },
  { key: 'APROVACAO', label: 'Aprovação do cliente', cor: '#7c3aed', dica: 'Cliente confere e aprova' },
  { key: 'CONCLUIDO', label: 'Concluído', cor: '#16a34a', dica: 'Implantação liberada' },
];

/** Onboarding técnico dentro do card do Quadro: etapa, barra de evolução, itens e prazo (a tela separada saiu do menu, 13/11/2026). */
function OnboardingNoCard({ c }: { c: any }) {
  const o = c.onboarding || {};
  const et = ETAPA_ONB.find(e => e.key === o.etapa) || ETAPA_ONB[1];
  const total = c.onboarding_total || 0, feitos = c.onboarding_feitos || 0;
  const cor = o.atrasado ? '#dc2626' : et.cor;
  const prazo = o.prazo ? `${o.atrasado ? 'atrasado · ' : ''}prazo ${fmtData(o.prazo)}` : 'aguardando técnico';
  return (
    <div data-testid="onboarding-card" title={`Onboarding técnico: ${et.label} (${et.dica}). ${feitos} de ${total} itens do roteiro.`} style={{ display: 'grid', gap: 4, padding: '6px 8px', borderRadius: 6, background: `${et.cor}0d`, minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, fontSize: 11, minWidth: 0 }}>
        <span style={{ fontWeight: 600, color: et.cor, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>🔒 Onboarding · {et.label}</span>
        <span style={{ color: 'var(--t-text-muted)', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{feitos}/{total}</span>
      </div>
      <div style={{ height: 5, borderRadius: 99, background: 'color-mix(in srgb, var(--t-card-border) 70%, transparent)', overflow: 'hidden' }} aria-label={`Onboarding ${total ? Math.round((feitos / total) * 100) : 0}%`}>
        <div style={{ height: '100%', borderRadius: 99, width: `${total ? Math.min(100, (feitos / total) * 100) : 0}%`, background: cor, transition: 'width .3s' }} />
      </div>
      <div style={{ fontSize: 10, color: o.atrasado ? '#dc2626' : 'var(--t-text-muted)', fontWeight: o.atrasado ? 600 : 400 }}>{prazo}</div>
    </div>
  );
}

/** Carga da equipe para a supervisão: demandas ativas, viradas em andamento e horas no mês de cada técnico. */
export function CargaEquipe() {
  const [tecnicos, setTecnicos] = useState<any[]>([]);
  useEffect(() => { apiClient.getTecnicosImplantacao(true).then(r => setTecnicos((r.data.data || []).filter((t: any) => t.cargo !== 'SUPERVISAO_TECNICA'))).catch(() => {}); }, []);
  if (!tecnicos.length) return null;
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--t-text-muted)' }}>Carga da equipe</span>
      {tecnicos.map(t => (
        <span key={t.id} title={`${t.ativas} demanda(s) ativa(s) · ${t.em_virada} virada(s) em andamento · ${t.horas_mes}h trabalhadas no mês`}
          style={{ display: 'inline-flex', gap: 6, alignItems: 'baseline', fontSize: 12, padding: '4px 10px', borderRadius: 999, border: '1px solid var(--t-card-border)', background: 'var(--t-card-bg)', fontVariantNumeric: 'tabular-nums' }}>
          <b style={{ fontWeight: 600, color: 'var(--t-text-primary)' }}>{t.nome.split(' ')[0]}</b>
          <span style={{ color: 'var(--t-text-secondary)' }}>{t.ativas} ativas{t.em_virada ? ` · ${t.em_virada} em virada` : ''} · {t.horas_mes}h no mês</span>
        </span>
      ))}
    </div>
  );
}

/** Vistas do quadro além do Kanban: Lista (tabela ordenável), Calendário (mês) e Equipe (14 dias por técnico, só supervisão). */
function VistaLista({ cards, abrir }: { cards: any[]; abrir: (id: string) => void }) {
  const [ord, setOrd] = useState<{ k: string; asc: boolean }>({ k: 'saude', asc: false });
  const ORDEM_COL = ['BACKLOG', 'A_FAZER', 'EM_ANDAMENTO', 'ACOMPANHAMENTO', 'CONCLUIDO', 'VALIDADO', 'FINALIZADO', 'CANCELADOS'];
  const PESO_SAUDE: Record<string, number> = { VERMELHO: 2, AMARELO: 1, VERDE: 0 };
  const valor = (c: any) => ord.k === 'cliente' ? c.cliente_razao_social : ord.k === 'coluna' ? ORDEM_COL.indexOf(c.coluna) : ord.k === 'tecnico' ? (c.tecnico_nome || '') : ord.k === 'prazo' ? (c.sla?.prazo ? new Date(c.sla.prazo).getTime() : Infinity) : PESO_SAUDE[c.saude?.nivel] ?? 0;
  const lista = [...cards].sort((a, b) => { const x = valor(a), y = valor(b); const r = x < y ? -1 : x > y ? 1 : 0; return ord.asc ? r : -r; });
  const cab = (k: string, l: string) => (
    <th onClick={() => setOrd(o => ({ k, asc: o.k === k ? !o.asc : k !== 'saude' }))} style={{ padding: '10px 12px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--t-text-secondary)', cursor: 'pointer', whiteSpace: 'nowrap', userSelect: 'none' }}>
      {l}{ord.k === k ? (ord.asc ? ' ↑' : ' ↓') : ''}
    </th>
  );
  const nomeCol: Record<string, string> = { BACKLOG: 'BackLog', A_FAZER: 'A fazer', EM_ANDAMENTO: 'Em andamento', ACOMPANHAMENTO: 'Acompanhamento', CONCLUIDO: 'Concluído', VALIDADO: 'Validado', FINALIZADO: 'Finalizado', CANCELADOS: 'Cancelado' };
  return (
    <div style={{ ...cartao, overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 760 }}>
        <thead style={{ borderBottom: '1px solid var(--t-card-border)' }}><tr>{cab('saude', 'Saúde')}{cab('cliente', 'Cliente')}{cab('coluna', 'Coluna')}<th style={{ padding: '10px 12px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--t-text-secondary)' }}>Próximo passo</th>{cab('tecnico', 'Técnico')}{cab('prazo', 'Prazo')}</tr></thead>
        <tbody>
          {lista.map(c => (
            <tr key={c.id} onClick={() => abrir(c.id)} style={{ borderTop: '1px solid var(--t-card-border)', cursor: 'pointer' }}>
              <td style={{ padding: '10px 12px' }}><PontoSaude saude={c.saude} tamanho={10} /></td>
              <td style={{ padding: '10px 12px', fontSize: 13 }}><div style={{ fontWeight: 600, color: 'var(--t-text-primary)' }}>{c.cliente_razao_social}</div><div style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>{c.modulo === 'SERVICO' ? c.tipo_servico_label || 'Serviço' : c.tipo_base === 'BANCO_ZERADO' ? 'Banco zerado' : 'Conversão'}</div></td>
              <td style={{ padding: '10px 12px', fontSize: 13, color: 'var(--t-text-secondary)', whiteSpace: 'nowrap' }}>{nomeCol[c.coluna] || c.coluna}</td>
              <td style={{ padding: '10px 12px', fontSize: 13, color: 'var(--t-text-primary)' }}>{c.proximo_passo?.titulo || '—'}</td>
              <td style={{ padding: '10px 12px', fontSize: 13, color: c.tecnico_nome ? 'var(--t-text-secondary)' : '#dc2626', whiteSpace: 'nowrap' }}>{c.tecnico_nome ? `${c.tecnico_nome.split(' ')[0]}${c.tecnico_apoio_nome ? ` + ${c.tecnico_apoio_nome.split(' ')[0]}` : ''}` : 'sem técnico'}</td>
              <td style={{ padding: '10px 12px' }}><SlaBadge sla={c.sla} etapa={c.sla_etapa} /></td>
            </tr>
          ))}
          {lista.length === 0 && <tr><td colSpan={6} style={{ padding: 20, textAlign: 'center', fontSize: 13, color: 'var(--t-text-muted)' }}>Nenhuma demanda.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

type EventoAgenda = { id: string; dia: string; hora?: string; tipo: 'VIRADA' | 'TREINO'; titulo: string; cliente: string; tecnico?: string | null };
const diaBR = (d: Date) => new Date(d.getTime() - 3 * 3600000).toISOString().slice(0, 10);
function eventosDosCards(cards: any[]): EventoAgenda[] {
  const ev: EventoAgenda[] = [];
  for (const c of cards) {
    if (c.virada_agendada_para && !c.virada_inicio_em) { const d = new Date(c.virada_agendada_para); ev.push({ id: c.id, dia: diaBR(d), hora: d.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }), tipo: 'VIRADA', titulo: 'Virada', cliente: c.cliente_razao_social, tecnico: c.tecnico_nome }); }
    for (const f of c.treinos_marcados || []) ev.push({ id: c.id, dia: diaBR(new Date(f.marcada_em)), tipo: 'TREINO', titulo: `Treino fase ${f.ordem}`, cliente: c.cliente_razao_social, tecnico: c.tecnico_nome });
  }
  return ev.sort((a, b) => (a.dia + (a.hora || '')).localeCompare(b.dia + (b.hora || '')));
}
function ChipEvento({ e, abrir, mostrarTecnico }: { e: EventoAgenda; abrir: (id: string) => void; mostrarTecnico?: boolean }) {
  return (
    <button onClick={() => abrir(e.id)} title={`${e.titulo} · ${e.cliente}${e.tecnico ? ` · ${e.tecnico}` : ''}`}
      style={{ display: 'block', width: '100%', textAlign: 'left', fontSize: 11, lineHeight: 1.3, padding: '3px 6px', borderRadius: 6, border: 'none', cursor: 'pointer', marginTop: 3,
        background: e.tipo === 'VIRADA' ? '#2863971a' : '#0891b214', color: 'var(--t-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
      {e.tipo === 'VIRADA' ? '🚀' : '🎓'} {e.hora ? `${e.hora} ` : ''}{e.cliente}{mostrarTecnico && e.tecnico ? ` · ${e.tecnico.split(' ')[0]}` : ''}
    </button>
  );
}
function VistaCalendario({ cards, abrir, gestao }: { cards: any[]; abrir: (id: string) => void; gestao: boolean }) {
  const hoje = diaBR(new Date());
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const [y, m] = mes.split('-').map(Number);
  const primeiro = new Date(Date.UTC(y, m - 1, 1)), dias = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const vazio = primeiro.getUTCDay();
  const ev = eventosDosCards(cards);
  const mover = (n: number) => { const d = new Date(Date.UTC(y, m - 1 + n, 1)); setMes(d.toISOString().slice(0, 7)); };
  const nomeMes = primeiro.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const doMes = ev.filter(e => e.dia.startsWith(mes));
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button onClick={() => mover(-1)} aria-label="Mês anterior" style={{ ...btn('#64748b', false), minHeight: 32 }}>‹</button>
        <b style={{ fontSize: 15, color: 'var(--t-text-primary)', textTransform: 'capitalize', minWidth: 160, textAlign: 'center' }}>{nomeMes}</b>
        <button onClick={() => mover(1)} aria-label="Próximo mês" style={{ ...btn('#64748b', false), minHeight: 32 }}>›</button>
        <button onClick={() => setMes(hoje.slice(0, 7))} style={{ ...btn('#286397', false), minHeight: 32 }}>Hoje</button>
        <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--t-text-muted)' }}>{doMes.length} compromisso(s) · 🚀 virada · 🎓 treinamento</span>
      </div>
      <div className="pt-cal-grade" style={{ ...cartao, display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', overflow: 'hidden' }}>
        {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(n => <div key={n} style={{ padding: '6px 8px', fontSize: 11, fontWeight: 600, color: 'var(--t-text-muted)', borderBottom: '1px solid var(--t-card-border)' }}>{n}</div>)}
        {Array.from({ length: vazio }, (_, k) => <div key={`v${k}`} style={{ borderTop: '1px solid var(--t-card-border)', minHeight: 84, background: 'var(--t-content-bg)' }} />)}
        {Array.from({ length: dias }, (_, k) => {
          const dia = `${mes}-${String(k + 1).padStart(2, '0')}`;
          const doDia = doMes.filter(e => e.dia === dia);
          return (
            <div key={dia} style={{ borderTop: '1px solid var(--t-card-border)', borderLeft: (vazio + k) % 7 ? '1px solid var(--t-card-border)' : 'none', minHeight: 84, padding: 4, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: dia === hoje ? 700 : 500, color: dia === hoje ? '#286397' : 'var(--t-text-secondary)', fontVariantNumeric: 'tabular-nums' }}>{k + 1}</div>
              {doDia.slice(0, 3).map((e, j) => <ChipEvento key={j} e={e} abrir={abrir} mostrarTecnico={gestao} />)}
              {doDia.length > 3 && <div style={{ fontSize: 11, color: 'var(--t-text-muted)', marginTop: 2 }}>+{doDia.length - 3}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
function VistaEquipe({ cards, abrir }: { cards: any[]; abrir: (id: string) => void }) {
  const hoje = new Date();
  const dias = Array.from({ length: 14 }, (_, k) => diaBR(new Date(hoje.getTime() + k * 864e5)));
  const ev = eventosDosCards(cards);
  const ativos = cards.filter(c => !['CONCLUIDO', 'VALIDADO', 'FINALIZADO', 'CANCELADOS'].includes(c.coluna));
  const nomes = [...new Set(ativos.map(c => c.tecnico_nome || ''))].sort((a, b) => (a ? (b ? a.localeCompare(b) : -1) : 1));
  const PESO: Record<string, number> = { VERMELHO: 0, AMARELO: 1, VERDE: 2 };
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>Próximos 14 dias por técnico (viradas e treinamentos marcados) e as demandas ativas de cada um, piores primeiro.</div>
      <div style={{ ...cartao, overflowX: 'auto' }}>
        <div style={{ display: 'grid', gridTemplateColumns: `160px repeat(14, minmax(64px, 1fr))`, minWidth: 160 + 14 * 64 }}>
          <div style={{ padding: '8px 10px', borderBottom: '1px solid var(--t-card-border)' }} />
          {dias.map(d => { const dt = new Date(`${d}T12:00:00-03:00`); const fds = [0, 6].includes(dt.getUTCDay()); return (
            <div key={d} style={{ padding: '8px 4px', fontSize: 11, textAlign: 'center', fontWeight: d === dias[0] ? 700 : 500, color: d === dias[0] ? '#286397' : 'var(--t-text-muted)', borderBottom: '1px solid var(--t-card-border)', background: fds ? 'var(--t-content-bg)' : 'transparent', textTransform: 'capitalize' }}>
              {dt.toLocaleDateString('pt-BR', { weekday: 'short', timeZone: 'America/Sao_Paulo' }).replace('.', '')}<br />{d.slice(8, 10)}/{d.slice(5, 7)}
            </div>); })}
          {nomes.map(nome => {
            const meus = ativos.filter(c => (c.tecnico_nome || '') === nome).sort((a, b) => (PESO[a.saude?.nivel] ?? 2) - (PESO[b.saude?.nivel] ?? 2));
            return (
              <div key={nome || 'sem'} style={{ display: 'contents' }}>
                <div style={{ padding: '10px', borderTop: '1px solid var(--t-card-border)', gridRow: 'span 2' }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: nome ? 'var(--t-text-primary)' : '#dc2626' }}>{nome ? nome.split(' ').slice(0, 2).join(' ') : 'Sem técnico'}</div>
                  <div style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>{meus.length} ativa(s){meus.filter(c => c.saude?.nivel !== 'VERDE').length ? ` · ${meus.filter(c => c.saude?.nivel !== 'VERDE').length} em risco` : ''}</div>
                </div>
                {dias.map(d => (
                  <div key={d} style={{ borderTop: '1px solid var(--t-card-border)', borderLeft: '1px solid var(--t-card-border)', padding: 3, minHeight: 44, minWidth: 0 }}>
                    {ev.filter(e => e.dia === d && (e.tecnico || '') === nome).map((e, j) => <ChipEvento key={j} e={e} abrir={abrir} />)}
                  </div>
                ))}
                <div style={{ gridColumn: '2 / -1', padding: '6px 6px 10px', display: 'flex', gap: 6, flexWrap: 'wrap', borderLeft: '1px solid var(--t-card-border)' }}>
                  {meus.map(c => (
                    <button key={c.id} onClick={() => abrir(c.id)} title={c.saude?.motivos?.join(' · ') || c.proximo_passo?.titulo}
                      style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 12, padding: '4px 10px', borderRadius: 999, border: '1px solid var(--t-card-border)', background: 'var(--t-card-bg)', cursor: 'pointer', color: 'var(--t-text-primary)', maxWidth: 260 }}>
                      <PontoSaude saude={c.saude} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.cliente_razao_social}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
