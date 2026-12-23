import { describe, it, expect } from 'vitest';
import { pausaPedidaPeloCliente, DIAS_PAUSA_CLIENTE } from '../src/lib/assistente/sdr';

describe('pausa pedida pelo cliente (#107)', () => {
  it('vendeu ou fechou a loja', () => {
    for (const t of ['Vendi a farmácia mês passado', 'já fechamos a loja', 'Não sou mais dono da drogaria', 'nao temos mais a padaria']) expect(pausaPedidaPeloCliente(t)?.motivo, t).toBe('vendeu_loja');
  });
  it('ausente', () => {
    for (const t of ['Estou viajando, volto dia 10', 'to de férias até janeiro', 'estamos fora da cidade']) expect(pausaPedidaPeloCliente(t)?.motivo, t).toBe('ausente');
  });
  it('cliente vai chamar', () => {
    for (const t of ['Eu te chamo quando precisar', 'qualquer coisa eu te procuro', 'Quando eu decidir eu entro em contato', 'a gente retorna depois']) expect(pausaPedidaPeloCliente(t)?.motivo, t).toBe('cliente_vai_chamar');
  });
  it('não trava conversa normal', () => {
    for (const t of ['Pode me chamar amanhã', 'Quero ver a demonstração', 'Vendemos muito remédio controlado', 'Quanto custa?', 'te chamo no zap da loja?', '', null]) expect(pausaPedidaPeloCliente(t as any), String(t)).toBeNull();
  });
  it('prazos', () => {
    expect(DIAS_PAUSA_CLIENTE.vendeu_loja).toBeNull();
    expect(DIAS_PAUSA_CLIENTE.ausente).toBe(21);
  });
});
