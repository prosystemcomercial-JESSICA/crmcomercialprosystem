// Menu enxuto por perfil (cartão #151 do Satelis Central, 23/12/2026).
//
// Antes eram 47 itens e 10 painéis que se repetiam. Agora os painéis de leitura ficam reunidos em
// 3 entradas (Comercial, Clientes/CS e Diretoria) e as 3 telas de leads numa só. Cada entrada abre
// uma barra de abas no topo da tela (components/dashboard/AbasDoPainel.tsx) com as telas que já
// existiam: nenhum endereço mudou, links antigos e favoritos continuam funcionando.
//
// Quem vê o quê continua igual: cada aba tem os mesmos cargos (`roles`) e o mesmo módulo de
// liberação manual (`modulo`) que o item tinha no menu. A conta do CEO (só leitura) continua
// limitada a CEO_VISIVEL. Painel com uma aba só aparece no menu como item simples.
//
// Arquivo sem React de propósito: dá para testar com `npx tsx` (ver docs/produto/02-TRD.md).

export const ALL = ['CEO', 'ADMIN', 'SUPERVISAO_COMERCIAL', 'SUPERVISAO_TECNICA', 'TECNICO_SUPORTE', 'VENDEDOR'];
export const COMERCIAL = ['CEO', 'ADMIN', 'SUPERVISAO_COMERCIAL', 'VENDEDOR'];
export const TECNICO = ['CEO', 'ADMIN', 'SUPERVISAO_COMERCIAL', 'SUPERVISAO_TECNICA', 'TECNICO_SUPORTE'];
export const GESTORES = ['CEO', 'ADMIN', 'SUPERVISAO_COMERCIAL', 'SUPERVISAO_TECNICA'];
export const GESTAO_COMERCIAL = ['CEO', 'ADMIN', 'SUPERVISAO_COMERCIAL'];
// Supervisão Comercial tem acesso total ao menu (mesmo nível de CEO/ADMIN),
// mantendo o cargo/permissões de dados como Supervisão Comercial.
export const SO_CEO = ['CEO', 'ADMIN', 'SUPERVISAO_COMERCIAL'];

// CEO = conta de CONSULTA (backend recusa qualquer escrita — ver
// backend/src/lib/permissoes-conta.ts). O menu dele mostra só telas de leitura:
// dashboards, análises, previsão, painel TV, comissões e metas (leitura).
// Fora de propósito: importação, lançamento retroativo, campanhas, usuários,
// configurações e demais telas que só servem para editar.
export const CEO_VISIVEL = [
  '/dashboard', '/cross-sell-ceo', '/painel-ia', '/previsao', '/tv',
  '/comissoes', '/indicadores-ceo', '/centro-custos', '/ltv', '/relatorio-retencao', '/casos', '/manual',
  '/saude-fila',
];

export type UsuarioMenu = { role?: string | null; modulos_permissao?: Record<string, { ver?: boolean } | undefined> | null } | null | undefined;

/** O que decide se um item ou aba aparece. `modulo` aceita mais de um nome (qualquer um libera). */
export type Acesso = { href: string; roles?: string[]; modulo?: string | string[] };

/** Cargo libera, OU a supervisão liberou o módulo manualmente (Usuários → Liberação de Módulos); CEO só telas de leitura. */
export function itemLiberado(item: Acesso, user: UsuarioMenu): boolean {
  const role = String(user?.role || '').toUpperCase();
  const porCargo = !item.roles || item.roles.includes(role);
  const modulos = item.modulo ? (Array.isArray(item.modulo) ? item.modulo : [item.modulo]) : [];
  const manual = modulos.some(m => !!user?.modulos_permissao?.[m]?.ver);
  return (porCargo || manual) && (role !== 'CEO' || CEO_VISIVEL.includes(item.href));
}

/** novaAba: abre em outra aba do navegador (telas de TV, que ocupam a tela inteira). */
export type AbaPainel = Acesso & { label: string; novaAba?: boolean };
export type Painel = { id: string; label: string; abas: AbaPainel[] };

export const PAINEL_COMERCIAL: Painel = {
  id: 'comercial',
  label: 'Painel Comercial',
  abas: [
    { href: '/comercial',         label: 'Radar Comercial',        roles: COMERCIAL },
    { href: '/desempenho',        label: 'Desempenho do setor',    roles: GESTAO_COMERCIAL },
    { href: '/painel-ia',         label: 'Painel da IA',           roles: GESTAO_COMERCIAL },
    { href: '/previsao',          label: 'Previsão',               roles: COMERCIAL.concat('SUPERVISAO_TECNICA') },
    { href: '/ciclo-vendas',      label: 'Ciclo de vendas',        roles: GESTAO_COMERCIAL },
    { href: '/analista',          label: 'Analista de Resultados', roles: GESTAO_COMERCIAL },
    // Gestão vê a Análise como aba do Painel da Diretoria (/dashboard); o vendedor tem a tela própria.
    { href: '/analise-comercial', label: 'Análise comercial',      roles: ['VENDEDOR'] },
    { href: '/sdr/desempenho',    label: 'Meu desempenho',         roles: ['SDR'] },
  ],
};

