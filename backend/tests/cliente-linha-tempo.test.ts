import { describe, it, expect } from 'vitest';
import { montarLinhaDoTempo, resumo360, variacoesTelefone } from '../src/lib/cliente-linha-tempo';

const agora = new Date('2026-12-22T12:00:00Z');

describe('linha do tempo do cliente', () => {
  const dados = {
    cliente: { situacao: 'ATIVA', segmento: 'Farmácia', data_entrada: '2024-12-01', mensalidade_base: 300, apresentou_plus: false, conhece_dashboard: true, conhece_mensageria: false, conhece_gerencial: true, conhece_atencao_farma: false },
    casos: [{ status: 'EXECUTANDO', motivo_principal: 'Preço', created_at: '2026-12-10' }, { status: 'FINALIZADO', created_at: '2026-01-10' }],
    vendas: [{ status: 'CONFIRMADA', plano_anterior: 'Pro', plano_novo: 'Plus', valor_venda: 450, created_at: '2026-11-01' }, { status: 'PENDENTE', descricao_servico: 'Pacote fiscal', created_at: '2026-12-15' }],
    pesquisas: [{ nota_geral: 2, created_at: '2026-10-01' }],
    conversas: [{ id: 'c1', contato_nome: 'Ana', ultima_em: '2026-12-20T10:00:00Z', ultima_direcao: 'ENTRADA', ultima_texto: 'Bom dia', total: 12 }],
    contratos: [{ numero_contrato: '10/2024', plano_contratado: 'Farma Pro', mensalidade: 300, status: 'ASSINADO', data_contrato: '2024-12-01' }],
    eventos: [{ titulo: 'Cliente reativado', created_at: 'data-invalida' }],
  };

  it('ordena do mais novo para o mais antigo e ignora data inválida', () => {
    const itens = montarLinhaDoTempo(dados as any);
    expect(itens[0].tipo).toBe('conversa');
    expect(itens.map(i => i.em)).toEqual([...itens.map(i => i.em)].sort().reverse());
    expect(itens.find(i => i.tipo === 'evento')).toBeUndefined();
  });

  it('marca alerta em caso aberto e nota baixa', () => {
    const itens = montarLinhaDoTempo(dados as any);
    expect(itens.filter(i => i.tipo === 'churn' && i.alerta)).toHaveLength(1);
    expect(itens.find(i => i.tipo === 'pesquisa')?.alerta).toBe(true);
  });

  it('resume pendências, oportunidades e tempo de casa', () => {
    const r = resumo360(dados as any, agora);
    expect(r.meses_de_casa).toBe(24);
    expect(r.adicionais_confirmados).toBe(1);
    expect(r.dias_sem_contato).toBe(2);
    expect(r.pendencias).toEqual(expect.arrayContaining(['1 caso(s) de churn aberto(s)', '1 venda(s) adicional(is) pendente(s)', 'Pesquisa de satisfação com nota baixa']));
    expect(r.oportunidades).toEqual(['Plano Plus ainda não apresentado', 'Não conhece a mensageria', 'Não conhece a Atenção Farmacêutica']);
  });

  it('cliente inativo não recebe oportunidade', () => {
    expect(resumo360({ cliente: { situacao: 'INATIVA' } } as any, agora).oportunidades).toEqual([]);
  });

  it('gera variações do telefone', () => {
    const v = variacoesTelefone('(27) 99752-1370');
    expect(v).toEqual(expect.arrayContaining(['5527997521370', '27997521370', '552797521370']));
    expect(variacoesTelefone('123')).toEqual([]);
  });
});
