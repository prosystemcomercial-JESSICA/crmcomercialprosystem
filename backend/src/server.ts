// ─────────────────────────────────────────────────────────────────────────────
// SERVER ENTRY — Resiliente para Railway/containers
// Filosofia: o servidor SEMPRE precisa subir. /health precisa responder
// mesmo se TODAS as rotas falharem. Erros são logados, não derrubam o processo.
// ─────────────────────────────────────────────────────────────────────────────

// 1) Handlers GLOBAIS antes de QUALQUER coisa — captura erros de import/init
process.on('uncaughtException', (err) => {
  console.error('[FATAL] uncaughtException:', err?.stack || err);
  // não chama process.exit — deixa o Fastify continuar servindo /health
});

process.on('unhandledRejection', (reason: any) => {
  console.error('[FATAL] unhandledRejection:', reason?.stack || reason);
});

// Log imediato para sabermos que o módulo carregou
console.log('[BOOT] server.ts carregado — Node', process.version, '— NODE_ENV=', process.env.NODE_ENV);
console.log('[BOOT] build rev: dashboard-bigint-fix-2026-05-29');

import './carregar-env';
import Fastify from 'fastify';
import { execSync } from 'node:child_process';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';

// 2) Prisma — instanciação protegida (não deve falhar, mas por garantia)
let prismaClient: any = null;
try {
  const { PrismaClient } = await import('@prisma/client');
  prismaClient = new PrismaClient({ log: ['warn', 'error'] });
  console.log('[BOOT] PrismaClient instanciado');
  // Etapa do funil acompanha a etapa comercial do lead (auditoria 22/12/2026, #120; regra em lib/etapa-funil.ts).
  try {
    const { completarEtapaFunil } = await import('./lib/etapa-funil.js');
    prismaClient.$use(async (params: any, next: any) => {
      if (params.model === 'Lead' && params.args) {
        if (['update', 'updateMany', 'create'].includes(params.action)) completarEtapaFunil(params.args.data);
        else if (params.action === 'upsert') { completarEtapaFunil(params.args.create); completarEtapaFunil(params.args.update); }
      }
      return next(params);
    });
  } catch (err: any) {
    console.error('[BOOT] Falha ao ligar a etapa do funil automática:', err?.message || err);
  }
} catch (err: any) {
  console.error('[BOOT] Falha ao instanciar PrismaClient:', err?.message || err);
}
export const prisma = prismaClient;

// 3) Fastify — logger simples em prod
const isProd = process.env.NODE_ENV === 'production';
const fastify = Fastify({
  // Importação de clientes envia o lote em JSON; o padrão de 1MB estourava (413)
  // em planilhas grandes (1400+ linhas × 40 colunas). 25MB cobre com folga.
  bodyLimit: 25 * 1024 * 1024,
  logger: isProd
    ? { level: process.env.LOG_LEVEL || 'info' }
    : {
        level: process.env.LOG_LEVEL || 'info',
        transport: { target: 'pino-pretty', options: { colorize: true } }
      }
});

// 4) Health check ANTES de tudo — se chegamos aqui, o app está vivo
// `versao` = commit do deploy; o front usa isso para detectar nova versão e recarregar sozinho
// (mata o cache antigo, inclusive no app da tela de início do iPhone). Na VPS não há variável do
// Railway: até 12/11/2026 a versão ficava "dev" e o recarregamento automático nunca acontecia.
// Agora lê o commit do próprio Git do servidor (o deploy faz checkout do commit antes de reiniciar).
const VERSAO_DEPLOY = process.env.RAILWAY_GIT_COMMIT_SHA || process.env.VERSAO || (() => {
  try { return execSync('git rev-parse --short HEAD', { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'ignore'], timeout: 3000 }).toString().trim() || 'dev'; }
  catch { return 'dev'; }
})();
fastify.get('/health', async () => ({
  status: 'ok',
  rev: 'bigint-fix-v2',
  versao: VERSAO_DEPLOY,
  timestamp: new Date().toISOString(),
  uptime: process.uptime(),
  prisma: !!prismaClient
}));

fastify.get('/', async () => ({
  status: 'ok',
  service: 'crm-comercial-backend',
  version: '1.0.0'
}));

// 5) CORS + Helmet — também protegidos
try {
  const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:3000')
    .split(',')
    .map(o => o.trim())
    .filter(Boolean);

  await fastify.register(cors, {
    origin: (origin, cb) => {
      // Libera: sem origin (curl/health), os domínios da FRONTEND_URL, qualquer
      // subdomínio *.up.railway.app (Railway) e *.vercel.app — assim trocar o link
      // do CRM no Railway NUNCA derruba o login por CORS.
      const ok = !origin
        || allowedOrigins.some(o => origin.startsWith(o))
        || /^https:\/\/[a-z0-9-]+\.up\.railway\.app$/i.test(origin)
        || /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)
        // TV do Escritório aberta pelo IP (navegador de monitor que não abre o https do domínio).
        || origin === 'http://179.199.134.177:3010'
        // Formulários de captação no site/blog da Prosystem (e domínios extras em FORMULARIO_ORIGENS).
        || /^https:\/\/([a-z0-9-]+\.)*prosystemnet\.com(\.br)?$/i.test(origin)
        || (process.env.FORMULARIO_ORIGENS || '').split(',').map(o => o.trim()).filter(Boolean).some(o => origin.startsWith(o));
      if (ok) cb(null, true);
      else cb(new Error('Not allowed by CORS'), false);
    },
    credentials: true
  });
  await fastify.register(helmet, { contentSecurityPolicy: false });
  console.log('[BOOT] CORS + Helmet registrados — origins:', allowedOrigins);
} catch (err: any) {
  console.error('[BOOT] Falha ao registrar CORS/Helmet:', err?.message || err);
}

