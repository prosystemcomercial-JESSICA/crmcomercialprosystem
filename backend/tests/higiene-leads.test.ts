import { describe, it, expect } from 'vitest';
import {
  classificarLead, escolherDuplicados, numeroFalso, ordenarPorPontuacao, perfilDoLead, pontuacaoFila, whatsappDoLead,
  type ContextoHigiene, type LeadHigiene,
} from '../src/lib/higiene-leads';
import { montarResumoLeads } from '../src/lib/leads-resumo';

const AGORA = new Date('2026-12-23T12:00:00-03:00');
const lead = (x: Partial<LeadHigiene> = {}): LeadHigiene => ({
  id: x.id || 'l1', nome: 'Drogaria Boa Saúde', segmento: 'Farmácia', responsavel_telefone: '(27) 99888-7766',
  created_at: new Date('2026-12-01T12:00:00-03:00'), etapa_comercial: 'NOVO_LEAD', ...x,
});
const ctx = (x: Partial<ContextoHigiene> = {}): ContextoHigiene => ({
  telefonesClientes: new Set(), cnpjsClientes: new Set(), numerosSemWhatsapp: new Set(), duplicadoDe: new Map(), ...x,
});

describe('classificarLead', () => {
  it('lead bom fica em Novo lead', () => {
    expect(classificarLead(lead(), ctx())).toBeNull();
  });
  it('telefone ou CNPJ de cliente ativo = já é cliente (vem antes de tudo)', () => {
    expect(classificarLead(lead(), ctx({ telefonesClientes: new Set(['98887766']) }))?.motivo).toBe('JA_CLIENTE');
    expect(classificarLead(lead({ cnpj: '11.222.333/0001-81', responsavel_telefone: null }), ctx({ cnpjsClientes: new Set(['11222333000181']) }))?.motivo).toBe('JA_CLIENTE');
  });
  it('duplicado leva o nome do lead que fica', () => {
    const v = classificarLead(lead(), ctx({ duplicadoDe: new Map([['l1', { id: 'l0', nome: 'Drogaria Boa Saúde', por: 'telefone' }]]) }));
    expect(v?.motivo).toBe('DUPLICADO');
    expect(v?.texto).toContain('Drogaria Boa Saúde');
  });
  it('sem telefone, número falso, só fixo ou WhatsApp recusado = sem WhatsApp', () => {
    expect(classificarLead(lead({ responsavel_telefone: null, telefone: null }), ctx())?.motivo).toBe('SEM_WHATSAPP');
    expect(classificarLead(lead({ responsavel_telefone: '(11) 99999-9999' }), ctx())?.texto).toContain('falso');
    expect(classificarLead(lead({ responsavel_telefone: '(27) 3222-1100' }), ctx())?.texto).toContain('fixo');
    expect(classificarLead(lead(), ctx({ numerosSemWhatsapp: new Set(['98887766']) }))?.motivo).toBe('SEM_WHATSAPP');
  });
  it('segmento fora do ramo ou rede grande = fora do perfil', () => {
    expect(classificarLead(lead({ nome: 'Loja da Maria', segmento: 'ROUPAS' }), ctx())?.motivo).toBe('FORA_DO_PERFIL');
    expect(classificarLead(lead({ nome: 'Drogasil Centro', segmento: 'Farmácia' }), ctx())?.motivo).toBe('FORA_DO_PERFIL');
  });
});

describe('perfilDoLead', () => {
  it('usa o nome quando o segmento está vazio ou genérico', () => {
    expect(perfilDoLead({ nome: 'Padaria Pão Quente', segmento: null })).toBe('dentro');
    expect(perfilDoLead({ nome: 'Farma Vida', segmento: 'VAREJO' })).toBe('dentro');
    expect(perfilDoLead({ nome: 'João', segmento: null })).toBe('desconhecido');
    expect(perfilDoLead({ nome: 'Mario', segmento: 'Varejo' })).toBe('fora');
  });
});

