import type { PrismaClient } from '@prisma/client';
import { somarPorAgente, usoAgenteVazio, type FonteAgente, type UsoAgente } from '@/lib/uso-ia-agentes';
import { cotaGroqVazia, type CotaGroq } from '@/lib/ia-groq';
import { custoUsd, tabelaDePrecos } from '@/lib/custo-ia';
import { anotarErro, somarErros, iasSemCredito, type ErrosDoDia } from '@/lib/ia-erros';
import { CHAVE_LIMITE_DIARIO_OPENAI, lerLimiteDiario, situacaoLimiteDiario, type SituacaoLimiteDiario } from '@/lib/limite-diario-ia';

// Contador de uso das IAs por dia (OpenAI paga, Grok, Laya local grátis, Whisper local grátis). Conta em
// memória e grava a cada rodada do agendador em ConfiguracaoIntegracao 'ia.uso.AAAA-MM-DD'.
// Por assistente (29/10/2026): requisições, falhas e tokens em 'ia.agentes.AAAA-MM-DD' ({ agente: uso }).
// Groq grátis (29/10/2026): conta como 'groq'; a última cota lida do Groq fica em 'ia.groq.cota'.

export type FonteIa = 'openai' | 'grok' | 'laya' | 'evitada' | 'whisper' | 'groq' | 'gemini' | 'openrouter';
const pendente: Record<string, Record<FonteIa, number>> = {};
const pendenteAgentes: Record<string, Record<string, UsoAgente>> = {};

const hojeSP = (d = new Date()) => d.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

export function registrarUsoIa(fonte: FonteIa) {
  const dia = hojeSP();
  pendente[dia] ||= { openai: 0, grok: 0, laya: 0, evitada: 0, whisper: 0, groq: 0, gemini: 0, openrouter: 0 };
  pendente[dia][fonte]++;
}

/** Uma requisição de um assistente: conta a fonte, a falha, os tokens gastos e, nas pagas, o custo em dólar. */
// `erro` (12/11/2026): na falha, o motivo vai para 'ia.erros.<dia>' (ver lib/ia-erros.ts).
export function registrarChamadaIa(agente: string, fonte: FonteAgente, r: { ok: boolean; tokensEntrada?: number; tokensSaida?: number; modelo?: string; erro?: string }) {
  const dia = hojeSP();
  const u = ((pendenteAgentes[dia] ||= {})[agente] ||= usoAgenteVazio());
  u[fonte]++;
  if (!r.ok) { u.falhas++; registrarErroIa(agente, fonte, r.erro || 'sem detalhe', r.modelo); }
  u.tokens_entrada += r.tokensEntrada || 0;
  u.tokens_saida += r.tokensSaida || 0;
  if (fonte === 'groq') u.groq_tokens += (r.tokensEntrada || 0) + (r.tokensSaida || 0);
  u.custo_gravado++;
  if ((fonte === 'openai' || fonte === 'grok') && r.modelo) {
    const usd = custoUsd(tabelaDePrecos(process.env), r.modelo, r.tokensEntrada || 0, r.tokensSaida || 0) || 0;
    if (fonte === 'openai') { u.custo_openai_usd += usd; if (gastoOpenAi?.dia === dia) gastoOpenAi.usd += usd; }
    else u.custo_grok_usd += usd;
  }
}

// Limite diário da OpenAI (23/11/2026). Gasto de hoje em dólar: lido do banco + memória no máximo a cada minuto e
// somado a cada chamada paga entre uma leitura e outra. O limite configurado é relido a cada minuto.
let gastoOpenAi: { dia: string; usd: number; em: number } | null = null;
let limiteOpenAi: { valor: number; em: number } | null = null;

export async function gastoOpenAiHojeUsd(prisma: PrismaClient): Promise<number> {
  const dia = hojeSP();
  if (gastoOpenAi?.dia === dia && Date.now() - gastoOpenAi.em < 60_000) return gastoOpenAi.usd;
  const [hoje] = await usoIaPorAgente(prisma, [dia]);
  const usd = Object.values(hoje?.agentes || {}).reduce((s, u) => s + (u.custo_openai_usd || 0), 0);
  gastoOpenAi = { dia, usd, em: Date.now() };
  return usd;
}

export async function limiteDiarioOpenAiBrl(prisma: PrismaClient): Promise<number> {
  if (limiteOpenAi && Date.now() - limiteOpenAi.em < 60_000) return limiteOpenAi.valor;
  const r = await prisma.configuracaoIntegracao.findUnique({ where: { chave: CHAVE_LIMITE_DIARIO_OPENAI } }).catch(() => null);
  limiteOpenAi = { valor: lerLimiteDiario(r?.valor, process.env), em: Date.now() };
  return limiteOpenAi.valor;
}

/** Depois de mudar o limite no painel: vale na hora. */
export function esquecerLimiteDiarioOpenAi() { limiteOpenAi = null; }

