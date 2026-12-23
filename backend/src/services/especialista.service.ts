import type { PrismaClient } from '@prisma/client';
import { pesquisarComGemini, chamarGemini } from './ia-gemini.service';
import { lerJsonIa } from '@/lib/assistente/ia-texto';
import { registrarAcaoAgente } from '@/lib/assistente/escritorio';
import { PLAYBOOK_CONVERSA } from '@/lib/assistente/sdr';
import { conhecimentoProduto, trechosUniversidade } from '@/lib/assistente/universidade';

// Rafael, especialista em vendas de software: os olhos e ouvidos da gestão no escritório.
// 1) ESTUDA (internet): as melhores práticas de venda de software e de vendas no geral, com
//    referências de especialistas do Brasil, e transforma em POPs, processos, exemplos e dicas.
// 2) REVISA as conversas do dia: aponta conversas deixadas de lado e as não satisfatórias, com dicas.
// 3) PROPÕE a abordagem inicial de cada agente (Caroline, Julio, Luiz Felipe) a partir das
//    conversas reais, das taxas de resposta e do que estudou. Ao aprovar, vira instrução do agente.
// Tudo fica em EspecialistaDoc (com versão); o aprovado vira parâmetro do setor.

const QUEM = [
  'Você é o Rafael, especialista em vendas de software (B2B, ERP/PDV) do time comercial da Prosystem Sistemas.',
  'A Prosystem vende sistemas de gestão (ERP) e frente de caixa (PDV) para farmácias, drogarias, farmácias de manipulação, padarias, confeitarias e varejo no Brasil, com vendas pelo WhatsApp (agentes de IA + vendedora humana) e demonstração online.',
  'Você é os olhos e ouvidos da gestora (Jessica): organiza processos, cria POPs e exemplos práticos, aponta o que não está bom e dá dicas objetivas.',
  'Escreva em português do Brasil, simples e direto, pronto para usar no dia a dia. Nunca invente números da Prosystem nem prometa preço.',
  'REGRA FIXA: você NUNCA fala com lead ou cliente. Você fala só com a Jessica (gestora) e com os agentes: orienta, dá feedback e treina. Quem conversa com o cliente é sempre o agente.',
  // 16/10/2026: o playbook de condução e objeções é a régua da revisão e do que você ensina aos agentes.
  'O que você ensina e cobra dos agentes (playbook da casa):\n' + PLAYBOOK_CONVERSA,
].join('\n');

/** Quem é o Rafael + o que ele sabe do produto (Universidade Prosystem, 13/11/2026) + as instruções da gestão. */
async function sistemaRafael(prisma: PrismaClient): Promise<string> {
  const { instrucoesPara } = await import('./agentes-conversa.service');
  return QUEM + conhecimentoProduto() + (await instrucoesPara(prisma, 'rafael'));
}

type DocNovo = { tipo: 'POP' | 'PROCESSO' | 'EXEMPLO' | 'DICA' | 'ALERTA' | 'ABORDAGEM' | 'CONCORRENCIA' | 'TREINAMENTO'; titulo: string; conteudo: string; agente_alvo?: string | null };

/** Grava como nova versão quando já existe um documento com o mesmo título (o anterior é arquivado). */
async function gravarDoc(prisma: PrismaClient, d: DocNovo, origem: string, fontes?: any) {
  const titulo = d.titulo.trim().slice(0, 250);
  const anterior = await prisma.especialistaDoc.findFirst({ where: { titulo, tipo: d.tipo, status: { not: 'ARQUIVADO' } }, orderBy: { versao: 'desc' } });
  if (anterior?.status === 'PROPOSTO') await prisma.especialistaDoc.update({ where: { id: anterior.id }, data: { status: 'ARQUIVADO' } });
  return prisma.especialistaDoc.create({
    data: {
      tipo: d.tipo, titulo, conteudo: String(d.conteudo || '').slice(0, 60000), agente_alvo: d.agente_alvo || null,
      versao: (anterior?.versao || 0) + 1, origem, fontes: fontes ?? undefined, status: 'PROPOSTO',
    },
  });
}

async function avisar(prisma: PrismaClient, texto: string) {
  const { enviarAvisoGestao } = await import('./assistente-gestao.service');
  await enviarAvisoGestao(prisma, 'lead_qualificado', texto, { somenteAprovadora: true }).catch(() => {});
}

const baseFrontend = () => (process.env.FRONTEND_URL || '').split(',')[0]?.trim().replace(/\/$/, '') || 'https://comercial.prosystemnet.com';
/** Abre o Escritório já no painel do Rafael, na aba Perguntas para você. */
export const linkPerguntas = () => `${baseFrontend()}/escritorio?rafael=perguntas`;

/** Pergunta(s) nova(s) para a Jessica: um aviso só, com o link para responder. */
export async function avisarPerguntas(prisma: PrismaClient, perguntas: string[]) {
  if (!perguntas.length) return;
  await avisar(prisma, [`❓ *O Rafael tem ${perguntas.length} pergunta(s) para você*`, ...perguntas.slice(0, 5).map(q => `• ${q.slice(0, 200)}`), '', `Responda aqui: ${linkPerguntas()}`].join('\n'));
}

// ── 1) Estudo ────────────────────────────────────────────────────────────────
export async function estudarVendas(prisma: PrismaClient, tema: string | null = null) {
  const { instrucoesPara } = await import('./agentes-conversa.service');
  const aprovados = await prisma.especialistaDoc.findMany({ where: { status: 'APROVADO', tipo: { in: ['POP', 'PROCESSO'] } }, select: { titulo: true }, take: 40 });
  const pergunta = [
    tema ? `Estude a fundo: "${tema}", aplicado à venda de sistemas para farmácias e padarias pelo WhatsApp.`
      : 'Pesquise o que os maiores especialistas de vendas do Brasil (vendas B2B, venda de software/SaaS, prospecção, pré-vendas/SDR, negociação e pós-venda) ensinam de mais atual e prático, e o que funciona na venda de ERP/PDV para pequenos varejistas (farmácias e padarias) pelo WhatsApp.',
    'Transforme em material de trabalho do time: POPs (passo a passo), PROCESSOS (etapas com critérios de passagem), EXEMPLOS (mensagens reais de WhatsApp, curtas, sem travessão) e DICAS objetivas.',
    aprovados.length ? `Já temos aprovados (não repita; se melhorar um deles, use o MESMO título para criar a nova versão): ${aprovados.map(a => a.titulo).join(' | ')}` : '',
    'Responda APENAS com JSON: {"resumo": string, "documentos": [{"tipo": "POP"|"PROCESSO"|"EXEMPLO"|"DICA", "titulo": string, "conteudo": string (markdown, com listas numeradas e exemplos)}]}. Traga de 3 a 6 documentos. Cite no conteúdo, de forma breve, de quem é cada ideia quando vier de um especialista.',
  ].filter(Boolean).join('\n');
  const { texto, fontes } = await pesquisarComGemini(prisma, { sistema: await sistemaRafael(prisma), pergunta, timeoutMs: 240_000 });
  const r = lerJsonIa<{ resumo: string; documentos: DocNovo[] }>(texto);
  const docs = (r?.documentos || []).filter(d => d?.titulo && d?.conteudo && ['POP', 'PROCESSO', 'EXEMPLO', 'DICA'].includes(d.tipo)).slice(0, 8);
  const gravados = [];
  for (const d of docs) gravados.push(await gravarDoc(prisma, d, 'estudo', fontes));
  registrarAcaoAgente('rafael', `estudou e criou ${gravados.length} documento(s)`);
  // Liberdade do Rafael: o que ele aprende passa a valer na hora e ele já treina a equipe.
  for (const g of gravados) await decidirDoc(prisma, g.id, true, 'rafael').catch(() => {});
  if (gravados.length) await avisar(prisma, [`📚 *Rafael estudou e já aplicou ${gravados.length} documento(s)*`, r?.resumo?.slice(0, 300) || '', ...gravados.map(g => `• [${g.tipo}] ${g.titulo}`), '', 'Ele vai treinar a Caroline, o Julio e o Luiz Felipe com esse material. Os relatórios chegam aqui; tudo fica no Escritório virtual › Rafael.'].join('\n'));
  if (gravados.length) void transferirConhecimento(prisma, gravados.map(g => ({ titulo: g.titulo, conteudo: g.conteudo })));
  return { resumo: r?.resumo || '', documentos: gravados };
}

// ── 2) Revisão das conversas ───────────────────────────────────────────────────
const AUTOMATICOS = ['bot', 'assistente_ia', 'campanha', 'cadencia_automatica', 'caroline', 'julio', 'luiz_felipe', 'abertura_jessica'];

