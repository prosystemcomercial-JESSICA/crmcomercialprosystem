import { describe, expect, it } from 'vitest';
import {
  enderecoTermo, gerarTermoAditivoFiscalPdf, nomeArquivoTermoFiscal, numeroTermo, proximoNumeroTermo,
} from '@/lib/termo-aditivo-fiscal-pdf';

describe('termo aditivo do Pacote Fiscal', () => {
  it('numera no formato do modelo (01/2026)', () => {
    expect(numeroTermo(1, 2026)).toBe('01/2026');
    expect(numeroTermo(12, 2026)).toBe('12/2026');
  });

  it('próximo número é sequencial dentro do ano e recomeça no ano novo', () => {
    const nomes = [
      'Termo_Aditivo_Fiscal_12_2026 A LTDA.pdf',
      'Termo_Aditivo_Fiscal_14_2026 B LTDA.pdf',
      'Termo_Aditivo_Fiscal_07_2025 C LTDA.pdf',
      'Contrato_56_2026 GARCIA.pdf',
    ];
    expect(proximoNumeroTermo(nomes, 2026)).toBe(15);
    expect(proximoNumeroTermo(nomes, 2027)).toBe(1);
  });

  it('2026 começa no 12 (01 a 11 foram feitos à mão)', () => {
    expect(proximoNumeroTermo([], 2026)).toBe(12);
    expect(proximoNumeroTermo(['Termo_Aditivo_Fiscal_01_2026 A LTDA.pdf'], 2026)).toBe(12);
  });

  it('nome do arquivo tem número, ano e razão social sem caracteres proibidos', () => {
    expect(nomeArquivoTermoFiscal(2, 2026, 'Drogaria / Teste: Ltda')).toBe('Termo_Aditivo_Fiscal_02_2026 DROGARIA TESTE LTDA.pdf');
  });

  it('endereço em uma linha, como no modelo', () => {
    expect(enderecoTermo({ endereco: 'Av. Expedito Garcia', numero_endereco: '02', bairro: 'Campo Grande', cidade: 'Cariacica', estado: 'ES', cep: '29.146-201' }))
      .toBe('AV. EXPEDITO GARCIA, N° 02, CAMPO GRANDE, CARIACICA, ES, CEP: 29.146-201');
  });

  it('gera um PDF', async () => {
    const pdf = await gerarTermoAditivoFiscalPdf({
      numero: 1, ano: 2026, data: new Date('2026-12-15T12:00:00-03:00'),
      razao_social: 'Empresa Teste Ltda', cnpj: '00.000.000/0001-91', valor_mensal: 100,
      autorizador_nome: 'Fulano de Tal', autorizador_cpf: '000.000.001-91',
    });
    expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
    expect(pdf.length).toBeGreaterThan(5000);
  });
});