// 5b) Hook global de auth opcional — popula request.user se houver Bearer token
// Não bloqueia se não tiver. Permite rotas públicas + identificação automática
// em rotas autenticadas que não usam requireAuth explicitamente.
try {
  const { AuthService } = await import('./services/auth.service.js');
  const _authService = new AuthService();
  const { decidirAcesso, criarCacheEstadoConta, ID_CONTA_MOCK_REMOVIDA } = await import('./lib/permissoes-conta.js');
  const _estadoConta = criarCacheEstadoConta(async (id: string) => {
    const rows: any[] = await prismaClient.$queryRawUnsafe(
      `SELECT * FROM UsuarioCRM WHERE id = ? LIMIT 1`, id
    );
    const r = rows?.[0];
    if (!r) return null;
    return { status: r.status ?? null, role: r.cargo ?? null, vende: r.vende, admin_sistema: r.admin_sistema, somente_leitura: r.somente_leitura };
  });
  fastify.addHook('onRequest', async (request, reply) => {
    const auth = request.headers.authorization;
    // EventSource nativo do navegador não manda headers customizados — a
    // rota de SSE (/whatsapp/eventos) recebe o token via query string em vez
    // de Authorization. Só essa rota aceita esse fallback (menor superfície).
    const tokenQuery = request.url.startsWith('/whatsapp/eventos') ? (request.query as any)?.token : undefined;
    if (!auth && !tokenQuery) return;
    const token = auth ? auth.replace(/^Bearer\s+/i, '').trim() : tokenQuery;
    if (!token) return;
    try {
      const decoded: any = _authService.verifyAccessToken(token);
      // Conta mock antiga (login hardcoded removido): token emitido antes do deploy
      // não identifica mais ninguém — a Jessica entra pela conta do banco.
      if (decoded.userId === ID_CONTA_MOCK_REMOVIDA) return;
      (request as any).user = {
        id: decoded.userId,
        nome: decoded.nome,
        email: decoded.email,
        role: decoded.role,
        vende: !!decoded.vende,
        admin: !!decoded.admin,
        somente_leitura: !!decoded.somente_leitura,
      };
    } catch { /* token inválido — segue sem user */ }

    // Conta de CONSULTA (cargo CEO ou flag somente_leitura): qualquer escrita → 403,
    // exceto as rotas da própria sessão (login/logout/refresh/alterar-senha).
    // O BANCO é a fonte da verdade (JWT dura 7 dias): status/cargo/flags atuais vêm
    // de UsuarioCRM com cache de ~45 s por usuário (1 consulta/usuário/45 s, inclusive
    // em GET, para barrar conta INATIVA). Sem banco → cai nas flags do JWT.
    const u = (request as any).user;
    if (!u) return;
    const estado = prismaClient ? await _estadoConta(u.id) : undefined;
    const decisao = decidirAcesso(u, estado, request.method, request.url);
    if (decisao === 'inativo') {
      return reply.status(401).send({ status: 'error', code: 'CONTA_INATIVA', message: 'Conta inativa ou inexistente. Faça login novamente.' });
    }
    if (decisao === 'somente_leitura') {
      return reply.status(403).send({
        status: 'error',
        code: 'SOMENTE_LEITURA',
        message: 'Modo consulta: sua conta é somente leitura e não pode criar, editar ou excluir.',
      });
    }
  });
  console.log('[BOOT] Hook global de auth opcional registrado');
} catch (err: any) {
  console.error('[BOOT] Falha ao registrar hook global de auth:', err?.message || err);
}

// 5b2) Trava geral de login (22/12/2026, cartões #93/#94): sem login, só passam as rotas
// públicas de lib/rotas-publicas.ts (links de cliente, webhooks, TV, captação, login).
// Fica fora do try acima de propósito: se o hook de auth falhar, tudo fica fechado (401),
// nunca aberto. Rota nova nasce protegida.
{
  const { exigeLogin } = await import('./lib/rotas-publicas.js');
  fastify.addHook('onRequest', async (request, reply) => {
    if (exigeLogin(request.method, request.url, !!(request as any).user)) {
      return reply.status(401).send({ status: 'error', code: 'NAO_AUTENTICADO', message: 'Não autenticado. Faça login novamente.' });
    }
  });
  console.log('[BOOT] Trava geral de login ligada');
}

// 5c) Licença da Satelis (CRM vendido por assinatura, 22/12/2026). Sem SAAS_LICENCA_* no .env
// (caso do CRM da própria Prosystem) é o "modo casa": nada muda. Regras em lib/licenca-saas.ts.
let licencaSaas: ReturnType<typeof import('./lib/licenca-saas.js')['criarLicencaSaas']> | null = null;
try {
  const { criarLicencaSaas, bloqueioDaLicenca } = await import('./lib/licenca-saas.js');
  const lic = criarLicencaSaas({
    env: process.env,
    agora: () => Date.now(),
    enviar: async (url, op) => {
      const r = await fetch(url, { ...op, signal: AbortSignal.timeout(15000) });
      return { status: r.status, dados: await r.json().catch(() => ({})) };
    },
    contarUsuarios: async () => {
      if (!prismaClient) return null;
      const rows: any[] = await prismaClient.$queryRawUnsafe("SELECT COUNT(*) AS n FROM UsuarioCRM WHERE UPPER(COALESCE(status,'ATIVO')) = 'ATIVO'");
      return Number(rows?.[0]?.n ?? 0);
    },
    versao: String(process.env.npm_package_version || ''),
  });
  licencaSaas = lic;
  fastify.addHook('onRequest', async (request, reply) => {
    if (lic.modoCasa()) return;
    const motivo = bloqueioDaLicenca(lic.atual(), !!(request as any).user, request.method, request.url);
    if (motivo) return reply.status(403).send({ status: 'error', code: 'LICENCA', message: motivo });
  });
  fastify.get('/licenca', async () => lic.atual());
} catch (err: any) {
  console.error('[BOOT] Falha ao registrar a licença da Satelis:', err?.message || err);
}

