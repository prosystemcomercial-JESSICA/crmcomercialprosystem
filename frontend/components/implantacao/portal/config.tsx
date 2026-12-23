'use client';

// Configurações do portal de implantação: modelos de checklist, tarefas padrão do cliente e metas.

import { useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { X, Loader2, Settings } from 'lucide-react';
import { cartao, rotulo, btn, erroDe } from './comum';

/** Modelos de checklist por segmento e itens extras por sistema de origem (Configurações, só supervisão). */
function ModelosChecklist({ c, setC }: { c: any; setC: (f: (p: any) => any) => void }) {
  const GRUPOS: [string, string][] = [['INSTALACAO', 'Instalação'], ['CONVERSAO', 'Conversão'], ['TREINAMENTO', 'Treinamento']];
  const padrao = (g: string) => (c.checklist_padrao || []).find((x: any) => x.grupo === g)?.itens || [];
  const linhas = (t: string) => t.split('\n').map(x => x.trim()).filter(x => x.length >= 2);
  const modelos: any[] = c.modelos || [], extras: any[] = c.extras_sistema || [];
  const setModelos = (m: any[]) => setC(p => ({ ...p, modelos: m }));
  const setExtras = (m: any[]) => setC(p => ({ ...p, extras_sistema: m }));
  return (
    <div style={{ ...cartao, padding: 16, display: 'grid', gap: 14 }}>
      <div>
        <div style={rotulo}>Modelos de checklist por segmento</div>
        <div style={{ fontSize: 12, color: 'var(--t-text-muted)', marginTop: 4, lineHeight: 1.5 }}>
          Quando a demanda é designada, o checklist vem do modelo do segmento da proposta (sem proposta, o do cadastro do cliente). Sem modelo, vale o padrão. Um item por linha.
          Itens com "certificado", "backup/Copy", "Conversão dos dados", "Validar Produtos" e "NFCE em Operação" no texto continuam travando a virada.
        </div>
      </div>
      {modelos.map((m, k) => (
        <div key={k} style={{ border: '1px solid var(--t-card-border)', borderRadius: 6, padding: 12, display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input value={m.segmento} onChange={e => setModelos(modelos.map((x, j) => j === k ? { ...x, segmento: e.target.value } : x))} placeholder="Segmento (ex.: Farmácia, Padaria)" className="ps-input" style={{ flex: 1, minHeight: 40 }} />
            <button onClick={() => confirm(`Remover o modelo "${m.segmento}"?`) && setModelos(modelos.filter((_, j) => j !== k))} style={{ ...btn('#dc2626', false), minHeight: 36 }}>Remover</button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {GRUPOS.map(([g, nome]) => (
              <label key={g} style={{ fontSize: 12, color: 'var(--t-text-secondary)', display: 'grid', gap: 4 }}>{nome} ({(m.grupos?.[g] || []).length})
                <textarea rows={8} defaultValue={(m.grupos?.[g] || []).join('\n')} onBlur={e => setModelos(modelos.map((x, j) => j === k ? { ...x, grupos: { ...x.grupos, [g]: linhas(e.target.value) } } : x))} className="ps-input w-full" style={{ fontSize: 12, lineHeight: 1.5 }} />
              </label>
            ))}
          </div>
        </div>
      ))}
      <div><button onClick={() => setModelos([...modelos, { segmento: '', grupos: { INSTALACAO: padrao('INSTALACAO'), CONVERSAO: padrao('CONVERSAO'), TREINAMENTO: padrao('TREINAMENTO') } }])} style={{ ...btn('#286397', false), minHeight: 36 }}>+ Novo modelo (começa com o padrão)</button></div>

      <div style={{ borderTop: '1px solid var(--t-card-border)', paddingTop: 14, display: 'grid', gap: 10 }}>
        <div>
          <div style={rotulo}>Itens extras por sistema de origem (conversão)</div>
          <div style={{ fontSize: 12, color: 'var(--t-text-muted)', marginTop: 4 }}>Entram no fim da conversão quando o sistema anterior do cliente contém esse nome (na designação ou ao preencher a ficha de coleta).</div>
        </div>
        {extras.map((x, k) => (
          <div key={k} style={{ display: 'grid', gridTemplateColumns: 'minmax(140px, 200px) 1fr auto', gap: 8, alignItems: 'start' }}>
            <input value={x.sistema} onChange={e => setExtras(extras.map((y, j) => j === k ? { ...y, sistema: e.target.value } : y))} placeholder="Sistema (ex.: Trier)" className="ps-input" style={{ minHeight: 40 }} />
            <textarea rows={3} defaultValue={(x.itens || []).join('\n')} onBlur={e => setExtras(extras.map((y, j) => j === k ? { ...y, itens: linhas(e.target.value) } : y))} placeholder="Um item por linha" className="ps-input w-full" style={{ fontSize: 12 }} />
            <button onClick={() => setExtras(extras.filter((_, j) => j !== k))} aria-label="Remover" style={{ ...btn('#dc2626', false), minHeight: 36 }}><X size={12} /></button>
          </div>
        ))}
        <div><button onClick={() => setExtras([...extras, { sistema: '', itens: [] }])} style={{ ...btn('#286397', false), minHeight: 36 }}>+ Sistema de origem</button></div>
      </div>
    </div>
  );
}

/** Tarefas padrão do cliente (Configurações). */
function TarefasClientePadrao({ c, setC }: { c: any; setC: (f: (p: any) => any) => void }) {
  return (
    <div style={{ ...cartao, padding: 16, display: 'grid', gap: 8 }}>
      <div style={rotulo}>O que pedir ao cliente no começo da implantação</div>
      <div style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>Criado na designação, com prazo de 3 dias úteis. O cliente é avisado no WhatsApp e envia pela página de acompanhamento. Um item por linha.</div>
      <textarea rows={5} defaultValue={(c.tarefas_cliente || []).join('\n')} onBlur={e => setC(p => ({ ...p, tarefas_cliente: e.target.value.split('\n').map(x => x.trim()).filter(x => x.length >= 2) }))} className="ps-input w-full" style={{ fontSize: 13, lineHeight: 1.5 }} />
    </div>
  );
}

/** Metas dos indicadores (Configurações). */
function MetasIndicadores({ c, setC }: { c: any; setC: (f: (p: any) => any) => void }) {
  const m = c.metas || {};
  const CAMPOS: [string, string, number][] = [
    ['virada_conversao_dias', 'Dias até a virada (conversão)', 1], ['virada_zerado_dias', 'Dias até a virada (banco zerado)', 1],
    ['viradas_no_prazo_pct', 'Viradas no prazo (%)', 1], ['retrabalho_por_virada', 'Retrabalho por virada (máx.)', 0.1],
    ['horas_por_implantacao', 'Horas por implantação (máx.)', 1], ['satisfacao_min', 'Satisfação mínima (1 a 5)', 0.1], ['remarcacoes_max', 'Remarcações por mês (máx.)', 1],
  ];
  return (
    <div style={{ ...cartao, padding: 16, display: 'grid', gap: 10 }}>
      <div style={rotulo}>Metas dos indicadores</div>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
        {CAMPOS.map(([k, l, passo]) => (
          <label key={k} style={{ fontSize: 12, color: 'var(--t-text-secondary)', display: 'grid', gap: 4 }}>{l}
            <input type="number" step={passo} value={m[k] ?? ''} onChange={e => setC(p => ({ ...p, metas: { ...(p.metas || {}), [k]: e.target.value === '' ? '' : Number(e.target.value) } }))} className="ps-input" style={{ minHeight: 40 }} />
          </label>
        ))}
      </div>
    </div>
  );
}

// ─── Configurações ───────────────────────────────────────────────────────────

export function ConfigPortalImplantacao() {
  const [c, setC] = useState<any | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [ok, setOk] = useState(false);
  useEffect(() => { apiClient.getConfigPortal().then(r => setC(r.data.data)).catch(e => alert(erroDe(e))); }, []);
  if (!c) return <div style={{ padding: 30 }}><Loader2 className="animate-spin" size={18} /></div>;
  const set = (caminho: string[], v: any) => setC((p: any) => { const n = structuredClone(p); let o = n; for (const k of caminho.slice(0, -1)) o = o[k]; o[caminho[caminho.length - 1]] = v; return n; });
  const salvar = async () => {
    setSalvando(true);
    try {
      await apiClient.salvarConfigPortal({ sla: c.sla, programacao: { nome: c.programacao.nome, whatsapp: c.programacao.whatsapp || '', lembrete_horas: Number(c.programacao.lembrete_horas) }, avisos_cliente: c.avisos_cliente, agente_ativo: c.agente_ativo, ofertas_ativo: c.ofertas_ativo, ofertas_dias_apos_virada: Number(c.ofertas_dias_apos_virada), catalogo: c.catalogo.filter((x: any) => x.produto?.trim()), modelos: (c.modelos || []).filter((m: any) => m.segmento?.trim().length >= 2).map((m: any) => ({ segmento: m.segmento.trim(), grupos: { INSTALACAO: m.grupos?.INSTALACAO || [], CONVERSAO: m.grupos?.CONVERSAO || [], TREINAMENTO: m.grupos?.TREINAMENTO || [] } })), extras_sistema: (c.extras_sistema || []).filter((x: any) => x.sistema?.trim().length >= 2 && x.itens?.length).map((x: any) => ({ sistema: x.sistema.trim(), itens: x.itens })), tarefas_cliente: c.tarefas_cliente || [], metas: Object.fromEntries(Object.entries(c.metas || {}).filter(([, v]) => typeof v === 'number' && !Number.isNaN(v))), jornada: { inicio: c.jornada.inicio, fim: c.jornada.fim, almoco_inicio: c.jornada.almoco_inicio, almoco_min: Number(c.jornada.almoco_min), virada_inicio: c.jornada.virada_inicio } });
      setOk(true); setTimeout(() => setOk(false), 2000);
    } catch (e) { alert(erroDe(e)); } finally { setSalvando(false); }
  };
  const num = (v: any, f: (n: number) => void) => <input type="number" value={v} onChange={e => f(Number(e.target.value))} className="ps-input" style={{ width: 80 }} />;
  const liga = (v: boolean, f: (b: boolean) => void, t: string, s: string) => (
    <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13, cursor: 'pointer' }}><input type="checkbox" checked={v} onChange={e => f(e.target.checked)} style={{ marginTop: 3 }} /><span><b>{t}</b><br /><span style={{ color: 'var(--t-text-muted)', fontSize: 12 }}>{s}</span></span></label>
  );
  return (
    <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))', alignItems: 'start' }}>
      <div style={{ ...cartao, padding: 16, display: 'grid', gap: 10 }}>
        <div style={rotulo}>Desenvolvimento (chamados internos)</div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <label style={{ fontSize: 12 }}>Nome<br /><input value={c.programacao.nome} onChange={e => set(['programacao', 'nome'], e.target.value)} className="ps-input" /></label>
          {c.sinval_recebe && <label style={{ fontSize: 12 }}>WhatsApp<br /><input value={c.programacao.whatsapp} onChange={e => set(['programacao', 'whatsapp'], e.target.value)} placeholder="27 99999-9999" className="ps-input" /></label>}
          <label style={{ fontSize: 12 }}>Avisar o técnico e a gestão depois de (horas úteis)<br />{num(c.programacao.lembrete_horas, n => set(['programacao', 'lembrete_horas'], n))}</label>
        </div>
        {c.sinval_recebe
          ? <div style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>Link das pendências (sem login, só as esperas da programação): <code style={{ wordBreak: 'break-all' }}>{c.link_programacao}</code>. Com o WhatsApp preenchido, ele recebe cada pendência na hora, com esse link, e pode responder "resolvido" pelo próprio WhatsApp.</div>
          : <div style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>Por enquanto o desenvolvimento não recebe aviso nem link: só o técnico registra o chamado e marca quando voltou. Passado esse tempo com o chamado aberto (desenvolvimento ou N3), o técnico e a gestão são avisados.</div>}
      </div>
      <div style={{ ...cartao, padding: 16, display: 'grid', gap: 10 }}>
        <div style={rotulo}>Prazos padrão (SLA)</div>
        <div style={{ display: 'grid', gap: 8, fontSize: 13 }}>
          <div>Conversão: virada em {num(c.sla.CONVERSAO.virada, n => set(['sla', 'CONVERSAO', 'virada'], n))} dias · finalização em {num(c.sla.CONVERSAO.final, n => set(['sla', 'CONVERSAO', 'final'], n))} dias</div>
          <div>Banco zerado: virada em {num(c.sla.BANCO_ZERADO.virada, n => set(['sla', 'BANCO_ZERADO', 'virada'], n))} dias · finalização em {num(c.sla.BANCO_ZERADO.final, n => set(['sla', 'BANCO_ZERADO', 'final'], n))} dias</div>
          <div>Serviços: {num(c.sla.SERVICO_DIAS_UTEIS, n => set(['sla', 'SERVICO_DIAS_UTEIS'], n))} dias úteis</div>
          <div style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>Valem para as demandas novas. Para mudar o prazo de uma demanda, abra o card.</div>
        </div>
      </div>
      <div style={{ ...cartao, padding: 16, display: 'grid', gap: 10 }}>
        <div style={rotulo}>Jornada do técnico</div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 12 }}>
          {[['inicio', 'Entrada'], ['fim', 'Saída'], ['almoco_inicio', 'Almoço às'], ['virada_inicio', 'Entrada em dia de virada']].map(([k, l]) => <label key={k}>{l}<br /><input type="time" value={c.jornada[k]} onChange={e => set(['jornada', k], e.target.value)} className="ps-input" /></label>)}
          <label>Almoço (min)<br />{num(c.jornada.almoco_min, n => set(['jornada', 'almoco_min'], n))}</label>
        </div>
      </div>
      <div style={{ ...cartao, padding: 16, display: 'grid', gap: 12 }}>
        <div style={rotulo}>Agentes</div>
        {liga(c.avisos_cliente, v => set(['avisos_cliente'], v), 'Avisos ao cliente', 'Próximos passos no contrato, 30%, 50%, 80%, loja virada (com boas-vindas, 1º vencimento, e-mail e regra do boleto) e cada fase do treinamento, por WhatsApp e e-mail, escritos com o contexto de cada cliente. Dias úteis, 8h às 18h, até 3 por rodada.')}
        {liga(c.agente_ativo, v => set(['agente_ativo'], v), 'Otávio, assistente de implantação', 'Fica de olho em tudo (prazo, espera, ficha, tela do Suporte, play esquecido, correção alta), avisa o técnico e a gestão e responde dúvidas do técnico pelo WhatsApp.')}
        {liga(c.ofertas_ativo, v => set(['ofertas_ativo'], v), 'Agente de oferta', `Depois da virada, oferece ao cliente um item do catálogo que ele ainda não usa, seja produto Prosystem ou indicação de integração parceira (1 por cliente a cada 30 dias, nunca se uma pessoa estiver atendendo a conversa). Só funciona com o catálogo preenchido.`)}
        <label style={{ fontSize: 12 }}>Oferecer a partir de {num(c.ofertas_dias_apos_virada, n => set(['ofertas_dias_apos_virada'], n))} dias depois da virada</label>
      </div>
      <div style={{ ...cartao, padding: 16, display: 'grid', gap: 8, gridColumn: '1 / -1' }}>
        <div style={rotulo}>Catálogo do agente de oferta</div>
        <div style={{ fontSize: 12, color: 'var(--t-text-muted)' }}><b>Produto Prosystem</b>: produto, pacote ou serviço que a Prosystem vende. <b>Integração parceira</b>: ferramenta de uma empresa parceira. O agente só indica; a empresa parceira entra em contato e fecha direto com o cliente (sem contrato com a Prosystem) e, depois que ele fechar, a Prosystem faz a integração.</div>
        {c.catalogo.map((it: any, k: number) => {
          const integ = it.tipo === 'INTEGRACAO';
          const campo = (flex: string) => ({ flex, minWidth: 0 });
          return (
            <div key={k} data-testid="item-catalogo" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', paddingLeft: 8, borderLeft: `3px solid ${integ ? '#7c3aed' : '#286397'}` }}>
              <select value={integ ? 'INTEGRACAO' : 'PRODUTO'} onChange={e => set(['catalogo', String(k), 'tipo'], e.target.value)} className="ps-input" aria-label="Tipo do item" style={campo('0 0 195px')}>
                <option value="PRODUTO">Produto Prosystem</option>
                <option value="INTEGRACAO">Integração parceira</option>
              </select>
              {integ && <input value={it.parceiro || ''} onChange={e => set(['catalogo', String(k), 'parceiro'], e.target.value)} placeholder="Empresa parceira" className="ps-input" style={campo('1 1 150px')} />}
              <input value={it.produto} onChange={e => set(['catalogo', String(k), 'produto'], e.target.value)} placeholder={integ ? 'Integração (ex.: Delivery integrado)' : 'Produto (ex.: Pacote fiscal)'} className="ps-input" style={campo('1 1 170px')} />
              <input value={it.descricao} onChange={e => set(['catalogo', String(k), 'descricao'], e.target.value)} placeholder="O que é e o que resolve" className="ps-input" style={campo('2 1 240px')} />
              <input value={it.preco} onChange={e => set(['catalogo', String(k), 'preco'], e.target.value)} placeholder={integ ? 'Preço do parceiro (opcional)' : 'Preço (ex.: R$ 50/mês)'} className="ps-input" style={campo('1 1 140px')} />
              <button onClick={() => setC((p: any) => ({ ...p, catalogo: p.catalogo.filter((_: any, j: number) => j !== k) }))} style={{ ...btn('#dc2626', false), flex: '0 0 auto' }} aria-label="Remover item" title="Remover"><X size={12} /></button>
            </div>
          );
        })}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button onClick={() => setC((p: any) => ({ ...p, catalogo: [...p.catalogo, { tipo: 'PRODUTO', produto: '', descricao: '', preco: '' }] }))} style={btn('#286397', false)}>+ Produto ou pacote</button>
          <button onClick={() => setC((p: any) => ({ ...p, catalogo: [...p.catalogo, { tipo: 'INTEGRACAO', parceiro: '', produto: '', descricao: '', preco: '' }] }))} style={btn('#7c3aed', false)}>+ Integração parceira</button>
        </div>
      </div>
      <div style={{ gridColumn: '1 / -1' }}><ModelosChecklist c={c} setC={setC} /></div>
      <div style={{ gridColumn: '1 / -1' }}><TarefasClientePadrao c={c} setC={setC} /></div>
      <div style={{ gridColumn: '1 / -1' }}><MetasIndicadores c={c} setC={setC} /></div>
      <div style={{ gridColumn: '1 / -1' }}><button disabled={salvando} onClick={salvar} style={{ ...btn('#286397'), padding: '10px 18px' }}>{salvando ? <Loader2 size={14} className="animate-spin" /> : <Settings size={14} />} {ok ? 'Salvo' : 'Salvar configurações'}</button></div>
    </div>
  );
}
