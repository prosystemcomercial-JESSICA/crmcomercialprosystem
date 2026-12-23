import type { PrismaClient } from '@prisma/client';
import { registrarUsoIa, registrarChamadaIa, registrarErroIa, registrarReservaGroq, carregarCotaGroq, atualizarCotaGroq, situacaoOpenAiHoje } from './uso-ia.service';
import { textoBloqueioOpenAi } from '@/lib/limite-diario-ia';
import { cabeNoGroq, lerCotaGroq } from '@/lib/ia-groq';
import { agenteDaPilha, tokensDaResposta } from '@/lib/uso-ia-agentes';
import { jsonParaIa, extensaoAudio } from '@/lib/assistente/ia-texto';
import { catalogo, funcaoDoAgente, planoDaRota, validarRotas, type Modelo, type Provedor, type Rota } from '@/lib/ia-rotas';
import { semaforoIa, type ProvedorIa } from '@/lib/ia-semaforo';

// Semáforo (10/11/2026): provedor em pausa não é chamado; a pausa que começa agora avisa a gestão uma vez (6 h).
let prismaAviso: PrismaClient | null = null;
function registrarFalhaProvedor(p: ProvedorIa, erro: string) {
  if (!semaforoIa.falha(p, erro) || !prismaAviso) return;
  const prisma = prismaAviso;
  void (async () => {
    const { podeEnviarUmaVez } = await import('./envio-unico.service');
    if (!(await podeEnviarUmaVez(prisma, `ia.pausa.${p}`, 6))) return;
    const { enviarAvisoGestao } = await import('./assistente-gestao.service');
    await enviarAvisoGestao(prisma, 'lead_qualificado', `🚦 *IA ${NOME_PROVEDOR[p]} em pausa por ${semaforoIa.voltaEm(p)} min*: ${erro.slice(0, 160)}\nOs agentes seguem com as outras IAs e tentam de novo sozinhos. Se for chave ou crédito, resolva no servidor.`);
  })().catch(() => {});
}
const NOME_PROVEDOR: Record<ProvedorIa, string> = { groq: 'Groq', openrouter: 'OpenRouter', openai: 'OpenAI', grok: 'Grok', gemini: 'Gemini' };
const pausaDe = (p: ProvedorIa) => new Error(`${NOME_PROVEDOR[p]} em pausa por ${semaforoIa.voltaEm(p)} min (${semaforoIa.estados[p]?.ultimoErro || 'falhas seguidas'})`);
// Falhas por provedor e dia: gravadas a cada minuto em 'ia.falhas.<dia>' (soma com o que já estava gravado).
const falhasGravadas: Record<string, Partial<Record<ProvedorIa, number>>> = {};
setInterval(() => {
  const prisma = prismaAviso;
  if (!prisma) return;
  for (const [dia, porProv] of Object.entries(semaforoIa.falhasPorDia)) {
    const ja = falhasGravadas[dia] || {};
    const novas = Object.fromEntries(Object.entries(porProv).map(([p, n]) => [p, (n || 0) - (ja[p as ProvedorIa] || 0)]).filter(([, n]) => (n as number) > 0)) as Partial<Record<ProvedorIa, number>>;
    if (!Object.keys(novas).length) continue;
    falhasGravadas[dia] = { ...porProv };
    const chave = `ia.falhas.${dia}`;
    void prisma.configuracaoIntegracao.findUnique({ where: { chave } }).then(r => {
      let atual: Record<string, number> = {};
      try { atual = r ? JSON.parse(r.valor) : {}; } catch { atual = {}; }
      for (const [p, n] of Object.entries(novas)) atual[p] = (atual[p] || 0) + (n || 0);
      const valor = JSON.stringify(atual);
      return prisma.configuracaoIntegracao.upsert({ where: { chave }, create: { chave, valor, updated_by: 'sistema' }, update: { valor } });
    }).catch(() => {});
  }
}, 60_000).unref?.();

// Limite diário da OpenAI (23/11/2026, pedido da Jessica: no máximo R$ 15,00 por dia). Chegou no limite: a OpenAI
// fica fora até a meia-noite (Brasília), os agentes seguem pelas outras IAs e a gestão recebe um aviso por dia.
// Não conta como falha da OpenAI (não pausa o provedor nem o agente). Se a leitura falhar, não bloqueia.
async function bloqueioOpenAi(prisma: PrismaClient | null): Promise<string | null> {
  if (!prisma) return null;
  const s = await situacaoOpenAiHoje(prisma).catch(() => null);
  if (!s?.bloqueado) return null;
  const msg = textoBloqueioOpenAi(s.limite);
  void (async () => {
    const { podeEnviarUmaVez } = await import('./envio-unico.service');
    if (!(await podeEnviarUmaVez(prisma, `ia.limite_diario_openai.${s.dia}`, 26))) return;
    console.warn('[IA] OpenAI bloqueada pelo limite diário:', s.gasto, '/', s.limite);
    const reais = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const { enviarAvisoGestao } = await import('./assistente-gestao.service');
    await enviarAvisoGestao(prisma, 'lead_qualificado', `🛑 *Limite diário da OpenAI atingido*\nGasto hoje: ${reais(s.gasto)} · limite ${reais(s.limite)}.\nA OpenAI fica fora até a meia-noite; os agentes seguem com as outras IAs. O valor muda no Escritório › Consumo de IA.`);
  })().catch(() => {});
  return msg;
}

