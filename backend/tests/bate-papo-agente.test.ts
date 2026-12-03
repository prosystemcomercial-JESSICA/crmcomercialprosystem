import { describe, expect, it } from 'vitest';
import { classificar, confirmacaoRegra, instrucaoEhConversa, respostaLocal, respostaSemEntender } from '../src/lib/assistente/bate-papo-agente';

const PARABENS = 'Mila, gostaria de te reconhecer e te dar os parabéns! Hoje tive a grata surpresa de uma cliente solicitando uma apresentação do Plano Plus, a partir do e-mail que você enviou para ela.';

describe('bate-papo dos agentes sem IA', () => {
  it('parabéns é elogio, não regra (caso da Mila em 03/12)', () => {
    expect(classificar(PARABENS)).toBe('ELOGIO');
    expect(instrucaoEhConversa('ELOGIO')).toBe(true);
    const r = respostaLocal('ELOGIO', PARABENS, { nome: 'Mila', sorteio: 0 })!;
    expect(r).not.toMatch(/Anotado|Vou seguir sempre/);
    expect(r).toMatch(/subir de plano|apresentação|Venda/);
  });

  it('reconhece regra, saudação, agradecimento, despedida e pergunta sobre o dia', () => {
    expect(classificar('Sempre ofereça demonstração no fim da resposta')).toBe('REGRA');
    expect(classificar('Não chame o cliente no mesmo dia')).toBe('REGRA');
    expect(classificar('A partir de agora, priorize farmácias')).toBe('REGRA');
    expect(classificar('Oi Mila!')).toBe('SAUDACAO');
    expect(classificar('Obrigada!')).toBe('AGRADECIMENTO');
    expect(classificar('Tchau, até amanhã')).toBe('DESPEDIDA');
    expect(classificar('Como foi seu dia?')).toBe('DIA');
    expect(classificar('Parabéns, continue sempre assim')).toBe('ELOGIO');
    expect(classificar('qual o CNPJ da farmácia X?')).toBe('DESCONHECIDO');
  });

  it('resposta do dia usa números e ações reais', () => {
    const r = respostaLocal('DIA', 'como está?', { nome: 'Mila', status: 'trabalhando', numeros: [{ valor: 3, rotulo: 'contatos' }], ultimasAcoes: ['10:00 falou com a Farmácia A'] })!;
    expect(r).toContain('3 contatos');
    expect(r).toContain('Farmácia A');
  });

  it('concorda o gênero e varia as frases', () => {
    expect(respostaSemEntender({ nome: 'Rafael', masculino: true })).toMatch(/sozinho|entender/);
    const varias = new Set([0, 1, 2, 3].map(s => confirmacaoRegra({ nome: 'Mila', sorteio: s })));
    expect(varias.size).toBeGreaterThan(2);
    expect(respostaLocal('DESCONHECIDO', 'x', { nome: 'Mila' })).toBeNull();
  });
});
