import { describe, it, expect } from 'vitest';
import {
  tokenPropostaUpgrade, vendaDoToken, urlPropostaUpgrade, nivelDoPlano, linhaDoCliente,
  beneficiosDoUpgrade, pagamentoMaoDeObra, montarPropostaUpgrade, videosDoUpgrade,
} from '../src/lib/proposta-upgrade';

const S = 'segredo-teste';

describe('proposta de upgrade', () => {
  it('link assinado abre só a própria venda', () => {
    const t = tokenPropostaUpgrade('cmabc123def456', S);
    expect(vendaDoToken(t, S)).toBe('cmabc123def456');
    expect(vendaDoToken(t.replace('cmabc123def456', 'cmabc123def457'), S)).toBeNull();
    expect(vendaDoToken(t, 'outro-segredo')).toBeNull();
    expect(vendaDoToken('lixo', S)).toBeNull();
  });

  it('url pública no frontend, sem /api, com o nome da loja', () => {
    expect(urlPropostaUpgrade('https://comercial.prosystemnet.com/api/', 'id.sig', 'FPB Araguaína II'))
      .toBe('https://comercial.prosystemnet.com/u/id.sig/fpb-araguaina-ii');
  });

  it('lê nível e linha do plano', () => {
    expect(nivelDoPlano('Farma Pro')).toBe('Pro');
    expect(nivelDoPlano('Plus')).toBe('Plus');
    expect(nivelDoPlano('Loja Basic')).toBe('Basic');
    expect(linhaDoCliente({ plano: 'Farma Pro' })).toBe('farma');
    expect(linhaDoCliente({ nome: 'Drogaria Central' })).toBe('farma');
    expect(linhaDoCliente({ plano: 'Pro', nome: 'Padaria Bom Pão' })).toBe('loja');
  });

  it('Pro → Plus traz só recursos do Plus (com biometria e perda de vendas)', () => {
    const b = beneficiosDoUpgrade('farma', 'Pro', 'Plus').map(x => x.recurso);
    expect(b).toEqual(expect.arrayContaining(['Fluxo de caixa', 'DRE', 'Dashboard', 'Leitor biométrico', 'Indicador de perda de vendas', 'Clientes de uso contínuo', 'Atenção farmacêutica']));
    expect(b).not.toContain('Conferência cega e auditoria');
    expect(beneficiosDoUpgrade('loja', 'Pro', 'Plus').map(x => x.recurso)).toContain('Controle de mesas');
    expect(beneficiosDoUpgrade('loja', 'Pro', 'Plus').map(x => x.recurso)).not.toContain('Clientes de uso contínuo');
  });

  it('Basic → Plus soma os degraus', () => {
    const b = beneficiosDoUpgrade('farma', 'Basic', 'Plus').map(x => x.recurso);
    expect(b).toContain('Conferência cega e auditoria');
    expect(b).toContain('PBM, SNGPC e prescritores');
    expect(b).toContain('DRE');
  });

  it('vídeos de farmácia não aparecem para loja', () => {
    expect(videosDoUpgrade('loja', 'Pro', 'Plus').some(v => /farmácia|Uso Contínuo/.test(v.titulo))).toBe(false);
    expect(videosDoUpgrade('farma', 'Pro', 'Plus').length).toBeGreaterThan(2);
  });

  it('mão de obra parcelada e com entrada', () => {
    expect(pagamentoMaoDeObra({ valor_venda: 600, setup_forma: 'PARCELADO', setup_parcelas: 3 }))
      .toMatchObject({ total: 600, entrada: 0, parcelas: 3, valorParcela: 200 });
    expect(pagamentoMaoDeObra({ valor_venda: 600, setup_forma: 'ENTRADA_PARCELAS', setup_entrada: 100, setup_parcelas: 2 }))
      .toMatchObject({ entrada: 100, parcelas: 2, valorParcela: 250 });
  });

  it('monta a página: mensalidade + R$ 80 e nada de CPF', () => {
    const d = montarPropostaUpgrade(
      { plano_anterior: 'Pro', plano_novo: 'Plus', mensalidade_anterior: 300, acrescimo_mensal: 80, mensalidade_nova: 380, valor_venda: 500, setup_parcelas: 2, status: 'PENDENTE', created_at: '2026-12-17T12:00:00Z', autorizador_cpf: '000' },
      { nome: 'FPB ARAGUAINA II', plano: 'Farma Pro', cnpj: '29311091000168', cpf_responsavel: '000', data_entrada: '2018-03-02' },
      { nome: 'Jessica Cardoso', telefone: '27 99752-1370' },
    );
    expect(d.planoAtual).toBe('Farma Pro');
    expect(d.planoNovo).toBe('Farma Plus');
    expect(d.acrescimo).toBe(80);
    expect(d.maoDeObra.valorParcela).toBe(250);
    expect(d.loja.cnpj).toBe('29.311.091/0001-68');
    expect(d.loja.clienteDesde).toBe(2018);
    expect(JSON.stringify(d)).not.toContain('cpf');
    expect(d.comparativo.find(r => r.recurso === 'DRE')).toEqual({ recurso: 'DRE', atual: false, novo: true });
  });
});