/** Para o painel: estado de cada provedor (sem chave, ok, pausado) e o último erro. */
export async function estadoProvedoresIa(prisma: PrismaClient) {
  const chaves = await provedoresComChave(prisma);
  return semaforoIa.resumo(p => !!chaves[p]);
}

// Cliente mínimo do Gemini (Google AI Studio). A chave fica em Configurações
// (ConfiguracaoIntegracao 'assistente.gemini_chave') ou na variável GEMINI_API_KEY.

export const CHAVE_GEMINI = 'assistente.gemini_chave';
// gemini-2.5-flash não é mais liberado para contas novas (29/10/2026): o padrão é o apelido que o Google mantém atualizado.
const MODELO = process.env.GEMINI_MODEL || 'gemini-flash-latest';

// Quando OPENAI_API_KEY existe (só no .env do servidor), a IA usa o ChatGPT
// (modelo OPENAI_MODEL, padrão gpt-6-luna). Áudio continua no Gemini, se houver chave.
const MODELO_OPENAI = process.env.OPENAI_MODEL || 'gpt-6-luna';
const chaveOpenAI = () => (process.env.OPENAI_API_KEY || '').trim() || null;
// Tarefas simples (simples: true) vão para o Grok, se XAI_API_KEY existir; se ele falhar, caem no ChatGPT.
const MODELO_XAI = process.env.XAI_MODEL || 'grok-4.7';
const chaveXai = () => (process.env.XAI_API_KEY || '').trim() || null;
// Groq grátis na frente de tudo (pedido da Jessica, 29/10/2026: "economizar antes"): todo pedido só de texto
// e sem busca na internet tenta primeiro o Groq (GROQ_API_KEY, modelo GROQ_MODEL). Se ele falhar, bater o
// limite ou o pedido for grande demais para a cota por minuto, segue o caminho pago de sempre.
// GROQ_FORA=caroline,rafael tira assistentes do Groq, se a qualidade não servir para eles.
const MODELO_GROQ = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
const chaveGroq = () => (process.env.GROQ_API_KEY || '').trim() || null;
const groqFora = () => (process.env.GROQ_FORA || '').split(',').map(x => x.trim()).filter(Boolean);
const GROQ_MAX_ENTRADA = Number(process.env.GROQ_MAX_ENTRADA) || 5000;
// OpenRouter grátis (29/10/2026): segunda camada grátis, depois do Groq. Conta grátis = 50 pedidos/dia
// (OPENROUTER_LIMITE_DIA). Sempre com data_collection: deny (só provedores que não guardam os dados).
// OPENROUTER_MODELOS = lista separada por vírgula; a OpenRouter tenta um depois do outro.
const chaveOpenRouter = () => (process.env.OPENROUTER_API_KEY || '').trim() || null;
const MODELOS_OPENROUTER = () => (process.env.OPENROUTER_MODELOS || 'recursive/flint-v1.0:free,dots-studio/dots-3-note-preview:free,google/gemma-4-31b-it:free').split(',').map(x => x.trim()).filter(Boolean);
const OPENROUTER_LIMITE_DIA = Number(process.env.OPENROUTER_LIMITE_DIA) || 50;
const openRouter = { dia: '', usados: 0, bloqueadoAte: 0 };
// Gemini grátis como terceira camada (pedido da Jessica, 29/10/2026: "para economizarmos a paga também"):
// depois do Groq e da OpenRouter e antes do Grok/OpenAI. Lê imagem/PDF e pesquisa na internet, então também
// cobre pedidos que antes iam direto para a paga. O plano grátis do Google pode usar o conteúdo para treino:
// por isso fica fora das conversas com leads (GEMINI_GRATIS_FORA, padrão caroline,julio,luiz_felipe).
const geminiGratisFora = () => (process.env.GEMINI_GRATIS_FORA ?? 'caroline,julio,luiz_felipe').split(',').map(x => x.trim()).filter(Boolean);
const geminiGratis = { bloqueadoAte: 0 };
const hojeSP = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

// Transcrição de áudio no próprio servidor (Whisper local, pm2 "transcritor", só em 127.0.0.1), sem custo.
// TRANSCRITOR_URL=desligado volta ao caminho antigo (IA paga). TRANSCRICAO_RESERVA=paga deixa a
// IA paga cobrir quando o transcritor local falhar; sem ela, a falha aparece e nada é cobrado (29/10/2026).
const urlTranscritor = () => (process.env.TRANSCRITOR_URL || 'http://127.0.0.1:8766').trim();
const transcritorLocalLigado = () => urlTranscritor() !== 'desligado';

