// NPS automático (cartão #128, 23/12/2026). Puro: convite assinado, quem recebe a pesquisa semestral e a de 30 dias
// depois da virada, e o texto do e-mail. A pesquisa depois do atendimento técnico fica no CRM de atendimento
// (decisão da Jessica, 23/12/2026); aqui ficam só os gatilhos do comercial e do pós-venda, todos por e-mail, para
// não gastar o número de WhatsApp (API não oficial).

import { createHmac, timingSafeEqual } from 'crypto';

export const DIA_MS = 86400000;
/** Intervalo da pesquisa semestral (e de qualquer resposta que conte como "já respondeu"). */
export const DIAS_SEMESTRAL = 180;
/** Cliente novo fica com a pesquisa dos 30 dias depois da virada; a semestral só começa depois disto. */
export const CARENCIA_CLIENTE_NOVO_DIAS = 90;
/** Janela da pesquisa pós-virada: de 30 a 60 dias depois que a loja virou (não pesquisa virada antiga). */
export const VIRADA_DE_DIAS = 30;
export const VIRADA_ATE_DIAS = 60;
export const POR_DIA_PADRAO = 20;

/** S = semestral, V = 30 dias após a virada, I = fim da implantação. */
export type OrigemConvite = 'S' | 'V' | 'I';
export const ORIGENS: OrigemConvite[] = ['S', 'V', 'I'];
/** Casos de churn ainda em tratamento (os outros estão encerrados). */
export const STATUS_CASO_ABERTO = ['NOVO', 'DIAGNOSTICADO', 'PLANEJADO', 'EXECUTANDO'];

const assinatura = (base: string, segredo: string) => createHmac('sha256', segredo).update(`nps:${base}`).digest('base64url').slice(0, 22);

/** Convite da pesquisa: liga a resposta ao cliente sem ele digitar a razão social. */
export function gerarConvite(clienteId: string, origem: OrigemConvite, segredo: string): string {
  const base = `${clienteId}.${origem}`;
  return `${base}.${assinatura(base, segredo)}`;
}

export function lerConvite(token: string | null | undefined, segredo: string): { clienteId: string; origem: OrigemConvite } | null {
  const m = String(token || '').trim().match(/^([A-Za-z0-9_-]{6,64})\.([SVI])\.([A-Za-z0-9_-]{22})$/);
  if (!m) return null;
  const esperado = Buffer.from(assinatura(`${m[1]}.${m[2]}`, segredo));
  const veio = Buffer.from(m[3]);
  if (esperado.length !== veio.length || !timingSafeEqual(esperado, veio)) return null;
  return { clienteId: m[1], origem: m[2] as OrigemConvite };
}

export const linkPesquisa = (front: string, convite: string | null, extra = '') =>
  `${front.replace(/\/$/, '')}/pesquisa${convite ? `?t=${encodeURIComponent(convite)}${extra}` : ''}`;

export const emailValido = (e: string | null | undefined) => /^[^\s@,;]+@[^\s@,;]+\.[a-z]{2,}$/i.test(String(e || '').trim());
export const normalizarEmail = (e: string) => e.trim().toLowerCase();

export type ClienteNps = { id: string; email: string | null; situacao: string | null; created_at: Date };

/**
 * Quem recebe a pesquisa semestral hoje: cliente ativo com e-mail, com mais de 90 dias de casa, sem resposta nem envio
 * semestral nos últimos 180 dias, sem caso de churn aberto e que não pediu para sair. Um envio por e-mail (o mesmo dono
 * com várias lojas recebe uma vez). Ordem: quem está há mais tempo sem ser ouvido.
 */
export function escolherSemestral(p: {
  clientes: ClienteNps[];
  ultimaResposta: Map<string, Date>;
  ultimoEnvio: Map<string, Date>;
  sairam: Set<string>;
  emailsQueSairam: Set<string>;
  casosAbertos: Set<string>;
  agora: Date;
  limite: number;
}): { clienteId: string; email: string; mesmoEmail: string[] }[] {
  const corte = p.agora.getTime() - DIAS_SEMESTRAL * DIA_MS;
  const corteNovo = p.agora.getTime() - CARENCIA_CLIENTE_NOVO_DIAS * DIA_MS;
  const porEmail = new Map<string, ClienteNps[]>();
  for (const c of p.clientes) {
    if (!emailValido(c.email)) continue;
    const e = normalizarEmail(c.email!);
    porEmail.set(e, [...(porEmail.get(e) || []), c]);
  }
  const candidatos: { clienteId: string; email: string; mesmoEmail: string[]; ultimo: number; casa: number }[] = [];
  for (const [email, grupo] of porEmail) {
    if (p.emailsQueSairam.has(email)) continue;
    // O e-mail inteiro fica de fora se qualquer loja dele foi ouvida há pouco, saiu ou está com caso aberto.
    if (grupo.some(c => p.sairam.has(c.id) || p.casosAbertos.has(c.id))) continue;
    const toques = grupo.flatMap(c => [p.ultimaResposta.get(c.id), p.ultimoEnvio.get(c.id)]).filter(Boolean).map(d => d!.getTime());
    const ultimo = toques.length ? Math.max(...toques) : 0;
    if (ultimo > corte) continue;
    const ativos = grupo.filter(c => (c.situacao || 'ATIVA') === 'ATIVA' && c.created_at.getTime() <= corteNovo);
    if (!ativos.length) continue;
    ativos.sort((a, b) => a.created_at.getTime() - b.created_at.getTime());
    candidatos.push({ clienteId: ativos[0].id, email, mesmoEmail: grupo.map(c => c.id), ultimo, casa: ativos[0].created_at.getTime() });
  }
  candidatos.sort((a, b) => a.ultimo - b.ultimo || a.casa - b.casa);
  return candidatos.slice(0, Math.max(0, p.limite)).map(({ clienteId, email, mesmoEmail }) => ({ clienteId, email, mesmoEmail }));
}

