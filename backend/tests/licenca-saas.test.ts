import { describe, it, expect } from 'vitest';
import { criarLicencaSaas, bloqueioDaLicenca, TOLERANCIA_SEM_CONTATO_MS } from '../src/lib/licenca-saas';

function montar(env: Record<string, string>, resposta: { status: number; dados: any } | Error) {
  let t = 1_000_000;
  const enviados: any[] = [];
  const lic = criarLicencaSaas({
    env, agora: () => t, versao: '1.0',
    contarUsuarios: async () => 3,
    enviar: async (url, op) => { enviados.push({ url, op }); if (resposta instanceof Error) throw resposta; return resposta; },
  });
  return { lic, enviados, avancar: (ms: number) => { t += ms; } };
}
const ENV = { SAAS_LICENCA_URL: 'https://central.satelis.tech/', SAAS_LICENCA_CHAVE: 'satl_x' };

describe('licença da Satelis no CRM Comercial', () => {
  it('sem variáveis é o modo casa: tudo liberado e nada é enviado', async () => {
    const { lic, enviados } = montar({}, { status: 200, dados: {} });
    expect((await lic.atualizar()).modo).toBe('casa');
    expect(lic.atual().pode_gravar).toBe(true);
    expect(enviados).toHaveLength(0);
  });

  it('consulta a Central com a chave e guarda a resposta', async () => {
    const { lic, enviados } = montar(ENV, { status: 200, dados: { situacao: 'bloqueado', pode_gravar: false, aviso: 'Acesso suspenso.', plano: null, limites: { usuarios: 5 } } });
    const l = await lic.atualizar();
    expect(enviados[0].url).toBe('https://central.satelis.tech/api/licenca');
    expect(enviados[0].op.headers['X-Licenca']).toBe('satl_x');
    expect(JSON.parse(enviados[0].op.body).usuarios).toBe(3);
    expect(l.pode_gravar).toBe(false);
    expect(l.aviso).toBe('Acesso suspenso.');
  });

  it('chave recusada deixa só leitura', async () => {
    const { lic } = montar(ENV, { status: 401, dados: {} });
    expect((await lic.atualizar()).situacao).toBe('chave_invalida');
  });

  it('Central fora do ar: 7 dias com a última licença; depois só leitura', async () => {
    const m = montar(ENV, new Error('rede'));
    expect((await m.lic.atualizar()).pode_gravar).toBe(true);
    m.avancar(TOLERANCIA_SEM_CONTATO_MS + 1);
    expect(m.lic.atual().pode_gravar).toBe(false);
  });

  it('bloqueio: só gravação de quem está logado, fora das rotas de sessão', () => {
    const so = { modo: 'saas' as const, situacao: 'bloqueado', pode_gravar: false, aviso: 'Pagamento em atraso.', plano: null, limites: null, recursos: null };
    expect(bloqueioDaLicenca(so, true, 'POST', '/leads')).toBe('Pagamento em atraso.');
    expect(bloqueioDaLicenca(so, true, 'GET', '/leads')).toBeNull();
    expect(bloqueioDaLicenca(so, false, 'POST', '/whatsapp/webhook')).toBeNull();
    expect(bloqueioDaLicenca(so, true, 'POST', '/auth/logout')).toBeNull();
    expect(bloqueioDaLicenca({ ...so, pode_gravar: true }, true, 'POST', '/leads')).toBeNull();
  });
});
