import { memoriaDoAgente } from '@/lib/assistente/conversas-agentes';
import type { PrismaClient } from '@prisma/client';
import { AGENTES, type AgenteId } from '@/lib/assistente/escritorio';
import { chamarGemini, chaveGemini } from './ia-gemini.service';
import {
  AGENTES_MASCULINOS, classificar, confirmacaoRegra, instrucaoEhConversa, respostaLocal, respostaSemEntender, type ContextoBatePapo,
} from '@/lib/assistente/bate-papo-agente';

// Escritório virtual (entrega 2): instruções gravadas e conversa com os agentes.
// As instruções ativas do agente e da "equipe" entram nos prompts de IA; as
// perguntas são respondidas com o histórico real do agente e o que já foi conversado.

export const EQUIPE = 'equipe';

/** Bloco de instruções para colar no prompt de IA de um agente (vazio se não houver). */
export async function instrucoesPara(prisma: PrismaClient, agente: string): Promise<string> {
  const rs = await prisma.agenteInstrucao.findMany({
    where: { ativa: true, agente: { in: [agente, EQUIPE] } }, orderBy: { created_at: 'asc' }, take: 40,
  }).catch(() => []);
  // Mural da equipe (06/10/2026): o que os colegas e o Rafael passaram entra no prompt de todos.
  const { muralPara } = await import('./equipe.service');
  const mural = await muralPara(prisma, agente);
  if (!rs.length) return mural;
  return `\n\n### Instruções da supervisão (siga sempre)\n${rs.map(r => `- ${r.texto}`).join('\n')}${mural}`;
}

export async function conversaDoAgente(prisma: PrismaClient, agente: string) {
  const [mensagens, instrucoes] = await Promise.all([
    prisma.agenteMensagem.findMany({ where: { agente }, orderBy: { created_at: 'desc' }, take: 60 }),
    prisma.agenteInstrucao.findMany({ where: { ativa: true, agente: { in: [agente, EQUIPE] } }, orderBy: { created_at: 'desc' } }),
  ]);
  return { mensagens: mensagens.reverse(), instrucoes };
}

const agenteInfo = (id: string) => AGENTES.find(a => a.id === id);

export async function falarComAgente(
  prisma: PrismaClient, agente: AgenteId, entrada: { tipo: 'INSTRUCAO' | 'PERGUNTA'; texto: string; equipe?: boolean }, user: { id: string; nome?: string },
) {
  const info = agenteInfo(agente)!;
  const texto = entrada.texto.trim().slice(0, 2000);

  // Bate-papo sem IA (pedido da Jessica, 03/12/2026): reconhece o tipo de mensagem e responde
  // na hora, com os dados reais do agente. Elogio marcado como instrução não vira regra.
  const intencao = classificar(texto);
  const { historicoAgente, montarEscritorio } = await import('./escritorio.service');
  const [jaConversado, eu, hist] = await Promise.all([
    prisma.agenteMensagem.count({ where: { agente } }),
    montarEscritorio(prisma).then(e => e.find(a => a.id === agente)).catch(() => undefined),
    historicoAgente(prisma, agente).catch(() => []),
  ]);
  const ctx: ContextoBatePapo = {
    nome: info.nome, status: eu?.status, numeros: eu?.numeros, sorteio: jaConversado + texto.length,
    ultimasAcoes: hist.slice(0, 4).map(h => `${h.em.slice(11, 16)} ${h.texto}`), equipe: !!entrada.equipe, masculino: AGENTES_MASCULINOS.has(agente),
  };
  const ehRegra = entrada.tipo === 'INSTRUCAO' && !instrucaoEhConversa(intencao);
  await prisma.agenteMensagem.create({ data: { agente, autor: 'JESSICA', tipo: ehRegra ? 'INSTRUCAO' : 'PERGUNTA', texto, criado_por: user.id } });

  let resposta: string;
  const local = ehRegra ? null : respostaLocal(intencao, texto, ctx);
  if (ehRegra) {
    await prisma.agenteInstrucao.create({ data: { agente: entrada.equipe ? EQUIPE : agente, texto, criado_por: user.id } });
    resposta = confirmacaoRegra(ctx);
  } else if (local) {
    resposta = local;
  } else if (!(await chaveGemini(prisma))) {
    // Plano B indisponível: o agente diz o que sabe responder.
    resposta = respostaSemEntender(ctx);
  } else {
    // Plano B: pergunta livre que o bate-papo local não reconheceu vai para a IA.
    const { parametrosAprovados } = await import('./assistente-ia.service');
    const [hist, escritorio, conversa, instr, aprendido] = await Promise.all([
      historicoAgente(prisma, agente), montarEscritorio(prisma), conversaDoAgente(prisma, agente), instrucoesPara(prisma, agente), parametrosAprovados(prisma),
    ]);
    const eu = escritorio.find(a => a.id === agente);
    const sistema = [
      `Você é ${info.nome}, agente do CRM Comercial da Prosystem Sistemas (sistemas para farmácias, padarias e varejo). Sua função: ${info.funcao}.`,
      'Quem fala com você é a Jessica, desenvolvedora e supervisora da equipe. É um bate-papo de trabalho, como no WhatsApp: responda em português do Brasil, em primeira pessoa, curto (1 a 3 frases), caloroso e natural, reagindo ao que ela disse; pode devolver uma pergunta. Não liste regras nem repita a mensagem dela entre aspas.',
      'Use apenas os dados abaixo. Se não souber, diga o que falta. Não invente números.',
      instr,
      aprendido,
      agente === 'mila' ? await import('@/lib/assistente/playbook-mila').then(m => m.playbookParaPrompt([], 20000)).catch(() => '') : '',
      (() => { const m = memoriaDoAgente(agente); return m.length ? `\n### O que você viveu e aprendeu com os colegas\n${m.slice(0, 8).map(x => `- ${x.texto}`).join('\n')}` : ''; })(),
      `\n### Seu dia\nStatus: ${eu?.status}. ${eu?.numeros.map(n => `${n.valor} ${n.rotulo}`).join(', ')}. ${eu?.observacao || ''}`,
      `\n### Suas últimas ações\n${hist.slice(0, 10).map(h => `- ${h.em.slice(0, 16).replace('T', ' ')}: ${h.texto}`).join('\n') || '- nenhuma ainda'}`,
      `\n### Equipe agora\n${escritorio.map(a => `- ${a.nome}: ${a.status}; ${a.numeros.map(n => `${n.valor} ${n.rotulo}`).join(', ')}`).join('\n')}`,
    ].join('\n');
    const historico = conversa.mensagens.slice(-12).map(m => `${m.autor === 'JESSICA' ? 'Jessica' : info.nome}: ${m.texto}`).join('\n');
    try {
      resposta = await chamarGemini(prisma, { sistema, partes: [{ text: `${historico}\n\nResponda à última mensagem da Jessica.` }], temperatura: 0.4, simples: true, agente: `conversa-${agente}` });
    } catch {
      resposta = respostaSemEntender(ctx); // IA fora: não deixa a conversa sem resposta
    }
  }
  const msg = await prisma.agenteMensagem.create({ data: { agente, autor: 'AGENTE', tipo: 'RESPOSTA', texto: resposta.slice(0, 4000) } });
  return { resposta: msg };
}

export async function desativarInstrucao(prisma: PrismaClient, id: string) {
  await prisma.agenteInstrucao.update({ where: { id }, data: { ativa: false } });
}