async function transcreverLocal(mime: string, base64: string, timeoutMs: number, agente: string): Promise<string> {
  let erroRede = '';
  const res = await fetch(`${urlTranscritor()}/transcrever`, {
    method: 'POST', headers: { 'Content-Type': mime }, body: Buffer.from(base64, 'base64'), signal: AbortSignal.timeout(timeoutMs),
  }).catch(e => { erroRede = (e as Error)?.message || ''; return null; });
  const erro = !res ? `O transcritor local não respondeu${erroRede ? ` (${erroRede})` : ''}.` : !res.ok ? `Transcritor local indisponível (HTTP ${res.status}).` : undefined;
  registrarChamadaIa(agente, 'whisper', { ok: !erro, erro });
  if (erro || !res) throw new Error(erro);
  registrarUsoIa('whisper');
  const texto = String(((await res.json()) as any)?.texto || '').trim();
  if (!texto) throw new Error('A transcrição veio vazia.');
  return texto;
}

async function chaveSoGemini(prisma: PrismaClient): Promise<string | null> {
  const r = await prisma.configuracaoIntegracao.findUnique({ where: { chave: CHAVE_GEMINI } }).catch(() => null);
  return (r?.valor || process.env.GEMINI_API_KEY || '').trim() || null;
}

/** Existe alguma IA configurada (ChatGPT, Grok, Groq ou Gemini)? */
export async function chaveGemini(prisma: PrismaClient): Promise<string | null> {
  return chaveOpenAI() || chaveXai() || chaveGroq() || (await chaveSoGemini(prisma));
}

/** Uma tentativa no Groq grátis. Devolve o texto, ou null quando não vale tentar ou ele não deu conta. */
// `escolhido` = modelo escolhido em Configurações › Modelos de IA (vale mesmo com GROQ_FORA).
async function tentarGroq(prisma: PrismaClient, p: { sistema: string; texto: string; json?: boolean; temperatura?: number; agente: string; modelo?: string; escolhido?: boolean }): Promise<string | null> {
  if (!chaveGroq() || (!p.escolhido && groqFora().some(a => p.agente === a || p.agente === `conversa-${a}`))) return null;
  if (semaforoIa.bloqueado('groq')) return null;
  const cota = await carregarCotaGroq(prisma);
  if (!cabeNoGroq(cota, p.sistema + p.texto, { maxEntrada: GROQ_MAX_ENTRADA })) { registrarReservaGroq(p.agente); return null; }
  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chaveGroq()}` },
      body: jsonParaIa({
        model: p.modelo || MODELO_GROQ,
        messages: [{ role: 'system', content: p.sistema }, { role: 'user', content: p.json ? `${p.texto}\n\nResponda em JSON.` : p.texto }],
        temperature: p.temperatura ?? 0.3,
        reasoning_effort: process.env.GROQ_RACIOCINIO || 'low',
        ...(p.json ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: AbortSignal.timeout(60_000),
    });
    atualizarCotaGroq(lerCotaGroq(cota, res.headers, res.status));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data: any = await res.json();
    const texto = String(data?.choices?.[0]?.message?.content || '').trim();
    if (!texto) throw new Error('resposta vazia');
    const t = tokensDaResposta(data);
    registrarUsoIa('groq');
    registrarChamadaIa(p.agente, 'groq', { ok: true, tokensEntrada: t.entrada, tokensSaida: t.saida });
    semaforoIa.sucesso('groq');
    return texto;
  } catch (e) {
    registrarFalhaProvedor('groq', (e as Error)?.message || '');
    registrarErroIa(p.agente, 'groq', (e as Error)?.message || '', p.modelo || MODELO_GROQ);
    console.warn('[GROQ] não respondeu, usando a IA paga:', (e as Error)?.message);
    registrarReservaGroq(p.agente);
    return null;
  }
}

/** Uma tentativa na OpenRouter grátis. Devolve o texto, ou null quando não vale tentar ou ela não deu conta. */
async function tentarOpenRouter(p: { sistema: string; texto: string; json?: boolean; temperatura?: number; agente: string; modelo?: string }): Promise<string | null> {
  if (!chaveOpenRouter()) return null;
  if (openRouter.dia !== hojeSP()) Object.assign(openRouter, { dia: hojeSP(), usados: 0 });
  if (openRouter.usados >= OPENROUTER_LIMITE_DIA || openRouter.bloqueadoAte > Date.now() || semaforoIa.bloqueado('openrouter')) return null;
  if (Math.ceil((p.sistema + p.texto).length / 3) > GROQ_MAX_ENTRADA * 4) return null;
  openRouter.usados++;
  try {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chaveOpenRouter()}`, 'X-Title': 'CRM Comercial Prosystem' },
      body: jsonParaIa({
        ...(p.modelo ? { model: p.modelo } : { models: MODELOS_OPENROUTER() }),
        messages: [{ role: 'system', content: p.sistema }, { role: 'user', content: p.json ? `${p.texto}\n\nResponda em JSON.` : p.texto }],
        temperature: p.temperatura ?? 0.3,
        provider: { data_collection: 'deny' },
        ...(p.json ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) {
      // Limite do dia da conta: para até amanhã; congestionamento do modelo: 5 minutos.
      if (res.status === 429) {
        const corpo = await res.text().catch(() => '');
        if (/free-models-per-day|daily/i.test(corpo)) openRouter.usados = OPENROUTER_LIMITE_DIA;
        else openRouter.bloqueadoAte = Date.now() + 5 * 60_000;
      }
      throw new Error(`HTTP ${res.status}`);
    }
    const data: any = await res.json();
    const texto = String(data?.choices?.[0]?.message?.content || '').trim();
    if (!texto) throw new Error('resposta vazia');
    const t = tokensDaResposta(data);
    registrarUsoIa('openrouter');
    registrarChamadaIa(p.agente, 'openrouter', { ok: true, tokensEntrada: t.entrada, tokensSaida: t.saida });
    semaforoIa.sucesso('openrouter');
    return texto;
  } catch (e) {
    registrarFalhaProvedor('openrouter', (e as Error)?.message || '');
    console.warn('[OPENROUTER] não respondeu:', (e as Error)?.message);
    registrarChamadaIa(p.agente, 'openrouter', { ok: false, erro: (e as Error)?.message || '', modelo: p.modelo });
    return null;
  }
}

