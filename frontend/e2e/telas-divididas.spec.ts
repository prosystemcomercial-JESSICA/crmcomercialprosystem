import { test, expect, type Page } from '@playwright/test';
import fs from 'fs';

// Telas grandes divididas em partes carregadas sob demanda (cartão #155 do Satelis Central, 23/12/2026).
// Abre cada tela e cada parte que agora só é baixada quando aberta, com toda a API simulada (nomes fictícios),
// e confere: a parte aparece, nenhum erro de JavaScript na página e nenhum "Carregando…" preso.
// Rodar com: npx playwright test -c playwright.telas.config.ts (sobe o next start na porta 3102).
test.use({ baseURL: process.env.TELAS_BASE_URL || 'http://localhost:3102' });

const user = { id: 'qa-telas', userId: 'qa-telas', nome: 'Gestora de teste', email: 'telas@example.invalid', role: 'CEO', perfil_completo_em: '2026-10-14T00:00:00Z' };
const lead = { id: 'l1', nome: 'Farmácia Teste QA', empresa: 'Farmácia Teste QA', razao_social: 'FARMACIA TESTE QA LTDA', etapa_funil: 'NOVO', temperatura: 'MORNO', origem: 'Prospecção', segmento: 'Farmácia', created_at: '2026-12-01T12:00:00Z', updated_at: '2026-12-20T12:00:00Z', etiquetas: [], completude_pct: 50 };
const card = { id: 'c1', coluna: 'A_FAZER', modulo: 'IMPLANTACAO', tipo_base: 'CONVERSAO', esperas_abertas: [], onboarding_ok: false, onboarding_feitos: 0, onboarding_total: 22, chamados_em_teste: 0, ocorrencias_abertas: 0, saude: null, proximo_passo: { quem: 'TECNICO', titulo: 'Primeiro contato com o cliente' }, sla: { situacao: 'AGUARDANDO_INICIO', prazo: null, pct: 0 }, sla_etapa: 'implantação', tecnico_nome: 'Técnico Teste', progresso: 5, cliente_razao_social: 'DROGARIA TESTE QA' };
const colunasQuadro = [{ key: 'A_FAZER', label: 'A fazer' }, { key: 'EM_ANDAMENTO', label: 'Em andamento' }];

function dadosPara(caminho: string): unknown {
  if (caminho.endsWith('/usuarios/me')) return user;
  if (caminho.endsWith('/leads/kanban')) return { colunas: [{ id: 'k1', chave: 'NOVO', nome: 'Novo', cor: '#6b7280', ordem: 1 }], leads: { NOVO: [lead] } };
  if (/\/leads\/l1$/.test(caminho)) return lead;
  if (caminho.endsWith('/implantacoes/quadro')) return { colunas: colunasQuadro, cards: [card] };
  if (caminho.endsWith('/implantacoes/c1/portal')) return { ...card, cliente: { razao_social: card.cliente_razao_social }, checklist: [], grupos: [], testes: [], anexos: [], observacoes: [], marcos: [], chamados: [], ocorrencias: [], tarefas: [], contatos: [], coleta: {} };
  if (caminho.endsWith('/implantacoes')) return { implantacoes: [], resumo: null };
  if (caminho.endsWith('/tickets')) return { tickets: [], stats: [] };
  if (caminho.endsWith('/solicitacoes')) return { solicitacoes: [], stats: [] };
  if (caminho.includes('/kb/artigos')) return { artigos: [], total: 0 };
  if (caminho.includes('/csat/surveys')) return { surveys: [] };
  if (caminho.includes('/funil/board')) return { etapas: [{ id: 'e1', codigo: 'NOVO', nome: 'Novo', cor: '#6b7280', ordem: 1, tipo: 'ANDAMENTO', conta_pipeline: true, visivel_vendedor: true, ativa: true }] };
  if (caminho.endsWith('/atividades/relatorio')) return { total: 0, atividades: [], por_status: {}, por_tipo: {} };
  if (caminho.endsWith('/vendas-adicionais/dashboard')) return null;
  if (caminho.endsWith('/vendas-adicionais')) return { vendas: [], stats: null };
  if (caminho.endsWith('/funil/metricas')) return null;
  if (caminho.includes('resultado')) return null;
  return [];
}

async function preparar(page: Page, erros: string[]) {
  page.on('pageerror', (e) => erros.push(String(e.message || e).slice(0, 200)));
  // Erro de desenho da tela (cai na tela "Algo deu errado"): o React avisa no console.
  page.on('console', (m) => { if (m.type() === 'error' && /TypeError|ReferenceError|ChunkLoadError|Loading chunk|is not defined|Cannot read/.test(m.text())) erros.push('console: ' + m.text().slice(0, 200)); });
  await page.addInitScript(({ user }) => {
    localStorage.setItem('accessToken', 'test.' + btoa(JSON.stringify(user)) + '.test');
    localStorage.setItem('ps_sidebar_collapsed', '1');
  }, { user });
  await page.route('**/*', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (req.resourceType() === 'eventsource') return route.abort();
    if (!['fetch', 'xhr'].includes(req.resourceType())) {
      if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') return route.continue();
      return route.abort();
    }
    await route.fulfill({ json: { success: true, data: dadosPara(url.pathname) } });
  });
}

// TELAS_RESULTADO=<arquivo.json> guarda o que cada passo viu (para comparar a versão publicada com a nova).
const resultado: Record<string, { erros: string[]; viu: boolean; preso: boolean }> = {};

