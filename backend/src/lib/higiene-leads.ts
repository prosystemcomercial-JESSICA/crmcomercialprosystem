// Limpeza dos leads parados em "Novo lead" (cartão #121 do Satelis Central, 23/12/2026).
// Puro, sem banco: o serviço services/higiene-leads.service.ts lê os dados e grava; os testes ficam em
// tests/higiene-leads.test.ts.
//
// Regra da casa: nada é apagado. O lead separado ganha uma etiqueta com o motivo, uma anotação no histórico
// (de onde saiu e por quê) e vai para a coluna "Separados na limpeza" do quadro. Quem discordar arrasta de volta.
// O que sobra fica em "Novo lead" e entra na fila do Julio na ordem da pontuação (pontuacaoFila).

import { numeroWhatsapp } from './assistente/campanhas';
import { ehRede } from './assistente/heitor';

/** Coluna do quadro para onde vão os leads separados. Fica fora do funil ativo e da fila dos agentes. */
export const ETAPA_SEPARADO = 'SEPARADO_LIMPEZA';
export const COLUNA_SEPARADO = { chave: ETAPA_SEPARADO, nome: 'Separados na limpeza', cor: '#9ca3af' } as const;

export type MotivoHigiene = 'JA_CLIENTE' | 'DUPLICADO' | 'SEM_WHATSAPP' | 'FORA_DO_PERFIL';

/** Uma etiqueta de sistema por motivo (nome visível no cartão do lead). */
export const ETIQUETAS_HIGIENE: Record<MotivoHigiene, { nome: string; cor: string; descricao: string }> = {
  JA_CLIENTE: { nome: 'Limpeza: já é cliente', cor: '#15803d', descricao: 'Telefone ou CNPJ de um cliente ativo da Prosystem. Atender como cliente, não como lead.' },
  DUPLICADO: { nome: 'Limpeza: duplicado', cor: '#7c3aed', descricao: 'Mesmo telefone ou CNPJ de outro lead que continua no funil.' },
  SEM_WHATSAPP: { nome: 'Limpeza: sem WhatsApp', cor: '#b45309', descricao: 'Sem celular válido no cadastro, ou o WhatsApp já respondeu que o número não existe.' },
  FORA_DO_PERFIL: { nome: 'Limpeza: fora do perfil', cor: '#6b7280', descricao: 'Não é farmácia, drogaria, manipulação nem padaria, ou é rede grande com sistema próprio.' },
};
export const NOMES_ETIQUETAS_HIGIENE = Object.values(ETIQUETAS_HIGIENE).map(e => e.nome);

/** O que se sabe de um lead, já lido do banco. */
export type LeadHigiene = {
  id: string;
  nome: string;
  nome_fantasia?: string | null;
  razao_social?: string | null;
  empresa?: string | null;
  cnpj?: string | null;
  segmento?: string | null;
  estado?: string | null;
  cidade?: string | null;
  origem?: string | null;
  temperatura?: string | null;
  etapa_comercial?: string | null;
  responsavel_nome?: string | null;
  responsavel_telefone?: string | null;
  telefone?: string | null;
  created_at: Date;
};

/** Dados de fora do lead que a regra usa (montados pelo serviço). */
export type ContextoHigiene = {
  /** Últimos 8 dígitos dos telefones de clientes ATIVOS. */
  telefonesClientes: Set<string>;
  /** CNPJs (14 dígitos) de clientes ATIVOS. */
  cnpjsClientes: Set<string>;
  /** Últimos 8 dígitos dos números que o WhatsApp já disse que não existem. */
  numerosSemWhatsapp: Set<string>;
  /** Lead → lead que fica no funil quando os dois são o mesmo contato (montado por escolherDuplicados). */
  duplicadoDe: Map<string, { id: string; nome: string; por: 'telefone' | 'CNPJ' }>;
};

export type Veredito = { motivo: MotivoHigiene; texto: string };

const digitos = (s: string | null | undefined) => String(s || '').replace(/\D/g, '');
export const fim8 = (s: string | null | undefined) => digitos(s).slice(-8);
export const cnpj14 = (s: string | null | undefined) => { const d = digitos(s); return d.length === 14 && !/^(\d)\1+$/.test(d) ? d : null; };
const norm = (s: string | null | undefined) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Todos os telefones do lead, só dígitos (o responsável primeiro). */
export function telefonesDoLead(l: Pick<LeadHigiene, 'responsavel_telefone' | 'telefone'>): string[] {
  return [l.responsavel_telefone, l.telefone].map(digitos).filter(d => d.length >= 8);
}