/** Uma tentativa no Gemini grátis (ordem automática). Devolve o resultado, ou null quando não vale tentar ou ele não deu conta. */
async function tentarGeminiGratis(prisma: PrismaClient, p: { sistema: string; partes: Parte[]; json?: boolean; busca?: boolean; temperatura?: number; timeoutMs?: number; agente: string }): Promise<Resultado | null> {
  if (geminiGratis.bloqueadoAte > Date.now() || geminiGratisFora().some(a => p.agente === a || p.agente === `conversa-${a}`)) return null;
  const chave = await chaveSoGemini(prisma);
  if (!chave) return null;
  try {
    const r = await chamarApiGemini(chave, { modelo: MODELO, sistema: p.sistema, partes: p.partes, json: p.json, busca: p.busca, temperatura: p.temperatura, timeoutMs: p.timeoutMs ?? 90_000, agente: p.agente });
    return r.texto ? r : null;
  } catch (e) {
    // Limite do plano grátis: pausa 10 minutos; chave sem crédito, inválida ou modelo fora do ar: 1 hora.
    const msg = (e as Error)?.message || '';
    if (/Limite de uso/.test(msg)) geminiGratis.bloqueadoAte = Date.now() + 10 * 60_000;
    // Sem crédito (HTTP 402) não se resolve sozinho: 12 h (auditoria 22/12/2026: 85 tentativas inúteis em dezembro).
    else if (/402|sem crédito/i.test(msg)) geminiGratis.bloqueadoAte = Date.now() + 12 * 60 * 60_000;
    else if (/inválida|HTTP 40[34]/.test(msg)) geminiGratis.bloqueadoAte = Date.now() + 60 * 60_000;
    console.warn('[GEMINI] não respondeu, usando a IA paga:', (e as Error)?.message);
    return null;
  }
}

async function chamarOpenAI(p: { sistema: string; conteudo: any[]; json?: boolean; busca?: boolean; timeoutMs: number; grok?: boolean; agente: string; modelo?: string }): Promise<any> {
  const fonte = p.grok ? 'grok' : 'openai';
  const modelo = p.modelo || (p.grok ? MODELO_XAI : MODELO_OPENAI);
  if (semaforoIa.bloqueado(fonte)) throw pausaDe(fonte);
  if (!p.grok) { const b = await bloqueioOpenAi(prismaAviso); if (b) throw new Error(b); }
  registrarUsoIa(fonte);
  const res = await fetch(p.grok ? 'https://api.x.ai/v1/responses' : 'https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.grok ? chaveXai() : chaveOpenAI()}` },
    body: jsonParaIa({
      model: modelo,
      instructions: p.sistema,
      // No modo JSON a OpenAI exige a palavra "json" na mensagem (não basta nas instruções).
      input: [{ role: 'user', content: p.json ? [...p.conteudo, { type: 'input_text', text: 'Responda em JSON.' }] : p.conteudo }],
      ...(p.busca ? { tools: [{ type: 'web_search' }] } : {}),
      ...(p.json ? { text: { format: { type: 'json_object' } } } : {}),
    }),
    signal: AbortSignal.timeout(p.timeoutMs),
  }).catch(e => { registrarChamadaIa(p.agente, fonte, { ok: false, erro: e?.message || 'sem resposta', modelo }); registrarFalhaProvedor(fonte, e?.message || 'sem resposta'); throw e; });
  if (!res.ok) {
    const falha = (msg: string) => { registrarChamadaIa(p.agente, fonte, { ok: false, erro: msg, modelo }); registrarFalhaProvedor(fonte, msg); return new Error(msg); };
    // O motivo que a IA devolveu vai junto: "indisponível" sozinho escondia o pedido recusado (14/10/2026).
    const motivo = String(await res.json().then((j: any) => j?.error?.code || j?.error?.type || j?.error?.message || '').catch(() => ''));
    if (res.status === 401) throw falha(`A chave da IA é inválida. Confira no servidor.${motivo ? ` (${motivo.slice(0, 80)})` : ''}`);
    // 429 com insufficient_quota é falta de crédito, não limite por minuto (separados em 12/11/2026).
    if (res.status === 429 && /insufficient_quota/.test(motivo)) throw falha(`Sem crédito na ${fonte === 'grok' ? 'xAI' : 'OpenAI'} (insufficient_quota, HTTP 429).`);
    if (res.status === 429) throw falha(`Limite de uso da IA atingido. Tente de novo em alguns minutos.${motivo ? ` (${motivo.slice(0, 80)})` : ''}`);
    throw falha(`IA indisponível (HTTP ${res.status}${motivo ? `: ${motivo.slice(0, 120)}` : ''}).`);
  }
  const data = await res.json();
  const t = tokensDaResposta(data);
  registrarChamadaIa(p.agente, fonte, { ok: true, tokensEntrada: t.entrada, tokensSaida: t.saida, modelo });
  semaforoIa.sucesso(fonte);
  return data;
}

