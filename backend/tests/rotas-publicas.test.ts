import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ehRotaPublica, exigeLogin, caminhoDe } from '../src/lib/rotas-publicas';

describe('trava geral de login', () => {
  it('bloqueia dados internos sem login', () => {
    for (const [m, u] of [
      ['GET', '/clientes'], ['GET', '/clientes/abc'], ['GET', '/comissoes/relatorio'], ['GET', '/comissoes/supervisao'],
      ['GET', '/implantacoes'], ['DELETE', '/contratos-comerciais/x'], ['POST', '/comissoes/regras'],
      ['PATCH', '/leads/1'], ['GET', '/candidatos-representante'], ['GET', '/metas'], ['GET', '/etiquetas'],
      ['POST', '/auth/alterar-senha'], ['GET', '/painel-tv/config'], ['GET', '/p/abc/historico'],
      ['GET', '/publicoX/abc'], ['GET', '/health/x'],
    ]) expect(exigeLogin(m, u, false), `${m} ${u}`).toBe(true);
  });

  it('deixa passar quem está logado', () => {
    expect(exigeLogin('GET', '/clientes', true)).toBe(false);
    expect(exigeLogin('DELETE', '/contratos-comerciais/x', true)).toBe(false);
  });

  it('mantém abertas as rotas públicas', () => {
    for (const [m, u] of [
      ['GET', '/health'], ['HEAD', '/health'], ['GET', '/licenca'],
      ['POST', '/auth/login'], ['POST', '/auth/refresh'], ['POST', '/auth/logout'], ['POST', '/auth/forgot-password'],
      ['POST', '/publico/leads/formulario'], ['GET', '/publico/acompanhamento/tok'], ['GET', '/publico/acompanhamento/tok/relatorio.pdf'],
      ['POST', '/publico/programacao/tok/esperas/1/resolver'],
      ['GET', '/p/tok'], ['POST', '/p/tok/aceitar'], ['POST', '/p/tok/rastro'],
      ['GET', '/proposta-upgrade/abc.def'], ['GET', '/csat/public/tok'], ['POST', '/csat/public/tok/votar'],
      ['POST', '/pesquisa/responder'], ['POST', '/candidatos-representante'],
      ['GET', '/sequencias-email/descadastro/x'],
      ['GET', '/painel-tv/dados?chave=abc'], ['GET', '/painel-tv/escritorio?chave=abc'], ['GET', '/painel-tv/atalho/ABC123'],
      ['POST', '/whatsapp/webhook'], ['POST', '/whatsapp/webhook-gratis'], ['POST', '/webhook/zapsign'],
      ['POST', '/webhooks/resend'], ['POST', '/leads/webhook-externo'], ['GET', '/agenda/google/callback?code=1'],
      ['GET', '/push/chave'], ['OPTIONS', '/clientes'],
    ]) expect(ehRotaPublica(m, u), `${m} ${u}`).toBe(true);
  });

  it('normaliza o caminho', () => {
    expect(caminhoDe('/api/health?x=1')).toBe('/health');
    expect(caminhoDe('/p/tok/')).toBe('/p/tok');
  });

  // Cada rota pública registrada no código precisa estar na lista, senão a página do cliente
  // quebra. Rotas "/publico/...", "/p/:token", webhooks: se nascer uma nova, este teste avisa.
  it('toda rota com cara de pública declarada no código está liberada', () => {
    const raiz = join(__dirname, '..', 'src');
    const arquivos: string[] = [];
    const walk = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? walk(p) : p.endsWith('.ts') && arquivos.push(p); } };
    walk(raiz);
    const re = /\b(?:fastify|app)\.(get|post|put|patch|delete)\s*(?:<[\s\S]{0,300}?>)?\(\s*['"`]([^'"`]+)['"`]/g;
    const faltando: string[] = [];
    for (const f of arquivos) {
      const s = readFileSync(f, 'utf8');
      let m: RegExpExecArray | null;
      while ((m = re.exec(s))) {
        const metodo = m[1].toUpperCase();
        const rota = m[2];
        if (!/^\/(publico|p|proposta-upgrade|csat\/public)\/|webhook/.test(rota)) continue;
        const exemplo = rota.replace(/:[A-Za-z_]+/g, 'x');
        if (!ehRotaPublica(metodo, exemplo)) faltando.push(`${metodo} ${rota} (${relative(raiz, f)})`);
      }
    }
    expect(faltando).toEqual([]);
  });
});