/** Número de mentira preenchido em formulário: 99999-9999, 11111-1111, 12345-678. */
export function numeroFalso(n: string): boolean {
  const f = n.replace(/\D/g, '').slice(-8);
  return /^(\d)\1{7}$/.test(f) || f === '12345678' || f === '87654321';
}

/** Celular do lead no formato do WhatsApp (o mesmo critério da fila dos agentes) ou null. */
export function whatsappDoLead(l: Pick<LeadHigiene, 'responsavel_telefone' | 'telefone'>): string | null {
  return [l.responsavel_telefone, l.telefone].map(numeroWhatsapp).find(n => !!n && !numeroFalso(n)) || null;
}

const SEGMENTO_OK = /farmac|drogar|manipul|homeopat|padar|panific|confeit/;
const SEGMENTO_FORA = /veterin|pet ?shop|hospital|clinica|laborator|distribuid|atacad|supermerc|hipermerc|mercado|roupa|moda|vestuar|calcad|otica|cosmetic|perfumar|restaurant|bar\b|academia|escola|oficina|auto ?pecas|material de construcao|varejo/;

/** Segmento do lead: dentro (atendido pela Prosystem), fora ou desconhecido. Rede grande = fora. */
export function perfilDoLead(l: Pick<LeadHigiene, 'segmento' | 'nome' | 'nome_fantasia' | 'razao_social' | 'empresa'>): 'dentro' | 'fora' | 'desconhecido' {
  const nomes = [l.nome, l.nome_fantasia, l.razao_social, l.empresa].filter(Boolean).join(' ');
  if (nomes && ehRede(nomes)) return 'fora';
  const seg = norm(l.segmento);
  if (seg && SEGMENTO_OK.test(seg)) return 'dentro';
  // Segmento vazio ou genérico: o nome da empresa costuma dizer o ramo ("Drogaria X", "Padaria Y").
  const n = norm(nomes);
  if (SEGMENTO_OK.test(n) || /\bfarma|\bdroga/.test(n)) return 'dentro';
  if (seg && SEGMENTO_FORA.test(seg)) return 'fora';
  if (seg) return 'fora'; // segmento informado e não é do ramo (ex.: ROUPAS)
  return 'desconhecido';
}

/**
 * Por que o lead sai de "Novo lead", ou null se ele fica. Ordem: já é cliente → duplicado → sem WhatsApp →
 * fora do perfil (o primeiro motivo que valer é o anotado).
 */
export function classificarLead(l: LeadHigiene, ctx: ContextoHigiene): Veredito | null {
  const tels = telefonesDoLead(l).filter(t => !numeroFalso(t)).map(fim8);
  const cnpj = cnpj14(l.cnpj);
  if (tels.some(t => ctx.telefonesClientes.has(t))) return { motivo: 'JA_CLIENTE', texto: 'o telefone é de um cliente ativo da Prosystem' };
  if (cnpj && ctx.cnpjsClientes.has(cnpj)) return { motivo: 'JA_CLIENTE', texto: 'o CNPJ é de um cliente ativo da Prosystem' };
  const dup = ctx.duplicadoDe.get(l.id);
  if (dup) return { motivo: 'DUPLICADO', texto: `mesmo ${dup.por} do lead "${dup.nome}", que continua no funil` };
  const wpp = whatsappDoLead(l);
  if (!tels.length) return { motivo: 'SEM_WHATSAPP', texto: telefonesDoLead(l).length ? 'o telefone do cadastro é falso (ex.: 99999-9999)' : 'o cadastro não tem telefone' };
  if (wpp && ctx.numerosSemWhatsapp.has(fim8(wpp))) return { motivo: 'SEM_WHATSAPP', texto: 'o WhatsApp respondeu que o número não existe' };
  if (!wpp) return { motivo: 'SEM_WHATSAPP', texto: 'só tem telefone fixo ou número inválido (dá para ligar, mas o agente não chama)' };
  if (perfilDoLead(l) === 'fora') return { motivo: 'FORA_DO_PERFIL', texto: `fora do perfil da Prosystem${l.segmento ? ` (segmento "${l.segmento}")` : ' (rede grande)'}` };
  return null;
}

/** Lead que já foi trabalhado (ou o candidato mais completo) e por isso fica quando há repetido. */
export type CandidatoDuplicado = LeadHigiene & { trabalhado: boolean };

/** Quantos dados úteis o cadastro tem (desempate de duplicados). */
function completude(l: LeadHigiene): number {
  return [l.cnpj, l.segmento, l.cidade, l.estado, l.responsavel_nome, whatsappDoLead(l), l.nome_fantasia || l.razao_social].filter(Boolean).length;
}

