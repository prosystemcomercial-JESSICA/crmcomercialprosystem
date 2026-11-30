import { describe, it, expect } from 'vitest';
import { MOTIVOS_SAIDA, categoriaDoCliente } from '../src/lib/motivos-saida';
import { categoriaSaida, montarRankingSaida } from '../src/lib/relatorio-retencao';
import { montarAgendaCs } from '../src/lib/assistente/mila-agenda';

describe('Motivo de saída em lista fechada (30/11/2026)', () => {
  it('a lista usa as mesmas categorias que o relatório deduz do texto', () => {
    for (const t of ['Fechou a loja', 'loja vendida', 'migrou para a rede', 'indicação da contabilidade', 'inadimplência', 'sem motivo', 'qualquer coisa'])
      expect(MOTIVOS_SAIDA as readonly string[]).toContain(categoriaSaida(t));
  });

  it('categoria escolhida vale; sem ela (registro antigo), deduz do texto; valor estranho é ignorado', () => {
    expect(categoriaDoCliente({ motivo_categoria: 'Preço', motivo_inativacao: 'fechou a loja' })).toBe('Preço');
    expect(categoriaDoCliente({ motivo_categoria: null, motivo_inativacao: 'Fechou a loja' })).toBe('Fechou a loja / encerrou');
    expect(categoriaDoCliente({ motivo_categoria: 'inventada', motivo_inativacao: '' })).toBe('Não informou o motivo');
  });

  it('o ranking do Relatório de Retenção usa a categoria da lista quando existe', () => {
    const r = montarRankingSaida([{ origem: 'BASE', texto: 'saiu', categoria: 'Preço', resultado: 'PERDIDO', mrr: 100 }]);
    expect(r.ranking[0].categoria).toBe('Preço');
  });

  it('a agenda da Mila trata "Não informou o motivo" da lista como saída sem motivo', () => {
    const agora = new Date('2026-11-30T12:00:00Z');
    const s = montarAgendaCs({ implantacoes: [], emAtencao: [], casos: [], ativos: [], inativos: [
      { nome: 'A', motivo: 'cliente não quis dizer', categoria: 'Não informou o motivo', inativado_em: new Date('2026-11-25') },
      { nome: 'B', motivo: '', categoria: 'Preço', inativado_em: new Date('2026-11-25') },
    ] }, agora).find(x => x.id === 'sem_motivo')!;
    expect(s.itens.map(i => i.cliente)).toEqual(['A']);
  });
});
