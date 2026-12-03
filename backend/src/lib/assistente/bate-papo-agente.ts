// Bate-papo da Jessica com os agentes do escritório SEM IA (pedido da Jessica, 03/12/2026).
// Reconhece o tipo de mensagem pelas palavras (elogio, agradecimento, saudação, pergunta sobre
// o dia, despedida, regra) e responde com frases variadas e dados reais do agente. Só a pergunta
// livre que não for reconhecida vai para a IA, como plano B (decidido no serviço).

export type Intencao = 'ELOGIO' | 'AGRADECIMENTO' | 'SAUDACAO' | 'DIA' | 'DESPEDIDA' | 'REGRA' | 'DESCONHECIDO';

export type ContextoBatePapo = {
  nome: string; // nome do agente
  status?: string;
  numeros?: { valor: number | string; rotulo: string }[];
  ultimasAcoes?: string[];
  sorteio?: number; // muda a cada mensagem, para não repetir a mesma frase
  equipe?: boolean; // regra para toda a equipe
  masculino?: boolean; // Rafael, Julio, Heitor...: concorda as palavras
};

/** Minúsculas, sem acento e sem pontuação repetida: base para reconhecer as palavras. */
export function normalizar(texto: string): string {
  return texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
}

const tem = (t: string, termos: (string | RegExp)[]) => termos.some(x => (typeof x === 'string' ? t.includes(x) : x.test(t)));

const ELOGIO = ['parabens', 'mandou bem', 'arrasou', 'arrasando', 'excelente trabalho', 'otimo trabalho', 'bom trabalho', 'muito bem', 'orgulho', 'grata surpresa', 'que orgulho', 'voce e demais', 'show de bola', 'sensacional', 'incrivel', 'reconhecer', 'mandando bem', 'top demais', 'ficou otimo', 'ficou perfeito', 'gostei muito', 'adorei'];
const AGRADECIMENTO = [/\bobrigad[ao]\b/, /\bvaleu\b/, /\bgrata\b/, /\bgrato\b/, 'agradeco'];
const SAUDACAO = [/^(oi|ola|opa|e ai|eai|hey|bom dia|boa tarde|boa noite|tudo bem|tudo bom)\b/];
const DESPEDIDA = [/^(tchau|ate amanha|ate mais|ate logo|boa semana|bom descanso|fui|bom fim de semana)\b/];
const DIA = ['como esta', 'como estao', 'como vai', 'como foi', 'o que voce fez', 'o que fez', 'o que ta fazendo', 'o que esta fazendo', 'resumo', 'novidade', 'status', 'como anda', 'seu dia', 'hoje', 'quantos', 'quantas', 'andamento'];
// Começo de frase típico de orientação (imperativo, "sempre", "nunca"...).
const REGRA_INICIO = /^(sempre|nunca|jamais|nao (faca|mande|chame|envie|pergunte|use|ofereca|responda|fale|insista)|a partir de agora|daqui (pra|para) frente|de agora em diante|quero que|preciso que|evite|priorize|lembre|faca|mande|use|ofereca|pergunte|responda|chame|envie|antes de|quando (o|a|um|uma) (cliente|lead)|se (o|a) (cliente|lead)|regra)/;
const REGRA_MEIO = ['a partir de agora', 'daqui pra frente', 'daqui para frente', 'de agora em diante', 'toda vez que', 'sempre que', 'nunca mais'];

export function classificar(texto: string): Intencao {
  const t = normalizar(texto);
  if (!t) return 'DESCONHECIDO';
  const pareceRegra = REGRA_INICIO.test(t) || tem(t, REGRA_MEIO);
  if (tem(t, ELOGIO) && !REGRA_INICIO.test(t)) return 'ELOGIO';
  if (pareceRegra) return 'REGRA';
  if (tem(t, DESPEDIDA)) return 'DESPEDIDA';
  if (tem(t, AGRADECIMENTO) && t.length < 80) return 'AGRADECIMENTO';
  if (tem(t, DIA)) return 'DIA';
  if (tem(t, SAUDACAO)) return t.length < 40 ? 'SAUDACAO' : 'DIA';
  return 'DESCONHECIDO';
}

/** Agentes homens (o resto do escritório é de mulheres). */
export const AGENTES_MASCULINOS = new Set(['luiz_felipe', 'zequinha', 'julio', 'rafael', 'heitor', 'otavio', 'gustavo']);

const escolher = <T,>(lista: T[], sorteio = 0): T => lista[Math.abs(Math.trunc(sorteio)) % lista.length];

function resumoNumeros(c: ContextoBatePapo): string {
  const ns = (c.numeros || []).filter(n => n.valor !== undefined && n.valor !== null && `${n.valor}` !== '');
  return ns.length ? ns.map(n => `${n.valor} ${n.rotulo}`).join(', ') : '';
}

/** Comentário sobre o assunto do elogio, a partir das palavras que ela usou. */
function ganchoDoElogio(t: string): string {
  if (tem(t, ['fechou', 'vendeu', 'venda', 'contrato', 'assinou'])) return 'Venda fechada é a melhor notícia do dia!';
  if (tem(t, ['plus', 'upgrade', 'plano'])) return 'E a cliente ainda querendo subir de plano, que demais!';
  if (tem(t, ['apresentacao', 'demonstracao', 'demo'])) return 'Cliente pedindo apresentação é sinal de que a mensagem chegou certinho.';
  if (tem(t, ['e-mail', 'email'])) return 'Que bom saber que o e-mail fez efeito!';
  if (tem(t, ['cliente'])) return 'Cliente feliz é tudo pra mim.';
  if (tem(t, ['lead', 'contato'])) return 'Fico feliz que o contato rendeu!';
  return '';
}