/** Situação de hoje: gasto em reais, limite e se a OpenAI está bloqueada. */
export async function situacaoOpenAiHoje(prisma: PrismaClient): Promise<SituacaoLimiteDiario & { dia: string; cotacao: number }> {
  const [usd, limite] = await Promise.all([gastoOpenAiHojeUsd(prisma), limiteDiarioOpenAiBrl(prisma)]);
  // Sem gasto ou sem limite, a cotação não muda nada: não consulta (evita rede a cada chamada de IA).
  const { cotacaoDolar } = await import('./cotacao-dolar.service');
  const cot = usd > 0 && limite > 0 ? await cotacaoDolar(prisma).catch(() => ({ valor: 5.5 })) : { valor: 0 };
  return { dia: hojeSP(), cotacao: cot.valor, ...situacaoLimiteDiario(usd * cot.valor, limite) };
}

// Motivos das falhas, por dia (12/11/2026). Só o motivo: não mexe nos contadores de chamadas e falhas,
// por isso a falha do Groq (que nunca entrou no contador) também pode ser anotada aqui.
const pendenteErros: Record<string, ErrosDoDia> = {};
export function registrarErroIa(agente: string, provedor: string, erro: string, modelo?: string) {
  const agora = new Date();
  anotarErro((pendenteErros[hojeSP(agora)] ||= {}), agente, provedor, erro, agora, modelo);
}
/** Motivos de falha em cada dia pedido (AAAA-MM-DD), já com o que ainda está em memória. */
export async function errosIaPorDia(prisma: PrismaClient, dias: string[]): Promise<{ dia: string; erros: ErrosDoDia }[]> {
  const regs = new Map((await prisma.configuracaoIntegracao.findMany({ where: { chave: { in: dias.map(d => `ia.erros.${d}`) } } }).catch(() => [])).map(x => [x.chave.slice('ia.erros.'.length), x.valor]));
  return dias.map(dia => ({ dia, erros: somarErros(lerJson(regs.get(dia)), pendenteErros[dia] || {}) }));
}

/** O Groq não deu conta (falhou, limite, pedido grande demais) e o pedido foi para a IA paga. */
export function registrarReservaGroq(agente: string) {
  ((pendenteAgentes[hojeSP()] ||= {})[agente] ||= usoAgenteVazio()).groq_reserva++;
}

// Última cota lida do Groq (vale para todo o servidor). Gravada junto com o uso, para sobreviver ao reinício.
let cotaGroq: CotaGroq = cotaGroqVazia();
let cotaGroqLida = false;
let cotaGroqMudou = false;
export function cotaGroqAtual(): CotaGroq { return cotaGroq; }
export function atualizarCotaGroq(c: CotaGroq) { cotaGroq = c; cotaGroqMudou = true; }
export async function carregarCotaGroq(prisma: PrismaClient): Promise<CotaGroq> {
  if (!cotaGroqLida) {
    cotaGroqLida = true;
    const r = await prisma.configuracaoIntegracao.findUnique({ where: { chave: 'ia.groq.cota' } }).catch(() => null);
    if (r?.valor && !cotaGroq.atualizado_em) cotaGroq = { ...cotaGroqVazia(), ...lerJson(r.valor) };
  }
  return cotaGroq;
}

const lerJson = (valor: string | null | undefined) => { try { return valor ? JSON.parse(valor) : {}; } catch { return {}; } };

/** Soma o que está em memória ao que já está gravado. */
export async function gravarUsoIa(prisma: PrismaClient) {
  for (const dia of Object.keys(pendente)) {
    const soma = pendente[dia];
    delete pendente[dia];
    const chave = `ia.uso.${dia}`;
    const atual = await prisma.configuracaoIntegracao.findUnique({ where: { chave } }).catch(() => null);
    let base: Record<FonteIa, number> = { openai: 0, grok: 0, laya: 0, evitada: 0, whisper: 0, groq: 0, gemini: 0, openrouter: 0 };
    try { if (atual?.valor) base = { ...base, ...JSON.parse(atual.valor) }; } catch { /* valor antigo inválido: recomeça */ }
    const valor = JSON.stringify({ openai: base.openai + soma.openai, grok: base.grok + soma.grok, laya: base.laya + soma.laya, evitada: (base.evitada || 0) + (soma.evitada || 0), whisper: (base.whisper || 0) + (soma.whisper || 0), groq: (base.groq || 0) + (soma.groq || 0), gemini: (base.gemini || 0) + (soma.gemini || 0), openrouter: (base.openrouter || 0) + (soma.openrouter || 0) });
    await prisma.configuracaoIntegracao.upsert({ where: { chave }, create: { chave, valor, updated_by: 'sistema' }, update: { valor } }).catch(() => {});
  }
  for (const dia of Object.keys(pendenteAgentes)) {
    const soma = pendenteAgentes[dia];
    delete pendenteAgentes[dia];
    const chave = `ia.agentes.${dia}`;
    const atual = await prisma.configuracaoIntegracao.findUnique({ where: { chave } }).catch(() => null);
    const valor = JSON.stringify(somarPorAgente(lerJson(atual?.valor), soma));
    await prisma.configuracaoIntegracao.upsert({ where: { chave }, create: { chave, valor, updated_by: 'sistema' }, update: { valor } }).catch(() => {});
  }
  for (const dia of Object.keys(pendenteErros)) {
    const soma = pendenteErros[dia];
    delete pendenteErros[dia];
    const chave = `ia.erros.${dia}`;
    const atual = await prisma.configuracaoIntegracao.findUnique({ where: { chave } }).catch(() => null);
    const valor = JSON.stringify(somarErros(lerJson(atual?.valor), soma));
    await prisma.configuracaoIntegracao.upsert({ where: { chave }, create: { chave, valor, updated_by: 'sistema' }, update: { valor } }).catch(() => {});
    await avisarIaSemCredito(prisma, dia, soma).catch((e: any) => console.warn('[IA] aviso de crédito:', e?.message));
  }
  if (cotaGroqMudou) {
    cotaGroqMudou = false;
    const chave = 'ia.groq.cota', valor = JSON.stringify(cotaGroq);
    await prisma.configuracaoIntegracao.upsert({ where: { chave }, create: { chave, valor, updated_by: 'sistema' }, update: { valor } }).catch(() => {});
  }
}