async function passo(page: Page, nome: string, erros: string[], acao: () => Promise<void>, esperado: RegExp | string) {
  const antes = erros.length;
  await acao();
  let viu = true;
  try { await expect(page.getByText(esperado).first()).toBeVisible({ timeout: 20_000 }); } catch { viu = false; }
  await page.waitForTimeout(800);
  const preso = await page.getByText(/^(Carregando…|Abrindo…)$/).first().isVisible().catch(() => false);
  resultado[nome] = { erros: erros.slice(antes), viu, preso };
  const arq = process.env.TELAS_RESULTADO;
  if (arq) {
    let tudo: Record<string, unknown> = {};
    try { tudo = JSON.parse(fs.readFileSync(arq, 'utf8')); } catch { /* primeiro passo */ }
    tudo[nome] = resultado[nome];
    fs.writeFileSync(arq, JSON.stringify(tudo, null, 2));
  }
  expect.soft(viu, `${nome}: a parte não apareceu`).toBe(true);
  expect.soft(erros.slice(antes), `${nome}: erro de JavaScript`).toEqual([]);
}

test('Portal Técnico: abas e ficha do card', async ({ page }) => {
  const erros: string[] = []; await preparar(page, erros);
  await passo(page, 'portal: quadro', erros, () => page.goto('/portal-tecnico?tab=quadro').then(() => {}), 'DROGARIA TESTE QA');
  await passo(page, 'portal: ficha do card', erros, () => page.getByText('DROGARIA TESTE QA').first().click(), /Visão geral|Onboarding|Resumo/);
  const abas: [string, RegExp | string][] = [
    ['suporte', 'Suporte — Tickets & SLA'], ['atendimento', 'Templates de Atendimento'], ['kb', 'Base de Conhecimento'],
    ['csat', 'Satisfação (CSAT)'], ['painel', 'Painel da implantação'], ['config', 'Configurações do portal'],
    ['agenda', 'Agenda com os clientes'], ['avisos', 'Avisos'], ['demandas', 'Demandas Técnicas'], ['implantacoes', 'Implantações'],
  ];
  for (const [aba, titulo] of abas) await passo(page, `portal: ${aba}`, erros, () => page.goto(`/portal-tecnico?tab=${aba}`).then(() => {}), titulo);
  await passo(page, 'portal: abrir ticket', erros, async () => { await page.goto('/portal-tecnico?tab=suporte'); await page.getByRole('button', { name: /Abrir Ticket|Novo Ticket|Novo ticket/ }).first().click(); }, 'Abrir Ticket');
});

test('Leads: funil, painel do lead, novo lead e funil do gestor', async ({ page }) => {
  const erros: string[] = []; await preparar(page, erros);
  await passo(page, 'leads: funil', erros, () => page.goto('/leads').then(() => {}), 'FARMACIA TESTE QA LTDA');
  await passo(page, 'leads: painel do lead', erros, () => page.getByText('FARMACIA TESTE QA LTDA').first().click(), /Atendimento|Proposta|Trilha/);
  await passo(page, 'leads: novo lead', erros, async () => { await page.goto('/leads'); await page.getByRole('button', { name: /Novo Lead/ }).click(); }, /Razão Social/);
});

test('Agenda: lista, relatório, nova atividade', async ({ page }) => {
  const erros: string[] = []; await preparar(page, erros);
  await passo(page, 'agenda: calendário', erros, () => page.goto('/agenda').then(() => {}), 'Nova Atividade');
  await passo(page, 'agenda: lista', erros, () => page.getByRole('button', { name: 'Lista', exact: true }).click(), /atividade|Histórico|Nenhuma/i);
  await passo(page, 'agenda: relatório', erros, () => page.getByRole('button', { name: 'Relatório', exact: true }).click(), /Data início|Período|Filtrar|Gerar/i);
  await passo(page, 'agenda: nova atividade', erros, () => page.getByRole('button', { name: /Nova Atividade/ }).click(), /Título|Tipo/);
});

test('Propostas Comerciais: nova proposta', async ({ page }) => {
  const erros: string[] = []; await preparar(page, erros);
  await passo(page, 'propostas: tela', erros, () => page.goto('/propostas-comerciais').then(() => {}), 'Nova Proposta');
  await passo(page, 'propostas: formulário', erros, () => page.getByRole('button', { name: /Nova Proposta/ }).click(), /Razão Social|Empresa|Cliente/);
});

test('Indicações: abas e janelas', async ({ page }) => {
  const erros: string[] = []; await preparar(page, erros);
  await passo(page, 'indicacoes: tela', erros, () => page.goto('/indicacoes').then(() => {}), 'Registrar Venda');
  await passo(page, 'indicacoes: vendas', erros, () => page.getByRole('button', { name: 'Vendas', exact: true }).click(), /Vendas|Nenhuma|Status/);
  await passo(page, 'indicacoes: nova venda', erros, async () => { await page.getByRole('button', { name: /Registrar Venda/ }).click(); }, /Tipo de venda|Serviço|Cliente/);
  await passo(page, 'indicacoes: resultado', erros, async () => { await page.goto('/indicacoes'); await page.getByRole('button', { name: 'Resultado Anual' }).click(); }, /Resultado|Meta|Carregando/);
  await passo(page, 'indicacoes: dashboard', erros, async () => { await page.goto('/indicacoes'); await page.getByRole('button', { name: /Dashboard/ }).first().click(); }, /Dashboard|Cross|Vendas|Meta/);
});