/**
 * Pesquisa 30 dias depois da virada, por e-mail: só para quem NÃO está no fluxo de botões do WhatsApp (proposta com
 * boas-vindas enviadas já recebe a pesquisa por lá), ainda não recebeu esta pesquisa e não respondeu nada desde a virada.
 */
export function elegivelPosVirada(p: {
  virada: Date | null; agora: Date; jaEnviada: boolean; noFluxoWhatsapp: boolean; respondeuDepoisDaVirada: boolean; cancelada: boolean;
}): boolean {
  if (!p.virada || p.jaEnviada || p.noFluxoWhatsapp || p.respondeuDepoisDaVirada || p.cancelada) return false;
  const dias = (p.agora.getTime() - p.virada.getTime()) / DIA_MS;
  return dias >= VIRADA_DE_DIAS && dias <= VIRADA_ATE_DIAS;
}

/** Nota alta: a tela de obrigado pede indicação (mesma regra no frontend). */
export const pedeIndicacao = (score: number, notaGeral: number) => score >= 80 && notaGeral >= 4;

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** E-mail da pesquisa (semestral ou pós-virada): curto, um botão, link para sair. */
export function emailPesquisa(p: { origem: 'S' | 'V' | 'I'; empresa: string; link: string; linkSair: string }): { assunto: string; html: string } {
  const empresa = esc(p.empresa.trim() || 'sua empresa');
  const assunto = p.origem === 'V'
    ? `Um mês de Prosystem: como está sendo na ${p.empresa.trim() || 'sua empresa'}?`
    : p.origem === 'I'
      ? 'Como foi a sua implantação? Leva 1 minuto'
      : 'Como está sendo a Prosystem para você? Leva 2 minutos';
  const abertura = p.origem === 'V'
    ? `Já faz um mês que a <b>${empresa}</b> começou a usar o sistema. Queremos saber como está sendo até aqui.`
    : p.origem === 'I'
      ? `A implantação da <b>${empresa}</b> foi concluída. Conte como foi o nosso atendimento.`
      : `Duas vezes por ano perguntamos aos nossos clientes como está sendo a experiência com a Prosystem. Sua opinião sobre a <b>${empresa}</b> ajuda a gente a melhorar o suporte e o sistema.`;
  const html = `<!doctype html><html><body style="margin:0;background:#f2f5f9;font-family:'Segoe UI',Arial,sans-serif;color:#1d2b3a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border-radius:14px;overflow:hidden">
<tr><td style="background:#0d2238;padding:18px 24px;color:#fff;font-size:18px;font-weight:800">Pro<span style="color:#7cc4ff">System</span></td></tr>
<tr><td style="padding:24px">
<p style="margin:0 0 14px;font-size:15px;line-height:1.6">Olá!</p>
<p style="margin:0 0 20px;font-size:15px;line-height:1.6">${abertura}</p>
<p style="margin:0 0 24px;text-align:center"><a href="${esc(p.link)}" style="display:inline-block;background:#1565c0;color:#fff;text-decoration:none;font-weight:700;padding:13px 28px;border-radius:10px;font-size:15px">Responder a pesquisa</a></p>
<p style="margin:0;font-size:13px;line-height:1.6;color:#5b6b7c">Se algo não estiver bem, é só contar na pesquisa: nossa equipe entra em contato.</p>
</td></tr>
<tr><td style="padding:14px 24px;border-top:1px solid #e3e8ef;font-size:12px;color:#8a97a6">Prosystem Sistemas · (27) 3327-6739<br><a href="${esc(p.linkSair)}" style="color:#8a97a6">Não quero mais receber esta pesquisa</a></td></tr>
</table></td></tr></table></body></html>`;
  return { assunto, html };
}
