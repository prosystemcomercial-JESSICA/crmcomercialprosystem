// Limpeza dos leads parados em "Novo lead" (cartão #121, 23/12/2026). A regra fica em lib/higiene-leads.ts;
// aqui só se lê o banco e se grava. Nada é apagado: etiqueta + anotação no histórico + coluna "Separados na limpeza".
// Rodar: `npx tsx scripts/higienizar-leads.ts` (só mostra) ou `--gravar` (aplica).

import type { PrismaClient } from '@prisma/client';
import { telefonesDoCliente } from '../lib/assistente/campanhas';
import {
  COLUNA_SEPARADO, ETAPA_SEPARADO, ETIQUETAS_HIGIENE, NOMES_ETIQUETAS_HIGIENE,
  classificarLead, cnpj14, escolherDuplicados, fim8, ordenarPorPontuacao, pontuacaoFila,
  type CandidatoDuplicado, type MotivoHigiene,
} from '../lib/higiene-leads';

export type ResultadoHigiene = {
  gravado: boolean;
  analisados: number;
  separados: Record<MotivoHigiene, number>;
  ficam: number;
  ja_marcados_antes: number;
  faixas_pontuacao: Record<string, number>;
  /** Só id e pontuação (nome de lead não vai para log nem Git). */
  primeiros_da_fila: { id: string; pontuacao: number }[];
};

const SELECAO = {
  id: true, nome: true, nome_fantasia: true, razao_social: true, empresa: true, cnpj: true, segmento: true, estado: true, cidade: true,
  origem: true, temperatura: true, etapa_comercial: true, etapa_sdr: true, status: true, responsavel_nome: true, responsavel_telefone: true,
  telefone: true, created_at: true,
  _count: { select: { atividades: true, propostas: true } },
} as const;