export const PAINEL_CLIENTES: Painel = {
  id: 'clientes',
  label: 'Painel de Clientes (CS)',
  abas: [
    { href: '/cross-sell-ceo',     label: 'Vendas para a base', roles: GESTAO_COMERCIAL },
    { href: '/relatorio-retencao', label: 'Retenção',           roles: GESTAO_COMERCIAL },
    { href: '/ltv',                label: 'LTV dos clientes',   roles: GESTAO_COMERCIAL },
    // Cópia diária da saúde da fila do sistema de suporte (23/12/2026).
    { href: '/saude-fila',         label: 'Saúde da fila',      roles: GESTAO_COMERCIAL },
  ],
};

export const PAINEL_DIRETORIA: Painel = {
  id: 'diretoria',
  label: 'Painel da Diretoria',
  abas: [
    // "Relatórios Comerciais" também libera: a antiga tela Relatório Comercial só redirecionava para cá.
    { href: '/dashboard',       label: 'Painel do CEO',      roles: GESTORES, modulo: ['Dashboard Geral', 'Relatórios Comerciais'] },
    { href: '/indicadores-ceo', label: 'Indicadores do CEO', roles: GESTAO_COMERCIAL },
    { href: '/centro-custos',   label: 'Centro de custos',   roles: GESTAO_COMERCIAL },
    { href: '/tv',              label: 'Painel TV',          roles: GESTAO_COMERCIAL, novaAba: true },
    { href: '/tv/escritorio',   label: 'TV do Escritório',   roles: GESTAO_COMERCIAL, novaAba: true },
  ],
};

export const PAINEL_LEADS: Painel = {
  id: 'leads',
  label: 'Leads',
  abas: [
    { href: '/leads',                     label: 'Central de Leads', roles: COMERCIAL, modulo: 'Leads' },
    { href: '/leads-sdr',                 label: 'Funil do SDR',     roles: ['SDR', 'CEO', 'ADMIN', 'SUPERVISAO_COMERCIAL'], modulo: 'Leads' },
    { href: '/sdr/leads-para-distribuir', label: 'Para distribuir',  roles: GESTAO_COMERCIAL },
  ],
};

export const PAINEIS: Painel[] = [PAINEL_COMERCIAL, PAINEL_CLIENTES, PAINEL_DIRETORIA, PAINEL_LEADS];

export function abasVisiveis(painel: Painel, user: UsuarioMenu): AbaPainel[] {
  return painel.abas.filter(a => itemLiberado(a, user));
}

/**
 * Como o painel aparece no menu para esta pessoa:
 * - nenhuma aba liberada: não aparece (null);
 * - uma aba: vira item simples com o nome da tela (ex.: o SDR vê "Funil do SDR");
 * - duas ou mais: o nome do painel, abrindo na primeira aba liberada.
 * `rotas` são todas as telas do painel, para o menu marcar o item como atual em qualquer uma delas.
 */
export function itemDoPainel(painel: Painel, user: UsuarioMenu): { href: string; label: string; rotas: string[]; novaAba?: boolean } | null {
  const abas = abasVisiveis(painel, user);
  if (!abas.length) return null;
  const rotas = abas.map(a => a.href);
  const primeira = abas.find(a => !a.novaAba) || abas[0];
  return abas.length === 1
    ? { href: primeira.href, label: primeira.label, rotas, novaAba: primeira.novaAba }
    : { href: primeira.href, label: painel.label, rotas };
}

/** Tela atual pertence a qual painel (a rota mais específica vence: /tv/escritorio antes de /tv). */
export function painelDaRota(pathname: string | null | undefined): { painel: Painel; href: string } | null {
  if (!pathname) return null;
  let melhor: { painel: Painel; href: string } | null = null;
  for (const painel of PAINEIS) {
    for (const aba of painel.abas) {
      const bate = pathname === aba.href || pathname.startsWith(aba.href + '/');
      if (bate && (!melhor || aba.href.length > melhor.href.length)) melhor = { painel, href: aba.href };
    }
  }
  return melhor;
}