// 6) Error handler global do Fastify
fastify.setErrorHandler((error: any, request, reply) => {
  // Detecta erros conhecidos para retornar status + mensagem amigável
  const msg = error?.message || 'Unknown error';
  let statusCode = 500;
  let userMsg = 'Erro interno. Sua ação foi salva se chegou no banco — tente recarregar.';

  if (error?.code === 'P2002') { statusCode = 409; userMsg = 'Já existe um registro com esses dados.'; }
  else if (error?.code === 'P2025') { statusCode = 404; userMsg = 'Registro não encontrado.'; }
  else if (error?.code === 'P2003') { statusCode = 400; userMsg = 'Referência inválida (registro relacionado não existe).'; }
  else if (msg.includes('BigInt')) { userMsg = 'Erro de conversão numérica — comunicado aos desenvolvedores.'; }
  else if (msg.includes('timeout')) { statusCode = 504; userMsg = 'Tempo de resposta excedido. Tente novamente.'; }
  else if (error?.statusCode) { statusCode = error.statusCode; userMsg = msg; }

  // Log detalhado para diagnóstico (aparece nos logs do Railway)
  console.error('[ERROR HANDLER]', JSON.stringify({ code: error?.code, msg, meta: error?.meta, url: request.url }));

  fastify.log.error({
    err: error,
    url: request.url,
    method: request.method,
    user: (request as any).user?.id
  }, 'ERROR HANDLER');

  reply.status(statusCode).send({
    status: 'error',
    message: userMsg,
    error: msg,
    code: error?.code || null
  });
});

// Catch all unhandled rejections/exceptions — NUNCA matar o processo
process.on('unhandledRejection', (reason: any) => {
  fastify.log.error({ err: reason }, 'UNHANDLED REJECTION (capturado, processo continua)');
});
process.on('uncaughtException', (err: any) => {
  fastify.log.error({ err }, 'UNCAUGHT EXCEPTION (capturado, processo continua)');
});

// 7) Graceful shutdown
process.on('SIGTERM', async () => {
  fastify.log.warn('SIGTERM recebido, fechando...');
  try { await fastify.close(); } catch {}
  try { if (prismaClient) await prismaClient.$disconnect(); } catch {}
  process.exit(0);
});

// 8a) Scheduler: envia lembrete 2h antes das reuniões
async function iniciarSchedulerLembretes() {
  if (!prismaClient) return;
  const { enviarEmailLembreteAgendamento } = await import('./services/email.service.js');

  const verificarLembretes = async () => {
    try {
      const agora = new Date();
      const em115min = new Date(agora.getTime() + 115 * 60 * 1000);
      const em135min = new Date(agora.getTime() + 135 * 60 * 1000);

      const pendentes = await prismaClient.atividade.findMany({
        where: {
          tipo: 'REUNIAO',
          status: { in: ['PENDENTE', 'CONFIRMADA'] },
          data_prevista: { gte: em115min, lte: em135min },
          lembrete_enviado_em: null,
          lead: { email: { not: null } }
        },
        include: { lead: { select: { nome: true, empresa: true, email: true } } }
      });

      for (const at of pendentes) {
        if (!at.lead?.email) continue;
        try {
          await enviarEmailLembreteAgendamento({
            cliente_nome: at.lead.nome,
            cliente_email: at.lead.email,
            cliente_empresa: at.lead.empresa || undefined,
            titulo: at.titulo,
            data_prevista: at.data_prevista,
            duracao_minutos: at.duracao_minutos || undefined,
            meet_link: at.google_meet_link || undefined,
            descricao: at.descricao || undefined,
          });
          await prismaClient.atividade.update({
            where: { id: at.id },
            data: { lembrete_enviado_em: new Date() }
          });
          console.log(`[LEMBRETE] E-mail enviado para ${at.lead.email} — reunião: ${at.titulo}`);
        } catch (err: any) {
          console.error(`[LEMBRETE] Falha ao enviar para ${at.lead.email}:`, err?.message);
        }
      }
    } catch (err: any) {
      console.error('[LEMBRETE] Erro no scheduler:', err?.message);
    }
  };

  // Verifica a cada 5 minutos
  setInterval(verificarLembretes, 5 * 60 * 1000);
  // Primeira verificação 1 min após o boot
  setTimeout(verificarLembretes, 60 * 1000);
  console.log('[BOOT] Scheduler de lembretes iniciado (intervalo: 5 min)');
}

// 8b) Scheduler: digest 2x ao dia (manhã/tarde) — pendências do funil por usuário.
//     Vendedor recebe só o próprio; gestão (CEO/ADMIN/SUPERVISAO_COMERCIAL) o consolidado.
//     Não mexe no schema: anti-duplicação por janela via flag em memória.
async function iniciarSchedulerDigest() {
  if (!prismaClient) return;
  const ROLES_GESTAO = ['CEO', 'DIRETOR', 'ADMIN', 'SUPERVISAO_COMERCIAL', 'SUPERVISAO'];
  // Janelas em horário de Brasília (UTC-3). Ex.: 8h e 17h locais → 11 e 20 UTC.
  const HORA_MANHA_UTC = 11;
  const HORA_TARDE_UTC = 20;

  // Guarda "YYYY-MM-DD:janela:userId" já enviados, para não duplicar no mesmo ciclo.
  const enviados = new Set<string>();

  const janelaAtual = (d: Date): 'manha' | 'tarde' | null => {
    const h = d.getUTCHours();
    if (h === HORA_MANHA_UTC) return 'manha';
    if (h === HORA_TARDE_UTC) return 'tarde';
    return null;
  };

  const rodar = async () => {
    try {
      const agora = new Date();
      const janela = janelaAtual(agora);
      if (!janela) return; // fora das janelas → nada a fazer

      const dia = agora.toISOString().slice(0, 10);
      // Limpa marcações de dias anteriores (mantém o Set pequeno).
      for (const k of enviados) if (!k.startsWith(dia)) enviados.delete(k);

      const {
        coletarPendenciasDoUsuario, enviarEmailDigestVendedor, enviarEmailDigestGestao,
      } = await import('./services/notification.service.js');

      const usuarios = await prismaClient!.usuarioCRM.findMany({
        where: { status: 'ATIVO', email: { not: '' } },
        select: { id: true, nome: true, email: true, cargo: true },
      });

      const saudacao = janela === 'manha' ? 'Bom dia' : 'Boa tarde';

      for (const u of usuarios) {
        const chave = `${dia}:${janela}:${u.id}`;
        if (enviados.has(chave)) continue;
        // Diretoria (CEO) não recebe a lista de pendências: recebe o resumo executivo diário.
        if ((u.cargo || '').toUpperCase() === 'CEO') continue;

        const verTudo = ROLES_GESTAO.includes((u.cargo || '').toUpperCase());
        try {
          const pendencias = await coletarPendenciasDoUsuario(prismaClient!, u.id, verTudo);
          if (pendencias.total === 0) { enviados.add(chave); continue; } // marca p/ não reprocessar

          const payload = { email: u.email, nome: u.nome.split(' ')[0], saudacao, pendencias };
          if (verTudo) await enviarEmailDigestGestao(payload);
          else await enviarEmailDigestVendedor(payload);
          enviados.add(chave);
        } catch (err: any) {
          console.error(`[DIGEST] Falha para ${u.email}:`, err?.message);
        }
      }
    } catch (err: any) {
      console.error('[DIGEST] Erro no scheduler:', err?.message);
    }
  };

  // Verifica a cada 15 min; só age dentro das janelas horárias.
  setInterval(rodar, 15 * 60 * 1000);
  setTimeout(rodar, 90 * 1000); // primeira verificação ~1,5 min após boot
  console.log('[BOOT] Scheduler de digest iniciado (2x/dia: manhã e tarde)');
}