async function transcreverOpenAI(mime: string, base64: string, timeoutMs: number, agente: string): Promise<string> {
  const bloqueio = await bloqueioOpenAi(prismaAviso);
  if (bloqueio) throw new Error(bloqueio);
  registrarUsoIa('openai');
  const ext = extensaoAudio(mime);
  const form = new FormData();
  form.append('file', new Blob([Buffer.from(base64, 'base64')], { type: mime }), `audio.${ext}`);
  const modelo = process.env.OPENAI_TRANSCRIBE_MODEL || 'gpt-4o-transcribe';
  form.append('model', modelo);
  form.append('language', 'pt');
  const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST', headers: { Authorization: `Bearer ${chaveOpenAI()}` }, body: form, signal: AbortSignal.timeout(timeoutMs),
  }).catch(e => { registrarChamadaIa(agente, 'openai', { ok: false, erro: e?.message || 'sem resposta', modelo }); throw e; });
  if (!res.ok) {
    const msg = res.status === 429 ? 'Limite de uso da IA atingido. Tente de novo em alguns minutos.' : res.status === 401 ? 'A chave da IA é inválida. Confira no servidor.' : `Transcrição indisponível (HTTP ${res.status}).`;
    registrarChamadaIa(agente, 'openai', { ok: false, erro: msg, modelo });
    throw new Error(msg);
  }
  const data: any = await res.json();
  const t = tokensDaResposta(data);
  registrarChamadaIa(agente, 'openai', { ok: true, tokensEntrada: t.entrada, tokensSaida: t.saida, modelo });
  const texto = String(data?.text || '').trim();
  if (!texto) throw new Error('A transcrição veio vazia.');
  return texto;
}

function textoOpenAI(data: any): { texto: string; fontes: { titulo: string; url: string }[] } {
  const partes = ((data?.output || []) as any[]).filter(o => o.type === 'message').flatMap(o => o.content || []);
  const texto = partes.map((c: any) => c.text || '').join('').trim();
  const fontes = partes.flatMap((c: any) => c.annotations || []).filter((a: any) => a.url)
    .map((a: any) => ({ titulo: String(a.title || a.url), url: String(a.url) }));
  const unicas = fontes.filter((f, i) => fontes.findIndex(x => x.url === f.url) === i);
  return { texto, fontes: unicas };
}

type Parte = { text: string } | { inline_data: { mime_type: string; data: string } };
type Resultado = { texto: string; fontes: { titulo: string; url: string }[] };

/** Partes do pedido no formato da API Responses (OpenAI/Grok). Áudio vira um marcador: tem caminho próprio. */
function conteudoOpenAI(partes: Parte[]): any[] {
  return partes.map(x => {
    if ('text' in x) return { type: 'input_text', text: x.text };
    const { mime_type, data } = x.inline_data;
    if (mime_type.startsWith('image/')) return { type: 'input_image', image_url: `data:${mime_type};base64,${data}` };
    if (mime_type.startsWith('audio/')) return { type: 'audio', mime_type, data };
    return { type: 'input_file', filename: 'arquivo', file_data: `data:${mime_type};base64,${data}` };
  });
}

