import { describe, it, expect } from 'vitest';
import { ROTAS_PUBLICAS, ehRotaPublica } from '@/lib/rotas-publicas';

// Confere a lista de rotas públicas (lib/rotas-publicas.ts) contra as rotas que o CRM registra de verdade
// (23/12/2026, cartão #93). O modelo da rota (ex.: '/p/:token') serve de endereço: ':token' não tem barra.

describe('rotas públicas x rotas reais do CRM', () => {
  it('cada regra abre ao menos uma rota real, e nenhum dado interno ficou público', async () => {
    const { listarRotasDoCrm } = await import('./helpers/rotas-do-crm');
    const rotas = await listarRotasDoCrm();
    expect(rotas.length).toBeGreaterThan(500);

    // /health e /licenca ficam no server.ts, fora dos módulos de rota.
    const doServer = [{ metodo: 'GET', url: '/health' }, { metodo: 'GET', url: '/licenca' }];
    const todas = [...rotas, ...doServer];
    const semUso = ROTAS_PUBLICAS.filter(r =>
      !todas.some(x => (!r.metodos || r.metodos.includes(x.metodo)) && r.padrao.test(x.url)));
    expect(semUso.map(r => r.motivo)).toEqual([]);

    const abertas = rotas.filter(r => ehRotaPublica(r.metodo, r.url)).map(r => `${r.metodo} ${r.url}`);
    const internas = abertas.filter(a => !a.includes(' /publico/')
      && /\/(clientes|comissoes|implantacoes|leads\/(?!webhook)|metas|etiquetas|kb|usuarios|financeiro|ceo|contratos)/.test(a));
    expect(internas).toEqual([]);
  }, 180_000);

  it('os PDFs do contrato e do termo de renegociação exigem login (o front baixa com o token)', () => {
    expect(ehRotaPublica('GET', '/contratos-comerciais/abc/pdf')).toBe(false);
    expect(ehRotaPublica('GET', '/casos-churn/abc/renegociacao/pdf')).toBe(false);
  });
});