// 8b2) Scheduler: resumo executivo diário (18h BRT = 21h UTC) para a diretoria,
//      com cópia para a supervisão comercial. Números do painel da TV.
async function iniciarSchedulerResumoExecutivo() {
  if (!prismaClient) return;
  const HORA_UTC = 21;
  let ultimoDia = '';
  const rodar = async () => {
    try {
      const agora = new Date();
      if (agora.getUTCHours() !== HORA_UTC) return;
      const dia = agora.toISOString().slice(0, 10);
      if (dia === ultimoDia) return;
      ultimoDia = dia;
      // Seg–qui: resumo do dia; sexta: resumo da semana; sábado/domingo: nada.
      const { tipoResumoDoDia } = await import('./lib/resumo-executivo.js');
      const tipo = tipoResumoDoDia(agora);
      if (!tipo) return;
      // Trava no banco: um resumo por dia, mesmo se o servidor reiniciar no meio da hora.
      const { podeEnviarUmaVez } = await import('./services/envio-unico.service.js');
      if (!(await podeEnviarUmaVez(prismaClient!, `resumo_executivo.${dia}`, 20))) return;
      const { enviarResumoExecutivo } = await import('./services/resumo-executivo.service.js');
      await enviarResumoExecutivo(prismaClient!, { tipo });
    } catch (err: any) {
      console.error('[EXECUTIVO] Erro no scheduler:', err?.message);
    }
  };
  setInterval(rodar, 15 * 60 * 1000);
  setTimeout(rodar, 100 * 1000);
  console.log('[BOOT] Scheduler do resumo executivo iniciado (18h: seg–qui diário, sexta semanal)');
}

