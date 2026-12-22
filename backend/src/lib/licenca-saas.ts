/**
 * Licença do CRM Comercial vendido como assinatura pela Satelis (22/12/2026).
 *
 * Cada empresa assinante roda a sua cópia com SAAS_LICENCA_URL e SAAS_LICENCA_CHAVE no .env.
 * A cópia consulta a Satelis Central (https://central.satelis.tech), que diz se ela pode gravar,
 * o plano, os limites e o aviso a mostrar.
 *
 * Sem essas variáveis é o "modo casa": tudo liberado. É o caso do CRM da própria Prosystem.
 * Se a Central sair do ar, a cópia segue com a última licença por 7 dias; depois fica só para consulta.
 * Mesmo modelo do CRM jurídico (CRMLRTICIA/src/services/licencaSaas.ts).
 */

export type Licenca = {
  modo: 'casa' | 'saas';
  situacao: string;
  pode_gravar: boolean;
  aviso: string | null;
  plano: { codigo: string; nome: string } | null;
  limites: { usuarios: number } | null;
  recursos: string[] | null;
};

export type DepsLicenca = {
  env: Record<string, string | undefined>;
  agora: () => number;
  enviar: (url: string, op: { method: string; headers: Record<string, string>; body: string }) => Promise<{ status: number; dados: any }>;
  contarUsuarios: () => Promise<number | null>;
  versao: string;
};

export const TOLERANCIA_SEM_CONTATO_MS = 7 * 24 * 3600e3;
const CASA: Licenca = { modo: 'casa', situacao: 'casa', pode_gravar: true, aviso: null, plano: null, limites: null, recursos: null };

export function criarLicencaSaas(deps: DepsLicenca) {
  const url = () => (deps.env.SAAS_LICENCA_URL || '').replace(/\/+$/, '');
  const chave = () => deps.env.SAAS_LICENCA_CHAVE || '';
  const ehCasa = () => !url() || !chave();
  const inicio = deps.agora();
  let ultima: Licenca | null = null;
  let ultimoContato = 0;
  const vazia = { plano: null, limites: null, recursos: null };

  function atual(): Licenca {
    if (ehCasa()) return CASA;
    const t = deps.agora();
    if (ultima) {
      if (t - ultimoContato <= TOLERANCIA_SEM_CONTATO_MS) return ultima;
      return { ...ultima, pode_gravar: false, aviso: 'O CRM está sem contato com a Satelis há mais de 7 dias e ficou só para consulta. Fale com a Satelis.' };
    }
    if (t - inicio <= TOLERANCIA_SEM_CONTATO_MS) return { modo: 'saas', situacao: 'verificando', pode_gravar: true, aviso: null, ...vazia };
    return { modo: 'saas', situacao: 'sem_contato', pode_gravar: false, ...vazia,
      aviso: 'O CRM não conseguiu confirmar a assinatura com a Satelis e ficou só para consulta. Fale com a Satelis.' };
  }

  async function atualizar(): Promise<Licenca> {
    if (ehCasa()) return CASA;
    try {
      const corpo = { usuarios: await deps.contarUsuarios().catch(() => null), versao: deps.versao };
      const r = await deps.enviar(url() + '/api/licenca', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Licenca': chave(), 'X-Satelis': '1' },
        body: JSON.stringify(corpo),
      });
      if (r.status === 200 && r.dados && typeof r.dados.pode_gravar === 'boolean') {
        const d = r.dados;
        ultima = { modo: 'saas', situacao: String(d.situacao), pode_gravar: d.pode_gravar, aviso: d.aviso || null,
          plano: d.plano || null, limites: d.limites || null, recursos: Array.isArray(d.recursos) ? d.recursos : null };
        ultimoContato = deps.agora();
      } else if (r.status === 401) {
        ultima = { modo: 'saas', situacao: 'chave_invalida', pode_gravar: false, ...vazia,
          aviso: 'A chave de licença deste CRM não foi aceita pela Satelis. O CRM está só para consulta.' };
        ultimoContato = deps.agora();
      }
    } catch { /* Central fora do ar: segue com a última licença (ver atual()) */ }
    return atual();
  }

  return { atual, atualizar, modoCasa: ehCasa };
}

// Só leitura vale para quem está logado e tenta gravar. Webhooks e páginas públicas (sem login)
// e as rotas da própria sessão continuam funcionando, como no modo consulta (permissoes-conta.ts).
const ROTAS_LIVRES = ['/auth/login', '/auth/logout', '/auth/refresh', '/auth/forgot-password', '/auth/alterar-senha', '/licenca'];

export function bloqueioDaLicenca(l: Licenca, logado: boolean, method: string, url: string): string | null {
  if (l.pode_gravar || !logado || ['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())) return null;
  const caminho = String(url || '').split('?')[0].replace(/\/+$/, '');
  if (ROTAS_LIVRES.includes(caminho)) return null;
  return l.aviso || 'O CRM está só para consulta.';
}
