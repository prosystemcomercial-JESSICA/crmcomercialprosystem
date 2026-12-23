'use client';

// Abas das etapas da implantação na ficha do card: onboarding, checklist, virada, treinamento, assistida, correções e tempos.

import { useMemo, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { Loader2, CheckCircle, Rocket, FileText, Image as ImageIcon, Link2, Bug, Play } from 'lucide-react';
import { fmtDur, NOME_ESPERA } from '../Cronometro';
import { cartao, btn, erroDe, Barra, fmtDataHora, avisarCronometro, fmtData, paraInputData, rotulo, Etq, Mini, paraInputDataHora, quandoBR } from './comum';
import type { Aba } from './comum';
import { useAutoSalvar, CampoColeta, RodapeSalvar } from './ficha-formulario';

export function AbaFicha({ d, recarregar, irPara }: { d: any; recarregar: () => void; irPara: (a: Aba) => void }) {
  const i = d.implantacao;
  const inicial = useMemo(() => {
    const c = { ...(i.coleta || {}) };
    if (!c.tipo_base && i.tipo_base) c.tipo_base = i.tipo_base === 'BANCO_ZERADO' ? 'Banco zerado (do zero)' : 'Conversão de outro sistema';
    if (!c.sistema_anterior && i.sistema_anterior) c.sistema_anterior = i.sistema_anterior;
    return { ...c, contato_email: i.contato_email || '', contato_whatsapp: i.contato_whatsapp || '' };
  }, [i]);
  const [f, setF] = useState<Record<string, any>>(inicial);
  const auto = useAutoSalvar(async () => { await apiClient.salvarColeta(i.id, f); recarregar(); });
  const mudar = (k: string) => (v: string, imediato: boolean) => { setF(p => ({ ...p, [k]: v })); if (imediato) auto.agendar(); else auto.marcar(); };
  // As perguntas do primeiro contato ficam só no onboarding (decisão da Jessica, 29/10/2026): aqui, o resto do diagnóstico.
  const perguntas: string[] = d.perguntas_primeiro_contato || [];
  const campos = d.campos_coleta.filter((c: any) => !perguntas.includes(c.key));
  const grupos = Array.from(new Set<string>(campos.map((c: any) => c.grupo)));
  const preenchidos = (g: string) => campos.filter((c: any) => c.grupo === g && String(f[c.key] ?? '').trim() !== '').length;
  const respondidas = perguntas.filter(k => String(f[k] ?? '').trim() !== '').length;
  return (
    <div style={{ display: 'grid', gap: 18 }}>
      {perguntas.length > 0 && (
        <div style={{ ...cartao, padding: '12px 16px', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', fontSize: 14, color: 'var(--t-text-secondary)' }}>
          <span style={{ flex: '1 1 260px', lineHeight: 1.5 }}>As <b style={{ fontWeight: 600 }}>{perguntas.length} perguntas do primeiro contato</b> ficam na seção Onboarding técnico: <span style={{ fontVariantNumeric: 'tabular-nums', color: respondidas === perguntas.length ? '#16a34a' : undefined }}>{respondidas} de {perguntas.length} respondidas</span>. O que você preenche aqui marca sozinho os itens do roteiro.</span>
          <button onClick={() => irPara('onboarding')} style={btn('#286397', false)}>Abrir as perguntas</button>
        </div>
      )}
      {grupos.map(g => {
        const doGrupo = campos.filter((c: any) => c.grupo === g);
        return (
          <section key={g} className="pf-grupo">
            <header><b>{g}</b><span>{preenchidos(g)} de {doGrupo.length} preenchidos</span></header>
            <div className="pf-campos">
              {doGrupo.map((c: any) => (
                <div key={c.key} className="pf-campo" style={{ gridColumn: c.tipo === 'longo' ? '1 / -1' : undefined }}>
                  <label htmlFor={`fc-${c.key}`}>{c.label}</label>
                  <CampoColeta c={c} id={`fc-${c.key}`} valor={f[c.key]} mudar={mudar(c.key)} sair={auto.sair} />
                </div>
              ))}
              {g === 'Contato' && (
                <>
                  <div className="pf-campo"><label htmlFor="fc-contato_email">E-mail para avisos e boletos</label>
                    <input id="fc-contato_email" type="email" value={f.contato_email || ''} onChange={e => mudar('contato_email')(e.target.value, false)} onBlur={auto.sair} className="ps-input w-full" /></div>
                  <div className="pf-campo"><label htmlFor="fc-contato_whatsapp">WhatsApp para avisos de andamento</label>
                    <input id="fc-contato_whatsapp" inputMode="tel" value={f.contato_whatsapp || ''} onChange={e => mudar('contato_whatsapp')(e.target.value, false)} onBlur={auto.sair} className="ps-input w-full" /></div>
                </>
              )}
            </div>
          </section>
        );
      })}
      <RodapeSalvar auto={auto} rotulo="Salvar ficha" />
    </div>
  );
}

/** Tela do Suporte (liberação do sistema): fica na Virada, que é onde ela é exigida. */
function TelaSuporte({ d, recarregar }: { d: any; recarregar: () => void }) {
  const i = d.implantacao;
  const [tela, setTela] = useState<string | null>(null);
  const enviarTela = async (arq: File) => {
    if (arq.size > 8 * 1024 * 1024) return alert('Arquivo grande demais (máx. 8 MB).');
    const url = await new Promise<string>((ok, erro) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = erro; r.readAsDataURL(arq); });
    try { await apiClient.enviarTelaSuporte(i.id, arq.name, url); recarregar(); } catch (e) { alert(erroDe(e)); }
  };
  const verTela = async () => { try { const r = await apiClient.getTelaSuporte(i.id); setTela(r.data.data.url); } catch (e) { alert(erroDe(e)); } };
  return (
    <span style={{ display: 'grid', gap: 8 }}>
      <span>{i.tela_suporte_arquivo_id ? 'Pronta. Pode substituir enviando outra.' : 'Obrigatória para iniciar a virada.'}</span>
      <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <label style={{ ...btn('#286397', false), cursor: 'pointer' }}><ImageIcon size={13} /> {i.tela_suporte_arquivo_id ? 'Substituir' : 'Enviar imagem ou PDF'}
          <input type="file" accept="image/*,application/pdf" hidden onChange={e => e.target.files?.[0] && enviarTela(e.target.files[0])} /></label>
        {i.tela_suporte_arquivo_id && <button onClick={verTela} style={btn('#64748b', false)}>Ver tela</button>}
      </span>
      {tela && (tela.startsWith('data:application/pdf') ? <a href={tela} download="tela-suporte.pdf" style={{ fontSize: 13 }}>Baixar PDF</a> : <img src={tela} alt="Tela do Suporte" style={{ maxWidth: '100%', borderRadius: 6, border: '1px solid var(--t-card-border)' }} />)}
    </span>
  );
}

export function AbaOnboarding({ d, recarregar, irPara, irParaCampo }: { d: any; recarregar: () => void; irPara: (a: Aba) => void; irParaCampo: (k: string) => void }) {
  const itens = d.checklist.filter((c: any) => c.grupo === 'ONBOARDING');
  const [salvando, setSalvando] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const i = d.implantacao;
  const feitos = itens.filter((c: any) => c.feito).length;
  const pelaFicha: Record<string, { campos: { key: string; label: string }[]; faltam: string[] }> = d.onboarding_pela_ficha || {};
  const marcar = async (item: any) => { setSalvando(item.id); try { await apiClient.marcarChecklistImplantacao(item.id, !item.feito); recarregar(); } catch (e) { alert(erroDe(e)); } finally { setSalvando(null); } };
  const copiarLink = async () => {
    let link = d.link_cliente;
    if (!link) { try { const r = await apiClient.gerarPaginaCliente(i.id); link = r.data.data.link; recarregar(); } catch (e) { return alert(erroDe(e)); } }
    try { await navigator.clipboard.writeText(link); setCopiado(true); setTimeout(() => setCopiado(false), 2000); } catch { prompt('Copie o link:', link); }
  };
  // Item que só confirma dado da ficha: marca sozinho; mostra o que falta, cada campo leva até ele.
  const faltaNaFicha = (c: any) => {
    const s = pelaFicha[c.titulo];
    if (!s) return null;
    const faltam = s.campos.filter(x => s.faltam.includes(x.key));
    if (c.titulo === 'Perguntas principais do primeiro contato respondidas') return <span className="pf-auto"> · automático: responda as perguntas acima</span>;
    if (!faltam.length) return <span className="pf-auto"> · automático pela ficha</span>;
    return (
      <span className="pf-auto"> · automático, falta na ficha:{' '}
        {faltam.map((x, k) => <span key={x.key}>{k ? ', ' : ''}<button type="button" className="pf-link" onClick={e => { e.preventDefault(); irParaCampo(x.key); }}>{x.label}</button></span>)}
      </span>
    );
  };
  return (
    <div style={{ display: 'grid', gap: 18 }}>
      {itens.length > 0 && (
      <div style={{ ...cartao, padding: '16px 18px', display: 'grid', gap: 10, background: d.onboarding_ok ? '#16a34a0d' : '#0369a10d', borderColor: d.onboarding_ok ? '#16a34a55' : '#0369a155' }}>
        <b style={{ fontSize: 15, color: 'var(--t-text-primary)' }}>{d.onboarding_ok ? '✅ Onboarding técnico concluído' : '🔒 Primeiro contato com o cliente, antes de qualquer ação'}</b>
        <div style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--t-text-secondary)', maxWidth: '75ch' }}>
          {d.onboarding_ok ? 'A implantação está liberada: instalação, conversão, quadro e virada.' : 'Responsabilidade do técnico, em até 2 dias úteis após a designação. Assim que o onboarding começa (Play na etapa "Onboarding técnico", um item marcado ou a ficha preenchida), o card vai sozinho para "Em andamento". Enquanto não terminar, a instalação, a conversão e a virada ficam travadas.'}
        </div>
        <Barra pct={itens.length ? (feitos / itens.length) * 100 : 0} cor={d.onboarding_ok ? '#16a34a' : '#0369a1'} />
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: 13, color: 'var(--t-text-muted)', fontVariantNumeric: 'tabular-nums' }}>{feitos} de {itens.length} itens</span>
          <button onClick={() => irPara('ficha')} style={btn('#286397', false)}><FileText size={14} /> Preencher a ficha de coleta</button>
          <button onClick={copiarLink} style={btn('#0369a1', false)}><Link2 size={14} /> {copiado ? 'Link copiado' : 'Copiar link para o cliente aprovar'}</button>
          {i.onboarding_aprovado_em && <span style={{ fontSize: 13, color: '#16a34a', fontWeight: 700 }}>Aprovado pelo cliente: {i.onboarding_aprovado_por} em {fmtDataHora(i.onboarding_aprovado_em)}</span>}
        </div>
      </div>
      )}
      <PerguntasPrimeiroContato d={d} recarregar={recarregar} />
      {!itens.length && <div style={{ fontSize: 13, color: 'var(--t-text-muted)' }}>O roteiro do primeiro contato é criado quando a gestão designa o técnico. As perguntas acima já podem ser respondidas.</div>}
      {itens.length > 0 && <>
      <div style={{ display: 'grid', gap: 4, padding: '6px 0 0' }}>
        <div className="pf-menu-grupo" style={{ padding: 0 }}>Roteiro do primeiro contato</div>
        <span style={{ fontSize: 13, color: 'var(--t-text-muted)', lineHeight: 1.5 }}>Os itens marcados como <b style={{ fontWeight: 600 }}>automático</b> se marcam sozinhos quando a ficha de coleta tiver os dados. Os outros são ações do técnico: marque ao fazer.</span>
      </div>
      {d.onboarding_secoes.map((s: any) => {
        const its = s.itens.map((t: string) => itens.find((x: any) => x.titulo === t)).filter(Boolean);
        if (!its.length) return null;
        return (
          <section key={s.secao} className="pf-grupo">
            <header><b>{s.secao}</b><span>{its.filter((c: any) => c.feito).length} de {its.length}</span></header>
            <div style={{ padding: 6 }}>
              {its.map((c: any) => <ItemChecklist key={c.id} c={c} salvando={salvando === c.id} marcar={() => marcar(c)} travado={!!pelaFicha[c.titulo]} extra={faltaNaFicha(c)} />)}
            </div>
          </section>
        );
      })}
      </>}
    </div>
  );
}