// 8b3) Scheduler: assistente no WhatsApp — a cada 10 min em horário comercial
//      (seg–sex, 8h–19h de SP) avisa a gestão de conversas com prazo de resposta estourado.
async function iniciarSchedulerAssistente() {
  if (!prismaClient) return;
  const rodar = async () => {
    try {
      const { diaDaSemanaSP } = await import('./lib/resumo-executivo.js');
      const agora = new Date();
      // Lembrete de demo 2h antes: roda sempre (a demo das 9h tem o lembrete às 7h).
      const { enviarLembretesDemo } = await import('./services/assistente-demo.service.js');
      await enviarLembretesDemo(prismaClient!, agora).catch((e: any) => console.error('[DEMO] lembretes:', e?.message));
      // O que foi conversado no WhatsApp vai para as observações do lead (conversa parada há 30 min).
      const { registrarConversasNasObservacoes } = await import('./services/obs-conversa.service.js');
      await registrarConversasNasObservacoes(prismaClient!, agora).catch((e: any) => console.error('[OBS-WPP]', e?.message));
      const { lembrarResponsavelDemo } = await import('./services/assistente-demo.service.js');
      await lembrarResponsavelDemo(prismaClient!, agora).catch((e: any) => console.error('[DEMO] lembrete responsável:', e?.message));
      // Atividades de marketing (ex.: story com link para postar pelo app): WhatsApp + push ao responsável 1 h antes.
      const { lembrarResponsavelAtividades } = await import('./services/lembrete-atividade.service.js');
      await lembrarResponsavelAtividades(prismaClient!, agora).catch((e: any) => console.error('[LEMBRETE-ATIV]', e?.message));
      // Vigia dos backups: avisa a gestão no WhatsApp se o backup do servidor, do computador ou do MEGA falhar/atrasar.
      const { verificarBackups } = await import('./services/backup-monitor.service.js');
      await verificarBackups(prismaClient!).catch((e: any) => console.error('[BACKUP-VIGIA]', e?.message));
      // Rafael: revisão das conversas (seg–sex 17h) e estudo de vendas (quarta 9h).
      const { rodarRafael } = await import('./services/especialista.service.js');
      await rodarRafael(prismaClient!, agora).catch((e: any) => console.error('[RAFAEL]', e?.message));
      // Joana: Informativo Prosystem quinzenal (escreve na quinta; e-mails aprovados saem em lotes).
      const { rodarJoana } = await import('./services/joana.service.js');
      await rodarJoana(prismaClient!, agora).catch((e: any) => console.error('[JOANA]', e?.message));
      // Diretoria dos agentes (13/11/2026): boletim do Rafael e da Laya (sexta 16h), Vitória (segunda 8h e casos dos
      // gerentes às 18h30) e gerentes Gustavo e Renata (dias úteis 18h). Em segundo plano: a IA leva minutos.
      const { rodarDiretoria } = await import('./services/diretoria.service.js');
      rodarDiretoria(prismaClient!, agora).catch((e: any) => console.error('[DIRETORIA]', e?.message));
      // Heitor (prospecção no Google Maps): dias úteis 7h–18h, uma rodada por hora até a cota do dia (roda em segundo plano).
      const { rodarHeitor } = await import('./services/heitor.service.js');
      await rodarHeitor(prismaClient!, agora).catch((e: any) => console.error('[HEITOR]', e?.message));
      // Pesquisa semanal da Sofia (segunda a partir das 8h; ela mesma confere o dia).
      const { rodarPesquisaSemanal } = await import('./services/sofia-pesquisa.service.js');
      await rodarPesquisaSemanal(prismaClient!, agora).catch((e: any) => console.error('[SOFIA]', e?.message));
      // Contador de uso das IAs (OpenAI x Grok x Laya): grava o que está em memória.
      const { gravarUsoIa } = await import('./services/uso-ia.service.js');
      await gravarUsoIa(prismaClient!).catch(() => {});
      // Cópia diária do Caderno da Laya (uma vez por dia, no primeiro ciclo).
      // (A Caroline tem rodada própria, a cada 2 min: ver iniciarCaroline abaixo.)
      const { salvarCopiaDiaria } = await import('./services/laya-caderno.service.js');
      await salvarCopiaDiaria(prismaClient!, agora).catch((e: any) => console.error('[LAYA] caderno:', e?.message));
      // Termômetro da Laya (13/11/2026): mede sozinha a temperatura dos leads dos SDRs, todo dia e hora.
      const { rodarTermometroLaya } = await import('./services/laya-temperatura.service.js');
      await rodarTermometroLaya(prismaClient!, { agora }).catch((e: any) => console.error('[LAYA] termômetro:', e?.message));
      const dia =diaDaSemanaSP(agora);
      const hora = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', hour: '2-digit', hourCycle: 'h23' }).format(agora));
      if (dia === 0 || dia === 6 || hora < 8 || hora >= 19) return;
      const { avisarSlaEstourado } = await import('./services/assistente-gestao.service.js');
      await avisarSlaEstourado(prismaClient!, agora);
      // Contratos na ZapSign: lembrete ao cliente em 24 h e aviso à gestão em 48 h.
      const { rodarLembretesAssinatura } = await import('./services/contrato-assinatura.service.js');
      await rodarLembretesAssinatura(prismaClient!, agora).catch((e: any) => console.error('[CONTRATO] lembretes:', e?.message));
      // Lembrete das 17h (uma vez por dia útil): confirmações da Laya pendentes.
      if (hora === 17) {
        const { lembrarConfirmacoesLaya } = await import('./services/laya-caderno.service.js');
        await lembrarConfirmacoesLaya(prismaClient!, agora).catch((e: any) => console.error('[LAYA] lembrete:', e?.message));
      }
      // Follow-up de propostas enviadas pelo WhatsApp: só das 9h às 18h.
      if (hora >= 9 && hora < 18) {
        const { rodarFollowupPropostas } = await import('./services/assistente-proposta.service.js');
        await rodarFollowupPropostas(prismaClient!, agora);
        // Fase 4: pós-venda (se ligado) e fila de campanhas (~24/h).
        const { rodarPosVenda } = await import('./services/assistente-posvenda.service.js');
        await rodarPosVenda(prismaClient!, agora).catch((e: any) => console.error('[POSVENDA]', e?.message));
        // NPS automático por e-mail (cartão #128): 30 dias após a virada e semestral, com limite por dia.
        const { rodarNpsAutomatico } = await import('./services/nps-automatico.service.js');
        await rodarNpsAutomatico(prismaClient!, agora).catch((e: any) => console.error('[NPS]', e?.message));
        const { processarFilaCampanhas } = await import('./services/assistente-campanhas.service.js');
        await processarFilaCampanhas(prismaClient!).catch((e: any) => console.error('[CAMPANHA]', e?.message));
      }
    } catch (err: any) {
      console.error('[ASSISTENTE] scheduler:', err?.message);
    }
  };
  setInterval(rodar, 10 * 60 * 1000);
  setTimeout(rodar, 150 * 1000);
  console.log('[BOOT] Scheduler do assistente iniciado (prazo de resposta, 10 min)');
  // Contato preso ao número (07/10/2026): todo envio sai pelo número que já fala com o contato.
  import('./services/whatsapp-roteador.service.js').then(m => m.ativarRoteadorEnvio(prismaClient!)).catch((e: any) => console.error('[WPP] roteador:', e?.message));
  // Vigia das conexões (22/10/2026): status de cada número conferido a cada 5 min, sem depender da tela.
  import('./services/whatsapp-conexao.service.js').then(m => m.iniciarVigiaConexoes(prismaClient!)).catch((e: any) => console.error('[WPP] vigia:', e?.message));
  // Mural da equipe de agentes: memória e conversas entre eles recarregadas do banco (nada se perde ao reiniciar).
  import('./services/equipe.service.js').then(m => m.iniciarEquipe(prismaClient!)).catch((e: any) => console.error('[EQUIPE]', e?.message));
  // Caroline (SDR): rodada a cada 2 min (primeiro contato com intervalo sorteado de 4–9 min).
  let carolineRodando = false;
  const iniciarCaroline = async () => {
    if (carolineRodando) return;
    carolineRodando = true;
    try {
      const { rodarCaroline } = await import('./services/caroline.service.js');
      await rodarCaroline(prismaClient!);
      // Cutucão da triagem da Bia parada há 30 min (8h–20h).
      const { cutucarTriagensParadas } = await import('./services/triagem-executor.service.js');
      const { obterInstanciaEmpresa } = await import('./lib/whatsapp-empresa.js');
      const inst = await obterInstanciaEmpresa(prismaClient!);
      if (inst?.instance_token) await cutucarTriagensParadas(prismaClient!, inst.instance_token);
    } catch (e: any) { console.error('[CAROLINE] rodada:', e?.message); } finally { carolineRodando = false; }
  };
  setInterval(iniciarCaroline, 2 * 60 * 1000);
  // Rafael aprova as mensagens pendentes dos SDRs em até 2 minutos (12/11/2026): rodada a cada 30 s.
  let rafaelAprovando = false;
  setInterval(async () => {
    if (rafaelAprovando) return;
    rafaelAprovando = true;
    try {
      const { rafaelRevisarPendentes } = await import('./services/rafael-aprovador.service.js');
      await rafaelRevisarPendentes(prismaClient!);
    } catch (e: any) { console.error('[RAFAEL] aprovação:', e?.message); } finally { rafaelAprovando = false; }
  }, 30 * 1000);
}