export async function higienizarLeads(prisma: PrismaClient, opts: { gravar?: boolean; agora?: Date; quem?: string } = {}): Promise<ResultadoHigiene> {
  const agora = opts.agora || new Date();
  const quem = opts.quem || 'Limpeza de leads';

  // Clientes ativos (telefone e CNPJ).
  const clientes = await prisma.cliente.findMany({
    where: { NOT: { situacao: 'INATIVA' } },
    select: { cnpj: true, ddd: true, telefone: true, telefone1: true, telefone2: true, tel_contato: true, tel_contato2: true },
  });
  const telefonesClientes = new Set(clientes.flatMap(c => telefonesDoCliente(c)).map(fim8).filter(t => t.length === 8));
  const cnpjsClientes = new Set(clientes.map(c => cnpj14(c.cnpj)).filter(Boolean) as string[]);

  // Agentes: quem já está com um agente foi trabalhado; quem o WhatsApp recusou é "sem WhatsApp".
  const sdrs = await prisma.sdrLead.findMany({ select: { lead_id: true, numero: true, status: true } });
  const numerosSemWhatsapp = new Set(sdrs.filter(s => s.status === 'SEM_WHATSAPP').map(s => fim8(s.numero)));
  const comAgente = sdrs.filter(s => s.status !== 'SEM_WHATSAPP');
  const leadsComAgente = new Set(comAgente.map(s => s.lead_id).filter(Boolean) as string[]);
  const numerosComAgente = new Set(comAgente.map(s => fim8(s.numero)));

  // Anotação feita por uma pessoa também conta como trabalhado.
  const comAnotacao = new Set((await prisma.leadObservacao.findMany({
    where: { tipo: { not: 'SISTEMA' }, lead: { deleted_at: null, etapa_comercial: 'NOVO_LEAD' } }, select: { lead_id: true }, distinct: ['lead_id'],
  })).map(o => o.lead_id));
  // Já separado antes (ou etiqueta mantida por quem arrastou de volta): não mexe de novo.
  const jaMarcados = new Set((await prisma.leadEtiquetaAplicada.findMany({
    where: { etiqueta: { nome: { in: NOMES_ETIQUETAS_HIGIENE }, sistema: true } }, select: { lead_id: true },
  })).map(a => a.lead_id));

  const todos = await prisma.lead.findMany({ where: { deleted_at: null }, select: SELECAO });
  const trabalhado = (l: typeof todos[number]) =>
    l.etapa_comercial !== 'NOVO_LEAD' || l.status !== 'NOVO' || l._count.atividades > 0 || l._count.propostas > 0
    || (!!l.etapa_sdr && l.etapa_sdr !== 'NOVO_LEAD') || leadsComAgente.has(l.id) || comAnotacao.has(l.id)
    || [l.responsavel_telefone, l.telefone].some(t => fim8(t).length === 8 && numerosComAgente.has(fim8(t)));

  const foiTrabalhado = new Map(todos.map(l => [l.id, trabalhado(l)]));
  const candidatos: CandidatoDuplicado[] = todos.map(l => ({ ...l, trabalhado: foiTrabalhado.get(l.id)! }));
  // Quem já foi separado na limpeza (ou tem a etiqueta) não entra na busca de duplicados: senão, numa segunda rodada,
  // o lead que ficou viraria "duplicado" do que saiu (achado na conferência de 23/12/2026).
  const duplicadoDe = escolherDuplicados(candidatos.filter(l => !jaMarcados.has(l.id) && l.etapa_comercial !== ETAPA_SEPARADO));
  const ctx = { telefonesClientes, cnpjsClientes, numerosSemWhatsapp, duplicadoDe };

  const naoTrabalhados = candidatos.filter(l => !foiTrabalhado.get(l.id) && l.etapa_comercial === 'NOVO_LEAD');
  const separados: Record<MotivoHigiene, number> = { JA_CLIENTE: 0, DUPLICADO: 0, SEM_WHATSAPP: 0, FORA_DO_PERFIL: 0 };
  const ficam: CandidatoDuplicado[] = [];
  const aplicar: { id: string; motivo: MotivoHigiene; texto: string }[] = [];
  let jaMarcadosAntes = 0;
  for (const l of naoTrabalhados) {
    if (jaMarcados.has(l.id)) { jaMarcadosAntes++; continue; }
    const v = classificarLead(l, ctx);
    if (v) { separados[v.motivo]++; aplicar.push({ id: l.id, ...v }); } else ficam.push(l);
  }

  if (opts.gravar && aplicar.length) {
    // Coluna do quadro (dado, não estrutura do banco): criada uma vez, no fim do quadro padrão.
    if (!(await prisma.kanbanColuna.findUnique({ where: { chave: ETAPA_SEPARADO } }))) {
      const ultima = await prisma.kanbanColuna.findFirst({ where: { quadro_id: null }, orderBy: { ordem: 'desc' }, select: { ordem: true } });
      await prisma.kanbanColuna.create({ data: { ...COLUNA_SEPARADO, ordem: (ultima?.ordem ?? 98) + 1, created_by: 'system' } });
    }
    const etiquetas = {} as Record<MotivoHigiene, string>;
    for (const [motivo, e] of Object.entries(ETIQUETAS_HIGIENE) as [MotivoHigiene, typeof ETIQUETAS_HIGIENE[MotivoHigiene]][]) {
      const atual = await prisma.etiqueta.findFirst({ where: { nome: e.nome, sistema: true }, select: { id: true } });
      etiquetas[motivo] = atual?.id || (await prisma.etiqueta.create({ data: { ...e, tipo: 'LEAD', sistema: true, created_by: 'system' } })).id;
    }
    for (const a of aplicar) {
      await prisma.$transaction([
        prisma.leadEtiquetaAplicada.upsert({ where: { lead_id_etiqueta_id: { lead_id: a.id, etiqueta_id: etiquetas[a.motivo] } }, create: { lead_id: a.id, etiqueta_id: etiquetas[a.motivo] }, update: {} }),
        prisma.lead.update({ where: { id: a.id }, data: { etapa_comercial: ETAPA_SEPARADO } }),
        prisma.leadObservacao.create({ data: {
          lead_id: a.id, tipo: 'SISTEMA', coluna_anterior: 'NOVO_LEAD', coluna_nova: ETAPA_SEPARADO, created_by: 'system', created_by_name: quem,
          descricao: `🧹 Separado na limpeza dos leads nunca trabalhados: ${a.texto}. Nada foi apagado; se não concordar, arraste de volta para "Novo lead".`,
        } }),
      ]);
    }
  }

  const faixas: Record<string, number> = { '70 a 100': 0, '50 a 69': 0, '30 a 49': 0, '0 a 29': 0 };
  for (const l of ficam) {
    const p = pontuacaoFila(l, agora);
    faixas[p >= 70 ? '70 a 100' : p >= 50 ? '50 a 69' : p >= 30 ? '30 a 49' : '0 a 29']++;
  }
  return {
    gravado: !!opts.gravar,
    analisados: naoTrabalhados.length,
    separados,
    ficam: ficam.length,
    ja_marcados_antes: jaMarcadosAntes,
    faixas_pontuacao: faixas,
    primeiros_da_fila: ordenarPorPontuacao(ficam, agora).slice(0, 10).map(l => ({ id: l.id, pontuacao: pontuacaoFila(l, agora) })),
  };
}