describe('telefones', () => {
  it('número de mentira não vale', () => {
    expect(numeroFalso('11999999999')).toBe(true);
    expect(numeroFalso('27998887766')).toBe(false);
    expect(whatsappDoLead({ responsavel_telefone: '(11) 99999-9999', telefone: '27 99888-7766' })).toBe('5527998887766');
  });
});

describe('escolherDuplicados', () => {
  const c = (id: string, x: Partial<LeadHigiene> & { trabalhado?: boolean } = {}) => ({ ...lead({ id, ...x }), trabalhado: !!x.trabalhado });
  it('fica o lead já trabalhado; os outros com o mesmo celular saem', () => {
    const r = escolherDuplicados([c('a'), c('b', { trabalhado: true }), c('c', { telefone: '27998887766', responsavel_telefone: null })]);
    expect([...r.keys()].sort()).toEqual(['a', 'c']);
    expect(r.get('a')?.id).toBe('b');
  });
  it('sem trabalhado, fica o mais completo e, no empate, o mais antigo', () => {
    const r1 = escolherDuplicados([c('a'), c('b', { cnpj: '11222333000181' })]);
    expect(r1.get('a')?.id).toBe('b');
    const r2 = escolherDuplicados([c('a', { created_at: new Date('2026-05-01') }), c('b', { created_at: new Date('2026-01-01') })]);
    expect(r2.get('a')?.id).toBe('b');
  });
  it('CNPJ igual agrupa; fixo e número falso não agrupam; trabalhado nunca sai', () => {
    expect(escolherDuplicados([c('a', { cnpj: '11222333000181', responsavel_telefone: '27 99111-2222' }), c('b', { cnpj: '11.222.333/0001-81', responsavel_telefone: '27 99333-4444' })]).get('b')?.por).toBe('CNPJ');
    expect(escolherDuplicados([c('a', { responsavel_telefone: '(27) 3222-1100' }), c('b', { responsavel_telefone: '(27) 3222-1100' })]).size).toBe(0);
    expect(escolherDuplicados([c('a', { responsavel_telefone: '(11) 99999-9999' }), c('b', { responsavel_telefone: '(11) 99999-9999' })]).size).toBe(0);
    expect(escolherDuplicados([c('a', { trabalhado: true }), c('b', { trabalhado: true })]).size).toBe(0);
  });
});

describe('pontuacaoFila', () => {
  it('perfil certo, ES, CNPJ e recente fica no topo; planilha antiga fica embaixo', () => {
    const bom = lead({ id: 'bom', estado: 'ES', cnpj: '11222333000181', origem: 'FORMULARIO_SITE', responsavel_nome: 'Ana' });
    const planilha = lead({ id: 'planilha', origem: 'IMPORTACAO_CSV_MKT', temperatura: 'QUENTE', created_at: new Date('2025-05-01') });
    expect(pontuacaoFila(bom, AGORA)).toBeGreaterThan(pontuacaoFila(planilha, AGORA));
    expect(pontuacaoFila(bom, AGORA)).toBeLessThanOrEqual(100);
    expect(ordenarPorPontuacao([planilha, bom], AGORA).map(l => l.id)).toEqual(['bom', 'planilha']);
  });
  it('temperatura de planilha importada não conta', () => {
    const a = lead({ origem: 'IMPORTACAO_CSV_MKT', temperatura: 'QUENTE' });
    const b = lead({ origem: 'IMPORTACAO_CSV_MKT', temperatura: 'FRIO' });
    expect(pontuacaoFila(a, AGORA)).toBe(pontuacaoFila(b, AGORA));
  });
});

describe('resumo de leads', () => {
  it('separado na limpeza não conta como ativo', () => {
    const base = { origem: null, status: 'NOVO', temperatura: null, responsavel_id: null, created_at: AGORA, updated_at: AGORA };
    const r = montarResumoLeads([{ ...base, etapa_comercial: 'NOVO_LEAD' }, { ...base, etapa_comercial: 'SEPARADO_LIMPEZA' }], [], {}, AGORA);
    expect(r.totais.base).toBe(2);
    expect(r.totais.ativos).toBe(1);
  });
});