// 8c) Scheduler: motor de regras (EVO-3) — roda 1x/dia (~7h BRT = 10h UTC).
//     Cria tarefas automáticas (lead parado, renovação próxima). Idempotente.
async function iniciarSchedulerAutomacao() {
  if (!prismaClient) return;
  const HORA_UTC = 10;
  let ultimoDia = '';

  const rodar = async () => {
    try {
      const agora = new Date();
      if (agora.getUTCHours() !== HORA_UTC) return;
      const dia = agora.toISOString().slice(0, 10);
      if (dia === ultimoDia) return; // já rodou hoje
      ultimoDia = dia;

      const { rodarMotorDeRegras } = await import('./services/automation.service.js');
      await rodarMotorDeRegras(prismaClient!);
    } catch (err: any) {
      console.error('[AUTO] Erro no scheduler:', err?.message);
    }
  };

  setInterval(rodar, 15 * 60 * 1000); // verifica a cada 15 min; age 1x/dia na janela
  setTimeout(rodar, 120 * 1000);
  console.log('[BOOT] Scheduler de automação iniciado (motor de regras 1x/dia)');
}

// 8c2) Scheduler do portal de implantação (a cada 10 min): cronômetro esquecido fecha às 23h59, prazos,
//      lembrete da programação, cobrança pendente, avisos ao cliente, vigia do Otávio e ofertas.
async function iniciarSchedulerCronometro() {
  if (!prismaClient) return;
  const rodar = async () => {
    try {
      const { fecharSessoesEsquecidas } = await import('./routes/implantacao-cronometro.js');
      const n = await fecharSessoesEsquecidas(prismaClient!);
      if (n) console.log(`[CRONOMETRO] ${n} sessão(ões) esquecida(s) fechada(s) às 23h59`);
      const { rodarPortal } = await import('./services/implantacao-portal.service.js');
      await rodarPortal(prismaClient!);
    } catch (err: any) {
      console.error('[CRONOMETRO] Erro no scheduler:', err?.message);
    }
  };
  setInterval(rodar, 10 * 60 * 1000);
  setTimeout(rodar, 90 * 1000);
  // Kanban do WhatsApp: fase "Interessados" (interesse + conversando nos últimos 7 dias).
  const funil = async () => {
    try {
      const { moverInteressados, moverFechados } = await import('./services/funil-whatsapp.service.js');
      const n = await moverInteressados(prismaClient!);
      if (n) console.log(`[FUNIL] ${n} conversa(s) movida(s) para Interessados`);
      // Quem fechou (lead Fechado/Ganho ou com implantação) fica na coluna Fechado (13/11/2026).
      const f = await moverFechados(prismaClient!);
      if (f) console.log(`[FUNIL] ${f} conversa(s) de cliente fechado movida(s) para Fechado`);
    } catch (err: any) { console.error('[FUNIL] Erro:', err?.message); }
  };
  setInterval(funil, 10 * 60 * 1000);
  setTimeout(funil, 60 * 1000);
  // Agenda do técnico (12/11/2026): a cada minuto, alerta no WhatsApp do técnico os compromissos que chegaram na hora.
  const agenda = async () => {
    try {
      const { rodarAlertasAgenda } = await import('./services/agenda-tecnico.service.js');
      const n = await rodarAlertasAgenda(prismaClient!);
      if (n) console.log(`[AGENDA] ${n} alerta(s) de compromisso enviado(s)`);
    } catch (err: any) { console.error('[AGENDA] Erro:', err?.message); }
  };
  setInterval(agenda, 60 * 1000);
  setTimeout(agenda, 45 * 1000);
  console.log('[BOOT] Scheduler do portal de implantação iniciado (10 min: cronômetro, prazos, esperas, cobrança, avisos ao cliente, Otávio)');
}

// 8d) Scheduler: sequência de e-mail das padarias — roda 1x/dia (~10h BRT = 13h UTC).
//     Processa LeadSequenciaEmail pendentes e dispara o próximo e-mail de cada um.
async function iniciarSchedulerSequenciaEmail() {
  if (!prismaClient) return;
  const HORA_UTC_SEQUENCIA = 13; // ~10h no horário de Brasília
  let ultimoDiaSequenciaEmail = '';

  const rodarSequenciaEmail = async () => {
    try {
      const agora = new Date();
      if (agora.getUTCHours() !== HORA_UTC_SEQUENCIA) return;
      const dia = agora.toISOString().slice(0, 10);
      if (dia === ultimoDiaSequenciaEmail) return; // já rodou hoje
      ultimoDiaSequenciaEmail = dia;

      const { rodarSchedulerSequenciaEmail } = await import('./services/sequencia-email.service.js');
      const resultado = await rodarSchedulerSequenciaEmail(prismaClient!);
      console.log(`[SEQUENCIA-EMAIL] ${resultado.processados} processados, ${resultado.enviados} enviados, ${resultado.erros} erros`);
    } catch (err: any) {
      console.error('[SEQUENCIA-EMAIL] Erro no scheduler:', err?.message);
    }
  };

  setInterval(rodarSequenciaEmail, 15 * 60 * 1000); // verifica a cada 15 min; age 1x/dia na janela
  setTimeout(rodarSequenciaEmail, 150 * 1000);
  console.log('[BOOT] Scheduler da sequência de e-mail (padarias) iniciado');
}

// 8e) Scheduler: cadência automática de WhatsApp (farmácia/manipulação em
//     AGUARDANDO_RETORNO) — verifica a cada 15 min e dispara o que venceu.
async function iniciarSchedulerCadenciaWhatsapp() {
  if (!prismaClient) return;

  const rodar = async () => {
    try {
      const { rodarSchedulerCadenciaWhatsapp } = await import('./services/whatsapp-cadencia.service.js');
      const resultado = await rodarSchedulerCadenciaWhatsapp(prismaClient!);
      if (resultado.processados > 0) {
        console.log(`[CADENCIA-WPP] ${resultado.processados} processados, ${resultado.enviados} enviados, ${resultado.erros} erros`);
      }
    } catch (err: any) {
      console.error('[CADENCIA-WPP] Erro no scheduler:', err?.message);
    }
  };

  setInterval(rodar, 15 * 60 * 1000);
  setTimeout(rodar, 180 * 1000);
  console.log('[BOOT] Scheduler da cadência de WhatsApp (farmácia/manipulação) iniciado');
}