/**
 * Resposta pronta, sem IA, para a mensagem da Jessica. Devolve null quando não reconhece
 * (aí o serviço tenta a IA, se houver; senão usa respostaSemEntender).
 */
export function respostaLocal(intencao: Intencao, texto: string, c: ContextoBatePapo): string | null {
  const s = c.sorteio || 0;
  const t = normalizar(texto);
  const nums = resumoNumeros(c);
  const o = c.masculino ? 'o' : 'a';
  switch (intencao) {
    case 'ELOGIO': {
      const abre = escolher(['Ahh, Jessica, que alegria ler isso! 🥰', `Nossa, fiquei tod${o} feliz agora! 😍`, 'Obrigada, Jessica! Isso me deixa muito contente. 💙', 'Que notícia boa! Obrigada pelo carinho. 🥹'], s);
      const gancho = ganchoDoElogio(t);
      const segue = escolher([
        nums ? `Isso me dá gás pra seguir: hoje estou com ${nums}.` : 'Isso me dá gás pra seguir firme!',
        'Vou continuar caprichando assim.',
        'Me conta depois como foi a apresentação?',
        'Bora pra próxima! 💪',
      ], s + 1);
      return [abre, gancho, segue].filter(Boolean).join(' ');
    }
    case 'AGRADECIMENTO':
      return escolher(['Imagina, Jessica! Tô aqui pra isso. 😊', 'De nada! Qualquer coisa é só chamar.', 'Eu que agradeço! 💙', 'Por nada! Precisando, me chama.'], s);
    case 'SAUDACAO': {
      const abre = escolher(['Oi, Jessica! 😊', 'Olá, Jessica! Que bom te ver por aqui.', 'Oi! Tudo ótimo por aqui.', 'Oii, Jessica!'], s);
      const fecha = nums ? `Hoje estou com ${nums}. Quer saber de algo?` : 'Em que posso te ajudar?';
      return `${abre} ${fecha}`;
    }
    case 'DIA': {
      const linhas = [escolher(['Te conto! 😊', 'Bora lá:', 'Aqui vai o meu dia:'], s)];
      if (c.status) linhas.push(`Agora estou ${c.status === 'parado' ? 'em pausa' : c.status === 'desligado' ? `desligad${o}` : c.status}.`);
      if (nums) linhas.push(`Números de hoje: ${nums}.`);
      const acoes = (c.ultimasAcoes || []).slice(0, 4);
      linhas.push(acoes.length ? `Minhas últimas ações:\n${acoes.map(a => `• ${a}`).join('\n')}` : 'Ainda não registrei nenhuma ação hoje.');
      linhas.push(escolher(['Quer que eu detalhe alguma?', 'Algo que você queira que eu mude?', 'Qualquer dúvida, me pergunta!'], s + 1));
      return linhas.join('\n');
    }
    case 'DESPEDIDA':
      return escolher(['Até mais, Jessica! Bom descanso. 👋', 'Tchau! Sigo por aqui cuidando de tudo. 😊', 'Até! Qualquer coisa me chama.'], s);
    case 'REGRA':
      return escolher([
        'Entendi! Se quiser que isso vire regra fixa pra mim, marque "Dar instrução" e manda de novo que eu passo a seguir sempre. 😉',
        'Boa! Pra eu guardar isso como regra, é só mandar pelo "Dar instrução".',
      ], s);
    default:
      return null;
  }
}

/** Confirmação de regra gravada, nas palavras do agente (sem repetir a frase dela entre aspas). */
export function confirmacaoRegra(c: ContextoBatePapo): string {
  const s = c.sorteio || 0;
  if (c.equipe) return escolher(['Combinado, Jessica! Já passei pra toda a equipe e todo mundo segue a partir de agora. 👥', 'Fechado! Vale pra equipe inteira desde já. 💪'], s);
  return escolher([
    'Combinado, Jessica! A partir de agora sigo isso em todas as minhas conversas. 💪',
    'Entendido! Já entra nas minhas regras e vale desde agora. 👍',
    'Pode deixar! Vou seguir assim daqui pra frente.',
    'Fechado! Isso passa a valer pra mim a partir de agora. 😉',
  ], s);
}

/** Quando nem as frases prontas nem a IA dão conta: o agente diz o que sabe responder. */
export function respostaSemEntender(c: ContextoBatePapo): string {
  return escolher([
    `Hmm, essa eu não sei te responder sozinh${c.masculino ? 'o' : 'a'}, Jessica. Posso te contar como está meu dia, minhas últimas ações ou guardar uma regra nova (é só usar "Dar instrução").`,
    `Não consegui entender essa. Me pergunta "como está seu dia?" ou "o que você fez hoje?" que eu te conto tudo.`,
  ], c.sorteio || 0);
}

/** Na aba "Dar instrução": elogio, agradecimento, saudação e despedida são conversa, não regra. */
export function instrucaoEhConversa(intencao: Intencao): boolean {
  return intencao === 'ELOGIO' || intencao === 'AGRADECIMENTO' || intencao === 'SAUDACAO' || intencao === 'DESPEDIDA';
}
