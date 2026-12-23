import { describe, it, expect } from 'vitest';
import { deveGerarClienteNaAssinatura, montarDadosCliente, setupTotalDoContrato, clienteNasceuDoContrato, cnpjDigitos } from '../src/lib/cliente-do-contrato';

const ct = {
  id: 'ct1', numero_contrato: '58/2026', razao_social: 'FARMACIA TESTE LTDA', nome_fantasia: 'Farmácia Teste',
  cnpj: '12.345.678/0001-90', representante_telefone: '27999990000', representante_email: 'dono@teste.com',
  plano_contratado: 'Farma Plus', mensalidade: 380, valor_setup_total: null, valor_setup_entrada: 500,
  setup_parcelas: 3, valor_setup_parcela: 200, signed_at: new Date('2026-12-11T15:00:00Z'), created_at: new Date('2026-12-10T12:00:00Z'),
};

describe('cadastro do cliente a partir do contrato (cartão #127)', () => {
  it('só contrato NOVO sem cadastro ligado gera cliente na assinatura', () => {
    expect(deveGerarClienteNaAssinatura({ tipo_servico: 'NOVO' })).toBe(true);
    expect(deveGerarClienteNaAssinatura({ tipo_servico: null })).toBe(true);
    expect(deveGerarClienteNaAssinatura({ tipo_servico: 'TROCA_CNPJ' })).toBe(false);
    expect(deveGerarClienteNaAssinatura({ tipo_servico: 'NOVO', cliente_id: 'x' })).toBe(false);
  });

  it('setup total soma entrada + parcelas quando não há total', () => {
    expect(setupTotalDoContrato(ct)).toBe(1100);
    expect(setupTotalDoContrato({ ...ct, valor_setup_total: 900 })).toBe(900);
    expect(setupTotalDoContrato({})).toBeNull();
  });

  it('monta o cliente ATIVA com data de entrada na assinatura e sem chaves vazias', () => {
    const d = montarDadosCliente(ct, {}, 'Farmácia');
    expect(d).toMatchObject({
      nome: 'Farmácia Teste', razao_social: 'FARMACIA TESTE LTDA', cnpj: '12.345.678/0001-90', situacao: 'ATIVA',
      plano: 'Farma Plus', mensalidade_base: 380, valor_instalacao: 1100, segmento: 'Farmácia',
      telefone: '27999990000', email: 'dono@teste.com', observacoes: 'Cadastro gerado do contrato 58/2026.',
    });
    expect(d.data_entrada.toISOString()).toBe('2026-12-11T15:00:00.000Z');
    expect('codigo' in d).toBe(false);
    expect('grupo_tecnico' in d).toBe(false);
  });

  it('o que a gestão informa vale mais que o contrato', () => {
    const d = montarDadosCliente(ct, { codigo: '2300', telefone: '2733330000', segmento: 'Drogaria' }, 'Farmácia');
    expect(d).toMatchObject({ codigo: '2300', telefone: '2733330000', segmento: 'Drogaria' });
  });

  it('recuo só desativa o cadastro que nasceu do contrato', () => {
    const ligado = { ...ct, cliente_id: 'c1' };
    expect(clienteNasceuDoContrato({ id: 'c1', created_at: new Date('2026-12-11T15:00:05Z') }, ligado)).toBe(true);
    expect(clienteNasceuDoContrato({ id: 'c1', created_at: new Date('2026-08-27T10:00:00Z') }, ligado)).toBe(false); // cliente antigo
    expect(clienteNasceuDoContrato({ id: 'c2', created_at: new Date('2026-12-11T15:00:05Z') }, ligado)).toBe(false); // outro cadastro
  });

  it('CNPJ comparado só pelos dígitos', () => {
    expect(cnpjDigitos('12.345.678/0001-90')).toBe('12345678000190');
    expect(cnpjDigitos(null)).toBe('');
  });
});
