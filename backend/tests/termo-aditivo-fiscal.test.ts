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

describe('termos aditivos no módulo Contratos', () => {
  it('lista o termo com a assinatura e guarda a cópia assinada sem confundir com o termo original', async () => {
    const { listarTermosFiscais, guardarTermoAssinado, termoFiscalDaVenda } = await import('@/services/termo-aditivo-fiscal.service');
    const docs: any[] = [{
      id: 'd1', cliente_id: 'c1', nome: 'Termo_Aditivo_Fiscal_12_2026 DROGARIA X LTDA.pdf',
      descricao: 'Termo aditivo 12/2026 · Pacote de Arquivos Fiscais [venda:v1]', created_at: new Date('2026-12-16'), enviado_por_nome: 'CRM',
    }];
    const fake: any = {
      clienteDocumento: {
        findMany: async () => [...docs].sort((a, b) => b.created_at - a.created_at),
        findFirst: async ({ where }: any) => docs.find(d => d.cliente_id === where.cliente_id && d.descricao.includes(where.descricao.contains)) || null,
        create: async ({ data }: any) => { const d = { id: `d${docs.length + 1}`, created_at: new Date('2026-12-17'), ...data }; docs.push(d); return d; },
      },
      vendaAdicional: {
        findUnique: async () => ({ cliente_id: 'c1' }),
        findMany: async () => [{ id: 'v1', acrescimo_mensal: 80, valor_venda: null, vendedor_nome: 'Ana', autorizador_nome: 'Fulano de Tal', etapa: 'ACEITO', status: 'PENDENTE', cliente: { razao_social: 'DROGARIA X LTDA' } }],
      },
    };
    let lista = await listarTermosFiscais(fake);
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ numero: '12/2026', cliente: 'DROGARIA X LTDA', valor_mensal: 80, assinado: null });

    const ass = await guardarTermoAssinado(fake, 'v1', { conteudo: Buffer.from('%PDF'), mime_type: 'application/pdf' }, { nome: 'Jessica' });
    expect(ass.nome).toBe('Termo_Assinado_Fiscal_12_2026 DROGARIA X LTDA.pdf');
    lista = await listarTermosFiscais(fake);
    expect(lista).toHaveLength(1);
    expect(lista[0].assinado?.nome).toBe(ass.nome);
    // A cópia assinada não pode ser tomada pelo termo original da venda.
    expect((await termoFiscalDaVenda(fake, 'v1'))?.id).toBe('d1');
  });
});
