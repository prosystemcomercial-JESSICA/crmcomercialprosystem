'use client';

// Ficha da demanda (gaveta que abre ao clicar num card do quadro): cabeçalho, contatos, próximo passo e abas.

import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import { X, Loader2, CheckCircle, Rocket, FileText, GraduationCap, Bug, Clock, ClipboardList, MessageSquare, Play, Users, Settings, Phone, Building2 } from 'lucide-react';
import { BotoesDemanda, ModalPausa, useCronometro } from '../Cronometro';
import { AbaPrints, AbaHistoricoCard } from '../PrintsHistorico';
import { AgendaDoCard } from '../Agenda';
import { erroDe, EtqSegmento, SEGMENTO_CAB, btn, COR_SAUDE, PontoSaude, contatosDoCliente, avisarCronometro, soDigitos } from './comum';
import type { Aba } from './comum';
import { AbaOnboarding, AbaFicha, AbaChecklist, AbaVirada, AbaAssistida, AbaTreinamento, AbaCorrecoes, AbaTempos } from './ficha-abas-etapas';
import { AbaFichaCliente, AbaTarefasCliente, AbaTestes, AbaAnexos, AbaInventario, AbaObservacoes, AbaResumo, AbaCliente, PainelContatos, DesignarTecnico } from './ficha-abas-cliente';

