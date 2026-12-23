import { describe, it, expect } from 'vitest';
import { anotarErro, iasSemCredito, type ErrosDoDia } from '../src/lib/ia-erros';

describe('aviso de IA sem crédito (#99)', () => {
  it('junta as falhas de crédito e chave por IA', () => {
    const d: ErrosDoDia = {};
    const t = new Date('2026-12-22T15:00:00Z');
    anotarErro(d, 'rafael', 'gemini', 'Gemini sem crédito: a chave é de um projeto com cobrança pré-paga (HTTP 402).', t);
    anotarErro(d, 'caroline', 'gemini', 'HTTP 402 billing', t);
    anotarErro(d, 'caroline', 'openai', 'Sem crédito na OpenAI (insufficient_quota, HTTP 429).', t);
    anotarErro(d, 'caroline', 'openrouter', 'HTTP 429 rate limit', t);
    anotarErro(d, 'julio', 'grok', 'A chave da IA é inválida (HTTP 401)', t);
    const r = iasSemCredito(d);
    expect(r.map(x => `${x.provedor}:${x.motivo}:${x.n}`)).toEqual(['gemini:sem_credito:2', 'openai:sem_credito:1', 'grok:chave_invalida:1']);
    expect(r[0].nome).toBe('Gemini');
  });
  it('limite por minuto não é falta de crédito', () => {
    const d: ErrosDoDia = {};
    anotarErro(d, 'x', 'openrouter', 'HTTP 429 too many requests', new Date());
    expect(iasSemCredito(d)).toEqual([]);
  });
});