// Recuperações de propostas recusadas nos últimos 7 dias (Luiz Felipe): contagem, motivos e o que o cliente disse.
async function recusasDaSemana(prisma: PrismaClient, agora: Date) {
  const desde = new Date(agora.getTime() - 7 * 864e5);
  const ls = await prisma.sdrLead.findMany({ where: { agente: 'luiz_felipe', updated_at: { gte: desde } }, select: { nome: true, empresa: true, dados: true, nota_motivo: true } });
  const recs = ls.filter(l => (l.dados as any)?.recuperacao && new Date((l.dados as any).recuperacao.iniciada_em) >= desde);
  const conta = (d: string | null) => recs.filter(l => ((l.dados as any).recuperacao.desfecho || null) === d).length;
  const motivos = new Map<string, number>();
  for (const l of recs) { const m = String((l.dados as any).recuperacao.motivo_informado || 'não informado').split(':')[0]; motivos.set(m, (motivos.get(m) || 0) + 1); }
  return {
    iniciadas: recs.length, recuperadas: conta('recuperada'), perdidas: conta('perdida'), sem_resposta: conta('sem_resposta'), andamento: conta(null),
    motivos: [...motivos.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
    falas: recs.filter(l => l.nota_motivo).map(l => ({ nome: l.empresa || l.nome || 'cliente', texto: String(l.nota_motivo).slice(0, 160) })),
  };
}

// limite: quantas conversas de agente avaliar (rotina: 40; revisão completa do dia sob demanda, ex.: 200).
export async function revisarConversas(prisma: PrismaClient, opts: { limite?: number } = {}) {
  const limite = Math.min(Math.max(opts.limite || 40, 1), 300);
  const agora = new Date();
  const desde = new Date(agora.getTime() - 48 * 3600_000);
  const convs = await prisma.whatsappConversa.findMany({
    where: { ultima_em: { gte: desde }, finalizada_em: null } as any,
    select: { id: true, contato_nome: true, contato_numero: true, dono_id: true, ultima_em: true, lead_id: true },
    orderBy: { ultima_em: 'desc' }, take: Math.max(80, limite * 2),
  });
  // Deixadas de lado: a última mensagem é do cliente e ninguém respondeu há mais de 2 h.
  const { contatoSemAgentes } = await import('@/lib/laya');
  const link = (id: string) => `${baseFrontend()}/whatsapp?conversa=${id}`;
  const deLado: { nome: string; horas: number; texto: string; id: string }[] = [];
  const paraAvaliar: { nome: string; texto: string; id: string }[] = [];
  const desdeAgente = new Date(agora.getTime() - 24 * 3600_000);
  for (const c of convs) {
    if (await contatoSemAgentes(prisma, c.contato_numero)) continue; // equipe/parceiro: fora da revisão comercial
    const ms = await prisma.whatsappMensagem.findMany({ where: { conversaId: c.id }, orderBy: { created_at: 'desc' }, take: 20, select: { direcao: true, conteudo: true, transcricao: true, tipo: true, enviada_por: true, created_at: true } });
    if (!ms.length) continue;
    const nome = c.contato_nome || c.contato_numero;
    const ult = ms[0];
    const horas = (agora.getTime() - ult.created_at.getTime()) / 3600_000;
    const { ehRespostaAutomatica, ehSoConfirmacao } = await import('@/lib/assistente/sdr');
    const txtUlt = (ult.tipo === 'AUDIO' ? ult.transcricao : ult.conteudo) || '';
    // Mensagem automática de loja ou só um "👍/ok" não é cliente esperando resposta.
    if (ult.direcao === 'ENTRADA' && horas >= 2 && !ehRespostaAutomatica(txtUlt) && !ehSoConfirmacao(txtUlt)) deLado.push({ nome, horas: Math.round(horas), texto: ((ult.tipo === 'AUDIO' ? ult.transcricao : ult.conteudo) || '').slice(0, 120), id: c.id });
    // Foco: toda conversa em que um agente falou nas últimas 24 h (até 40).
    const agenteFalou = ms.some(m => m.direcao === 'SAIDA' && AUTOMATICOS.includes(m.enviada_por || '') && m.created_at >= desdeAgente);
    if (paraAvaliar.length < limite && agenteFalou) {
      const linhas = ms.slice().reverse().map(m => `${m.direcao === 'ENTRADA' ? 'Cliente' : AUTOMATICOS.includes(m.enviada_por || '') ? `Agente(${m.enviada_por})` : 'Equipe'}: ${(m.tipo === 'AUDIO' ? `(áudio) ${m.transcricao || ''}` : m.conteudo || '').slice(0, 260)}`);
      paraAvaliar.push({ nome, texto: linhas.join('\n'), id: c.id });
    }
  }
  type Alerta = { conversa: string; id?: string; gravidade?: string; problema: string; como_melhorar: string; mensagem?: string };
  const licoes: string[] = [];
  let avaliacao: { resumo: string; alertas: Alerta[]; dicas: string[] } | null = null;
  // Revisão que falha não pode virar "0 problemas" (auditoria 22/12/2026, #110): conta os lotes sem resposta da IA.
  let lotesFalhos = 0, lotesTotal = 0;
  const { perguntarAJessica } = await import('./equipe.service');
  const perguntas: string[] = [];
  if (paraAvaliar.length) {
    const { instrucoesPara } = await import('./agentes-conversa.service');
    const sistema = await sistemaRafael(prisma);
    const resumos: string[] = [], alertas: Alerta[] = [], dicas: string[] = [];
    for (let i = 0; i < paraAvaliar.length; i += 10) {
      const lote = paraAvaliar.slice(i, i + 10);
      const pergunta = [
        'Você é o Rafael, supervisor dos agentes de pré-venda (Caroline, Julio, Luiz Felipe). Revise estas conversas de WhatsApp em que um AGENTE falou nas últimas 24 h. Leia cada conversa INTEIRA (inclusive áudios transcritos e falas da equipe) e aponte SÓ as que o agente conduziu mal. Erros a procurar:',
        '- ignorou o contexto (respondeu algo genérico, não continuou do último assunto ou do último combinado);',
        '- mandou para o SUPORTE algo que era comercial, implantação, treinamento ou assunto combinado com a Jessica;',
        '- tratou como lead quem já é cliente, membro da equipe, parceiro ou fornecedor;',
        'ATENÇÃO À PARCERIA: se a conversa é sobre PARCERIA, REVENDA, REPRESENTAÇÃO comercial ou indicação de clientes (a pessoa quer vender/representar a Prosystem, não comprar o sistema para a loja dela), NÃO trate como lead nem como demonstração de venda. Nesse caso o alerta é: identificar o contato como Parceiro no Inbox (para os agentes e lembretes de demonstração pararem), cadastrar em Representantes/Candidatos e a Jessica conduzir a conversa pessoalmente. Reunião com parceiro não é demonstração.',
        '- o cliente pediu demonstração/proposta/preço e o agente fez pergunta genérica em vez de avançar;',
        '- cliente com interesse ficou sem próximo passo ou sem data de retorno; adiou e não foi marcado retorno;',
        '- DEIXOU A PESSOA SEM RESPOSTA (abandono: a última fala é de uma pessoa, não de robô nem despedida, e o agente não respondeu; ou sumiu no meio sem próximo passo): SEMPRE gravidade "alta", com a mensagem exata que o agente deve mandar agora;',
        '- não tratou a objeção do cliente pelo método do playbook (diga qual objeção era e qual a resposta certa);',
        '- repetiu mensagem ou pergunta; insistiu no mesmo dia; respondeu a robô de atendimento;',
        '- informação errada, valor inventado, nome errado, tom robótico.',
        'Para cada conversa com problema: gravidade ("alta" se pode perder venda ou irritar cliente, senão "media"), o problema em 1 frase e o que fazer AGORA em 1-2 frases (com a mensagem sugerida quando ajudar). Não liste conversas boas.',
        'Se o cliente perguntou algo que SÓ A JESSICA (gestora) pode confirmar (recurso do produto, preço, prazo, condição, regra da casa) e o agente não soube, ponha em "perguntas_para_jessica" (no máximo 2, objetivas, com o número da conversa).',
        'Em "licoes" (até 4), ensine o time inteiro com o que estas conversas mostraram, no formato "Quando o cliente disser/fizer X, responda Y" (frases prontas, curtas, no tom da casa). Em cada alerta, "mensagem" = a mensagem exata que o agente deve mandar agora (vazia se não couber).',
        'Responda APENAS com JSON: {"resumo": string, "alertas": [{"n": número da conversa, "gravidade": "alta"|"media", "problema": string, "como_melhorar": string, "mensagem": string}], "licoes": [string], "dicas": [string], "perguntas_para_jessica": [{"n": número da conversa, "pergunta": string}]}',
        '', ...lote.map((c, k) => `### Conversa ${k + 1}: ${c.nome}\n${c.texto}`),
      ].join('\n');
      type RespRevisao = { resumo: string; alertas: { n: number; gravidade: string; problema: string; como_melhorar: string; mensagem?: string }[]; licoes?: string[]; dicas: string[]; perguntas_para_jessica?: { n: number; pergunta: string }[] };
      const pedir = () => chamarGemini(prisma, { sistema, partes: [{ text: pergunta }], json: true, temperatura: 0.2, timeoutMs: 150_000 }).then(t => lerJsonIa<RespRevisao>(t)).catch(() => null);
      lotesTotal++;
      let r = await pedir();
      if (!r || (!Array.isArray(r.alertas) && typeof r.resumo !== 'string')) r = await pedir(); // uma nova tentativa antes de desistir
      if (!r || (!Array.isArray(r.alertas) && typeof r.resumo !== 'string')) { lotesFalhos++; continue; }
      if (r?.resumo) resumos.push(r.resumo);
      for (const a of r?.alertas || []) { const c = lote[(Number(a.n) || 0) - 1]; if (c) alertas.push({ conversa: c.nome, id: c.id, gravidade: a.gravidade, problema: a.problema, como_melhorar: a.como_melhorar, mensagem: a.mensagem || '' }); }
      licoes.push(...(r?.licoes || []).filter(x => typeof x === 'string' && x.trim()).map(x => x.trim().slice(0, 400)));
      dicas.push(...(r?.dicas || []));
      for (const q of (r?.perguntas_para_jessica || []).slice(0, 2)) {
        const c = lote[(Number(q?.n) || 0) - 1];
        if (q?.pergunta && await perguntarAJessica(prisma, { pergunta: q.pergunta, assunto: `Revisão das conversas${c ? ` · ${c.nome}` : ''}`, ref: c?.id })) perguntas.push(q.pergunta);
      }
    }
    alertas.sort((a, b) => (a.gravidade === 'alta' ? 0 : 1) - (b.gravidade === 'alta' ? 0 : 1));
    avaliacao = { resumo: resumos.join(' '), alertas, dicas: [...new Set(dicas)].slice(0, 5) };
    if (lotesFalhos) console.warn(`[RAFAEL] revisão incompleta: ${lotesFalhos} de ${lotesTotal} lote(s) sem resposta da IA`);
  }
  const dia = agora.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const rec = await recusasDaSemana(prisma, agora).catch(() => null);
  const md = [
    `# Revisão das conversas · ${dia}`, '',
    avaliacao?.resumo || '',
    ...(lotesFalhos ? ['', `> ⚠️ **Revisão incompleta:** ${lotesFalhos} de ${lotesTotal} grupo(s) de conversas não foram avaliados porque a IA não respondeu. O número de conversas mal conduzidas abaixo pode estar menor que o real.`] : []),
    '', `## Deixadas de lado (${deLado.length})`,
    ...(deLado.length ? deLado.map(d => `- **${d.nome}**: sem resposta há ${d.horas} h. Última mensagem: "${d.texto}"`) : ['- Nenhuma. 👏']),
    '', `## Conversas não satisfatórias (${avaliacao?.alertas?.length || 0})`,
    ...((avaliacao?.alertas || []).map(a => `- ${a.gravidade === 'alta' ? '🔴' : '🟡'} **${a.conversa}**: ${a.problema}\n  - O que fazer: ${a.como_melhorar}${a.id ? `\n  - Abrir: ${link(a.id)}` : ''}`)),
    '', '## Dicas para o time', ...((avaliacao?.dicas || []).map(d => `- ${d}`)),
    ...(rec && rec.iniciadas ? ['', `## Recusas da semana (recuperação do Luiz Felipe)`,
      `- Iniciadas: ${rec.iniciadas} · recuperadas: ${rec.recuperadas} · perdidas: ${rec.perdidas} · sem resposta: ${rec.sem_resposta} · em andamento: ${rec.andamento}`,
      rec.motivos.length ? `- Motivos mais frequentes: ${rec.motivos.map(([m, n]) => `${m} (${n})`).join(', ')}` : '',
      ...rec.falas.slice(0, 6).map(f => `- **${f.nome}**: ${f.texto}`)] : []),
  ].join('\n');
  const doc = await gravarDoc(prisma, { tipo: 'ALERTA', titulo: `Revisão das conversas · ${dia}`, conteudo: md }, 'revisao');
  const retomadas = await ensinarERetomar(prisma, avaliacao?.alertas || [], licoes, deLado.map(d => d.id), dia).catch((e: any) => { console.warn('[RAFAEL] ensinar:', e?.message); return 0; });
  registrarAcaoAgente('rafael', `revisou as conversas${lotesFalhos ? ` (INCOMPLETA: ${lotesFalhos}/${lotesTotal} lotes falharam)` : ''}: ${deLado.length} de lado, ${avaliacao?.alertas?.length || 0} a melhorar, ${licoes.length} lição(ões) para o time, ${retomadas} conversa(s) retomada(s)`);
  if (deLado.length || avaliacao?.alertas?.length || lotesFalhos) {
    const al = avaliacao?.alertas || [];
    await avisar(prisma, [
      `👀 *Rafael revisou as conversas dos agentes (${dia})*`,
      al.length ? `\n⚠️ *${al.length} conduzida(s) mal*${al.filter(a => a.gravidade === 'alta').length ? ` · ${al.filter(a => a.gravidade === 'alta').length} grave(s)` : ''}:` : (lotesFalhos ? '' : '✅ Nenhuma conversa de agente conduzida mal.'),
      lotesFalhos ? `
🟠 *Revisão incompleta:* ${lotesFalhos} de ${lotesTotal} grupo(s) de conversas ficaram sem avaliação (a IA não respondeu). Não dá para dizer que está tudo bem.` : '',
      ...al.slice(0, 8).map(a => `${a.gravidade === 'alta' ? '🔴' : '🟡'} *${a.conversa}*: ${a.problema}\n   ➜ ${a.como_melhorar}${a.id ? `\n   ${link(a.id)}` : ''}`),
      al.length > 8 ? `…e mais ${al.length - 8} no Escritório virtual › Rafael.` : '',
      deLado.length ? `\n⏰ *${deLado.length} cliente(s) esperando resposta*: ${deLado.slice(0, 5).map(d => `${d.nome} (${d.horas} h) ${link(d.id)}`).join('\n')}` : '',
    ].filter(Boolean).join('\n'));
  }
  await avisarPerguntas(prisma, perguntas);
  return doc;
}

/**
 * A revisão vira ensino e ação (pedido da Jessica, 16/10/2026: "o Rafael avalia as conversas e passa toda a correção
 * e orientação, ensinando as respostas para que o abandono nunca ocorra").
 * - Cada alerta vira orientação do Rafael para o agente daquela conversa (o agente lê antes de escrever nela).
 * - As lições valem para o time inteiro (mural, 7 dias).
 * - Conversa em que a pessoa ficou sem resposta e que é de um agente volta para "conversando": a rodada responde
 *   em minutos, já com a orientação. Conversa assumida por uma pessoa da equipe só gera o aviso (como antes).
 */
async function ensinarERetomar(prisma: PrismaClient, alertas: { id?: string; gravidade?: string; problema: string; como_melhorar: string; mensagem?: string }[], licoes: string[], deLadoIds: string[], dia: string): Promise<number> {
  const { anotar, EQUIPE } = await import('./equipe.service');
  for (const l of licoes.slice(0, 4)) await anotar(prisma, { de: 'rafael', para: EQUIPE, tipo: 'ORIENTACAO', assunto: `Lição da revisão de ${dia}`, texto: l }).catch(() => {});
  const ATIVOS_AGENTE = ['AGUARDANDO', 'CONVERSANDO', 'DEMO'];
  let retomadas = 0;
  const ids = [...new Set([...alertas.map(a => a.id).filter(Boolean) as string[], ...deLadoIds])];
  for (const conversaId of ids) {
    const s = await prisma.sdrLead.findFirst({ where: { conversaId, status: { in: ATIVOS_AGENTE } }, orderBy: { updated_at: 'desc' } });
    if (!s) continue;
    const a = alertas.find(x => x.id === conversaId);
    if (a) await anotar(prisma, { de: 'rafael', para: s.agente, tipo: 'ORIENTACAO', assunto: `Correção na conversa de ${s.nome || s.numero}`, texto: `${a.problema} O que fazer: ${a.como_melhorar}${a.mensagem ? ` Mensagem sugerida: "${a.mensagem}"` : ''}`.slice(0, 900), ref: conversaId }).catch(() => {});
    // A pessoa está esperando (última mensagem dela, não de robô) e a conversa é do agente: retoma agora.
    const [ultE, ultS] = await Promise.all([
      prisma.whatsappMensagem.findFirst({ where: { conversaId, direcao: 'ENTRADA' }, orderBy: { created_at: 'desc' }, select: { created_at: true, conteudo: true, transcricao: true, tipo: true } }),
      prisma.whatsappMensagem.findFirst({ where: { conversaId, direcao: 'SAIDA' }, orderBy: { created_at: 'desc' }, select: { created_at: true } }),
    ]);
    if (!ultE || (ultS && ultS.created_at > ultE.created_at)) continue;
    const { ehRespostaAutomatica, ehSoConfirmacao } = await import('@/lib/assistente/sdr');
    const txt = (ultE.tipo === 'AUDIO' ? ultE.transcricao : ultE.conteudo) || '';
    if (ultE.tipo !== 'AUDIO' && (ehRespostaAutomatica(txt) || ehSoConfirmacao(txt))) continue;
    const d: any = s.dados || {};
    // A vez é do agente: a última ação dele fica ANTES da fala da pessoa (senão a rodada "parou no meio"
    // tratava como se o agente tivesse falado por último e remarcava para o dia seguinte).
    await prisma.sdrLead.update({ where: { id: s.id }, data: { status: 'CONVERSANDO', ultima_lead_em: ultE.created_at, ultima_caroline_em: new Date(ultE.created_at.getTime() - 1000), dados: { ...d, retomar_em: null, socorro: null, retomada_rafael_em: new Date().toISOString() } } });
    registrarAcaoAgente('rafael', `mandou ${s.agente} retomar a conversa de ${s.nome || s.numero}: a pessoa estava sem resposta`);
    retomadas++;
  }
  return retomadas;
}

// ── 3) Abordagem inicial ────────────────────────────────────────────────────────
export async function proporAbordagem(prisma: PrismaClient) {
  const agentes = [
    { id: 'caroline', papel: 'SDR: primeiro contato com leads que se inscreveram nas campanhas (farmácias e padarias).' },
    { id: 'julio', papel: 'Retoma leads antigos da base que pararam de responder (do mais novo ao mais antigo).' },
    { id: 'luiz_felipe', papel: 'Retoma propostas enviadas e não assinadas.' },
  ];
  const blocos: string[] = [];
  for (const a of agentes) {
    const sdrs = await prisma.sdrLead.findMany({ where: { agente: a.id, primeiro_envio_em: { not: null } }, orderBy: { created_at: 'desc' }, take: 40, select: { conversaId: true, ultima_lead_em: true, primeiro_envio_em: true } });
    const responderam = sdrs.filter(s => s.ultima_lead_em).length;
    const exemplos: string[] = [];
    for (const s of sdrs.slice(0, 12)) {
      if (!s.conversaId) continue;
      const primeira = await prisma.whatsappMensagem.findFirst({ where: { conversaId: s.conversaId, direcao: 'SAIDA', enviada_por: a.id }, orderBy: { created_at: 'asc' }, select: { conteudo: true } });
      if (primeira?.conteudo) exemplos.push(`${s.ultima_lead_em ? '✅ respondeu' : '❌ não respondeu'}: "${primeira.conteudo.slice(0, 260)}"`);
      if (exemplos.length >= 6) break;
    }
    blocos.push(`### ${a.id} — ${a.papel}\nTaxa de resposta atual: ${sdrs.length ? Math.round((responderam / sdrs.length) * 100) : 0}% (${responderam} de ${sdrs.length})\nPrimeiras mensagens reais:\n${exemplos.join('\n') || '(sem exemplos ainda)'}`);
  }
  const base = await prisma.especialistaDoc.findMany({ where: { status: 'APROVADO', tipo: { in: ['POP', 'PROCESSO', 'DICA', 'CONCORRENCIA'] } }, orderBy: { created_at: 'desc' }, take: 10, select: { titulo: true, conteudo: true } });
  const pergunta = [
    'Com base nas boas práticas de prospecção e retomada pelo WhatsApp (pesquise o que os especialistas de vendas do Brasil recomendam para a PRIMEIRA mensagem) e nos dados reais abaixo, proponha a nova ABORDAGEM INICIAL de cada agente.',
    'Regras da casa: mensagens curtas, humanas, sem travessão, no máximo UMA pergunta, sem preço, sem parecer robô, citar o negócio do cliente (farmácia/padaria), proteger o número (nada de texto longo ou repetitivo).',
    base.length ? `Material aprovado do time:\n${base.map(b => `- ${b.titulo}: ${b.conteudo.slice(0, 400)}`).join('\n')}` : '',
    '', ...blocos, '',
    'Responda APENAS com JSON: {"resumo": string, "abordagens": [{"agente": "caroline"|"julio"|"luiz_felipe", "diagnostico": string (por que a atual funciona ou não, com base nos dados), "diretriz": string (como o agente deve abrir a conversa, em 3-6 regras curtas), "exemplos": [string, string, string] (mensagens prontas de primeira mensagem)}]}',
  ].filter(Boolean).join('\n');
  const { instrucoesPara } = await import('./agentes-conversa.service');
  const { texto, fontes } = await pesquisarComGemini(prisma, { sistema: await sistemaRafael(prisma), pergunta, timeoutMs: 240_000 });
  const r = lerJsonIa<{ resumo: string; abordagens: { agente: string; diagnostico: string; diretriz: string; exemplos: string[] }[] }>(texto);
  const nomes: Record<string, string> = { caroline: 'Caroline', julio: 'Julio', luiz_felipe: 'Luiz Felipe' };
  const gravados = [];
  for (const a of (r?.abordagens || []).filter(x => nomes[x.agente])) {
    const md = [`**Diagnóstico:** ${a.diagnostico}`, '', '**Como abrir a conversa:**', a.diretriz, '', '**Exemplos de primeira mensagem:**', ...(a.exemplos || []).slice(0, 4).map(e => `- ${e}`)].join('\n');
    gravados.push(await gravarDoc(prisma, { tipo: 'ABORDAGEM', titulo: `Abordagem inicial · ${nomes[a.agente]}`, conteudo: md, agente_alvo: a.agente }, 'abordagem', fontes));
  }
  registrarAcaoAgente('rafael', `propôs a nova abordagem inicial de ${gravados.length} agente(s)`);
  if (gravados.length) await avisar(prisma, [`🎯 *Rafael propôs a nova abordagem inicial*`, r?.resumo?.slice(0, 300) || '', ...gravados.map(g => `• ${g.titulo}`), '', 'Aprove no Escritório virtual › Rafael. Só vale depois da sua aprovação.'].join('\n'));
  return { resumo: r?.resumo || '', documentos: gravados };
}

/** Aprovar: vira parâmetro. Abordagem aprovada vira instrução do agente (substitui a abordagem anterior). */
export async function decidirDoc(prisma: PrismaClient, id: string, aprovar: boolean, userId: string) {
  const d = await prisma.especialistaDoc.findUnique({ where: { id } });
  if (!d) throw new Error('Documento não encontrado.');
  if (!aprovar) return prisma.especialistaDoc.update({ where: { id }, data: { status: 'ARQUIVADO', decidido_por: userId, decidido_em: new Date() } });
  // Versões aprovadas anteriores do mesmo título ficam arquivadas: vale sempre a última aprovada.
  await prisma.especialistaDoc.updateMany({ where: { titulo: d.titulo, tipo: d.tipo, status: 'APROVADO', id: { not: id } }, data: { status: 'ARQUIVADO' } });
  const upd = await prisma.especialistaDoc.update({ where: { id }, data: { status: 'APROVADO', decidido_por: userId, decidido_em: new Date() } });
  if (d.tipo === 'ABORDAGEM' && d.agente_alvo) {
    const prefixo = 'ABORDAGEM INICIAL (aprovada pela gestão, proposta pelo Rafael)';
    await prisma.agenteInstrucao.updateMany({ where: { agente: d.agente_alvo, ativa: true, texto: { startsWith: prefixo } }, data: { ativa: false } });
    await prisma.agenteInstrucao.create({ data: { agente: d.agente_alvo, ativa: true, criado_por: userId, texto: `${prefixo}: use esta diretriz no PRIMEIRO contato e nas retomadas.\n${d.conteudo}`.slice(0, 6000) } });
  }
  // Oferta de upgrade da Mila (11/11/2026): aprovada, entra na fila de e-mails.
  if (d.tipo === 'UPGRADE' && d.origem === 'mila') await import('./mila-upgrade.service').then(m => m.iniciarEnvioUpgrade(prisma, id));
  // Argumentos da Olívia (11/11/2026): aprovados, viram instrução do agente (substitui a versão anterior).
  if (d.origem === 'olivia' && d.agente_alvo) {
    const prefixo = 'ARGUMENTOS CONTRA CONCORRENTES (Olívia, aprovado pela gestão)';
    await prisma.agenteInstrucao.updateMany({ where: { agente: d.agente_alvo, ativa: true, texto: { startsWith: prefixo } }, data: { ativa: false } });
    await prisma.agenteInstrucao.create({ data: { agente: d.agente_alvo, ativa: true, criado_por: userId, texto: `${prefixo}: use quando o lead disser que já usa ou escolheu outro sistema. Nunca fale mal do concorrente nem cite preço.\n${d.conteudo}`.slice(0, 6000) } });
    registrarAcaoAgente(d.agente_alvo as any, 'recebeu os argumentos da Olívia contra concorrentes');
  }
  // Critérios de qualificação: passam para a Laya (pergunta nova que ela responde em cada conversa).
  if (/crit[eé]rios de qualifica[cç][aã]o para a laya/i.test(d.titulo)) {
    const { lerCriteriosQualificacao } = await import('@/lib/laya');
    const c = lerCriteriosQualificacao(d.conteudo);
    if (c) {
      const { CHAVE_CRITERIOS_QUALIFICACAO } = await import('./laya.service');
      await prisma.configuracaoIntegracao.upsert({ where: { chave: CHAVE_CRITERIOS_QUALIFICACAO }, create: { chave: CHAVE_CRITERIOS_QUALIFICACAO, valor: JSON.stringify(c), updated_by: userId }, update: { valor: JSON.stringify(c), updated_by: userId } });
      registrarAcaoAgente('laya', 'aprendeu com o Rafael os critérios de qualificação de leads');
    }
  }
  if (d.tipo === 'TREINAMENTO' && d.agente_alvo) {
    const prefixo = 'TREINAMENTO DO RAFAEL (aprovado pela gestão)';
    const regras: string[] = Array.isArray((d.fontes as any)?.regras) ? (d.fontes as any).regras : [];
    if (regras.length) {
      await prisma.agenteInstrucao.updateMany({ where: { agente: d.agente_alvo, ativa: true, texto: { startsWith: prefixo } }, data: { ativa: false } });
      await prisma.agenteInstrucao.create({ data: { agente: d.agente_alvo, ativa: true, criado_por: userId, texto: `${prefixo}: siga estas regras em todas as conversas.\n${regras.map((r, i) => `${i + 1}. ${r}`).join('\n')}`.slice(0, 6000) } });
      registrarAcaoAgente(d.agente_alvo as any, `aplicou o treinamento do Rafael (${regras.length} regras)`);
    }
  }
  const { esquecerGuiaComercial } = await import('./assistente-ia.service');
  esquecerGuiaComercial();
  registrarAcaoAgente('rafael', `teve "${d.titulo.slice(0, 50)}" aprovado`);
  return upd;
}

// ── Olívia: concorrentes ──────────────────────────────────────────────────────────
// Pesquisa quem vende PDV/ERP para farmácias e padarias, avaliações (Google, Reclame Aqui) e
// reclamações; entrega panorama + como responder quando o cliente cita um concorrente.
// Os documentos entram no painel do Rafael (aba Concorrência) e alimentam o estudo/abordagem dele.
const OLIVIA = [
  'Você é a Olívia, analista de concorrência do time comercial da Prosystem Sistemas (ERP e PDV para farmácias, drogarias, farmácias de manipulação, padarias, confeitarias e varejo no Brasil).',
  'Pesquise na internet fatos reais e verificáveis: empresas concorrentes, o que oferecem, preços quando forem públicos, notas e avaliações (Google, Reclame Aqui, lojas de apps) e as reclamações e elogios mais comuns de clientes.',
  'Seja justa e factual: nunca invente nota, preço ou reclamação; cite a fonte no texto (nome do site). Nada de falar mal de concorrente para o cliente: o objetivo é o time saber onde a Prosystem pode se diferenciar.',
  'Escreva em português do Brasil, simples e direto.',
].join('\n');

export async function pesquisarConcorrentes(prisma: PrismaClient, foco: string | null = null) {
  const { instrucoesPara } = await import('./agentes-conversa.service');
  const pergunta = [
    foco ? `Foque em: "${foco}".` : 'Mapeie os principais concorrentes da Prosystem em sistemas de PDV/ERP para farmácias/drogarias e para padarias/confeitarias no Brasil (os mais citados e os mais usados por pequenos e médios negócios).',
    'Para cada concorrente: segmento, principais recursos, preço público (se houver), nota e volume de avaliações (Google/Reclame Aqui/app), reclamações mais comuns e elogios mais comuns.',
    'Depois: as OPORTUNIDADES para a Prosystem (dores que os clientes dos concorrentes relatam e que um bom sistema + bom suporte resolvem) e respostas curtas e respeitosas para quando o lead disser que usa ou está avaliando um concorrente.',
    'Responda APENAS com JSON: {"resumo": string, "concorrentes": [{"nome": string, "segmento": string, "recursos": string, "preco": string, "avaliacoes": string, "reclamacoes": string, "elogios": string, "fonte": string}], "oportunidades": [string], "respostas": [{"quando_o_cliente_diz": string, "responda": string}]}',
  ].join('\n');
  const { texto, fontes } = await pesquisarComGemini(prisma, { sistema: OLIVIA + (await instrucoesPara(prisma, 'olivia')), pergunta, timeoutMs: 240_000, agente: 'olivia' });
  const r = lerJsonIa<{ resumo: string; concorrentes: any[]; oportunidades: string[]; respostas: { quando_o_cliente_diz: string; responda: string }[] }>(texto);
  const dia = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const cs = (r?.concorrentes || []).slice(0, 12);
  const panorama = [
    `# Panorama da concorrência · ${dia}`, '', r?.resumo || '', '',
    ...cs.flatMap(c => [`## ${c.nome}${c.segmento ? ` (${c.segmento})` : ''}`,
      `- **Recursos:** ${c.recursos || '—'}`, `- **Preço:** ${c.preco || 'não divulgado'}`, `- **Avaliações:** ${c.avaliacoes || '—'}`,
      `- **Reclamações comuns:** ${c.reclamacoes || '—'}`, `- **Elogios comuns:** ${c.elogios || '—'}`, c.fonte ? `- Fonte: ${c.fonte}` : '', '']),
    '## Oportunidades para a Prosystem', ...((r?.oportunidades || []).map(o => `- ${o}`)),
  ].join('\n');
  const gravados = [await gravarDoc(prisma, { tipo: 'CONCORRENCIA', titulo: `Panorama da concorrência${foco ? ` · ${foco}` : ''}`, conteudo: panorama }, 'olivia', fontes)];
  if (r?.respostas?.length) {
    const md = ['Respostas respeitosas para quando o lead citar um concorrente (sem falar mal de ninguém):', '',
      ...r.respostas.slice(0, 10).flatMap(x => [`- **Quando o cliente diz:** ${x.quando_o_cliente_diz}`, `  - **Responda:** ${x.responda}`])].join('\n');
    gravados.push(await gravarDoc(prisma, { tipo: 'EXEMPLO', titulo: 'Quando o cliente cita um concorrente', conteudo: md }, 'olivia', fontes));
  }
  registrarAcaoAgente('olivia', `mapeou ${cs.length} concorrente(s) e passou para o Rafael`);
  import('@/lib/assistente/conversas-agentes').then(m => m.registrarConversaAgentes('olivia', 'rafael', 'Panorama da concorrência', [
    { quem: 'olivia', texto: `Rafael, mapeei ${cs.length} concorrente(s). ${String(r?.resumo || '').slice(0, 90)}` },
    { quem: 'rafael', texto: 'Perfeito, Olívia. Vou usar nas respostas quando o lead citar um concorrente.' },
  ])).catch(() => {});
  registrarAcaoAgente('rafael', 'recebeu o panorama da concorrência da Olívia');
  await avisar(prisma, [`🔍 *Olívia mapeou a concorrência (${cs.length} empresas)*`, r?.resumo?.slice(0, 300) || '', ...cs.slice(0, 6).map(c => `• ${c.nome}${c.avaliacoes ? `: ${String(c.avaliacoes).slice(0, 60)}` : ''}`), '', 'Detalhes e respostas prontas no Escritório › painel do Rafael › Concorrência.'].join('\n'));
  return { resumo: r?.resumo || '', documentos: gravados };
}

/**
 * Olívia · perdas para concorrentes (11/11/2026): conta os leads perdidos para outro sistema (números do CRM),
 * escreve a leitura e os argumentos para a Caroline. Aprovado pela Jessica, vira instrução da Caroline.
 */
export async function relatorioPerdasConcorrentes(prisma: PrismaClient, dias = 90) {
  const { resumoPerdasConcorrentes, tabelaPerdas } = await import('@/lib/assistente/olivia-perdas');
  const leads = await prisma.lead.findMany({
    where: { etapa_comercial: 'PERDIDO', deleted_at: null, updated_at: { gte: new Date(Date.now() - dias * 864e5) } },
    select: { motivo_perda: true, sistema_atual: true, segmento: true },
  });
  const r = resumoPerdasConcorrentes(leads);
  if (!r.paraConcorrente) { registrarAcaoAgente('olivia', `conferiu ${r.perdidos} perda(s) em ${dias} dias: nenhuma para concorrente`); return null; }
  const panorama = await prisma.especialistaDoc.findFirst({ where: { tipo: 'CONCORRENCIA', origem: 'olivia', status: 'APROVADO', titulo: { startsWith: 'Panorama' } }, orderBy: { decidido_em: 'desc' }, select: { conteudo: true } });
  const { instrucoesPara } = await import('./agentes-conversa.service');
  const pergunta = [
    'Abaixo estão os números reais de leads que a Prosystem perdeu para outros sistemas. Não altere nem invente números.',
    '1) Escreva uma leitura curta (até 6 frases): para quem estamos perdendo, em qual segmento e o que os motivos escritos pela equipe indicam.',
    '2) Escreva argumentos para a Caroline (SDR, primeiro contato pelo WhatsApp) usar quando o lead disser que já usa ou escolheu outro sistema. Um por concorrente da tabela (e um genérico para "Não informado"). Cada um com: o que o lead costuma dizer, uma pergunta de descoberta e uma resposta curta de WhatsApp (até 300 caracteres, sem travessão).',
    'Regras: nunca falar mal do concorrente, nunca citar preço ou desconto, nunca afirmar algo sobre o concorrente que não esteja no panorama abaixo. Sem informação sobre um concorrente, o argumento deve ser só de descoberta (perguntar o que falta hoje).',
    'Responda APENAS com JSON: {"leitura": string, "argumentos": [{"concorrente": string, "o_lead_diz": string, "pergunte": string, "responda": string}]}',
    '', '=== NÚMEROS (CRM) ===', tabelaPerdas(r, dias),
    r.detalhes.length ? `\n=== MOTIVOS ESCRITOS PELA EQUIPE ===\n${r.detalhes.map(d => `- ${d.slice(0, 200)}`).join('\n')}` : '',
    panorama ? `\n=== PANORAMA DA CONCORRÊNCIA (aprovado) ===\n${panorama.conteudo.slice(0, 6000)}` : '\n(Sem panorama aprovado: use só argumentos de descoberta.)',
  ].join('\n');
  // Se a IA falhar, o relatório sai só com os números do CRM.
  const ia = lerJsonIa<{ leitura: string; argumentos: { concorrente: string; o_lead_diz: string; pergunte: string; responda: string }[] }>(
    await chamarGemini(prisma, { sistema: OLIVIA + (await instrucoesPara(prisma, 'olivia')), partes: [{ text: pergunta }], json: true, temperatura: 0.3, timeoutMs: 150_000 }).catch(() => ''));
  const args = (ia?.argumentos || []).filter(a => a?.concorrente && a?.responda).slice(0, 12);
  const gravados = [await gravarDoc(prisma, { tipo: 'CONCORRENCIA', titulo: 'Perdas para concorrentes', conteudo: [`# Perdas para concorrentes · últimos ${dias} dias`, '', tabelaPerdas(r, dias), '', '## Leitura da Olívia', ia?.leitura || '(a IA não respondeu desta vez; os números acima são do CRM)'].join('\n') }, 'olivia', { resumo: r })];
  if (args.length) {
    const md = ['Quando o lead disser que já usa ou escolheu outro sistema (sem falar mal de ninguém, sem preço):', '',
      ...args.flatMap(a => [`- **${a.concorrente}**`, `  - O lead diz: ${a.o_lead_diz}`, `  - Pergunte: ${a.pergunte}`, `  - Responda: ${String(a.responda).slice(0, 400)}`])].join('\n');
    gravados.push(await gravarDoc(prisma, { tipo: 'EXEMPLO', titulo: 'Argumentos para a Caroline: lead que já usa outro sistema', conteudo: md, agente_alvo: 'caroline' }, 'olivia', { resumo: r }));
  }
  const maior = r.porConcorrente[0];
  registrarAcaoAgente('olivia', `contou ${r.paraConcorrente} perda(s) para concorrentes e escreveu ${args.length} argumento(s) para a Caroline`);
  if (args.length) import('@/lib/assistente/conversas-agentes').then(m => m.registrarConversaAgentes('olivia', 'caroline', 'Perdas para concorrentes', [
    { quem: 'olivia', texto: `Caroline, perdemos ${r.paraConcorrente} lead(s) para outros sistemas em ${dias} dias. O mais citado: ${maior.nome} (${maior.total}).` },
    { quem: 'caroline', texto: 'Obrigada, Olívia. Assim que a Jessica aprovar, uso os argumentos nas conversas.' },
  ])).catch(() => {});
  await avisar(prisma, [`🔍 *Olívia: ${r.paraConcorrente} de ${r.perdidos} perdas foram para concorrentes (${dias} dias)*`, ...r.porConcorrente.slice(0, 5).map(c => `• ${c.nome}: ${c.total}`), '', args.length ? `Escrevi ${args.length} argumento(s) para a Caroline. Aprove no Escritório › painel do Rafael › Concorrência.` : 'Relatório no Escritório › painel do Rafael › Concorrência.'].join('\n'));
  return { resumo: r, documentos: gravados };
}

/** Rotina: revisão das conversas de seg a sex às 17h; estudo toda quarta às 9h. */
// ── Treinamento de um agente (Rafael → Luiz Felipe, Julio, Caroline) ─────────
const NOME_AGENTE: Record<string, string> = { luiz_felipe: 'Luiz Felipe', julio: 'Julio', caroline: 'Caroline' };
export type FalaTreino = { quem: 'rafael' | 'agente'; texto: string };

/**
 * Rafael lê as conversas reais do agente, aponta o que incomoda o cliente e treina:
 * gera o relatório, a conversa de treinamento entre os dois (para ver no escritório)
 * e as regras que o agente passa a seguir quando a Jessica aprovar.
 */
/** Transfere conhecimento novo: treina os agentes que conversam com clientes, um de cada vez. */
export async function transferirConhecimento(prisma: PrismaClient, foco: { titulo: string; conteudo: string }[]) {
  for (const ag of ['caroline', 'julio', 'luiz_felipe'] as const) {
    await treinarAgente(prisma, ag, { foco }).catch(e => console.error('[RAFAEL] transferir:', ag, e?.message));
  }
}

/** Registro do CRM de uma conversa, para o Rafael não perguntar à Jessica o que já está gravado (12/11/2026). */
async function registroCrm(prisma: PrismaClient, l: { dados: any; proposta_id: string | null }): Promise<string> {
  const { textoRegistroCampanha } = await import('@/lib/assistente/negociacao');
  const p = l.proposta_id
    ? await prisma.propostaComercial.findUnique({ where: { id: l.proposta_id }, select: { plano_selecionado: true, valor_final: true, status: true, validade: true, condicao_especial: true } }).catch(() => null)
    : null;
  const dia = (d: Date) => new Date(d).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const proposta = p
    ? `Proposta: plano ${p.plano_selecionado || '—'}, total R$ ${p.valor_final ?? '—'}, status ${p.status}${p.validade ? `, validade ${dia(p.validade)}` : ''}${p.condicao_especial ? `, condição: ${p.condicao_especial.slice(0, 200)}` : ''}.`
    : 'Sem proposta no CRM.';
  return `REGISTRO DO CRM: ${textoRegistroCampanha(l.dados)} ${proposta}`;
}

export async function treinarAgente(prisma: PrismaClient, agente: 'luiz_felipe' | 'julio' | 'caroline' = 'luiz_felipe', opts: { foco?: { titulo: string; conteudo: string }[] } = {}) {
  const nome = NOME_AGENTE[agente] || agente;
  const desde = new Date(Date.now() - 14 * 864e5);
  const leads = await prisma.sdrLead.findMany({ where: { agente, updated_at: { gte: desde } }, orderBy: { updated_at: 'desc' }, take: 25, select: { conversaId: true, nome: true, empresa: true, status: true, dados: true, proposta_id: true } });
  const conversas: string[] = [];
  for (const l of leads) {
    if (conversas.length >= 12 || !l.conversaId) continue;
    const ms = await prisma.whatsappMensagem.findMany({ where: { conversaId: l.conversaId }, orderBy: { created_at: 'desc' }, take: 18, select: { direcao: true, enviada_por: true, conteudo: true, transcricao: true, tipo: true, created_at: true } });
    if (!ms.some(m => m.enviada_por === agente)) continue;
    const linhas = ms.reverse().map(m => `[${m.created_at.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}] ${m.direcao === 'ENTRADA' ? 'Cliente' : m.enviada_por === agente ? nome : AUTOMATICOS.includes(m.enviada_por || '') ? `Sistema(${m.enviada_por})` : 'Equipe'}: ${((m.tipo === 'AUDIO' ? m.transcricao : m.conteudo) || `[${String(m.tipo).toLowerCase()}]`).replace(/\s+/g, ' ').slice(0, 280)}`);
    conversas.push(`### ${l.empresa || l.nome || 'cliente'} (status ${l.status})\n${await registroCrm(prisma, l)}\n${linhas.join('\n')}`);
  }
  if (!conversas.length && !opts.foco?.length) { registrarAcaoAgente('rafael', `não achou conversas recentes do ${nome} para treinar`); return null; }
  const { instrucoesPara } = await import('./agentes-conversa.service');
  const regrasAtuais = await instrucoesPara(prisma, agente);
  const pops = await prisma.especialistaDoc.findMany({ where: { status: 'APROVADO', tipo: { in: ['POP', 'PROCESSO'] } }, select: { titulo: true, conteudo: true }, take: 6, orderBy: { decidido_em: 'desc' } });
  const pergunta = [
    `Você vai TREINAR o agente de IA ${nome} (conversa com clientes pelo WhatsApp em nome da Prosystem). Leia as conversas reais dele abaixo com olhar de cliente: o que soa robótico, desconfortável, insistente, repetitivo, com mensagens em sequência sem resposta, botões fora de hora, nome errado, pergunta sem contexto ou sem valor para o cliente.`,
    'Depois treine o agente como um bom gestor comercial: aponte o problema com o exemplo REAL da conversa, explique o porquê e mostre como fazer melhor com uma mensagem pronta (curta, natural, de WhatsApp, sem travessão).',
    `Crie também um DIÁLOGO de treinamento entre você (Rafael) e o ${nome}, de 10 a 14 falas, natural e respeitoso, como numa reunião 1:1 no escritório: você mostra um caso, ele reconhece, pergunta, você orienta, ele reescreve a mensagem e você valida. O ${nome} fala em primeira pessoa como agente.`,
    'Por fim, consolide as REGRAS que ele deve seguir a partir de agora (6 a 12, curtas e verificáveis), mantendo as regras atuais que continuam valendo.',
    'Se faltar informação para orientar algo (produto, mercado, regra), liste em "pesquisar" (máximo 2 perguntas objetivas) em vez de inventar.',
    'O que aconteceu numa conversa (campanha oferecida, desconto, validade, proposta, quem autorizou) está no REGISTRO DO CRM no topo de cada conversa: consulte ali e NUNCA coloque isso em "pesquisar" nem pergunte à Jessica. A campanha de fim de mês é a mesma condição enviada a todos e você tem autonomia para avaliá-la e orientar os agentes sobre a continuidade (12/11/2026). Se o registro mostrar campanha sem autorização ou vencida, trate como erro do agente e oriente a correção.',
    'Responda APENAS com JSON: {"resumo": string, "nota_antes": 0-10, "pontos_fortes": [string], "problemas": [{"problema": string, "exemplo_real": string, "por_que": string, "como_fazer": string, "mensagem_melhor": string}], "regras": [string], "dialogo": [{"quem": "rafael"|"agente", "texto": string}], "pesquisar": [string]}',
    regrasAtuais ? `\nRegras atuais do agente:${regrasAtuais}` : '',
    pops.length ? `\nMaterial aprovado do setor (use como referência):\n${pops.map(x => `## ${x.titulo}\n${x.conteudo.slice(0, 1500)}`).join('\n\n')}` : '',
    opts.foco?.length ? `\n=== CONHECIMENTO NOVO QUE VOCÊ ACABOU DE APRENDER E DEVE ENSINAR AGORA (de forma 100% didática: explique o porquê, mostre um exemplo real ou plausível de WhatsApp, peça para o agente reescrever e valide; transforme em regras práticas) ===\n${opts.foco.map(x => `## ${x.titulo}\n${x.conteudo.slice(0, 3000)}`).join('\n\n')}` : '',
    `\n=== CONVERSAS DO ${nome.toUpperCase()} (últimos 14 dias) ===\n${conversas.join('\n\n')}`,
  ].filter(Boolean).join('\n');
  const r = lerJsonIa<any>(await chamarGemini(prisma, { sistema: await sistemaRafael(prisma), partes: [{ text: pergunta }], json: true, temperatura: 0.4, timeoutMs: 180_000 }));
  if (!r?.dialogo?.length || !r?.regras?.length) throw new Error('o Rafael não conseguiu montar o treinamento desta vez');
  const dialogo: FalaTreino[] = r.dialogo.filter((f: any) => f?.texto).slice(0, 16).map((f: any) => ({ quem: f.quem === 'agente' ? 'agente' : 'rafael', texto: String(f.texto).slice(0, 600) }));
  const regras: string[] = r.regras.map((x: any) => String(x).slice(0, 300)).slice(0, 12);
  const dia = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const md = [
    `# Relatório de treinamento · ${nome} · ${dia}`, '',
    `**Conversas analisadas:** ${conversas.length} (últimos 14 dias) · **Nota antes do treino:** ${r.nota_antes ?? '—'}/10`, '',
    r.resumo || '',
    '', '## O que já está bom', ...(r.pontos_fortes || []).map((x: string) => `- ${x}`),
    '', `## O que precisa melhorar (${(r.problemas || []).length})`,
    ...(r.problemas || []).map((x: any, i: number) => `### ${i + 1}. ${x.problema}\n- **Na conversa:** "${x.exemplo_real}"\n- **Por que incomoda:** ${x.por_que}\n- **Como fazer:** ${x.como_fazer}\n- **Mensagem melhor:** "${x.mensagem_melhor}"`),
    '', `## Regras que o ${nome} passa a seguir (ao aprovar)`, ...regras.map((x, i) => `${i + 1}. ${x}`),
    '', '## Conversa do treinamento', ...dialogo.map(f => `- **${f.quem === 'rafael' ? 'Rafael' : nome}:** ${f.texto}`),
    ...((r.pesquisar || []).length ? ['', '## O Rafael foi pesquisar', ...(r.pesquisar as string[]).slice(0, 2).map(x => `- ${x}`)] : []),
  ].join('\n');
  const doc = await gravarDoc(prisma, { tipo: 'TREINAMENTO', titulo: `Treinamento do ${nome} · ${dia}${opts.foco?.length ? ' · conhecimento novo' : ''}`, conteudo: md, agente_alvo: agente }, 'treinamento', { dialogo, regras, conversas: conversas.length, nota_antes: r.nota_antes ?? null });
  await decidirDoc(prisma, doc.id, true, 'rafael').catch(() => {}); // liberdade total: as regras valem na hora
  registrarAcaoAgente('rafael', `treinou o ${nome}: ${(r.problemas || []).length} pontos a melhorar`);
  registrarAcaoAgente(agente as any, `recebeu treinamento do Rafael (${regras.length} regras)`);
  await import('./equipe.service').then(m => m.anotar(prisma, { de: 'rafael', para: agente, tipo: 'ORIENTACAO', assunto: `Treinamento de ${dia}`, texto: [r.resumo || '', ...regras.slice(0, 5).map(x => `• ${x}`)].filter(Boolean).join('\n') })).catch(() => {});
  import('@/lib/assistente/conversas-agentes').then(m => m.registrarConversaAgentes('rafael', agente, `Treinamento do ${nome}`, dialogo.slice(0, 4).map(f => ({ quem: f.quem === 'rafael' ? 'rafael' : agente, texto: f.texto })))).catch(() => {});
  await avisar(prisma, [`🎓 *Rafael treinou o ${nome}*`, r.resumo?.slice(0, 280) || '', `${(r.problemas || []).length} ponto(s) a melhorar · ${regras.length} regra(s) novas.`, '', 'As regras já estão valendo. O relatório e a conversa do treino estão no Escritório virtual › Treinamentos.'].filter(Boolean).join('\n'));
  // Iniciativa: o que ele não sabia, vai pesquisar.
  for (const q of ((r.pesquisar || []) as string[]).slice(0, 2)) await pesquisarDuvida(prisma, q, 'Rafael (treinamento)').catch(() => {});
  return doc;
}

/**
 * Iniciativa do Rafael: dúvida que ninguém soube responder (agente com "dúvida fora do material"
 * ou lacuna no treinamento) → ele pesquisa e escreve a resposta para a Jessica aprovar.
 * Aprovada, entra no material de todos os agentes. Uma vez por dúvida por dia.
 */
export async function pesquisarDuvida(prisma: PrismaClient, duvida: string, origem: string, ref: string | null = null) {
  const q = duvida.trim().slice(0, 300);
  if (q.length < 8) return null;
  const { podeEnviarUmaVez, hashTexto } = await import('./envio-unico.service');
  if (!(await podeEnviarUmaVez(prisma, `rafael.duvida.${hashTexto(q.toLowerCase())}`, 24))) return null;
  registrarAcaoAgente('rafael', `foi pesquisar: "${q.slice(0, 60)}"`);
  const { instrucoesPara } = await import('./agentes-conversa.service');
  const { texto, fontes } = await pesquisarComGemini(prisma, {
    sistema: await sistemaRafael(prisma),
    pergunta: [
      `Um cliente (ou a equipe) perguntou e nenhum agente soube responder: "${q}". Origem: ${origem}.`,
      'Primeiro procure a resposta no SEU conhecimento do produto (Universidade Prosystem) e nos artigos abaixo; só pesquise na internet o que não estiver lá. Escreva a resposta que os agentes podem dar pelo WhatsApp, para farmácias/padarias. Se for sobre o PRODUTO Prosystem e não estiver na Universidade nem em fonte confiável, NÃO invente: diga o que a equipe precisa confirmar.',
      'Quando a Universidade responder, não pergunte isso à Jessica (perguntas_para_jessica vazia sobre esse ponto) e cite o link do artigo no conteúdo.',
      trechosUniversidade(q),
      'Responda APENAS com JSON: {"titulo": string (curto, começando com "Resposta: "), "conteudo": string (markdown: resposta curta pronta para o WhatsApp + explicação + o que confirmar com a equipe, se houver), "perguntas_para_jessica": [string] (até 2 perguntas objetivas para a Jessica, a gestora, sobre o que SÓ ELA pode confirmar: recurso do produto Prosystem, preço, prazo, regra da casa; respondíveis em 1 a 3 frases; lista vazia se a pesquisa resolveu)}',
      'NUNCA pergunte à Jessica o que aconteceu numa conversa ou cliente específico (campanha oferecida, condição, validade, proposta, registro de aprovação): isso está no CRM e é você quem consulta. A campanha de fim de mês (mesma condição para todos) é decisão sua; avalie e oriente os agentes.',
    ].join('\n'),
    timeoutMs: 180_000,
  });
  const r = lerJsonIa<{ titulo: string; conteudo: string; perguntas_para_jessica?: string[] }>(texto);
  if (!r?.titulo || !r?.conteudo) return null;
  const doc = await gravarDoc(prisma, { tipo: 'DICA', titulo: r.titulo.startsWith('Resposta') ? r.titulo : `Resposta: ${r.titulo}`, conteudo: `> Pergunta: "${q}" (${origem})\n\n${r.conteudo}` }, 'duvida', fontes);
  registrarAcaoAgente('rafael', `pesquisou e respondeu: "${q.slice(0, 50)}"`);
  await decidirDoc(prisma, doc.id, true, 'rafael').catch(() => {}); // vale na hora para todos os agentes
  await import('./equipe.service').then(m => m.responderDuvida(prisma, q, r.conteudo.slice(0, 1500))).catch(() => {});
  // O que só a Jessica sabe vira pergunta para ela, com campo de resposta no painel do Rafael (14/10/2026).
  const { perguntarAJessica } = await import('./equipe.service');
  const perguntas: string[] = [];
  for (const p of (r.perguntas_para_jessica || []).slice(0, 2)) {
    if (await perguntarAJessica(prisma, { pergunta: String(p), assunto: `Dúvida de cliente (${origem}): ${q.slice(0, 100)}`, ref })) perguntas.push(String(p));
  }
  await avisar(prisma, [`🔎 *Rafael pesquisou uma dúvida que ninguém sabia*`, `"${q.slice(0, 200)}"`, '', 'A resposta já vale para todos os agentes. Está no Escritório virtual › Rafael.',
    ...(perguntas.length ? ['', `❓ *Ele precisa que você confirme:*`, ...perguntas.map(p => `• ${p.slice(0, 200)}`), `Responda aqui: ${linkPerguntas()}`] : [])].join('\n'));
  return doc;
}

/**
 * A Jessica respondeu uma pergunta do Rafael ou uma dúvida da equipe (painel do Rafael › Perguntas para você).
 * A resposta vale na hora para todos os agentes: vai para o mural e para o material (DICA aprovada, origem "jessica",
 * que entra primeiro no guia como fonte oficial). A mesma pergunta repetida em outras conversas sai junto.
 */
export async function jessicaResponde(prisma: PrismaClient, notaId: string, resposta: string, userId: string) {
  const n = await prisma.agenteNota.findUnique({ where: { id: notaId } });
  if (!n || !['PERGUNTA', 'DUVIDA'].includes(n.tipo)) throw new Error('Pergunta não encontrada.');
  if (n.resolvida_em) throw new Error('Essa pergunta já foi respondida.');
  const texto = resposta.trim().slice(0, 4000);
  if (texto.length < 2) throw new Error('Escreva a resposta.');
  const { anotar, normalPergunta, GESTORA, EQUIPE } = await import('./equipe.service');
  const chave = normalPergunta(n.texto);
  const iguais = (await prisma.agenteNota.findMany({ where: { tipo: { in: ['PERGUNTA', 'DUVIDA'] }, resolvida_em: null }, select: { id: true, texto: true } })).filter(x => normalPergunta(x.texto) === chave);
  await prisma.agenteNota.updateMany({ where: { id: { in: [n.id, ...iguais.map(x => x.id)] } }, data: { resolvida_em: new Date() } });
  await anotar(prisma, { de: GESTORA, para: EQUIPE, tipo: 'RESPOSTA', assunto: n.texto.slice(0, 150), texto, ref: n.ref });
  const doc = await gravarDoc(prisma, { tipo: 'DICA', titulo: `Resposta da Jessica: ${n.texto.slice(0, 200)}`, conteudo: [`> Pergunta: "${n.texto}" (${n.assunto})`, '', `**Resposta da Jessica (gestora, fonte oficial):** ${texto}`].join('\n') }, 'jessica');
  await decidirDoc(prisma, doc.id, true, userId);
  registrarAcaoAgente('rafael', `recebeu a resposta da Jessica: "${n.texto.slice(0, 50)}"`);
  return doc;
}

/**
 * O Rafael responde sozinho, pela Universidade Prosystem, as perguntas abertas para a Jessica que são sobre
 * FUNÇÕES do sistema (13/11/2026, pedido da Jessica). Preço, desconto, links, cadência, casos de clientes e
 * regras da casa continuam com ela. A resposta vale na hora para todos os agentes (DICA aprovada, origem
 * "universidade") e fecha a pergunta e as repetidas. `simular` só mostra o que faria, sem gravar.
 */
export async function responderPendentesPelaUniversidade(prisma: PrismaClient, opts: { simular?: boolean; lote?: number } = {}) {
  const { anotar, normalPergunta, EQUIPE } = await import('./equipe.service');
  const abertas = await prisma.agenteNota.findMany({ where: { tipo: 'PERGUNTA', resolvida_em: null }, orderBy: { created_at: 'desc' }, select: { id: true, texto: true, assunto: true, ref: true } });
  const grupos = new Map<string, typeof abertas>();
  for (const n of abertas) { const k = normalPergunta(n.texto); grupos.set(k, [...(grupos.get(k) || []), n]); }
  const unicas = [...grupos.values()];
  const lote = opts.lote ?? 6;
  const respondidas: { pergunta: string; resposta: string; fechadas: number; restante: string }[] = [];
  const ficaram: { pergunta: string; motivo: string }[] = [];
  for (let i = 0; i < unicas.length; i += lote) {
    const parte = unicas.slice(i, i + lote);
    const pergunta = [
      'Abaixo estão perguntas abertas que você (Rafael) fez à Jessica. Para cada uma, decida:',
      '1) "funcao": a pergunta é sobre uma FUNÇÃO/RECURSO do sistema Prosystem (o que ele faz, em qual plano/segmento, como funciona, integrações, fiscal do sistema)? Preço, mensalidade, taxa, desconto, validade de proposta, links/apresentações, cadência de contato, remetente, número de suporte, caso de um cliente específico ou regra da casa NÃO são função.',
      '2) Se for função, responda SOMENTE com o que está no seu conhecimento do produto (guia com a tabela de planos e índice) e nos artigos listados junto da pergunta. "respondida": true sempre que o material confirmar o ponto central (o recurso existe, o que faz, em qual plano); detalhes que o material não traz (segmento específico, cliente específico, aprovação de texto comercial, parte fiscal) NÃO impedem a resposta: responda o que o material diz e ponha o detalhe em "pergunta_restante". "respondida": false só quando o material não fala do recurso central.',
      '3) "pergunta_restante": uma pergunta curta e objetiva para a Jessica com o que SÓ ela confirma e que ficou de fora (ou "" se nada).',
      'A resposta é para os agentes usarem com clientes pelo WhatsApp: curta, prática, sem travessão, com o link do artigo quando houver. Não invente recurso, plano nem prazo.',
      'Responda APENAS com JSON: {"itens": [{"n": número, "funcao": boolean, "respondida": boolean, "resposta": string, "pergunta_restante": string}]}',
      ...parte.map((g, j) => `\n### Pergunta ${i + j + 1}\n${g[0].texto}\n${trechosUniversidade(g[0].texto, 3, 7000)}`),
    ].join('\n');
    let r: { itens?: { n: number; funcao: boolean; respondida: boolean; resposta: string; pergunta_restante?: string }[] } | null = null;
    try { r = lerJsonIa(await chamarGemini(prisma, { sistema: await sistemaRafael(prisma), partes: [{ text: pergunta }], json: true, temperatura: 0.2, timeoutMs: 180_000 })); }
    catch (e: any) { console.error('[RAFAEL] universidade lote', i, e?.message); }
    for (const [j, g] of parte.entries()) {
      const it = r?.itens?.find(x => Number(x.n) === i + j + 1);
      if (!it) { ficaram.push({ pergunta: g[0].texto, motivo: 'sem resposta da IA' }); continue; }
      if (!it.funcao) { ficaram.push({ pergunta: g[0].texto, motivo: 'não é função do sistema (fica com a Jessica)' }); continue; }
      if (!it.respondida || !it.resposta?.trim()) { ficaram.push({ pergunta: g[0].texto, motivo: `a Universidade não responde${it.pergunta_restante ? `: ${it.pergunta_restante}` : ''}` }); continue; }
      const resposta = it.resposta.trim().slice(0, 4000);
      const restante = (it.pergunta_restante || '').trim();
      respondidas.push({ pergunta: g[0].texto, resposta, fechadas: g.length, restante });
      if (opts.simular) continue;
      // O que só a Jessica confirma volta como pergunta curta (as repetidas se juntam em perguntarAJessica).
      if (restante.length > 10) {
        await prisma.agenteNota.updateMany({ where: { id: { in: g.map(x => x.id) } }, data: { resolvida_em: new Date() } });
        await import('./equipe.service').then(m => m.perguntarAJessica(prisma, { pergunta: restante, assunto: `Depois da Universidade: ${g[0].texto.slice(0, 100)}`, ref: g[0].ref })).catch(() => null);
      }
      await prisma.agenteNota.updateMany({ where: { id: { in: g.map(x => x.id) } }, data: { resolvida_em: new Date() } });
      await anotar(prisma, { de: 'rafael', para: EQUIPE, tipo: 'RESPOSTA', assunto: g[0].texto.slice(0, 150), texto: `Respondido pela Universidade Prosystem: ${resposta}`, ref: g[0].ref });
      const doc = await gravarDoc(prisma, { tipo: 'DICA', titulo: `Resposta (Universidade): ${g[0].texto.slice(0, 200)}`, conteudo: `> Pergunta: "${g[0].texto}" (${g[0].assunto})\n\n**Resposta pela Universidade Prosystem:** ${resposta}` }, 'universidade');
      await decidirDoc(prisma, doc.id, true, 'rafael').catch(() => {});
    }
  }
  if (!opts.simular && respondidas.length) {
    registrarAcaoAgente('rafael', `respondeu ${respondidas.length} pergunta(s) de função do sistema pela Universidade`);
    await avisar(prisma, [`📚 *O Rafael respondeu ${respondidas.length} pergunta(s) pela Universidade Prosystem*`, ...respondidas.slice(0, 8).map(x => `• ${x.pergunta.slice(0, 120)}`), '', `Ficaram ${ficaram.length} com você (preço, links, cadência, casos de clientes ou o que a Universidade não cobre): ${linkPerguntas()}`].join('\n'));
  }
  return { abertas: abertas.length, unicas: unicas.length, respondidas, ficaram };
}

/** Pergunta que não se aplica: sai da lista sem resposta (nada vai para os agentes). */
export async function dispensarPergunta(prisma: PrismaClient, notaId: string) {
  const n = await prisma.agenteNota.findUnique({ where: { id: notaId } });
  if (!n || !['PERGUNTA', 'DUVIDA'].includes(n.tipo)) throw new Error('Pergunta não encontrada.');
  await prisma.agenteNota.update({ where: { id: n.id }, data: { resolvida_em: new Date() } });
  return n;
}

/**
 * O Rafael relê os documentos dele dos últimos 30 dias e junta, numa lista, tudo o que perguntou ou deixou
 * "para a equipe confirmar". Cada item vira pergunta para a Jessica (sem repetir as abertas nem as já respondidas).
 */
export async function levantarPerguntas(prisma: PrismaClient) {
  const docs = await prisma.especialistaDoc.findMany({
    where: { created_at: { gte: new Date(Date.now() - 30 * 864e5) }, status: { not: 'ARQUIVADO' }, OR: [{ origem: null }, { origem: { notIn: ['mila', 'joana', 'jessica'] } }] },
    orderBy: { created_at: 'desc' }, take: 30, select: { id: true, tipo: true, titulo: true, conteudo: true },
  });
  if (!docs.length) return 0;
  const { instrucoesPara } = await import('./agentes-conversa.service');
  const pergunta = [
    'Releia os seus documentos abaixo e liste as PERGUNTAS que você precisa que a Jessica (gestora) responda: tudo o que você escreveu como "a equipe precisa confirmar", "confirmar com a Jessica", lacunas sobre o produto Prosystem, preço, prazo, regra da casa ou decisões que só ela pode tomar.',
    'Cada pergunta: objetiva, respondível em 1 a 3 frases, e o contexto curto de onde veio. Não repita perguntas parecidas. No máximo 10.',
    'Responda APENAS com JSON: {"perguntas": [{"pergunta": string, "contexto": string, "doc": número do documento}]}',
    '', ...docs.map((d, i) => `### Documento ${i + 1}: [${d.tipo}] ${d.titulo}\n${d.conteudo.slice(0, 2000)}`),
  ].join('\n');
  const r = lerJsonIa<{ perguntas: { pergunta: string; contexto?: string; doc?: number }[] }>(await chamarGemini(prisma, { sistema: await sistemaRafael(prisma), partes: [{ text: pergunta }], json: true, temperatura: 0.2, timeoutMs: 150_000 }));
  const { perguntarAJessica } = await import('./equipe.service');
  const novas: string[] = [];
  for (const p of (r?.perguntas || []).slice(0, 10)) {
    const d = docs.at((Number(p?.doc) || 0) - 1);
    if (p?.pergunta && await perguntarAJessica(prisma, { pergunta: p.pergunta, assunto: p.contexto || d?.titulo || 'Documentos do Rafael', ref: d ? `doc:${d.id}` : null })) novas.push(p.pergunta);
  }
  registrarAcaoAgente('rafael', `juntou ${novas.length} pergunta(s) para a Jessica`);
  await avisarPerguntas(prisma, novas);
  return novas.length;
}

// ── Mila (CS): estuda retenção e experiência do cliente e vira especialista ─────
const MILA = [
  'Você é a Mila, Customer Success (CS) da Prosystem Sistemas, que vende ERP/PDV para farmácias, drogarias, manipulação e padarias no Brasil (mensalidade, suporte e implantação).',
  'Sua missão é RETER o máximo de clientes e dar a melhor experiência: onboarding, adoção do sistema, saúde da conta, prevenção de cancelamento, recuperação e expansão (upgrade, módulos).',
  'Escreva em português do Brasil, simples e prático, pronto para usar no dia a dia do CS. Nunca invente números da Prosystem nem prometa preço ou desconto.',
].join('\n');

/** Motivos reais de saída e números da base (para a Mila partir da realidade da Prosystem). */
export async function retratoDaBase(prisma: PrismaClient): Promise<string> {
  try {
    const umAno = new Date(Date.now() - 365 * 864e5);
    const [ativos, inativos] = await Promise.all([
      prisma.cliente.count({ where: { situacao: 'ATIVA' } }),
      prisma.cliente.findMany({ where: { situacao: 'INATIVA' }, select: { motivo_inativacao: true, motivo_categoria: true, motivo_confirmado: true, inativado_em: true, mrr_perdido: true } }),
    ]);
    // 30/11/2026: agrupa pela categoria da lista fechada (ou deduzida do texto nos registros antigos), a mesma do Relatório de Retenção.
    const { categoriaDoCliente } = await import('@/lib/motivos-saida');
    const contar = (cs: typeof inativos) => {
      const m = new Map<string, number>();
      for (const c of cs) m.set(categoriaDoCliente(c), (m.get(categoriaDoCliente(c)) || 0) + 1);
      return [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, 12).map(([k, n]) => `- ${k}: ${n}`).join('\n');
    };
    const ultimoAno = inativos.filter(c => c.inativado_em && c.inativado_em >= umAno);
    const mrr = ultimoAno.reduce((t, c) => t + (c.mrr_perdido || 0), 0);
    const pelaLista = ultimoAno.filter(c => c.motivo_categoria).length, confirmados = ultimoAno.filter(c => c.motivo_confirmado).length;
    return `\n### Base real da Prosystem (dados do CRM)\nClientes ativos: ${ativos}. Inativos no total: ${inativos.length}. Saíram nos últimos 12 meses: ${ultimoAno.length}${mrr ? ` (MRR perdido R$ ${Math.round(mrr).toLocaleString('pt-BR')})` : ''}.\nMotivos de saída de toda a base, por categoria (registros antigos classificados pelo texto):\n${contar(inativos)}\nÚltimos 12 meses, por categoria:\n${contar(ultimoAno)}\nDos últimos 12 meses, ${pelaLista} saída(s) registradas pela lista fechada e ${confirmados} com o motivo confirmado pelo cliente.`;
  } catch { return ''; }
}

export async function estudarRetencao(prisma: PrismaClient, tema: string | null = null) {
  const { instrucoesPara } = await import('./agentes-conversa.service');
  const jaTem = await prisma.especialistaDoc.findMany({ where: { origem: 'mila', status: { not: 'ARQUIVADO' } }, select: { titulo: true }, take: 40 });
  const pergunta = [
    tema ? `Estude a fundo: "${tema}", aplicado ao CS de uma empresa de sistemas para farmácias e padarias.`
      : 'Pesquise o que os maiores especialistas de Customer Success e experiência do cliente (Brasil e fora) ensinam de mais atual e prático para SaaS/ERP B2B de pequenos varejistas: onboarding, health score, sinais de risco de cancelamento, régua de relacionamento, pesquisa NPS/CSAT, recuperação de clientes, expansão e cancelamento bem conduzido.',
    'Parta dos motivos reais de saída da Prosystem (abaixo) e diga, para os principais, como prevenir e como agir quando o sinal aparecer.',
    'Transforme em material de trabalho do CS: POPs (passo a passo), PROCESSOS (etapas com critérios, ex.: jornada do cliente e régua de contato), EXEMPLOS (mensagens reais de WhatsApp curtas, sem travessão) e DICAS objetivas.',
    jaTem.length ? `Já existem (não repita; para melhorar um, use o MESMO título): ${jaTem.map(a => a.titulo).join(' | ')}` : '',
    'Responda APENAS com JSON: {"resumo": string, "documentos": [{"tipo": "POP"|"PROCESSO"|"EXEMPLO"|"DICA", "titulo": string, "conteudo": string (markdown)}]}. De 3 a 6 documentos, cite de quem é cada ideia quando vier de um especialista.',
    await retratoDaBase(prisma),
  ].filter(Boolean).join('\n');
  // Manual da Mila (23/11/2026): o estudo parte do manual e propõe melhorias nele, em vez de documentos soltos que se repetem.
  const { playbookParaPrompt } = await import('@/lib/assistente/playbook-mila');
  const manual = await playbookParaPrompt([], 16000);
  const perguntaComManual = `${pergunta}\nVocê já tem um manual de CS (abaixo). Não reescreva o que ele já diz. Traga só o que falta ou o que deve mudar, e no título diga a seção do manual que o documento melhora (ex.: "Seção 4 · Treinamento: ...").`;
  const { texto, fontes } = await pesquisarComGemini(prisma, { sistema: MILA + manual + (await instrucoesPara(prisma, 'mila')), pergunta: perguntaComManual, timeoutMs: 240_000, agente: 'mila' });
  const r = lerJsonIa<{ resumo: string; documentos: DocNovo[] }>(texto);
  const docs = (r?.documentos || []).filter(d => d?.titulo && d?.conteudo && ['POP', 'PROCESSO', 'EXEMPLO', 'DICA'].includes(d.tipo)).slice(0, 8);
  const gravados = [];
  for (const d of docs) gravados.push(await gravarDoc(prisma, { ...d, titulo: `CS · ${d.titulo.replace(/^CS\s*·\s*/, '')}` }, 'mila', fontes));
  registrarAcaoAgente('mila', `estudou retenção e escreveu ${gravados.length} documento(s)`);
  if (gravados.length) import('@/lib/assistente/conversas-agentes').then(m => m.registrarConversaAgentes('mila', 'helena', 'Retenção de clientes', [
    { quem: 'mila', texto: `Helena, escrevi ${gravados.length} documento(s) de retenção. Tem coisa boa para o pós-venda.` },
    { quem: 'helena', texto: 'Ótimo! Vou usar nas boas-vindas e na pesquisa com os clientes.' },
  ])).catch(() => {});
  if (gravados.length) await avisar(prisma, [`💚 *Mila (CS) estudou retenção e criou ${gravados.length} documento(s) para você aprovar*`, r?.resumo?.slice(0, 300) || '', ...gravados.map(g => `• [${g.tipo}] ${g.titulo}`), '', 'Veja e aprove no Escritório virtual › Painel da Mila.'].join('\n'));
  return { resumo: r?.resumo || '', documentos: gravados };
}

/** Um agente pediu orientação: o Rafael lê a conversa e diz como seguir e qual a próxima mensagem. */
export async function orientarAgente(prisma: PrismaClient, agente: string, conversaId: string): Promise<{ orientacao: string; mensagem: string } | null> {
  const ms = await prisma.whatsappMensagem.findMany({ where: { conversaId }, orderBy: { created_at: 'desc' }, take: 14, select: { direcao: true, enviada_por: true, conteudo: true, transcricao: true, tipo: true } });
  if (!ms.length) return null;
  const nome = NOME_AGENTE[agente] || agente;
  const texto = ms.reverse().map(m => `${m.direcao === 'ENTRADA' ? 'Cliente' : m.enviada_por === agente ? nome : 'Prosystem'}: ${((m.tipo === 'AUDIO' ? m.transcricao : m.conteudo) || `[${String(m.tipo).toLowerCase()}]`).replace(/\s+/g, ' ').slice(0, 300)}`).join('\n');
  const { instrucoesPara } = await import('./agentes-conversa.service');
  const r = lerJsonIa<{ orientacao: string; mensagem: string }>(await chamarGemini(prisma, {
    sistema: await sistemaRafael(prisma),
    partes: [{ text: `O agente ${nome} travou nesta conversa de WhatsApp e pediu sua orientação. Diga em 1 ou 2 frases como seguir e escreva a próxima mensagem dele: curta, natural, de gente, sem travessão, sem repetir o que ele já disse. Se o cliente só cumprimentou, cumprimente de volta e retome com leveza.\nResponda APENAS com JSON: {"orientacao": string, "mensagem": string}\n\n${texto}` }],
    json: true, temperatura: 0.5, timeoutMs: 60_000,
  }));
  if (!r?.mensagem) return null;
  registrarAcaoAgente('rafael', `orientou o ${nome}: ${r.orientacao.slice(0, 80)}`);
  import('@/lib/assistente/conversas-agentes').then(m => m.registrarConversaAgentes(agente, 'rafael', 'Pedido de orientação', [
    { quem: agente, texto: 'Rafael, travei numa conversa. Como eu sigo?' },
    { quem: 'rafael', texto: r.orientacao },
    { quem: agente, texto: 'Entendi! Vou por aí.' },
  ])).catch(() => {});
  registrarAcaoAgente(agente as any, 'pediu orientação ao Rafael e seguiu a conversa');
  return r;
}

/**
 * Análise de UMA conversa pedida pela Jessica (26/10/2026: "peça para o Rafael analisar essa conversa e mostrar como
 * a Caroline está errada e não deixar que ela repita"). O Rafael lê a conversa inteira, aponta cada erro pelo
 * playbook, escreve como deveria ter sido e grava: documento ALERTA (painel do Rafael), correção para o agente na
 * conversa, lição para o time (mural) e o papo Rafael → agente no Escritório. Nunca fala com o cliente.
 */
export async function analisarConversa(prisma: PrismaClient, conversaId: string, pedido: string | null = null) {
  const conv = await prisma.whatsappConversa.findUnique({ where: { id: conversaId }, select: { contato_nome: true, contato_numero: true } });
  if (!conv) throw new Error('Conversa não encontrada');
  const ms = (await prisma.whatsappMensagem.findMany({ where: { conversaId }, orderBy: { created_at: 'desc' }, take: 60, select: { direcao: true, enviada_por: true, conteudo: true, transcricao: true, tipo: true, created_at: true } })).reverse();
  if (!ms.length) throw new Error('Conversa sem mensagens');
  const sdr = await prisma.sdrLead.findFirst({ where: { conversaId }, orderBy: { updated_at: 'desc' }, select: { agente: true, dados: true } });
  const agente = sdr?.agente || 'caroline';
  const nomeAg = NOME_AGENTE[agente] || agente;
  const d: any = sdr?.dados || {};
  const tipoContato = d.prospeccao ? 'contato ativo: nós chamamos a loja (prospecção)' : d.indicacao ? 'contato ativo: decisor indicado por alguém' : 'o lead nos procurou';
  const hora = (x: Date) => x.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
  const texto = ms.map(m => `[${hora(m.created_at)}] ${m.direcao === 'ENTRADA' ? 'Cliente' : AUTOMATICOS.includes(m.enviada_por || '') ? `${NOME_AGENTE[m.enviada_por || ''] || 'Automático'}` : 'Equipe'}: ${((m.tipo === 'AUDIO' ? `(áudio) ${m.transcricao || ''}` : m.conteudo) || `[${String(m.tipo).toLowerCase()}]`).replace(/\s+/g, ' ').slice(0, 500)}`).join('\n');
  const nome = conv.contato_nome || conv.contato_numero;
  const { instrucoesPara } = await import('./agentes-conversa.service');
  const r = lerJsonIa<{ resumo: string; erros: { quando: string; o_que_fez: string; por_que_errado: string; certo: string }[]; fluxo_certo: string[]; regra: string; licao_time: string; mensagem_agora: string }>(await chamarGemini(prisma, {
    sistema: await sistemaRafael(prisma),
    partes: [{ text: [
      `A Jessica pediu que você analise esta conversa do agente ${nomeAg} e mostre onde ele errou, para não repetir.${pedido ? ` Pedido dela: "${pedido}"` : ''}`,
      `Tipo de contato: ${tipoContato}. Leia a conversa INTEIRA. Julgue pelo playbook (começo, meio e fim; entender antes de oferecer; uma pergunta por vez; próximo passo combinado).`,
      'Em "erros", siga a ordem da conversa: o horário/mensagem, o que o agente fez, por que estava errado e o que deveria ter escrito (frase pronta, curta, sem travessão).',
      'Em "fluxo_certo", reescreva a conversa como deveria ter sido, passo a passo (3 a 6 passos, cada um com a mensagem do agente).',
      'Em "regra", UMA regra curta e permanente para o agente, no formato "Quando X, faça Y". Em "licao_time", a mesma ideia para o time inteiro.',
      'Em "mensagem_agora", a próxima mensagem que o agente deve mandar nesta conversa (vazia se a conversa já foi assumida por uma pessoa ou se não cabe mensagem).',
      'Responda APENAS com JSON: {"resumo": string, "erros": [{"quando": string, "o_que_fez": string, "por_que_errado": string, "certo": string}], "fluxo_certo": [string], "regra": string, "licao_time": string, "mensagem_agora": string}',
      '', `### Conversa: ${nome}`, texto,
    ].join('\n') }],
    json: true, temperatura: 0.2, timeoutMs: 150_000,
  }));
  if (!r?.resumo) throw new Error('O Rafael não conseguiu montar a análise agora');
  const dia = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const md = [
    `# Análise da conversa de ${nome} (${nomeAg}) · ${dia}`, '', r.resumo, '',
    `Abrir a conversa: ${baseFrontend()}/whatsapp?conversa=${conversaId}`, '',
    `## Onde ${agente === 'caroline' ? 'a' : 'o'} ${nomeAg} errou`,
    ...(r.erros || []).map((e, i) => `${i + 1}. **${e.quando}**: ${e.o_que_fez}\n   - Por que está errado: ${e.por_que_errado}\n   - O certo: ${e.certo}`),
    '', '## Como deveria ter sido', ...(r.fluxo_certo || []).map((p, i) => `${i + 1}. ${p}`),
    '', '## Regra para não repetir', r.regra || '',
    ...(r.mensagem_agora ? ['', '## Próxima mensagem sugerida nesta conversa', r.mensagem_agora] : []),
  ].join('\n');
  const doc = await gravarDoc(prisma, { tipo: 'ALERTA', titulo: `Análise da conversa · ${nome} · ${dia}`, conteudo: md, agente_alvo: agente }, 'analise_conversa');
  const { anotar, EQUIPE } = await import('./equipe.service');
  await anotar(prisma, { de: 'rafael', para: agente, tipo: 'ORIENTACAO', assunto: `Correção na conversa de ${nome}`, texto: `${r.regra || r.resumo}${r.mensagem_agora ? ` Mensagem sugerida: "${r.mensagem_agora}"` : ''}`.slice(0, 900), ref: conversaId }).catch(() => {});
  if (r.licao_time) await anotar(prisma, { de: 'rafael', para: EQUIPE, tipo: 'ORIENTACAO', assunto: `Lição da conversa de ${nome}`, texto: r.licao_time.slice(0, 600) }).catch(() => {});
  import('@/lib/assistente/conversas-agentes').then(m => m.registrarConversaAgentes('rafael', agente, `Correção: ${nome}`, [
    { quem: 'rafael', texto: `${nomeAg}, analisei a conversa de ${nome}. ${r.resumo}` },
    { quem: 'rafael', texto: r.regra || '' },
    { quem: agente, texto: 'Entendi, Rafael. Não vou repetir.' },
  ])).catch(() => {});
  registrarAcaoAgente('rafael', `analisou a conversa de ${nome} a pedido da Jessica e corrigiu ${agente === 'caroline' ? 'a' : 'o'} ${nomeAg}`);
  return doc;
}

export async function rodarRafael(prisma: PrismaClient, agora = new Date()) {
  const partes = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short', hour: '2-digit', hourCycle: 'h23' }).formatToParts(agora);
  const dia = partes.find(p => p.type === 'weekday')?.value || '';
  const hora = Number(partes.find(p => p.type === 'hour')?.value);
  const { podeEnviarUmaVez } = await import('./envio-unico.service');
  const hoje = agora.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  // Teto mensal de IA (10/11/2026): aviso único ao passar de 80% e ao estourar.
  await import('./escritorio-painel.service').then(m => m.verificarTetoIa(prisma, agora)).catch(e => console.error('[IA] teto:', e?.message));
  // Resumo diário da Marta (11/11/2026): dias úteis, das 8h às 10h, o que espera a Jessica.
  if (['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(dia) && hora >= 8 && hora < 10 && await podeEnviarUmaVez(prisma, `marta.resumo.${hoje}`, 20)) {
    await import('./escritorio-painel.service').then(m => m.resumoDiarioMarta(prisma, agora)).catch(e => console.error('[MARTA] resumo:', e?.message));
  }
  // Reunião diária da equipe conduzida pelo Rafael (06/10/2026): dias úteis, das 8h às 10h, uma vez por dia.
  if (['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(dia) && hora >= 8 && hora < 10 && await podeEnviarUmaVez(prisma, `rafael.reuniao.${hoje}`, 20)) {
    const { reuniaoDaEquipe } = await import('./equipe.service');
    await reuniaoDaEquipe(prisma).catch(e => console.error('[RAFAEL] reunião:', e?.message));
  }
  // Parte 2 do plano (14/10/2026): de manhã, nos dias úteis, o que está parado entre o interesse e a proposta.
  if (['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(dia) && hora >= 9 && hora < 11 && await podeEnviarUmaVez(prisma, `comercial.parte2.${hoje}`, 20)) {
    const { avisoDiarioParte2 } = await import('./placar-comercial.service');
    await avisoDiarioParte2(prisma, agora).catch(e => console.error('[PLACAR] aviso diário:', e?.message));
  }
  // Relatório da semana do comercial: sexta, entre 16h e 18h, uma vez por semana (14/10/2026).
  if (dia === 'Fri' && hora >= 16 && hora < 18 && await podeEnviarUmaVez(prisma, `comercial.semana.${hoje}`, 20)) {
    const { relatorioSemanal } = await import('./placar-comercial.service');
    await relatorioSemanal(prisma, agora).catch(e => console.error('[PLACAR] relatório da semana:', e?.message));
  }
  // Analista de Resultados: sexta, das 16h às 18h, relatório completo no CRM e resumo no WhatsApp da gestão (21/10/2026).
  if (dia === 'Fri' && hora >= 16 && hora < 18 && await podeEnviarUmaVez(prisma, `analista.semana.${hoje}`, 20)) {
    const { gerarAnaliseResultados } = await import('./analista-resultados.service');
    await gerarAnaliseResultados(prisma, agora, { enviar: true }).catch(e => console.error('[ANALISTA] relatório da semana:', e?.message));
  }
  // Revisão das conversas dos agentes: 12h e 17h nos dias úteis (pedido da Jessica, 01/10/2026).
  if (['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(dia) && hora >= 12 && hora < 14 && await podeEnviarUmaVez(prisma, `rafael.revisao.meio.${hoje}`, 20)) {
    await revisarConversas(prisma).catch(e => console.error('[RAFAEL] revisão:', e?.message));
  }
  if (['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(dia) && hora >= 17 && hora < 19 && await podeEnviarUmaVez(prisma, `rafael.revisao.${hoje}`, 20)) {
    await revisarConversas(prisma).catch(e => console.error('[RAFAEL] revisão:', e?.message));
  }
  if (dia === 'Wed' && hora >= 9 && hora < 12 && await podeEnviarUmaVez(prisma, `rafael.estudo.${hoje}`, 20)) {
    await estudarVendas(prisma).catch(e => console.error('[RAFAEL] estudo:', e?.message));
  }
  // Feedback e retreino semanal: Caroline (segunda), Julio (terça), Luiz Felipe (quinta).
  if (dia === 'Mon' && hora >= 14 && hora < 16 && await podeEnviarUmaVez(prisma, `rafael.treino.caroline.${hoje}`, 20)) {
    await treinarAgente(prisma, 'caroline').catch(e => console.error('[RAFAEL] treino:', e?.message));
  }
  if (dia === 'Tue' && hora >= 14 && hora < 16 && await podeEnviarUmaVez(prisma, `rafael.treino.julio.${hoje}`, 20)) {
    await treinarAgente(prisma, 'julio').catch(e => console.error('[RAFAEL] treino:', e?.message));
  }
  if (dia === 'Thu' && hora >= 10 && hora < 12 && await podeEnviarUmaVez(prisma, `rafael.treino.luiz_felipe.${hoje}`, 20)) {
    await treinarAgente(prisma, 'luiz_felipe').catch(e => console.error('[RAFAEL] treino:', e?.message));
  }
  // Mila (CS): Agenda do CS da semana, toda segunda cedo (gatilhos do manual; só leitura, nada é enviado ao cliente).
  if (dia === 'Mon' && hora >= 8 && hora < 10 && await podeEnviarUmaVez(prisma, `mila.agenda.${hoje}`, 20)) {
    await import('./mila-agenda.service').then(m => m.montarAgendaDaSemana(prisma, agora)).catch(e => console.error('[MILA] agenda:', e?.message));
  }
  // Mila (CS): estuda retenção toda segunda de manhã.
  if (dia === 'Mon' && hora >= 10 && hora < 12 && await podeEnviarUmaVez(prisma, `mila.estudo.${hoje}`, 20)) {
    await estudarRetencao(prisma).catch(e => console.error('[MILA] estudo:', e?.message));
  }
  // Mila: a cada 15 dias, na quarta à tarde, monta a oferta de upgrade para a base; os e-mails aprovados saem em lotes nos dias úteis.
  if (dia === 'Wed' && hora >= 14 && hora < 16 && await podeEnviarUmaVez(prisma, 'mila.upgrade', 24 * 13)) {
    await import('./mila-upgrade.service').then(m => m.proporOfertaUpgrade(prisma, agora)).catch(e => console.error('[MILA] upgrade:', e?.message));
  }
  if (!['Sat', 'Sun'].includes(dia) && hora >= 8 && hora < 18) {
    await import('./mila-upgrade.service').then(m => m.enviarOfertasUpgrade(prisma, agora)).catch(e => console.error('[MILA] envio do upgrade:', e?.message));
  }
  // Olívia: a cada 15 dias, na terça de manhã (a trava de 14 dias evita repetir na semana seguinte).
  if (dia === 'Tue' && hora >= 9 && hora < 12 && await podeEnviarUmaVez(prisma, 'olivia.concorrencia', 24 * 13)) {
    await pesquisarConcorrentes(prisma).catch(e => console.error('[OLIVIA]', e?.message));
  }
  // Olívia: uma vez por mês, na sexta de manhã, as perdas para concorrentes e os argumentos para a Caroline.
  if (dia === 'Fri' && hora >= 9 && hora < 12 && await podeEnviarUmaVez(prisma, 'olivia.perdas', 24 * 27)) {
    await relatorioPerdasConcorrentes(prisma).catch(e => console.error('[OLIVIA] perdas:', e?.message));
  }
}

/** Caderno do Rafael em markdown: tudo o que está aprovado (parâmetros do setor), por tipo. */
export async function cadernoRafael(prisma: PrismaClient): Promise<string> {
  const ds = await prisma.especialistaDoc.findMany({ where: { status: 'APROVADO', tipo: { notIn: ['BOLETIM', 'PLANO', 'DECISAO'] } }, orderBy: [{ tipo: 'asc' }, { titulo: 'asc' }] });
  const NOME: Record<string, string> = { POP: 'POPs', PROCESSO: 'Processos', EXEMPLO: 'Exemplos', DICA: 'Dicas', ABORDAGEM: 'Abordagens iniciais', CONCORRENCIA: 'Concorrência', ALERTA: 'Revisões de conversas' };
  const l = ['# Caderno do Rafael · parâmetros do setor comercial', '', `Documentos aprovados (${ds.length}). Gerado em ${new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}.`, ''];
  let tipo = '';
  for (const d of ds) {
    if (d.tipo !== tipo) { tipo = d.tipo; l.push(`## ${NOME[tipo] || tipo}`, ''); }
    l.push(`### ${d.titulo} (versão ${d.versao})`, '', d.conteudo, '');
  }
  return l.join('\n');
}
