import { describe, it, expect } from 'vitest';
import { etapaFunilDe, completarEtapaFunil } from '../src/lib/etapa-funil';

describe('etapa do funil derivada da etapa comercial (#120)', () => {
  it('traduz as etapas', () => {
    expect(etapaFunilDe('NOVO_LEAD')).toBe('PROSPECCAO');
    expect(etapaFunilDe('EM_ATENDIMENTO')).toBe('PROSPECCAO');
    expect(etapaFunilDe('QUALIFICADO')).toBe('QUALIFICACAO');
    expect(etapaFunilDe('PROPOSTA_ENVIADA')).toBe('PROPOSTA');
    expect(etapaFunilDe('PROPOSTA_A_GERAR')).toBe('PROPOSTA');
    expect(etapaFunilDe('EM_NEGOCIACAO')).toBe('NEGOCIACAO');
    expect(etapaFunilDe('FECHADO')).toBe('FECHAMENTO');
    expect(etapaFunilDe('FUP_NUTRICAO')).toBe('REATIVACAO');
    expect(etapaFunilDe('NOVO_LEAD', 'PERDIDO')).toBe('PERDIDO');
    expect(etapaFunilDe('EM_ATENDIMENTO', 'GANHO')).toBe('FECHAMENTO');
    expect(etapaFunilDe(null)).toBe('PROSPECCAO');
  });
  it('completa a gravação só quando a etapa do funil não veio', () => {
    expect(completarEtapaFunil({ etapa_comercial: 'QUALIFICADO' } as any)).toEqual({ etapa_comercial: 'QUALIFICADO', etapa_funil: 'QUALIFICACAO' });
    expect(completarEtapaFunil({ etapa_comercial: 'FECHADO', etapa_funil: 'FECHAMENTO', status: 'GANHO' } as any)?.etapa_funil).toBe('FECHAMENTO');
    expect(completarEtapaFunil({ etapa_comercial: 'PERDIDO', etapa_funil: 'X' } as any)?.etapa_funil).toBe('X');
    expect(completarEtapaFunil({ nome: 'a' } as any)).toEqual({ nome: 'a' });
    expect(completarEtapaFunil({ etapa_comercial: { set: 'EM_NEGOCIACAO' } } as any)?.etapa_funil).toBe('NEGOCIACAO');
  });
});
