import { describe, it, expect } from 'vitest';
import { filtroQuadro, desdeQuadro, CORTE_PORTAL } from '../src/lib/implantacao/portal';

describe('Quadro mostra todo card aberto, de qualquer idade', () => {
  it('janela de 60 dias OU card aberto, sempre depois do recomeço do portal', () => {
    const agora = new Date('2026-12-08T15:00:00Z').getTime();
    const f: any = filtroQuadro(agora);
    expect(f.AND[0]).toEqual({ data_assinatura: { gte: CORTE_PORTAL } });
    expect(f.AND[1].OR[0]).toEqual({ data_assinatura: { gte: desdeQuadro(agora) } });
    expect(f.AND[1].OR[1]).toMatchObject({ concluida_fila_em: null, data_conclusao: null, status: { not: 'CANCELADA' } });
  });
});
