// Trava geral de login (auditoria de 22/12/2026, cartões #93 e #94 do Satelis Central).
//
// Antes, o hook de autenticação do server.ts era OPCIONAL: sem token a requisição seguia, e
// cada rota precisava se proteger sozinha. Muitas não faziam isso, e a API entregava dados
// (clientes, comissões, implantações) e aceitava gravações sem login.
//
// Agora vale o contrário: TODA rota exige login, menos as desta lista. Rota nova nasce
// protegida. Para abrir uma rota ao público (link do cliente, webhook, página de captação),
// acrescente aqui, com o motivo, e no teste tests/rotas-publicas.test.ts.
//
// As rotas da lista continuam se protegendo do jeito delas (token no link, segredo do
// webhook, chave da TV). A lista só diz que elas não exigem o login do CRM.

type Regra = { metodos?: string[]; padrao: RegExp; motivo: string };

const QUALQUER = undefined;

export const ROTAS_PUBLICAS: Regra[] = [
  // Infraestrutura
  { metodos: ['GET', 'HEAD'], padrao: /^\/health$/, motivo: 'monitor e aviso de versão nova' },
  { metodos: ['GET'], padrao: /^\/licenca$/, motivo: 'situação da licença da Satelis' },

  // Sessão (entrar, renovar, sair, esqueci a senha)
  { metodos: ['POST'], padrao: /^\/auth\/(login|refresh|logout|forgot-password)$/, motivo: 'tela de login' },

  // Páginas públicas para o cliente (protegidas pelo token do link)
  { metodos: QUALQUER, padrao: /^\/publico\//, motivo: 'captação, acompanhamento da implantação e programação' },
  { metodos: ['GET'], padrao: /^\/p\/[^/]+$/, motivo: 'proposta comercial do cliente' },
  { metodos: ['POST'], padrao: /^\/p\/[^/]+\/(rastro|aceitar)$/, motivo: 'proposta comercial do cliente' },
  { metodos: ['GET'], padrao: /^\/proposta-upgrade\/[^/]+$/, motivo: 'proposta de upgrade do cliente' },
  { metodos: ['GET'], padrao: /^\/csat\/public\/[^/]+$/, motivo: 'pesquisa de satisfação do atendimento' },
  { metodos: ['POST'], padrao: /^\/csat\/public\/[^/]+\/votar$/, motivo: 'pesquisa de satisfação do atendimento' },
  { metodos: ['POST'], padrao: /^\/pesquisa\/responder$/, motivo: 'pesquisa de satisfação (NPS)' },
  { metodos: ['POST'], padrao: /^\/candidatos-representante$/, motivo: 'formulário público de representante (/parceiro)' },
  { metodos: ['GET'], padrao: /^\/sequencias-email\/descadastro\/[^/]+$/, motivo: 'link de descadastro do e-mail' },

  // TV do escritório (chave própria na URL)
  { metodos: ['GET'], padrao: /^\/painel-tv\/(dados|escritorio)$/, motivo: 'TV sem login, com a chave da TV' },
  { metodos: ['GET'], padrao: /^\/painel-tv\/atalho\/[^/]+$/, motivo: 'endereço curto da TV (/t/código)' },

  // Integrações externas (cada uma valida do seu jeito)
  { metodos: ['POST'], padrao: /^\/whatsapp\/webhook(-gratis)?$/, motivo: 'eventos da UAZAPI e da Evolution' },
  { metodos: ['POST'], padrao: /^\/webhook\/zapsign$/, motivo: 'assinatura concluída na ZapSign' },
  { metodos: ['POST'], padrao: /^\/webhooks\/resend$/, motivo: 'eventos de e-mail do Resend (segredo próprio)' },
  { metodos: ['POST'], padrao: /^\/leads\/webhook-externo$/, motivo: 'entrada de leads por integração' },
  { metodos: ['GET'], padrao: /^\/agenda\/google\/callback$/, motivo: 'retorno do login do Google Agenda' },
  { metodos: ['GET'], padrao: /^\/push\/chave$/, motivo: 'chave pública das notificações do navegador' },
];

/** Caminho sem query string, sem barra final e sem o prefixo /api (quando chega sem o nginx). */
export function caminhoDe(url: string): string {
  let p = String(url || '').split('?')[0].split('#')[0];
  if (p.startsWith('/api/')) p = p.slice(4);
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  return p || '/';
}

export function ehRotaPublica(metodo: string, url: string): boolean {
  const m = String(metodo || '').toUpperCase();
  if (m === 'OPTIONS') return true; // pré-checagem do navegador (CORS)
  const p = caminhoDe(url);
  return ROTAS_PUBLICAS.some(r => (!r.metodos || r.metodos.includes(m) || (m === 'HEAD' && r.metodos.includes('GET'))) && r.padrao.test(p));
}

/** Decide se a requisição pode seguir. `logado` = o hook de autenticação reconheceu o token. */
export function exigeLogin(metodo: string, url: string, logado: boolean): boolean {
  if (logado) return false;
  return !ehRotaPublica(metodo, url);
}