/** Uma chamada à API do Gemini (texto, imagem, PDF ou busca no Google). Conta no uso por assistente. */
async function chamarApiGemini(chave: string, p: { modelo: string; sistema: string; partes: Parte[]; json?: boolean; busca?: boolean; temperatura?: number; timeoutMs: number; agente: string }): Promise<Resultado> {
  if (semaforoIa.bloqueado('gemini')) throw pausaDe('gemini');
  try { const r = await chamarApiGeminiBruto(chave, p); semaforoIa.sucesso('gemini'); return r; }
  catch (e) { registrarFalhaProvedor('gemini', (e as Error)?.message || ''); throw e; }
}
async function chamarApiGeminiBruto(chave: string, p: { modelo: string; sistema: string; partes: Parte[]; json?: boolean; busca?: boolean; temperatura?: number; timeoutMs: number; agente: string }): Promise<Resultado> {
  registrarUsoIa('gemini');
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${p.modelo}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chave },
    body: jsonParaIa({
      systemInstruction: { parts: [{ text: p.sistema }] },
      contents: [{ role: 'user', parts: p.partes }],
      ...(p.busca ? { tools: [{ google_search: {} }] } : {}),
      generationConfig: { temperature: p.temperatura ?? 0.3, ...(p.json && !p.busca ? { responseMimeType: 'application/json' } : {}) },
    }),
    signal: AbortSignal.timeout(p.timeoutMs),
  }).catch(e => { registrarChamadaIa(p.agente, 'gemini', { ok: false, erro: e?.message || 'sem resposta', modelo: p.modelo }); throw e; });
  if (!res.ok) {
    const corpo = await res.text().catch(() => '');
    const falha = (msg: string) => { registrarChamadaIa(p.agente, 'gemini', { ok: false, erro: msg, modelo: p.modelo }); return new Error(msg); };
    if (res.status === 400 && /API key/i.test(corpo)) throw falha('A chave da IA é inválida. Confira em Configurações.');
    if (res.status === 429) throw falha('Limite de uso da IA atingido. Tente de novo em alguns minutos.');
    // 402 = projeto do Google com cobrança pré-paga e sem crédito (a cota grátis só vale em projeto sem cobrança).
    if (res.status === 402) throw falha('Gemini sem crédito: a chave é de um projeto com cobrança pré-paga (HTTP 402).');
    let motivo = '';
    try { const j = JSON.parse(corpo); motivo = String(j?.error?.status || j?.error?.message || ''); } catch { /* corpo sem JSON */ }
    throw falha(`IA indisponível (HTTP ${res.status}${motivo ? `: ${motivo.slice(0, 120)}` : ''}).`);
  }
  const data: any = await res.json();
  const cand = data?.candidates?.[0];
  const texto = (cand?.content?.parts || []).map((x: any) => x.text || '').join('').trim();
  const fontes = ((cand?.groundingMetadata?.groundingChunks || []) as any[])
    .map(c => ({ titulo: String(c?.web?.title || c?.web?.uri || ''), url: String(c?.web?.uri || '') }))
    .filter(f => f.url);
  const u = data?.usageMetadata || {};
  registrarChamadaIa(p.agente, 'gemini', { ok: true, tokensEntrada: Number(u.promptTokenCount) || 0, tokensSaida: Number(u.candidatesTokenCount) || 0 });
  return { texto, fontes };
}

// ── Modelo por função (Configurações › Modelos de IA, 29/10/2026) ──
export const CHAVE_ROTAS = 'ia.rotas';
let rotasCache: { em: number; rotas: Record<string, Rota> } | null = null;
/** Chamado ao salvar a tela, para a escolha valer na hora. */
export function esquecerRotasIa() { rotasCache = null; }
export async function rotasIa(prisma: PrismaClient): Promise<Record<string, Rota>> {
  if (rotasCache && Date.now() - rotasCache.em < 30_000) return rotasCache.rotas;
  const r = await prisma.configuracaoIntegracao.findUnique({ where: { chave: CHAVE_ROTAS } }).catch(() => null);
  let rotas: Record<string, Rota> = {};
  try { rotas = validarRotas(JSON.parse(r?.valor || '{}'), catalogo(process.env)); } catch { /* valor inválido: tudo automático */ }
  rotasCache = { em: Date.now(), rotas };
  return rotas;
}

/** Quais provedores têm chave agora (a tela mostra "sem chave" nos outros). */
export async function provedoresComChave(prisma: PrismaClient): Promise<Record<Provedor, boolean>> {
  return { groq: !!chaveGroq(), openrouter: !!chaveOpenRouter(), openai: !!chaveOpenAI(), grok: !!chaveXai(), gemini: !!(await chaveSoGemini(prisma)) };
}

type Pedido = { sistema: string; partes: Parte[]; json?: boolean; temperatura?: number; timeoutMs?: number; busca?: boolean };