export function FichaDemanda({ id, gestao, onClose, abaInicial }: { id: string; gestao: boolean; onClose: () => void; abaInicial?: Aba }) {
  const [d, setD] = useState<any | null>(null);
  const [aba, setAba] = useState<Aba>(abaInicial || 'resumo');
  const [lateral, setLateral] = useState(false);
  const carregar = useCallback(async () => {
    try { setD((await apiClient.getPortalImplantacao(id)).data.data); }
    catch (e) { alert(erroDe(e)); onClose(); }
  }, [id, onClose]);
  useEffect(() => { carregar(); window.addEventListener('cronometro:mudou', carregar); return () => window.removeEventListener('cronometro:mudou', carregar); }, [carregar]);
  // Primeiro contato pendente: o card já abre no onboarding (uma vez, sem brigar com a escolha do técnico).
  const pedeOnboarding = !!d && d.implantacao.modulo !== 'SERVICO' && !!d.onboarding_secoes && !d.onboarding_ok;
  const [abriuOnboarding, setAbriuOnboarding] = useState(false);
  useEffect(() => { if (pedeOnboarding && !abaInicial && !abriuOnboarding) { setAba('onboarding'); setAbriuOnboarding(true); } }, [pedeOnboarding, abaInicial, abriuOnboarding]);
  if (!d) return <Gaveta onClose={onClose}><div style={{ padding: 30 }}><Loader2 className="animate-spin" size={18} /></div></Gaveta>;
  const i = d.implantacao;
  const servico = i.modulo === 'SERVICO';
  const abas: [Aba, string, any][] = [
    ...(!servico && d.onboarding_secoes ? [['onboarding', d.onboarding_ok ? 'Onboarding técnico ✓' : '🔒 Onboarding técnico', Users] as [Aba, string, any]] : []),
    ['resumo', 'Resumo', ClipboardList], ['agenda', 'Agenda com o cliente', Clock], ['fichacliente', 'Cadastro do cliente', Building2], ['observacoes', 'Observações', MessageSquare], ...(!servico ? [['ficha', 'Ficha de coleta', FileText] as [Aba, string, any]] : []), ['checklist', 'Checklist', CheckCircle],
    ...(!servico ? [['virada', 'Virada e cobrança', Rocket] as [Aba, string, any], ...(d.assistida ? [['assistida', `Operação assistida ${d.assistida.feitos}/${d.assistida.total}`, CheckCircle] as [Aba, string, any]] : []), ['treinamento', 'Treinamento', GraduationCap] as [Aba, string, any]] : []),
    ['correcoes', `Correções${d.ocorrencias.filter((o: any) => o.situacao !== 'RESOLVIDA').length ? ` (${d.ocorrencias.filter((o: any) => o.situacao !== 'RESOLVIDA').length})` : ''}`, Bug],
    ['tempos', 'Tempos', Clock], ['cliente', 'Página do cliente', Users], ['historico', 'Histórico do card', MessageSquare], ['prints', 'Prints', FileText],
    // Testes de conversão: só na conversão (banco zerado não tem, a não ser que já existam testes registrados).
    ...(!servico && (d.implantacao.tipo_base !== 'BANCO_ZERADO' || (d.testes || []).length) ? [['testes', `Testes de conversão${(d.testes || []).filter((t: any) => ['PENDENTE', 'DIVERGENTE'].includes(t.resultado)).length ? ` (${(d.testes || []).filter((t: any) => ['PENDENTE', 'DIVERGENTE'].includes(t.resultado)).length})` : ''}`, CheckCircle] as [Aba, string, any]] : []),
    ['anexos', `Arquivos${(d.anexos || []).length ? ` (${d.anexos.length})` : ''}`, FileText], ['inventario', 'Inventário técnico', Settings],
    ['tarefascliente', `Tarefas do cliente${(d.tarefas_cliente || []).filter((t: any) => t.status !== 'CONCLUIDA').length ? ` (${(d.tarefas_cliente || []).filter((t: any) => t.status !== 'CONCLUIDA').length})` : ''}`, FileText],
  ];
  // Ficha confortável (26/10/2026): menu de seções à esquerda (sem abas em dois níveis), conteúdo no meio
  // e, à direita, o próximo passo e os contatos sempre à vista. Telas estreitas: o menu vira lista e o painel vira botão.
  const GRUPOS_ABA: { k: string; l: string; subs: Aba[] }[] = [
    { k: 'visao', l: 'Visão geral', subs: ['resumo', 'agenda'] },
    { k: 'execucao', l: 'Execução', subs: ['onboarding', 'checklist', 'testes', 'virada', 'assistida', 'treinamento', 'correcoes'] },
    { k: 'cliente', l: 'Cliente', subs: ['fichacliente', 'ficha', 'tarefascliente', 'inventario', 'anexos', 'cliente'] },
    { k: 'registros', l: 'Registros', subs: ['prints', 'historico', 'observacoes', 'tempos'] },
  ];
  const dispo = new Map(abas.map(([k, l, Icon]) => [k, { l: k === 'resumo' ? 'Visão geral' : String(l).replace(/^🔒 /, ''), Icon }]));
  const grupos = GRUPOS_ABA.map(g => ({ ...g, subs: g.subs.filter(s => dispo.has(s)) })).filter(g => g.subs.length);
  // Até o onboarding terminar, estas seções ficam travadas (o conteúdo explica o porquê).
  const travadas: Aba[] = !servico && !d.onboarding_ok ? ['checklist', 'testes', 'virada', 'assistida', 'treinamento'] : [];
  const abaDoPasso = d.proximo_passo?.quem !== 'NINGUEM' ? d.proximo_passo?.aba : null;
  // Campo que falta no roteiro: as perguntas ficam no onboarding, o resto na ficha de coleta.
  const irParaCampo = (k: string) => {
    const pergunta = (d.perguntas_primeiro_contato || []).includes(k);
    setAba(pergunta ? 'onboarding' : 'ficha');
    focarCampo(pergunta ? `pc-${k}` : `fc-${k}`);
  };
  const tituloAba = dispo.get(aba)?.l || '';
  return (
    <Gaveta onClose={onClose}>
      <style>{CSS_FICHA}</style>
      <header className="pf-cab">
        <div className="pf-id">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <EtqSegmento info={d.segmento_info} segmentoCadastro={d.cliente_ficha?.segmento} perfil={d.perfil?.segmento} />
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--t-link)' }}>{d.perfil?.segmento && SEGMENTO_CAB[d.perfil.segmento] ? String(d.tipo_demanda || '').replace(` · ${SEGMENTO_CAB[d.perfil.segmento].nome}`, '') : d.tipo_demanda}</span>
          </div>
          <h2 title={i.cliente_razao_social}>{i.cliente_razao_social}</h2>
          <div className="pf-meta">
            {[i.cliente_cnpj, i.plano, i.tecnico_nome ? `Técnico ${i.tecnico_nome.trim()}${i.tecnico_apoio_nome ? ` e ${i.tecnico_apoio_nome.trim()} (apoio)` : ''}` : 'Sem técnico', d.prazo_ajuste_ms >= 36e5 ? `prazo pausado +${Math.round(d.prazo_ajuste_ms / 36e5)}h (espera do cliente)` : null].filter(Boolean).map((t, k) => <span key={k}>{k ? <span style={{ marginRight: 8, opacity: .5 }}>·</span> : null}{t}</span>)}
          </div>
        </div>
        <div className="pf-marcos"><LinhaMarcos d={d} /></div>
        <div className="pf-acoes">
          <BotoesDemanda implantacao={{ ...i, onboarding_ok: d.onboarding_ok }} />
          <button className="pf-ver-lateral" onClick={() => setLateral(v => !v)} aria-expanded={lateral} style={btn('#286397', false)}><Phone size={14} /> Contatos e próximo passo</button>
          <button onClick={onClose} aria-label="Fechar" style={{ width: 40, height: 40, borderRadius: 8, border: 'none', background: 'transparent', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><X size={20} style={{ color: 'var(--t-text-muted)' }} /></button>
        </div>
        {d.saude && d.saude.nivel !== 'VERDE' && (
          <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8, alignItems: 'baseline', fontSize: 13.5, color: COR_SAUDE[d.saude.nivel] }}>
            <PontoSaude saude={d.saude} /><span><b style={{ fontWeight: 600 }}>{d.saude.nivel === 'VERMELHO' ? 'Precisa de atenção agora' : 'Atenção'}:</b> {d.saude.motivos.join(' · ')}</span>
          </div>
        )}
      </header>
      <div className={`pf-corpo${lateral ? ' pf-com-lateral' : ''}`}>
        <nav className="pf-menu" aria-label="Seções da demanda">
          {grupos.map(g => (
            <div key={g.k} style={{ display: 'grid', gap: 2 }}>
              <div className="pf-menu-grupo">{g.l}</div>
              {g.subs.map(k => (
                <button key={k} className="pf-item" aria-current={aba === k ? 'page' : undefined} onClick={() => setAba(k)}>
                  <span className={`pf-ponto${k === abaDoPasso ? ' pf-ponto-vez' : ''}`} title={k === abaDoPasso ? 'Próximo passo' : undefined} />
                  <span style={{ flex: 1, minWidth: 0 }}>{dispo.get(k)?.l}</span>
                  {travadas.includes(k) && <span title="Liberado depois do onboarding técnico" aria-label="travado">🔒</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="pf-conteudo">
          <div className="pf-menu-sel">
            <select aria-label="Seção" value={aba} onChange={e => setAba(e.target.value as Aba)} className="ps-input w-full">
              {grupos.map(g => <optgroup key={g.k} label={g.l}>{g.subs.map(k => <option key={k} value={k}>{dispo.get(k)?.l}{travadas.includes(k) ? ' (travado)' : ''}</option>)}</optgroup>)}
            </select>
          </div>
          <div className="pf-conteudo-in">
          <h3 className="pf-titulo">{tituloAba}</h3>
        {aba === 'onboarding' && <AbaOnboarding d={d} recarregar={carregar} irPara={setAba} irParaCampo={irParaCampo} />}
        {aba === 'fichacliente' && <AbaFichaCliente d={d} />}
        {aba === 'tarefascliente' && <AbaTarefasCliente d={d} recarregar={carregar} />}
        {aba === 'testes' && <AbaTestes d={d} recarregar={carregar} />}
        {aba === 'anexos' && <AbaAnexos d={d} recarregar={carregar} />}
        {aba === 'inventario' && <AbaInventario d={d} />}
        {aba === 'observacoes' && <AbaObservacoes id={d.implantacao.id} />}
        {aba === 'resumo' && <AbaResumo d={d} gestao={gestao} recarregar={carregar} />}
        {aba === 'agenda' && <AgendaDoCard implantacaoId={i.id} cliente={i.cliente_razao_social} tecnicoId={i.tecnico_id} contatos={contatosDoCliente(d)} gestao={gestao} />}
        {aba === 'ficha' && <AbaFicha d={d} recarregar={carregar} irPara={setAba} />}
        {aba === 'checklist' && <AbaChecklist d={d} recarregar={carregar} />}
        {aba === 'virada' && <AbaVirada d={d} gestao={gestao} recarregar={carregar} />}
        {aba === 'assistida' && <AbaAssistida d={d} recarregar={carregar} />}
        {aba === 'treinamento' && <AbaTreinamento d={d} recarregar={carregar} />}
        {aba === 'correcoes' && <AbaCorrecoes d={d} recarregar={carregar} />}
        {aba === 'tempos' && <AbaTempos d={d} />}
        {aba === 'cliente' && <AbaCliente d={d} recarregar={carregar} />}
        {aba === 'historico' && <AbaHistoricoCard id={i.id} />}
        {aba === 'prints' && <AbaPrints id={i.id} gestao={gestao} />}
          </div>
        </div>
        <aside className="pf-lateral" aria-label="Próximo passo e contatos">
          <FaixaProximoPasso d={d} gestao={gestao} aba={aba} irPara={(a: Aba) => { setAba(a); setLateral(false); }} recarregar={carregar} />
          <div style={{ display: 'grid', gap: 8 }}>
            <div className="pf-menu-grupo" style={{ padding: 0 }}>Contatos</div>
            <PainelContatos d={d} gestao={gestao} recarregar={carregar} />
          </div>
        </aside>
      </div>
      <BarraCelularCard d={d} />
    </Gaveta>
  );
}

// Estilos da ficha confortável. Desktop é o uso principal (o dia todo): espaçoso, alvos de 40px+, texto 14-15px.
const CSS_FICHA = `
.pf-cab{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px 24px;align-items:center;padding:16px 24px 14px;border-bottom:1px solid var(--t-card-border)}
.pf-id{min-width:0}
.pf-id h2{margin:2px 0 0;font-size:20px;font-weight:600;letter-spacing:-.01em;line-height:1.25;color:var(--t-text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pf-meta{font-size:13px;color:var(--t-text-muted);margin-top:3px;display:flex;gap:8px;flex-wrap:wrap}
.pf-marcos{min-width:0;grid-column:1 / -1;grid-row:2;max-width:980px}
.pf-acoes{display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:flex-end}
.pf-ver-lateral{display:none !important}
.pf-corpo{flex:1;min-height:0;display:grid;grid-template-columns:240px minmax(0,1fr) 360px;position:relative}
.pf-menu{border-right:1px solid var(--t-card-border);overflow-y:auto;padding:16px 12px;display:grid;align-content:start;gap:14px;background:var(--t-content-bg)}
.pf-menu-grupo{font-size:11px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--t-text-muted);padding:0 10px 4px}
.pf-item{display:flex;align-items:center;gap:10px;width:100%;text-align:left;border:0;background:transparent;border-radius:8px;padding:9px 10px;min-height:40px;font-size:14px;color:var(--t-text-secondary);cursor:pointer;transition:background-color .12s}
.pf-item:hover{background:var(--t-card-bg)}
.pf-item[aria-current=page]{background:var(--t-card-bg);color:var(--t-link);font-weight:600;box-shadow:inset 3px 0 0 var(--t-primary)}
.pf-ponto{width:8px;height:8px;border-radius:99px;flex-shrink:0;background:transparent}
.pf-ponto-vez{background:var(--t-primary)}
.pf-conteudo{overflow-y:auto;min-width:0;display:flex;flex-direction:column}
.pf-menu-sel{display:none;padding:12px 16px 0}
.pf-conteudo-in{padding:24px 32px 32px;display:grid;gap:18px;align-content:start;flex:1;width:100%;max-width:1040px;font-size:14px}
.pf-titulo{margin:0;font-size:20px;font-weight:600;color:var(--t-text-primary);letter-spacing:-.01em}
.pf-lateral{border-left:1px solid var(--t-card-border);overflow-y:auto;padding:20px;display:grid;align-content:start;gap:20px;background:var(--t-content-bg)}
.pf-rodape{position:sticky;bottom:0;margin:0 -32px;padding:14px 32px;border-top:1px solid var(--t-card-border);background:var(--t-card-bg);display:flex;gap:12px;align-items:center;flex-wrap:wrap;z-index:2;box-shadow:0 -6px 16px rgba(0,0,0,.05)}
.pf-salvo{font-size:13px;color:var(--t-text-muted)}
.pf-salvo[data-estado=salvando],.pf-salvo[data-estado=pendente]{color:#b45309}
.pf-salvo[data-estado=erro]{color:#dc2626;font-weight:600}
.pf-grupo{border:1px solid var(--t-card-border);border-radius:12px;overflow:hidden;background:var(--t-card-bg)}
.pf-grupo>header{display:flex;justify-content:space-between;align-items:baseline;gap:8px;padding:12px 18px;background:var(--t-content-bg);border-bottom:1px solid var(--t-card-border)}
.pf-grupo>header b{font-size:14px;font-weight:600;color:var(--t-text-primary)}
.pf-grupo>header span{font-size:13px;color:var(--t-text-muted);font-variant-numeric:tabular-nums}
.pf-perg{display:grid;grid-template-columns:30px minmax(0,1fr) minmax(220px,340px);gap:14px;align-items:center;padding:12px 18px;min-height:60px;border-top:1px solid var(--t-card-border)}
.pf-perg:first-of-type{border-top:0}
.pf-perg label{font-size:14.5px;font-weight:500;color:var(--t-text-primary);line-height:1.4}
.pf-num{width:26px;height:26px;border-radius:99px;display:grid;place-items:center;font-size:12px;font-weight:600;color:var(--t-text-muted);border:1.5px solid var(--t-card-border);font-variant-numeric:tabular-nums}
.pf-perg[data-ok=true] .pf-num{background:#16a34a;border-color:#16a34a;color:#fff}
.pf-campos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px 20px;padding:18px}
.pf-campo{display:grid;gap:6px;align-content:start}
.pf-campo>label,.pf-campo>span.pf-rot{font-size:13.5px;font-weight:500;color:var(--t-text-secondary)}
.pf-seg{display:inline-flex;border:1px solid var(--t-card-border);border-radius:8px;overflow:hidden;background:var(--t-card-bg);max-width:100%;flex-wrap:wrap}
.pf-seg button{border:0;min-height:42px;padding:0 18px;background:transparent;color:var(--t-text-secondary);font-size:14px;font-weight:500;cursor:pointer;flex:1 1 auto}
.pf-seg button+button{border-left:1px solid var(--t-card-border)}
.pf-seg button[aria-pressed=true]{background:var(--t-primary-light);color:var(--t-link);font-weight:700}
.pf-seg button[aria-pressed=true][data-v=Sim]{background:#16a34a14;color:#15803d}
.pf-num-campo{display:flex;gap:6px;align-items:center}
.pf-num-campo input{max-width:96px;text-align:center;font-variant-numeric:tabular-nums}
.pf-num-campo button{width:42px;height:42px;border:1px solid var(--t-card-border);background:var(--t-card-bg);border-radius:8px;font-size:18px;color:var(--t-text-secondary);cursor:pointer}
.pf-chk{display:flex;gap:12px;align-items:flex-start;padding:12px 14px;min-height:48px;font-size:14px;line-height:1.45;cursor:pointer;border-radius:8px;transition:background-color .12s}
.pf-chk:hover{background:var(--t-content-bg)}
.pf-chk input{margin-top:1px;flex-shrink:0}
.pf-auto{display:inline-block;font-size:12.5px;color:var(--t-text-muted);text-decoration:none}
.pf-link{background:none;border:none;padding:0;font:inherit;color:#286397;text-decoration:underline;text-underline-offset:2px;cursor:pointer}
.pf-foco{outline:2px solid #286397;outline-offset:3px;border-radius:6px}
@media (max-width:1180px){
  .pf-corpo{grid-template-columns:220px minmax(0,1fr)}
  .pf-lateral{display:none;position:absolute;right:0;top:0;bottom:0;width:min(360px,92%);z-index:5;box-shadow:-12px 0 32px rgba(0,0,0,.18)}
  .pf-com-lateral .pf-lateral{display:grid}
  .pf-ver-lateral{display:inline-flex !important}
}
@media (max-width:760px){
  .pf-corpo{grid-template-columns:minmax(0,1fr)}
  .pf-menu{display:none}
  .pf-menu-sel{display:block}
  .pf-cab{padding:12px 16px;gap:8px;grid-template-columns:minmax(0,1fr)}
  .pf-acoes{justify-content:flex-start}
  .pf-marcos{display:none}
  .pf-ver-lateral{display:none !important}
  .pf-id h2{font-size:17px;white-space:normal}
  .pf-conteudo-in{padding:16px}
  .pf-titulo{display:none}
  .pf-rodape{margin:0 -16px;padding:12px 16px}
  .pf-perg{grid-template-columns:26px minmax(0,1fr)}
  .pf-perg>div{grid-column:2}
  .pf-campos{grid-template-columns:minmax(0,1fr);padding:14px}
}
`;

/** Leva até um campo de outra seção: espera a seção abrir, rola até ele e destaca por um instante. */
function focarCampo(id: string) {
  setTimeout(() => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.focus({ preventScroll: true });
    const caixa = el.closest('.pf-campo, .pf-perg') || el;
    caixa.classList.add('pf-foco');
    setTimeout(() => caixa.classList.remove('pf-foco'), 2000);
  }, 80);
}

function Gaveta({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 65, background: 'rgba(0,0,0,.45)', display: 'flex', justifyContent: 'flex-end' }} onClick={onClose}>
      <div onClick={e => e.stopPropagation()} style={{ width: 'min(1400px, 100%)', height: '100%', background: 'var(--t-card-bg)', display: 'flex', flexDirection: 'column', boxShadow: '-12px 0 40px rgba(0,0,0,.18)' }}>{children}</div>
    </div>
  );
}

// ─── Próximo passo do card (Fase 1): o que fazer agora e o botão que faz ───
// Técnico do card: Começar agora, Ir para a aba, Pedir validação. Supervisão: Designar, Validar, Devolver, Finalizar.

const NOME_ABA: Record<string, string> = { testes: 'Testes de conversão', onboarding: 'Onboarding', ficha: 'Ficha de coleta', checklist: 'Checklist', virada: 'Virada', assistida: 'Operação assistida', treinamento: 'Treinamento', correcoes: 'Correções' };

function FaixaProximoPasso({ d, gestao, aba, irPara, recarregar }: { d: any; gestao: boolean; aba: string; irPara: (a: any) => void; recarregar: () => void }) {
  const p = d.proximo_passo, i = d.implantacao;
  const { user } = useAuth();
  const { sessao } = useCronometro();
  const [ocupado, setOcupado] = useState(false);
  const [devolvendo, setDevolvendo] = useState(false);
  const [motivo, setMotivo] = useState('');
  if (!p || p.quem === 'NINGUEM') return null;
  const souTecnico = !!user?.id && (user.id === i.tecnico_id || user.id === i.tecnico_apoio_id);
  const rodandoAqui = sessao?.implantacao_id === i.id;
  const run = async (f: () => Promise<any>, confirma?: string) => {
    if (confirma && !confirm(confirma)) return;
    setOcupado(true);
    try { await f(); avisarCronometro(); window.dispatchEvent(new Event('avisos:mudou')); recarregar(); } catch (e) { alert(erroDe(e)); } finally { setOcupado(false); }
  };
  const comecar = () => run(async () => {
    if (['BACKLOG', 'A_FAZER'].includes(i.coluna) && p.chave !== 'ONBOARDING') await apiClient.moverColunaImplantacao(i.id, 'EM_ANDAMENTO');
    await apiClient.playCronometro({ tipo: 'DEMANDA', implantacao_id: i.id, etapa: p.etapa });
    if (p.aba) irPara(p.aba);
  });
  const devolver = () => run(async () => { await apiClient.devolverDemanda(i.id, motivo.trim()); setDevolvendo(false); setMotivo(''); });
  const vezDeQuem = p.quem === 'GESTAO' ? (gestao ? 'Sua vez' : 'Com a supervisão') : souTecnico ? 'Sua vez' : `Com ${i.tecnico_nome ? i.tecnico_nome.split(' ')[0] : 'o técnico'}`;
  const minhaVez = vezDeQuem === 'Sua vez';
  const acaoPrincipal: React.CSSProperties = { ...btn('#286397'), minHeight: 36 };
  const acaoSecundaria: React.CSSProperties = { ...btn('#286397', false), minHeight: 36, border: '1px solid var(--t-card-border)', color: 'var(--t-text-secondary)' };
  return (
    <div style={{ borderRadius: 6, border: `1px solid ${minhaVez ? '#28639755' : 'var(--t-card-border)'}`, background: minhaVez ? '#28639708' : 'transparent', padding: '12px 14px', display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ fontSize: 11, fontWeight: 500, color: minhaVez ? '#286397' : 'var(--t-text-muted)', letterSpacing: '.02em' }}>Próximo passo · {vezDeQuem}</div>
          <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--t-text-primary)', marginTop: 2 }}>{p.titulo}</div>
          {p.detalhe && <div style={{ fontSize: 12, color: 'var(--t-text-muted)', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{p.detalhe}</div>}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {/* Passos do técnico */}
          {p.quem === 'TECNICO' && souTecnico && p.etapa && !rodandoAqui && p.chave !== 'PEDIR_VALIDACAO' && (
            <button disabled={ocupado} onClick={comecar} style={acaoPrincipal}><Play size={13} /> Começar agora</button>
          )}
          {p.quem === 'TECNICO' && p.aba && aba !== p.aba && (
            <button onClick={() => irPara(p.aba)} style={souTecnico && !rodandoAqui ? acaoSecundaria : acaoPrincipal}>Abrir {NOME_ABA[p.aba] || p.aba}</button>
          )}
          {p.chave === 'PEDIR_VALIDACAO' && souTecnico && (
            <button disabled={ocupado} onClick={() => run(() => apiClient.pedirValidacao(i.id), 'Enviar para a supervisão validar? O cronômetro desta demanda é pausado.')} style={acaoPrincipal}><CheckCircle size={13} /> Pedir validação</button>
          )}
          {/* Passos da supervisão */}
          {p.chave === 'VALIDAR' && gestao && (<>
            <button disabled={ocupado} onClick={() => run(() => apiClient.moverColunaImplantacao(i.id, 'VALIDADO'), 'Validar esta demanda?')} style={acaoPrincipal}><CheckCircle size={13} /> Validar</button>
            <button disabled={ocupado} onClick={() => setDevolvendo(v => !v)} style={acaoSecundaria}>Devolver ao técnico</button>
          </>)}
          {p.chave === 'FINALIZAR' && gestao && (<>
            {i.aceite_status === 'ASSINADO' && i.aceite_pdf_url && <a href={i.aceite_pdf_url} target="_blank" rel="noreferrer" style={{ ...acaoSecundaria, textDecoration: 'none' }}>Termo assinado</a>}
            {i.aceite_status !== 'ASSINADO' && <button disabled={ocupado} onClick={() => run(() => apiClient.reenviarTermoAceite(i.id), i.aceite_status ? 'Reenviar o termo de aceite para o cliente assinar?' : 'Enviar o termo de aceite para o cliente assinar (ZapSign)?')} style={acaoSecundaria}>{i.aceite_status ? 'Reenviar termo' : 'Enviar termo de aceite'}</button>}
            <button disabled={ocupado} onClick={() => run(() => apiClient.moverColunaImplantacao(i.id, 'FINALIZADO'), i.aceite_status === 'ASSINADO' ? 'Finalizar esta demanda? Ela sai do quadro.' : 'O termo de aceite ainda não foi assinado. Finalizar mesmo assim?')} style={acaoPrincipal}>Finalizar</button>
          </>)}
        </div>
      </div>
      {p.chave === 'DESIGNAR' && gestao && <DesignarTecnico id={i.id} tecnicoId={i.tecnico_id} recarregar={recarregar} embutido />}
      {p.pendencias?.length > 0 && (
        <div style={{ display: 'grid', gap: 4 }}>
          <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--t-text-muted)' }}>Falta antes de avançar</div>
          {p.pendencias.map((t: string) => (
            <div key={t} style={{ display: 'flex', gap: 8, alignItems: 'baseline', fontSize: 13, color: 'var(--t-text-primary)' }}>
              <span style={{ width: 6, height: 6, borderRadius: 99, background: '#d97706', flexShrink: 0, transform: 'translateY(-1px)' }} />{t}
            </div>
          ))}
        </div>
      )}
      {devolvendo && (
        <div style={{ display: 'grid', gap: 8 }}>
          <textarea rows={2} autoFocus value={motivo} onChange={e => setMotivo(e.target.value)} className="ps-input w-full" placeholder="O que o técnico precisa corrigir ou completar?" />
          <div style={{ display: 'flex', gap: 8 }}>
            <button disabled={ocupado || motivo.trim().length < 3} onClick={devolver} style={{ ...acaoPrincipal, opacity: motivo.trim().length < 3 ? 0.5 : 1 }}>Devolver com recado</button>
            <button onClick={() => setDevolvendo(false)} style={acaoSecundaria}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Linha de marcos no topo do card (substitui a barra de %): onde a demanda está na jornada. */
function LinhaMarcos({ d }: { d: any }) {
  const i = d.implantacao, servico = i.modulo === 'SERVICO';
  const col = i.coluna;
  const pos = ['CONCLUIDO', 'VALIDADO', 'FINALIZADO'];
  const marcos: [string, boolean][] = servico ? [
    ['Designado', !!i.tecnico_id], ['Execução', i.progresso >= 100 || pos.includes(col)], ['Concluído', pos.includes(col)], ['Validado', ['VALIDADO', 'FINALIZADO'].includes(col)],
  ] : [
    ['Primeiro contato', !!d.onboarding_ok], ['Coleta', !!(i.coleta?.regime_tributario && i.coleta?.contato_nome)], ['Virada', !!i.virada_fim_em],
    ...(d.assistida ? [['Assistida', !!d.assistida.concluida] as [string, boolean]] : []),
    ['Treinamento', (d.fases || []).length > 0 && (d.fases || []).every((f: any) => f.realizada_em)], ['Validação', ['VALIDADO', 'FINALIZADO'].includes(col)],
  ];
  const atual = marcos.findIndex(([, ok]) => !ok);
  return (
    <div role="list" aria-label="Marcos da demanda" style={{ display: 'flex', alignItems: 'center', gap: 0, overflowX: 'auto', paddingBottom: 2 }}>
      {marcos.map(([nome, ok], k) => {
        const eAtual = k === atual;
        return (
          <div key={nome} role="listitem" style={{ display: 'flex', alignItems: 'center', flex: k < marcos.length - 1 ? '1 1 0' : '0 0 auto', minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              <span style={{ width: 18, height: 18, borderRadius: 99, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700,
                background: ok ? '#286397' : 'transparent', color: ok ? '#fff' : eAtual ? '#286397' : 'var(--t-text-muted)', border: ok ? 'none' : `1.5px solid ${eAtual ? '#286397' : 'var(--t-card-border)'}` }}>{ok ? '✓' : k + 1}</span>
              <span style={{ fontSize: 12, fontWeight: eAtual ? 600 : 500, color: ok ? 'var(--t-text-secondary)' : eAtual ? 'var(--t-text-primary)' : 'var(--t-text-muted)', whiteSpace: 'nowrap' }}>{nome}</span>
            </div>
            {k < marcos.length - 1 && <span style={{ flex: 1, height: 1.5, minWidth: 12, margin: '0 8px', background: ok ? '#286397' : 'var(--t-card-border)' }} />}
          </div>
        );
      })}
    </div>
  );
}

/** Celular: Ligar, WhatsApp e Play fixos no rodapé do card, ao alcance do polegar. */
function BarraCelularCard({ d }: { d: any }) {
  const contatos = contatosDoCliente(d);
  const col = d.implantacao.coleta || {};
  const fone = col.decisor_telefone || contatos[0]?.fone;
  const n = soDigitos(fone), wa = n.length >= 10 ? (n.startsWith('55') ? n : `55${n}`) : null;
  const { sessao } = useCronometro();
  const rodando = sessao?.implantacao_id === d.implantacao.id;
  const etapa = d.proximo_passo?.etapa || (d.onboarding_ok === false ? 'ONBOARDING' : 'INSTALACAO');
  const [pausa, setPausa] = useState(false);
  const play = async () => { if (rodando) { setPausa(true); return; } try { await apiClient.playCronometro({ tipo: 'DEMANDA', implantacao_id: d.implantacao.id, etapa }); avisarCronometro(); } catch (e) { alert(erroDe(e)); } };
  const item: React.CSSProperties = { flex: 1, minHeight: 52, display: 'inline-flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, fontSize: 11, fontWeight: 600, color: 'var(--t-text-secondary)', textDecoration: 'none', background: 'transparent', border: 'none' };
  return (
    <div className="pt-barra-celular" style={{ borderTop: '1px solid var(--t-card-border)', background: 'var(--t-card-bg)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
      <style>{`.pt-barra-celular{display:none}@media (max-width:640px){.pt-barra-celular{display:flex}}`}</style>
      {n ? <a href={`tel:${n}`} style={item}><Phone size={18} color="#286397" />Ligar</a> : <span style={{ ...item, opacity: 0.4 }}><Phone size={18} />Sem telefone</span>}
      {wa ? <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" style={item}><MessageSquare size={18} color="#16a34a" />WhatsApp</a> : <span style={{ ...item, opacity: 0.4 }}><MessageSquare size={18} />WhatsApp</span>}
      <button onClick={play} style={{ ...item, color: rodando ? '#dc2626' : 'var(--t-text-secondary)' }}><Play size={18} color={rodando ? '#dc2626' : '#286397'} />{rodando ? 'Pausar' : 'Play'}</button>
      {pausa && <ModalPausa onClose={() => setPausa(false)} />}
    </div>
  );
}