/** Últimos N dias (mais recente primeiro), já com o que ainda está em memória. */
export async function usoIaUltimosDias(prisma: PrismaClient, dias = 7) {
  const out: { dia: string; openai: number; grok: number; laya: number; evitada: number; whisper: number; groq: number; gemini: number; openrouter: number }[] = [];
  for (let i = 0; i < dias; i++) {
    const dia = hojeSP(new Date(Date.now() - i * 864e5));
    const r = await prisma.configuracaoIntegracao.findUnique({ where: { chave: `ia.uso.${dia}` } }).catch(() => null);
    let v = { openai: 0, grok: 0, laya: 0, evitada: 0, whisper: 0, groq: 0, gemini: 0, openrouter: 0 };
    try { if (r?.valor) v = { ...v, ...JSON.parse(r.valor) }; } catch { /* ignora */ }
    const mem = pendente[dia];
    out.push({ dia, openai: v.openai + (mem?.openai || 0), grok: v.grok + (mem?.grok || 0), laya: v.laya + (mem?.laya || 0), evitada: (v.evitada || 0) + (mem?.evitada || 0), whisper: (v.whisper || 0) + (mem?.whisper || 0), groq: (v.groq || 0) + (mem?.groq || 0), gemini: (v.gemini || 0) + (mem?.gemini || 0), openrouter: (v.openrouter || 0) + (mem?.openrouter || 0) });
  }
  return out;
}

/** Uso por assistente em cada dia pedido (AAAA-MM-DD), já com o que ainda está em memória. */
export async function usoIaPorAgente(prisma: PrismaClient, dias: string[]): Promise<{ dia: string; agentes: Record<string, UsoAgente> }[]> {
  const regs = new Map((await prisma.configuracaoIntegracao.findMany({ where: { chave: { in: dias.map(d => `ia.agentes.${d}`) } } }).catch(() => [])).map(x => [x.chave.slice('ia.agentes.'.length), x.valor]));
  return dias.map(dia => ({ dia, agentes: somarPorAgente(lerJson(regs.get(dia)), pendenteAgentes[dia] || {}) }));
}

/** Uma IA ficou sem crédito ou com a chave recusada: avisa a gestão uma vez por dia por IA (#99). */
async function avisarIaSemCredito(prisma: PrismaClient, dia: string, erros: ErrosDoDia) {
  const lista = iasSemCredito(erros);
  if (!lista.length) return;
  const { podeEnviarUmaVez } = await import('./envio-unico.service');
  const novos: typeof lista = [];
  for (const x of lista) if (await podeEnviarUmaVez(prisma, `ia.sem_credito.${x.provedor}.${x.motivo}.${dia}`, 24)) novos.push(x);
  if (!novos.length) return;
  const { enviarAvisoGestao } = await import('./assistente-gestao.service');
  await enviarAvisoGestao(prisma, 'lead_qualificado', [
    '💳 *IA do CRM sem crédito ou com chave recusada*',
    ...novos.map(x => `• *${x.nome}*: ${x.motivo === 'sem_credito' ? 'sem crédito' : 'chave recusada'} (${x.n} falha(s) hoje). ${x.exemplo ? `Último erro: ${x.exemplo.slice(0, 140)}` : ''}`),
    '',
    'Enquanto isso o CRM usa outra IA (normalmente a OpenAI paga) ou os agentes param. Recarregue o crédito ou troque a chave em Configurações.',
  ].join('\n'), { somenteAprovadora: true });
}