async function executarModelo(prisma: PrismaClient, m: Modelo, q: Pedido, agente: string, chaveG: string | null): Promise<Resultado> {
  if (m.provedor === 'groq') {
    const texto = await tentarGroq(prisma, { sistema: q.sistema, texto: q.partes.map(x => ('text' in x ? x.text : '')).join('\n\n'), json: q.json, temperatura: q.temperatura, agente, modelo: m.modelo, escolhido: true });
    if (!texto) throw new Error('o Groq não deu conta (limite ou pedido grande demais)');
    return { texto, fontes: [] };
  }
  if (m.provedor === 'openrouter') {
    const texto = await tentarOpenRouter({ sistema: q.sistema, texto: q.partes.map(x => ('text' in x ? x.text : '')).join('\n\n'), json: q.json, temperatura: q.temperatura, agente, modelo: m.modelo });
    if (!texto) throw new Error('a OpenRouter não deu conta (limite do dia ou modelo ocupado)');
    return { texto, fontes: [] };
  }
  if (m.provedor === 'gemini') return chamarApiGemini(chaveG || '', { modelo: m.modelo, sistema: q.sistema, partes: q.partes, json: q.json, busca: q.busca, temperatura: q.temperatura, timeoutMs: q.timeoutMs ?? 90_000, agente });
  return textoOpenAI(await chamarOpenAI({ sistema: q.sistema, conteudo: conteudoOpenAI(q.partes), json: q.json, busca: q.busca, timeoutMs: q.timeoutMs ?? 90_000, grok: m.provedor === 'grok', modelo: m.modelo, agente }));
}

/**
 * Segue o principal e a reserva escolhidos para o assistente. `auto` = se nada respondeu, seguir a ordem
 * automática; sem ele (reserva "Nenhuma"), o pedido para com o erro do último modelo.
 */
async function seguirRota(prisma: PrismaClient, agente: string, q: Pedido): Promise<{ resultado: Resultado | null; auto: boolean; erro?: Error }> {
  const rota = (await rotasIa(prisma))[funcaoDoAgente(agente)];
  if (!rota) return { resultado: null, auto: true };
  const chaveG = await chaveSoGemini(prisma);
  // OpenAI no limite do dia conta como "sem chave": a rota pula para a reserva sem registrar falha.
  const chaves: Record<Provedor, boolean> = { groq: !!chaveGroq(), openrouter: !!chaveOpenRouter(), openai: !!chaveOpenAI() && !(await bloqueioOpenAi(prisma)), grok: !!chaveXai(), gemini: !!chaveG };
  const plano = planoDaRota(rota, catalogo(process.env), { imagem: !q.partes.every(x => 'text' in x), busca: q.busca, temChave: pv => chaves[pv] });
  let erro: Error | undefined;
  for (const m of plano.tentar) {
    try {
      const r = await executarModelo(prisma, m, q, agente, chaveG);
      if (r.texto) return { resultado: r, auto: plano.auto };
      erro = new Error(`${m.nome} não devolveu resposta.`);
    } catch (e) {
      erro = e as Error;
      console.warn(`[IA] ${m.nome} não respondeu para ${agente}:`, erro?.message);
    }
  }
  return { resultado: null, auto: plano.auto, erro };
}

/** Chamada com busca na internet: devolve o texto e as fontes consultadas. */
// `agente` = quem pediu (conta no uso por assistente); sem ele, vale o arquivo que chamou.
export async function pesquisarComGemini(prisma: PrismaClient, p: { sistema: string; pergunta: string; timeoutMs?: number; agente?: string }): Promise<Resultado> {
  prismaAviso = prisma;
  const agente = p.agente || agenteDaPilha(new Error().stack);
  const rota = await seguirRota(prisma, agente, { sistema: p.sistema, partes: [{ text: p.pergunta }], busca: true, temperatura: 0.3, timeoutMs: p.timeoutMs ?? 180_000 });
  if (rota.resultado) return { texto: rota.resultado.texto, fontes: rota.resultado.fontes.slice(0, 15) };
  if (!rota.auto) throw rota.erro || new Error('O modelo escolhido para esta função não respondeu (Configurações › Modelos de IA).');
  // Automático: Gemini grátis (com busca no Google) antes da OpenAI paga.
  const gratis = await tentarGeminiGratis(prisma, { sistema: p.sistema, partes: [{ text: p.pergunta }], busca: true, temperatura: 0.3, timeoutMs: p.timeoutMs ?? 180_000, agente });
  if (gratis) return { texto: gratis.texto, fontes: gratis.fontes.slice(0, 15) };
  const bloqueio = chaveOpenAI() ? await bloqueioOpenAi(prisma) : null;
  if (chaveOpenAI() && !bloqueio) {
    const r = textoOpenAI(await chamarOpenAI({ sistema: p.sistema, conteudo: [{ type: 'input_text', text: p.pergunta }], busca: true, timeoutMs: p.timeoutMs ?? 180_000, agente }));
    if (!r.texto) throw new Error('A pesquisa não devolveu resultado.');
    return { texto: r.texto, fontes: r.fontes.slice(0, 15) };
  }
  const chave = await chaveSoGemini(prisma);
  if (!chave) throw new Error(bloqueio || 'A chave da IA ainda não foi configurada (Configurações → Assistente no WhatsApp).');
  const r = await chamarApiGemini(chave, { modelo: MODELO, sistema: p.sistema, partes: [{ text: p.pergunta }], busca: true, temperatura: 0.3, timeoutMs: p.timeoutMs ?? 120_000, agente });
  if (!r.texto) throw new Error('A pesquisa não devolveu resultado.');
  return { texto: r.texto, fontes: r.fontes.slice(0, 15) };
}

