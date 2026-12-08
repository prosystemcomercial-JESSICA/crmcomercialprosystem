import { describe, it, expect } from 'vitest';
import { doTecnico, ehTecnicoDoCard, tecnicosDoCard } from '../src/lib/implantacao/apoio';

describe('técnico de apoio no card', () => {
  it('o responsável e o apoio trabalham no card; outro técnico não', () => {
    const card = { tecnico_id: 'lucas', tecnico_apoio_id: 'felipe' };
    expect(ehTecnicoDoCard(card, 'lucas')).toBe(true);
    expect(ehTecnicoDoCard(card, 'felipe')).toBe(true);
    expect(ehTecnicoDoCard(card, 'outro')).toBe(false);
    expect(ehTecnicoDoCard({ tecnico_id: null, tecnico_apoio_id: null }, null)).toBe(false);
    expect(ehTecnicoDoCard(null, 'lucas')).toBe(false);
  });
  it('avisos vão para os dois, sem repetir e sem vazio', () => {
    expect(tecnicosDoCard({ tecnico_id: 'lucas', tecnico_apoio_id: 'felipe' })).toEqual(['lucas', 'felipe']);
    expect(tecnicosDoCard({ tecnico_id: 'lucas', tecnico_apoio_id: null })).toEqual(['lucas']);
    expect(tecnicosDoCard({ tecnico_id: 'lucas', tecnico_apoio_id: 'lucas' })).toEqual(['lucas']);
    expect(tecnicosDoCard({})).toEqual([]);
  });
  it('filtro do quadro pega o card pelo responsável ou pelo apoio', () => {
    expect(doTecnico('felipe')).toEqual({ OR: [{ tecnico_id: 'felipe' }, { tecnico_apoio_id: 'felipe' }] });
  });
});