/**
 * Agrupa os leads pelo mesmo contato (últimos 8 dígitos de um celular ou CNPJ) e escolhe quem fica:
 * o que já foi trabalhado; entre os não trabalhados, o mais completo e, no empate, o mais antigo.
 * Devolve só os leads NÃO trabalhados que sobram (os que serão separados como duplicados).
 * Telefone fixo não agrupa (central de rede e PABX repetem entre lojas diferentes).
 */
export function escolherDuplicados(leads: CandidatoDuplicado[]): Map<string, { id: string; nome: string; por: 'telefone' | 'CNPJ' }> {
  const grupos = new Map<string, CandidatoDuplicado[]>();
  const add = (k: string, l: CandidatoDuplicado) => { const g = grupos.get(k); if (g) { if (!g.includes(l)) g.push(l); } else grupos.set(k, [l]); };
  for (const l of leads) {
    const wpp = whatsappDoLead(l);
    if (wpp) add(`t:${fim8(wpp)}`, l);
    const c = cnpj14(l.cnpj);
    if (c) add(`c:${c}`, l);
  }
  const ordem = (a: CandidatoDuplicado, b: CandidatoDuplicado) =>
    Number(b.trabalhado) - Number(a.trabalhado) || completude(b) - completude(a) || a.created_at.getTime() - b.created_at.getTime() || a.id.localeCompare(b.id);
  const saida = new Map<string, { id: string; nome: string; por: 'telefone' | 'CNPJ' }>();
  // CNPJ primeiro (identifica a empresa com certeza), depois telefone.
  const chaves = [...grupos.keys()].sort((a, b) => (a[0] === b[0] ? 0 : a[0] === 'c' ? -1 : 1));
  for (const k of chaves) {
    const g = grupos.get(k)!.filter(l => !saida.has(l.id));
    if (g.length < 2) continue;
    const [fica, ...resto] = [...g].sort(ordem);
    for (const l of resto) if (!l.trabalhado) saida.set(l.id, { id: fica.id, nome: fica.nome_fantasia || fica.nome, por: k[0] === 'c' ? 'CNPJ' : 'telefone' });
  }
  return saida;
}

const INBOUND = /formulario|whatsapp|instagram|indica|campanha|site|blog|trafego|facebook|google/;

/**
 * Pontuação de 0 a 100 para a ordem da fila do Julio (quem é chamado primeiro). Só perfil e sinais do cadastro;
 * a pontuação única com a conversa é o cartão #122. Temperatura vinda de planilha importada não conta.
 */
export function pontuacaoFila(l: LeadHigiene, agora = new Date()): number {
  let p = 0;
  const perfil = perfilDoLead(l);
  p += perfil === 'dentro' ? 25 : perfil === 'desconhecido' ? 5 : 0;
  if (whatsappDoLead(l)) p += 15;
  if (cnpj14(l.cnpj)) p += 10;
  if (l.responsavel_nome?.trim()) p += 5;
  const uf = norm(l.estado).trim();
  if (uf === 'es' || /vitoria|vila velha|serra|cariacica|guarapari|linhares|colatina|cachoeiro/.test(norm(l.cidade))) p += 15;
  else if (uf) p += 5;
  const origem = norm(l.origem);
  if (INBOUND.test(origem)) p += 20;
  else if (/recupera/.test(origem)) p += 15;
  else if (/prospec/.test(origem)) p += 10;
  const importado = /importa/.test(origem);
  if (!importado) p += l.temperatura === 'MUITO_QUENTE' ? 10 : l.temperatura === 'QUENTE' ? 8 : l.temperatura === 'MORNO' ? 4 : 0;
  if (l.etapa_comercial && l.etapa_comercial !== 'NOVO_LEAD') p += 10; // já andou no funil
  const dias = (agora.getTime() - l.created_at.getTime()) / 864e5;
  p += dias <= 30 ? 15 : dias <= 90 ? 10 : dias <= 180 ? 5 : 0;
  return Math.max(0, Math.min(100, p));
}

/** Ordena para a fila: maior pontuação primeiro; no empate, o mais novo. */
export function ordenarPorPontuacao<T extends LeadHigiene>(leads: T[], agora = new Date()): T[] {
  const pts = new Map(leads.map(l => [l.id, pontuacaoFila(l, agora)]));
  return [...leads].sort((a, b) => pts.get(b.id)! - pts.get(a.id)! || b.created_at.getTime() - a.created_at.getTime());
}