export async function chamarGemini(prisma: PrismaClient, p: { sistema: string; partes: Parte[]; json?: boolean; temperatura?: number; timeoutMs?: number; simples?: boolean; agente?: string }): Promise<string> {
  prismaAviso = prisma;
  const soTexto = p.partes.every(x => 'text' in x);
  // Lido antes de qualquer await: depois dele a pilha perde quem chamou. Áudio conta como transcrição.
  const agente = p.agente || (p.partes.some(x => 'inline_data' in x && x.inline_data.mime_type.startsWith('audio/')) ? 'transcricao' : agenteDaPilha(new Error().stack));
  const parteAudio = p.partes.find(x => 'inline_data' in x && x.inline_data.mime_type.startsWith('audio/')) as Extract<Parte, { inline_data: unknown }> | undefined;
  const temAudio = !!parteAudio;
  // Primeiro o modelo escolhido para a função (se houver); áudio segue sempre o caminho da transcrição.
  if (!temAudio) {
    const rota = await seguirRota(prisma, agente, p);
    if (rota.resultado) return rota.resultado.texto;
    if (!rota.auto) throw rota.erro || new Error('O modelo escolhido para esta função não respondeu (Configurações › Modelos de IA).');
  }
  // Automático: primeiro o Groq grátis, depois a OpenRouter grátis; a IA paga só entra se nenhum der conta.
  if (soTexto) {
    const pedido = { sistema: p.sistema, texto: p.partes.map(x => (x as { text: string }).text).join('\n\n'), json: p.json, temperatura: p.temperatura, agente };
    const texto = (await tentarGroq(prisma, pedido)) || (await tentarOpenRouter(pedido));
    if (texto) return texto;
  }
  // Depois, o Gemini grátis (também para imagem e PDF); fora das conversas com leads.
  if (!temAudio) {
    const r = await tentarGeminiGratis(prisma, { sistema: p.sistema, partes: p.partes, json: p.json, temperatura: p.temperatura, timeoutMs: p.timeoutMs, agente });
    if (r) return r.texto;
  }
  // OpenAI no limite do dia: tratada como sem chave daqui para baixo (segue Grok/Gemini, se houver).
  const bloqueio = chaveOpenAI() ? await bloqueioOpenAi(prisma) : null;
  const openAiLivre = !!chaveOpenAI() && !bloqueio;
  if (p.simples && soTexto && chaveXai()) {
    try {
      const conteudo = p.partes.map(x => ({ type: 'input_text', text: (x as { text: string }).text }));
      const { texto } = textoOpenAI(await chamarOpenAI({ sistema: p.sistema, conteudo, json: p.json, timeoutMs: p.timeoutMs ?? 60_000, grok: true, agente }));
      if (texto) return texto;
    } catch (e) {
      if (!openAiLivre && !(await chaveSoGemini(prisma))) throw e;
    }
  }
  // Áudio (o único uso é transcrever): primeiro o Whisper local, sem custo.
  if (parteAudio && transcritorLocalLigado()) {
    try {
      return await transcreverLocal(parteAudio.inline_data.mime_type, parteAudio.inline_data.data, p.timeoutMs ?? 90_000, agente);
    } catch (e) {
      if (process.env.TRANSCRICAO_RESERVA !== 'paga') throw e;
      console.warn('[TRANSCRICAO] local falhou, usando a IA paga:', (e as Error)?.message);
    }
  }
  const chaveG = await chaveSoGemini(prisma);
  if (openAiLivre && !(temAudio && chaveG)) {
    const conteudo = conteudoOpenAI(p.partes);
    // Áudio: transcrição da OpenAI (o único uso de áudio é transcrever).
    const audio = conteudo.find((c: any) => c.type === 'audio') as any;
    if (audio) return transcreverOpenAI(audio.mime_type, audio.data, p.timeoutMs ?? 90_000, agente);
    const { texto } = textoOpenAI(await chamarOpenAI({ sistema: p.sistema, conteudo, json: p.json, timeoutMs: p.timeoutMs ?? 90_000, agente }));
    if (!texto) throw new Error('A IA não devolveu resposta.');
    return texto;
  }
  if (!chaveG) throw new Error(bloqueio || 'A chave da IA ainda não foi configurada (Configurações → Assistente no WhatsApp).');
  const { texto } = await chamarApiGemini(chaveG, { modelo: MODELO, sistema: p.sistema, partes: p.partes, json: p.json, temperatura: p.temperatura, timeoutMs: p.timeoutMs ?? 45_000, agente });
  if (!texto) throw new Error('A IA não devolveu resposta.');
  return texto;
}