/** Linha de checklist confortável: área de toque inteira, quem marcou à direita. */
function ItemChecklist({ c, salvando, marcar, extra, travado }: { c: any; salvando: boolean; marcar: () => void; extra?: React.ReactNode; travado?: boolean }) {
  return (
    <label className="pf-chk" style={{ color: c.feito ? 'var(--t-text-muted)' : 'var(--t-text-primary)', cursor: travado ? 'not-allowed' : 'pointer' }}>
      {salvando ? <Loader2 size={18} className="animate-spin" style={{ flexShrink: 0 }} /> : <input type="checkbox" checked={c.feito} disabled={travado} onChange={marcar} />}
      <span style={{ flex: 1, minWidth: 0, textDecoration: c.feito ? 'line-through' : 'none' }}>{c.titulo}{extra}</span>
      {c.feito && c.feito_por && <span style={{ fontSize: 12.5, color: 'var(--t-text-muted)', whiteSpace: 'nowrap' }}>{c.feito_por}</span>}
    </label>
  );
}

/** Perguntas principais do primeiro contato (as do segmento do cliente): o técnico preenche durante a conversa com o cliente. */
function PerguntasPrimeiroContato({ d, recarregar }: { d: any; recarregar: () => void }) {
  const i = d.implantacao;
  const campos = (d.perguntas_primeiro_contato || []).map((k: string) => d.campos_coleta.find((c: any) => c.key === k)).filter(Boolean);
  const [f, setF] = useState<Record<string, any>>({ ...(i.coleta || {}) });
  const auto = useAutoSalvar(async () => { await apiClient.salvarColeta(i.id, { ...(i.coleta || {}), ...f }); recarregar(); });
  const ok = (k: string) => String(f[k] ?? '').trim() !== '';
  const respondidas = campos.filter((c: any) => ok(c.key)).length;
  const mudar = (k: string) => (v: string, imediato: boolean) => { setF(p => ({ ...p, [k]: v })); if (imediato) auto.agendar(); else auto.marcar(); };
  const proxima = () => {
    const c = campos.find((x: any) => !ok(x.key));
    const el = c && document.getElementById(`pc-${c.key}`);
    if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.focus({ preventScroll: true }); }
  };
  // Mesma ordem em que o técnico pergunta (decisão da Jessica, 26/10/2026), uma pergunta por linha.
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <section className="pf-grupo">
        <header>
          <b>Perguntas principais do primeiro contato</b>
          <span style={{ color: respondidas === campos.length ? '#16a34a' : undefined, fontWeight: 600 }}>{respondidas} de {campos.length} respondidas</span>
        </header>
        {campos.map((c: any, k: number) => (
          <div key={c.key} className="pf-perg" data-ok={ok(c.key)}>
            <span className="pf-num">{ok(c.key) ? '✓' : k + 1}</span>
            <label htmlFor={`pc-${c.key}`}>{c.label}</label>
            <div><CampoColeta c={c} id={`pc-${c.key}`} valor={f[c.key]} mudar={mudar(c.key)} sair={auto.sair} /></div>
          </div>
        ))}
      </section>
      <span style={{ fontSize: 13, color: 'var(--t-text-muted)' }}>Com as {campos.length} respondidas, o item "Perguntas principais" do roteiro se marca sozinho.{d.perfil ? ` Perguntas de ${d.perfil.segmento === 'FARMACIA' ? 'farmácia' : d.perfil.segmento === 'PADARIA' ? 'padaria' : 'varejo'} (segmento da proposta).` : ''}</span>
      <RodapeSalvar auto={auto} rotulo="Salvar respostas">
        <b style={{ fontSize: 14, fontVariantNumeric: 'tabular-nums', color: 'var(--t-text-primary)' }}>{respondidas} de {campos.length}</b>
        {respondidas < campos.length && <button onClick={proxima} style={btn('#286397', false)}>Próxima sem resposta ↓</button>}
      </RodapeSalvar>
    </div>
  );
}