// 8f) Scheduler: expiração de propostas comerciais — marca EXPIRADA toda
//     proposta sem decisão do cliente após a data de validade.
async function iniciarSchedulerExpiracaoPropostas() {
  if (!prismaClient) return;

  const rodar = async () => {
    try {
      const { rodarSchedulerExpiracaoPropostas } = await import('./services/proposta-expiracao.service.js');
      const resultado = await rodarSchedulerExpiracaoPropostas(prismaClient!);
      if (resultado.expiradas > 0) {
        console.log(`[PROPOSTA-EXPIRACAO] ${resultado.expiradas} proposta(s) marcada(s) como EXPIRADA`);
      }
    } catch (err: any) {
      console.error('[PROPOSTA-EXPIRACAO] Erro no scheduler:', err?.message);
    }
  };

  setInterval(rodar, 60 * 60 * 1000); // 1x/hora — expiração não precisa de granularidade fina
  setTimeout(rodar, 210 * 1000);
  console.log('[BOOT] Scheduler de expiração de propostas iniciado');
}

// 8g) Scheduler: retorno marcado nos casos de churn (26/10/2026) — na hora marcada, aviso no celular
//     do responsável e de quem marcou (uma vez por retorno; o sino de Alertas mostra até concluir).
async function iniciarSchedulerRetornoChurn() {
  if (!prismaClient) return;
  const rodar = async () => {
    try {
      const { avisarRetornosChurn } = await import('./services/churn-retorno.service.js');
      const n = await avisarRetornosChurn(prismaClient!);
      if (n > 0) console.log(`[CHURN-RETORNO] ${n} aviso(s) de retorno enviado(s)`);
    } catch (err: any) {
      console.error('[CHURN-RETORNO] Erro no scheduler:', err?.message);
    }
  };
  setInterval(rodar, 5 * 60 * 1000);
  setTimeout(rodar, 90 * 1000);
  console.log('[BOOT] Scheduler de retornos do churn iniciado (5 min)');
}

// 8) Carrega rotas dinamicamente — cada uma isolada em try/catch.
//    Se UMA rota falhar ao importar/registrar, as outras continuam funcionando
//    e o /health permanece respondendo.
async function loadRoutes() {
  const routeModules: Array<[string, () => Promise<any>, string]> = [
    ['auth',                  () => import('./routes/auth'),                  'authRoutes'],
    ['casos-churn',           () => import('./routes/casos-churn'),           'casosChurnRoutes'],
    ['diagnosis-churn',       () => import('./routes/diagnosis-churn'),       'diagnosisChurnRoutes'],
    ['retencao',              () => import('./routes/retencao'),              'retencaoRoutes'],
    ['dashboard-retencao',    () => import('./routes/dashboard-retencao'),    'dashboardRetencaoRoutes'],
    ['clientes',              () => import('./routes/clientes'),              'clientesRoutes'],
    ['saude-fila',            () => import('./routes/saude-fila'),            'saudeFilaRoutes'],
    ['campanhas',             () => import('./routes/campanhas'),             'campanhasRoutes'],
    ['sequencia-email',       () => import('./routes/sequencia-email'),       'sequenciaEmailRoutes'],
    ['cliente-documentos',    () => import('./routes/cliente-documentos'),    'clienteDocumentosRoutes'],
    ['leads',                 () => import('./routes/leads'),                 'leadsRoutes'],
    ['atividades',            () => import('./routes/atividades'),            'atividadesRoutes'],
    ['propostas',             () => import('./routes/propostas'),             'propostasRoutes'],
    ['contratos',             () => import('./routes/contratos'),             'contratosRoutes'],
    ['metas',                 () => import('./routes/metas'),                 'metasRoutes'],
    ['complementos',          () => import('./routes/complementos'),          'complementosRoutes'],
    ['servicos',              () => import('./routes/servicos'),              'servicosRoutes'],
    ['comissoes',             () => import('./routes/comissoes'),             'comissoesRoutes'],
    ['implantacoes',          () => import('./routes/implantacoes'),          'implantacoesRoutes'],
    ['implantacao-cronometro', () => import('./routes/implantacao-cronometro'), 'implantacaoCronometroRoutes'],
    ['implantacao-portal',    () => import('./routes/implantacao-portal'),    'implantacaoPortalRoutes'],
    ['agenda-tecnico',        () => import('./routes/agenda-tecnico'),        'agendaTecnicoRoutes'],
    ['implantacao-registros', () => import('./routes/implantacao-registros'), 'implantacaoRegistrosRoutes'],
    ['health-score',          () => import('./routes/health-score'),          'healthScoreRoutes'],
    ['dashboard-power',       () => import('./routes/dashboard-power'),       'dashboardPowerRoutes'],
    ['relatorios-comerciais', () => import('./routes/relatorios-comerciais'), 'relatoriosComerciais'],
    ['usuarios',              () => import('./routes/usuarios'),              'usuariosRoutes'],
    ['funil',                 () => import('./routes/funil'),                 'funilRoutes'],
    ['vendas-adicionais',     () => import('./routes/vendas-adicionais'),     'vendasAdicionaisRoutes'],
    ['propostas-comerciais',  () => import('./routes/propostas-comerciais'),  'propostasComerciais'],
    ['kanban-colunas',        () => import('./routes/kanban-colunas'),        'kanbanColunasRoutes'],
    ['quadros',               () => import('./routes/quadros'),               'quadrosRoutes'],
    ['etiquetas',             () => import('./routes/etiquetas'),             'etiquetasRoutes'],
    ['dashboard-comercial',   () => import('./routes/dashboard-comercial'),   'dashboardComercialRoutes'],
    ['contratos-comerciais',  () => import('./routes/contratos-comerciais'),  'contratosComerciais'],
    ['auditoria',             () => import('./routes/auditoria'),             'auditoriaRoutes'],
    ['whatsapp',              () => import('./routes/whatsapp'),              'whatsappRoutes'],
    ['forecast',              () => import('./routes/forecast'),              'forecastRoutes'],
    ['analise-comercial',     () => import('./routes/analise-comercial'),     'analiseComercialRoutes'],
    ['pipeline-comercial',    () => import('./routes/pipeline-comercial'),    'pipelineComercialRoutes'],
    ['financeiro',            () => import('./routes/financeiro'),            'financeiroRoutes'],
    ['pesquisa',              () => import('./routes/pesquisa'),              'pesquisaRoutes'],
    ['relatorio-comercial',   () => import('./routes/relatorio-comercial'),   'relatorioComercialRoutes'],
    ['lancamentos-retroativos', () => import('./routes/lancamentos-retroativos'), 'lancamentosRetroativosRoutes'],
    ['ativos',                () => import('./routes/ativos'),                'ativosRoutes'],
    ['ceo',                   () => import('./routes/ceo'),                   'ceoRoutes'],
    ['kb',                    () => import('./routes/kb'),                    'kbRoutes'],
    ['csat',                  () => import('./routes/csat'),                  'csatRoutes'],
    ['candidatos-representante', () => import('./routes/candidatos-representante'), 'candidatosRepresentanteRoutes'],
    ['sdr',                   () => import('./routes/sdr'),                   'sdrRoutes'],
    ['backups',               () => import('./routes/backups'),               'backupsRoutes'],
    ['painel-tv',             () => import('./routes/painel-tv'),             'painelTvRoutes'],
    ['push',                  () => import('./routes/push'),                  'pushRoutes'],
    ['desempenho',            () => import('./routes/desempenho'),            'desempenhoRoutes'],
    ['ia-modelos',            () => import('./routes/ia-modelos'),            'iaModelosRoutes'],
    ['cronometro',            () => import('./routes/cronometro'),            'cronometroRoutes'],
    ['especialista',          () => import('./routes/especialista'),          'especialistaRoutes'],
    ['heitor',                () => import('./routes/heitor'),                'heitorRoutes'],
    ['joana',                 () => import('./routes/joana'),                 'joanaRoutes'],
    ['diretoria',             () => import('./routes/diretoria'),             'diretoriaRoutes'],
  ];

  let ok = 0;
  let fail = 0;
  for (const [name, importer, exportName] of routeModules) {
    try {
      const mod = await importer();
      const handler = mod[exportName];
      if (typeof handler !== 'function') {
        console.error(`[ROUTES] ${name}: export "${exportName}" não é função (got ${typeof handler})`);
        fail++;
        continue;
      }
      await fastify.register(handler, { prisma: prismaClient });
      ok++;
    } catch (err: any) {
      fail++;
      console.error(`[ROUTES] Falha ao carregar "${name}":`, err?.message || err);
      if (err?.stack) console.error(err.stack);
    }
  }
  console.log(`[ROUTES] ${ok} carregadas, ${fail} falharam`);
}

// 9) Start — listen primeiro (pra Railway ver a porta aberta), rotas depois.
//    Não, espera — Fastify exige registrar tudo antes do listen. Fazemos na ordem
//    correta mas envolvido em try/catch máximo.
const start = async () => {
  const port = parseInt(process.env.PORT || process.env.FASTIFY_PORT || '3001', 10);
  console.log(`[BOOT] Iniciando — porta=${port} host=0.0.0.0`);

  try {
    await loadRoutes();
  } catch (err: any) {
    console.error('[BOOT] loadRoutes lançou (não deveria):', err?.message || err);
  }

  try {
    await fastify.listen({ port, host: '0.0.0.0' });
    console.log(`[BOOT] ✅ Servidor escutando em 0.0.0.0:${port}`);
    console.log(`[BOOT] Health: http://0.0.0.0:${port}/health`);
    iniciarSchedulerLembretes();
    iniciarSchedulerDigest();
    iniciarSchedulerResumoExecutivo();
    iniciarSchedulerAssistente();
    iniciarSchedulerAutomacao();
    iniciarSchedulerCronometro();
    iniciarSchedulerSequenciaEmail();
    iniciarSchedulerCadenciaWhatsapp();
    iniciarSchedulerExpiracaoPropostas();
    iniciarSchedulerRetornoChurn();
    if (licencaSaas && !licencaSaas.modoCasa()) {
      const l = licencaSaas;
      const rodar = () => l.atualizar().then(x => { if (!x.pode_gravar) console.warn('[LICENÇA] CRM só para consulta:', x.aviso); }).catch(() => {});
      rodar();
      setInterval(rodar, 15 * 60 * 1000).unref?.();
      console.log('[BOOT] Licença da Satelis ligada (consulta a cada 15 min)');
    }

    import('./services/whatsapp-eventos.service.js')
      .then(({ iniciarHeartbeatSSE }) => { iniciarHeartbeatSSE(); console.log('[BOOT] Heartbeat SSE do WhatsApp iniciado'); })
      .catch((e) => console.error('[BOOT] Falha ao iniciar heartbeat SSE:', e?.message));

    // Keepalive: MySQL do Railway fecha conexões idle após ~8 min.
    // Um SELECT 1 a cada 4 min mantém a conexão viva sem custo.
    if (prismaClient) {
      setInterval(async () => {
        try { await prismaClient.$queryRaw`SELECT 1`; }
        catch { /* silencioso — reconecta sozinho na próxima query */ }
      }, 4 * 60 * 1000);
      console.log('[BOOT] Keepalive do banco iniciado (4 min)');
    }
  } catch (err: any) {
    console.error('[BOOT] ❌ Falha no fastify.listen:', err?.message || err);
    if (err?.stack) console.error(err.stack);
    // Mesmo se listen falhar, NÃO matamos o processo imediatamente —
    // o Railway vai re-tentar, mas o log fica visível.
    process.exit(1);
  }
};

start().catch((err) => {
  console.error('[BOOT] start() rejeitou:', err?.stack || err);
  process.exit(1);
});