const NOME_GRUPO: Record<string, string> = { INSTALACAO: 'Instalação do sistema', CONVERSAO: 'Conversão de dados', TREINAMENTO: 'Treinamento', SERVICO: 'Serviço' };

export function AbaChecklist({ d, recarregar }: { d: any; recarregar: () => void }) {
  const grupos = Array.from(new Set<string>(d.checklist.map((c: any) => c.grupo))).filter(g => g !== 'ONBOARDING');
  const [salvando, setSalvando] = useState<string | null>(null);
  const marcar = async (item: any) => { setSalvando(item.id); try { await apiClient.marcarChecklistImplantacao(item.id, !item.feito); recarregar(); } catch (e) { alert(erroDe(e)); } finally { setSalvando(null); } };
  const [esconder, setEsconder] = useState(false);
  if (!d.checklist.length) return <div style={{ color: 'var(--t-text-muted)', fontSize: 14 }}>O checklist padrão é criado quando a gestão designa o técnico.</div>;
  return (
    <div style={{ display: 'grid', gap: 18 }}>
      {!d.onboarding_ok && <div style={{ ...cartao, padding: '14px 18px', fontSize: 14, lineHeight: 1.5, background: '#0369a10d', borderColor: '#0369a155', color: 'var(--t-text-primary)' }}>🔒 Estes passos ficam liberados quando o <b>onboarding técnico</b> (primeiro contato com o cliente) estiver concluído.</div>}
      <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center', fontSize: 14, color: 'var(--t-text-secondary)', cursor: 'pointer', justifySelf: 'start' }}>
        <input type="checkbox" checked={esconder} onChange={e => setEsconder(e.target.checked)} /> Esconder os itens já feitos
      </label>
      {grupos.map(g => {
        const its = d.checklist.filter((c: any) => c.grupo === g);
        const feitos = its.filter((c: any) => c.feito).length;
        const visiveis = its.filter((c: any) => !esconder || !c.feito);
        return (
          <section key={g} className="pf-grupo">
            <header style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 160px auto', alignItems: 'center', gap: 14 }}>
              <b>{NOME_GRUPO[g] || g}</b><Barra pct={its.length ? (feitos / its.length) * 100 : 0} cor={feitos === its.length ? '#16a34a' : '#286397'} /><span>{feitos} de {its.length}</span>
            </header>
            <div style={{ padding: 6 }}>
              {visiveis.map((c: any) => (
                <ItemChecklist key={c.id} c={c} salvando={salvando === c.id} marcar={() => marcar(c)}
                  extra={g === 'TREINAMENTO' && c.fase ? <span style={{ color: 'var(--t-text-muted)', textDecoration: 'none' }}> · fase {c.fase}</span> : null} />
              ))}
              {!visiveis.length && <div style={{ padding: '12px 14px', fontSize: 14, color: '#16a34a' }}>Tudo feito neste grupo.</div>}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export function AbaVirada({ d, gestao, recarregar }: { d: any; gestao: boolean; recarregar: () => void }) {
  const i = d.implantacao;
  const [ocupado, setOcupado] = useState(false);
  const [retro, setRetro] = useState('');
  const legado = !i.data_assinatura || new Date(i.data_assinatura) < new Date('2026-10-02T14:00:00Z');
  const acao = async (f: () => Promise<any>, confirma?: string) => { if (confirma && !confirm(confirma)) return; setOcupado(true); try { await f(); recarregar(); avisarCronometro(); } catch (e) { alert(erroDe(e)); } finally { setOcupado(false); } };
  // Virada com pré-requisitos: o técnico vê o que falta; a supervisão pode liberar mesmo assim (fica no histórico).
  const acaoVirada = async (f: (forcar: boolean) => Promise<any>, confirma: string) => {
    if (!confirm(confirma)) return;
    setOcupado(true);
    try { await f(false); recarregar(); avisarCronometro(); }
    catch (e: any) {
      const falta: string[] | undefined = e?.response?.data?.data?.pendencias;
      if (gestao && falta?.length && confirm(`Ainda falta:\n• ${falta.join('\n• ')}\n\nLiberar mesmo assim? Fica registrado no histórico do card.`)) {
        try { await f(true); recarregar(); avisarCronometro(); } catch (e2) { alert(erroDe(e2)); }
      } else alert(erroDe(e));
    } finally { setOcupado(false); }
  };
  const pendViradas: string[] = ['PREPARAR', 'CONCLUIR_VIRADA'].includes(d.proximo_passo?.chave) ? d.proximo_passo.pendencias || [] : [];
  const hojeTxt = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
  const passo = (ok: boolean, titulo: string, sub: React.ReactNode) => (
    <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
      <div style={{ width: 26, height: 26, borderRadius: 99, background: ok ? '#16a34a' : 'var(--t-content-bg)', border: ok ? 'none' : '2px solid var(--t-card-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{ok && <CheckCircle size={15} color="#fff" />}</div>
      <div><b style={{ fontSize: 14, color: 'var(--t-text-primary)' }}>{titulo}</b><div style={{ fontSize: 13, color: 'var(--t-text-secondary)', marginTop: 2 }}>{sub}</div></div>
    </div>
  );
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {legado && <div style={{ ...cartao, padding: 12, fontSize: 13, color: 'var(--t-text-secondary)', background: 'var(--t-content-bg)' }}>Demanda anterior ao portal: o cliente <b>não recebe</b> nenhuma mensagem automática e ela não gera avisos.</div>}
      {gestao && !i.virada_fim_em && (
        <div style={{ ...cartao, padding: 12, display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <label style={{ fontSize: 12, color: 'var(--t-text-secondary)' }}><b>Virada retroativa</b> (a loja já está usando)<br /><input type="date" max={hojeTxt} value={retro} onChange={e => setRetro(e.target.value)} className="ps-input" /></label>
          <button disabled={!retro || ocupado} onClick={() => acao(() => apiClient.concluirVirada(i.id, retro), `Lançar a virada em ${retro.split('-').reverse().join('/')}? O 1º vencimento é calculado a partir dessa data e o cliente não recebe mensagem.`)} style={{ ...btn('#7c3aed'), opacity: retro ? 1 : 0.5 }}>Lançar virada retroativa</button>
        </div>
      )}
      <AgendaVirada d={d} recarregar={recarregar} />
      {!i.virada_fim_em && passo(pendViradas.length === 0, 'Pré-requisitos da virada', pendViradas.length === 0 ? 'Completos.' : (
        <span style={{ display: 'grid', gap: 2 }}>{pendViradas.map(t => <span key={t}>• {t}</span>)}{gestao && <span style={{ color: 'var(--t-text-muted)', marginTop: 2 }}>Como supervisão, você pode liberar mesmo assim.</span>}</span>
      ))}
      {passo(!!i.tela_suporte_arquivo_id, 'Tela do Suporte anexada', <TelaSuporte d={d} recarregar={recarregar} />)}
      {passo(!!i.virada_inicio_em, 'Iniciar virada', i.virada_inicio_em ? `Iniciada em ${fmtDataHora(i.virada_inicio_em)}. Neste dia a jornada do técnico começa às 7h.` : (
        <button disabled={ocupado || (pendViradas.length > 0 && !gestao)} onClick={() => acaoVirada(f => apiClient.iniciarVirada(i.id, f), 'Iniciar a virada da loja agora?')} style={{ ...btn('#7c3aed'), marginTop: 6, opacity: pendViradas.length && !gestao ? 0.5 : 1 }}><Rocket size={13} /> Iniciar virada</button>
      ))}
      {passo(!!i.virada_fim_em, 'Loja virada', i.virada_fim_em ? `Em uso desde ${fmtDataHora(i.virada_fim_em)}.` : i.virada_inicio_em ? (
        <button disabled={ocupado || (pendViradas.length > 0 && !gestao)} onClick={() => acaoVirada(f => apiClient.concluirVirada(i.id, undefined, f), 'Confirmar que a loja está rodando com o Prosystem? Isso define o 1º vencimento.')} style={{ ...btn('#16a34a'), marginTop: 6, opacity: pendViradas.length && !gestao ? 0.5 : 1 }}><CheckCircle size={13} /> Loja virada</button>
      ) : 'Depois de iniciar a virada.')}
      {passo(!!i.data_primeiro_vencimento && !!i.virada_fim_em, '1º vencimento da mensalidade', i.virada_fim_em ? <>Vence em <b>{fmtData(i.data_primeiro_vencimento)}</b> (30 dias após o início de uso, no próximo dia 01, 05, 10, 15, 20 ou 25). Comissão no mês seguinte ao 1º pagamento ({i.mes_pagamento_comissao || '—'}).<br />O cliente recebe as boas-vindas com essa data, a confirmação do e-mail e a regra do boleto.</> : 'Calculado automaticamente na virada.')}
      {passo(!!i.cobranca_lancada_em, 'Cobrança lançada', i.cobranca_lancada_em ? `Lançada por ${i.cobranca_lancada_por} em ${fmtDataHora(i.cobranca_lancada_em)}.` : i.virada_fim_em ? (gestao ? (
        <button disabled={ocupado} onClick={() => acao(() => apiClient.cobrancaLancada(i.id), 'Confirmar que a cobrança da mensalidade foi lançada?')} style={{ ...btn('#7c3aed'), marginTop: 6 }}>💰 Marcar cobrança lançada</button>
      ) : 'A gestão marca quando lançar. Até lá, ela recebe aviso todo dia útil.') : 'Depois da virada.')}
    </div>
  );
}

export function AbaTreinamento({ d, recarregar }: { d: any; recarregar: () => void }) {
  const itens = d.checklist.filter((c: any) => c.grupo === 'TREINAMENTO');
  const salvar = async (faseId: string, data: any) => { try { await apiClient.atualizarFaseTreinamento(faseId, data); recarregar(); } catch (e) { alert(erroDe(e)); } };
  const play = async (f: any) => { try { await apiClient.playCronometro({ tipo: 'DEMANDA', implantacao_id: d.implantacao.id, etapa: 'TREINAMENTO', descricao: `Fase ${f.ordem} · ${f.nome}` }); avisarCronometro(); } catch (e) { alert(erroDe(e)); } };
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>O treinamento acontece depois da virada, por fases. As horas de cada fase vêm do cronômetro (use o Play da fase). Ao marcar uma fase como realizada, o cliente recebe um resumo.</div>
      {d.fases.map((f: any) => {
        const its = itens.filter((c: any) => c.fase === f.ordem);
        return (
          <div key={f.id} style={{ ...cartao, padding: 14, display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <b style={{ fontSize: 14 }}>Fase {f.ordem} · {f.nome}</b>
              <span style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>⏱ {fmtDur(d.horas_por_fase?.[f.ordem] || 0)} · ✓ {its.filter((c: any) => c.feito).length}/{its.length}</span>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <label style={{ fontSize: 12, color: 'var(--t-text-secondary)' }}>Marcada para<br /><input type="date" defaultValue={paraInputData(f.marcada_em)} onBlur={e => e.target.value !== paraInputData(f.marcada_em) && salvar(f.id, { marcada_em: e.target.value || null })} className="ps-input" /></label>
              {f.realizada_em ? <span style={{ fontSize: 13, color: '#16a34a', fontWeight: 700 }}>✅ Realizada em {fmtData(f.realizada_em)}</span>
                : <button onClick={() => confirm(`Marcar a fase ${f.ordem} como realizada hoje? O cliente recebe o resumo.`) && salvar(f.id, { realizada_em: new Date().toISOString() })} style={btn('#16a34a')}><CheckCircle size={12} /> Fase realizada</button>}
              <button onClick={() => play(f)} style={btn('#286397', false)}><Play size={12} /> Play nesta fase</button>
            </div>
            <div style={{ fontSize: 12, color: 'var(--t-text-secondary)' }}>{its.map((c: any) => `${c.feito ? '✓' : '○'} ${c.titulo}`).join(' · ') || 'Sem itens nesta fase.'}</div>
            {f.realizada_em && (f.confirmado_em
              ? <div style={{ fontSize: 12, color: '#16a34a' }}>✍️ Confirmado por {f.confirmado_por} em {fmtData(f.confirmado_em)} · participantes: {(f.participantes || []).join(', ')}</div>
              : <div style={{ fontSize: 12, color: '#b45309' }}>Aguardando o cliente confirmar quem participou (pela página de acompanhamento).</div>)}
          </div>
        );
      })}
    </div>
  );
}

const SIT_OC: Record<string, { txt: string; cor: string }> = { ABERTA: { txt: 'Aberta', cor: '#dc2626' }, EM_CORRECAO: { txt: 'Em correção', cor: '#d97706' }, AGUARDANDO_PROGRAMACAO: { txt: 'Aguardando programação', cor: '#a16207' }, RESOLVIDA: { txt: 'Resolvida', cor: '#16a34a' } };

export function AbaCorrecoes({ d, recarregar }: { d: any; recarregar: () => void }) {
  const [nova, setNova] = useState({ titulo: '', descricao: '', gravidade: 'MEDIA' });
  const criar = async () => { if (nova.titulo.trim().length < 3) return alert('Dê um título.'); try { await apiClient.abrirOcorrencia(d.implantacao.id, nova); setNova({ titulo: '', descricao: '', gravidade: 'MEDIA' }); recarregar(); } catch (e) { alert(erroDe(e)); } };
  const mudar = async (o: any, situacao: string) => {
    const resolucao = situacao === 'RESOLVIDA' ? prompt('O que foi feito?') : undefined;
    if (situacao === 'RESOLVIDA' && resolucao === null) return;
    try { await apiClient.atualizarOcorrencia(o.id, { situacao, resolucao: resolucao || undefined }); recarregar(); } catch (e) { alert(erroDe(e)); }
  };
  const play = async (o: any) => { try { await apiClient.playCronometro({ tipo: 'DEMANDA', implantacao_id: d.implantacao.id, etapa: 'CORRECAO', ocorrencia_id: o.id, descricao: o.titulo }); avisarCronometro(); } catch (e) { alert(erroDe(e)); } };
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ ...cartao, padding: 14, display: 'grid', gap: 8 }}>
        <div style={rotulo}>Registrar correção ou bug</div>
        <input value={nova.titulo} onChange={e => setNova(p => ({ ...p, titulo: e.target.value }))} placeholder="Ex.: estoque de controlados divergente após a conversão" className="ps-input w-full" />
        <textarea rows={2} value={nova.descricao} onChange={e => setNova(p => ({ ...p, descricao: e.target.value }))} placeholder="Detalhes (opcional)" className="ps-input w-full" />
        <div style={{ display: 'flex', gap: 8 }}>
          <select value={nova.gravidade} onChange={e => setNova(p => ({ ...p, gravidade: e.target.value }))} className="ps-input" style={{ width: 'auto' }}><option value="BAIXA">Baixa</option><option value="MEDIA">Média</option><option value="ALTA">Alta</option></select>
          <button onClick={criar} style={btn('#dc2626')}><Bug size={12} /> Registrar</button>
        </div>
      </div>
      {d.ocorrencias.length === 0 && <span style={{ fontSize: 13, color: 'var(--t-text-muted)' }}>Nenhuma correção registrada.</span>}
      {d.ocorrencias.map((o: any) => {
        const s = SIT_OC[o.situacao] || SIT_OC.ABERTA;
        return (
          <div key={o.id} style={{ ...cartao, padding: 12, display: 'grid', gap: 6 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <b style={{ fontSize: 13, flex: 1 }}>{o.titulo}</b>
              <Etq cor={o.gravidade === 'ALTA' ? '#dc2626' : o.gravidade === 'MEDIA' ? '#d97706' : '#64748b'}>{o.gravidade}</Etq>
              <Etq cor={s.cor}>{s.txt}</Etq>
              <span style={{ fontSize: 11, color: 'var(--t-text-muted)' }}>⏱ {fmtDur(d.horas_por_ocorrencia?.[o.id] || 0)}</span>
            </div>
            {o.descricao && <div style={{ fontSize: 12, color: 'var(--t-text-secondary)' }}>{o.descricao}</div>}
            {o.resolucao && <div style={{ fontSize: 12, color: '#16a34a' }}>Resolução: {o.resolucao}</div>}
            <div style={{ fontSize: 11, color: 'var(--t-text-muted)' }}>Aberta por {o.aberta_por || '—'} em {fmtDataHora(o.aberta_em)}{o.resolvida_em ? ` · resolvida em ${fmtDataHora(o.resolvida_em)}` : ''}</div>
            {o.situacao !== 'RESOLVIDA' && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button onClick={() => play(o)} style={btn('#286397', false)}><Play size={12} /> Play na correção</button>
                {o.situacao !== 'EM_CORRECAO' && <button onClick={() => mudar(o, 'EM_CORRECAO')} style={btn('#d97706', false)}>Em correção</button>}
                {o.situacao !== 'AGUARDANDO_PROGRAMACAO' && <button onClick={() => mudar(o, 'AGUARDANDO_PROGRAMACAO')} style={btn('#a16207', false)}>Aguardando programação</button>}
                <button onClick={() => mudar(o, 'RESOLVIDA')} style={btn('#16a34a')}><CheckCircle size={12} /> Resolvida</button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

const NOME_ETAPA: Record<string, string> = { INSTALACAO: 'Instalação', CONVERSAO: 'Conversão', TREINAMENTO: 'Treinamento', ASSISTIDA: 'Operação assistida', CORRECAO: 'Correção pós-virada', SEM_ETAPA: 'Sem etapa' };

export function AbaTempos({ d }: { d: any }) {
  const t = d.tempos;
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <Mini l="Trabalho efetivo" v={fmtDur(t.trabalho_ms)} s={`${t.sessoes} play(s)`} />
        {Object.entries(t.por_etapa).map(([k, v]) => <Mini key={k} l={NOME_ETAPA[k] || k} v={fmtDur(v as number)} />)}
      </div>
      <div style={{ ...cartao, padding: 14 }}>
        <div style={{ ...rotulo, marginBottom: 8 }}>Esperas</div>
        {Object.keys(t.esperas).length === 0 && <span style={{ fontSize: 13, color: 'var(--t-text-muted)' }}>Nenhuma espera registrada.</span>}
        {Object.entries(t.esperas).map(([k, v]: any) => <div key={k} style={{ fontSize: 13 }}><b>{NOME_ESPERA[k]}</b>: {v.qtd} vez(es), {fmtDur(v.ms)}{v.abertas ? ` (${v.abertas} aberta)` : ''}</div>)}
        {d.esperas.length > 0 && (
          <div style={{ marginTop: 10, display: 'grid', gap: 4 }}>
            {d.esperas.map((e: any) => <div key={e.id} style={{ fontSize: 12, color: 'var(--t-text-secondary)' }}>{fmtDataHora(e.inicio)} → {e.fim ? fmtDataHora(e.fim) : 'aberta'} · {NOME_ESPERA[e.tipo]}: {e.motivo}{e.resposta ? ` · ✅ ${e.resposta}` : ''}</div>)}
          </div>
        )}
      </div>
    </div>
  );
}

/** Agendar ou remarcar a virada (técnico do card ou supervisão). Remarcar pede o motivo. */
function AgendaVirada({ d, recarregar }: { d: any; recarregar: () => void }) {
  const i = d.implantacao;
  const [editando, setEditando] = useState(!i.virada_agendada_para);
  const [quando, setQuando] = useState(paraInputDataHora(i.virada_agendada_para));
  const [duracao, setDuracao] = useState<string>(i.virada_duracao_h ? String(i.virada_duracao_h) : '');
  const [motivo, setMotivo] = useState('');
  const [motivoTexto, setMotivoTexto] = useState('');
  const [salvando, setSalvando] = useState(false);
  if (i.virada_inicio_em || i.virada_fim_em) return null;
  const remarcando = !!i.virada_agendada_para;
  const salvar = async (confirmar = false) => {
    if (!quando) return alert('Escolha a data e a hora.');
    if (remarcando && !motivo) return alert('Diga o motivo da remarcação.');
    setSalvando(true);
    try {
      await apiClient.agendarVirada(i.id, { quando, duracao_h: duracao ? Number(duracao) : null, ...(remarcando ? { motivo, motivo_texto: motivoTexto.trim() || undefined } : {}), confirmar });
      setEditando(false); recarregar();
    } catch (e: any) {
      if (e?.response?.status === 409 && confirm(`${erroDe(e)}\n\nAgendar mesmo assim?`)) { setSalvando(false); return salvar(true); }
      alert(erroDe(e));
    } finally { setSalvando(false); }
  };
  return (
    <div style={{ ...cartao, padding: 14, display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <div style={rotulo}>Agenda da virada</div>
        {i.virada_remarcacoes > 0 && <span style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>remarcada {i.virada_remarcacoes}x</span>}
      </div>
      {!editando ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--t-text-primary)', textTransform: 'capitalize' }}>{quandoBR(i.virada_agendada_para)}</div>
            <div style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>{i.virada_duracao_h ? `Previsão de ${i.virada_duracao_h}h · ` : ''}{i.virada_lembrete_em ? 'Lembrete enviado ao cliente' : 'O cliente recebe um lembrete no dia útil anterior'}</div>
          </div>
          <button onClick={() => setEditando(true)} style={{ ...btn('#286397', false), minHeight: 36 }}>Remarcar</button>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <label style={{ fontSize: 12, color: 'var(--t-text-secondary)' }}>Data e hora<br /><input type="datetime-local" value={quando} onChange={e => setQuando(e.target.value)} className="ps-input" style={{ minHeight: 40 }} /></label>
            <label style={{ fontSize: 12, color: 'var(--t-text-secondary)' }}>Duração prevista (h)<br /><input type="number" min={1} max={24} value={duracao} onChange={e => setDuracao(e.target.value)} className="ps-input" style={{ width: 120, minHeight: 40 }} /></label>
          </div>
          {remarcando && (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <select value={motivo} onChange={e => setMotivo(e.target.value)} className="ps-input" style={{ width: 'auto', minHeight: 40 }}>
                <option value="">Motivo da remarcação…</option>
                <option value="CLIENTE">Cliente pediu</option><option value="TECNICO">Problema técnico</option>
                <option value="PROGRAMACAO">Aguardando programação</option><option value="OUTRO">Outro</option>
              </select>
              <input value={motivoTexto} onChange={e => setMotivoTexto(e.target.value)} placeholder="Detalhe (opcional)" className="ps-input" style={{ flex: '1 1 200px', minHeight: 40 }} />
            </div>
          )}
          <div style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>O cliente recebe a data no WhatsApp com o que preparar, e um lembrete no dia útil anterior.</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button disabled={salvando} onClick={() => salvar()} style={{ ...btn('#286397'), minHeight: 36 }}>{salvando ? 'Salvando…' : remarcando ? 'Remarcar a virada' : 'Agendar a virada'}</button>
            {remarcando && <button onClick={() => setEditando(false)} style={{ ...btn('#64748b', false), minHeight: 36 }}>Cancelar</button>}
          </div>
        </div>
      )}
    </div>
  );
}

/** Operação assistida: 5 dias úteis depois da virada, uma checagem por dia (vendas, NFC-e, estoque). */
export function AbaAssistida({ d, recarregar }: { d: any; recarregar: () => void }) {
  const a = d.assistida;
  const [form, setForm] = useState<Record<string, { vendas_ok: boolean; nfce_ok: boolean; estoque_ok: boolean; observacao: string }>>({});
  const [salvando, setSalvando] = useState<string | null>(null);
  if (!a) return <div style={{ fontSize: 13, color: 'var(--t-text-muted)' }}>A operação assistida começa depois da loja virada (viradas a partir de 03/10/2026).</div>;
  const reg = (dia: string) => a.registros.find((r: any) => r.dia === dia);
  const f = (dia: string) => form[dia] || { vendas_ok: true, nfce_ok: true, estoque_ok: true, observacao: '' };
  const setF = (dia: string, k: string, v: any) => setForm(p => ({ ...p, [dia]: { ...f(dia), [k]: v } }));
  const registrar = async (dia: string) => {
    const x = f(dia);
    const falha = !x.vendas_ok || !x.nfce_ok || !x.estoque_ok;
    if (falha && !x.observacao.trim()) return alert('Conte o que aconteceu: vira uma correção no card.');
    if (falha && !confirm('Uma correção vai ser aberta no card com esse problema. Continuar?')) return;
    setSalvando(dia);
    try { await apiClient.registrarAssistida(d.implantacao.id, { dia, ...x, observacao: x.observacao.trim() || undefined }); avisarCronometro(); recarregar(); } catch (e) { alert(erroDe(e)); } finally { setSalvando(null); }
  };
  const ddmm = (dia: string) => new Date(`${dia}T12:00:00-03:00`).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'short', day: '2-digit', month: '2-digit' });
  const ITENS: [string, string][] = [['vendas_ok', 'Vendas fecharam'], ['nfce_ok', 'NFC-e autorizando'], ['estoque_ok', 'Estoque batendo']];
  return (
    <div style={{ display: 'grid', gap: 14, maxWidth: 760 }}>
      <div style={{ fontSize: 13, color: 'var(--t-text-secondary)', lineHeight: 1.5 }}>
        Nos 5 dias úteis depois da virada, confira todo dia se a loja está vendendo, emitindo NFC-e e com o estoque certo. Problema vira uma correção no card. A validação da supervisão só libera com os 5 dias checados. <b style={{ color: 'var(--t-text-primary)', fontVariantNumeric: 'tabular-nums' }}>{a.feitos} de {a.total} feitos.</b>
      </div>
      <div style={{ ...cartao }}>
        {a.dias.map((x: any, k: number) => {
          const r = reg(x.dia);
          return (
            <div key={x.dia} style={{ padding: '12px 14px', borderTop: k ? '1px solid var(--t-card-border)' : 'none', display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--t-text-primary)', minWidth: 120, textTransform: 'capitalize' }}>Dia {k + 1} · {ddmm(x.dia)}</span>
                {r ? (
                  <span style={{ fontSize: 13, color: r.vendas_ok && r.nfce_ok && r.estoque_ok ? '#16a34a' : '#b45309' }}>
                    {r.vendas_ok && r.nfce_ok && r.estoque_ok ? '✓ Tudo certo' : `Problema em ${[!r.vendas_ok && 'vendas', !r.nfce_ok && 'NFC-e', !r.estoque_ok && 'estoque'].filter(Boolean).join(', ')} · correção aberta`} · {r.tecnico_nome?.split(' ')[0] || 'técnico'}
                  </span>
                ) : <span style={{ fontSize: 13, color: x.liberado ? '#b45309' : 'var(--t-text-muted)' }}>{x.liberado ? 'Checagem pendente' : 'Ainda não chegou'}</span>}
              </div>
              {r?.observacao && <div style={{ fontSize: 13, color: 'var(--t-text-secondary)' }}>{r.observacao}</div>}
              {!r && x.liberado && (
                <div style={{ display: 'grid', gap: 8 }}>
                  <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                    {ITENS.map(([chave, nome]) => (
                      <label key={chave} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--t-text-primary)', minHeight: 36, cursor: 'pointer' }}>
                        <input type="checkbox" checked={(f(x.dia) as any)[chave]} onChange={e => setF(x.dia, chave, e.target.checked)} style={{ width: 18, height: 18 }} /> {nome}
                      </label>
                    ))}
                  </div>
                  <input value={f(x.dia).observacao} onChange={e => setF(x.dia, 'observacao', e.target.value)} placeholder="Observação (obrigatória se algo não estiver ok)" className="ps-input w-full" style={{ minHeight: 40 }} />
                  <div><button disabled={salvando === x.dia} onClick={() => registrar(x.dia)} style={{ ...btn('#286397'), minHeight: 36 }}>{salvando === x.dia ? 'Registrando…' : 'Registrar checagem'}</button></div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
