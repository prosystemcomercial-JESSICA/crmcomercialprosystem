import { FastifyInstance } from 'fastify';
import { PrismaClient } from '@prisma/client';
import { requireGestor } from '@/lib/scope';

// Saúde da fila: cópia diária da foto que o sistema de suporte (crm.prosystemnet.com) calcula para cada grupo técnico
// (tabela SaudeFilaSuporte, preenchida pelo radar diário). Só leitura aqui. Pedido da Jessica, 23/12/2026.

const INDICADORES: Record<string, string> = {
  queue: 'Fila (prazo de resposta)',
  contingency: 'Contingência',
  imendes: 'iMendes',
  avant: 'Avant',
  contact: 'Contato com o cliente',
  mood: 'Humor do cliente',
  punctuality: 'Pontualidade dos técnicos',
};

export async function saudeFilaRoutes(fastify: FastifyInstance, options: { prisma: PrismaClient }) {
  const { prisma } = options;

  fastify.get('/saude-fila', async (request, reply) => {
    if (!requireGestor(request, reply)) return;
    const { data } = request.query as { data?: string };
    const datas = (await prisma.saudeFilaSuporte.findMany({ distinct: ['ref_date'], select: { ref_date: true }, orderBy: { ref_date: 'desc' }, take: 60 }))
      .map(d => d.ref_date.toISOString().slice(0, 10));
    if (!datas.length) return reply.send({ status: 'success', data: { datas: [], data: null, grupos: [], historico: [], indicadores: INDICADORES } });
    const escolhida = data && datas.includes(data) ? data : datas[0];
    const fotos = await prisma.saudeFilaSuporte.findMany({ where: { ref_date: new Date(`${escolhida}T00:00:00Z`) }, orderBy: { score: 'asc' } });

    // companyId do suporte → cliente do Comercial (Cliente.suporte_id), para o link da ficha.
    const ids = new Set<number>();
    for (const f of fotos) {
      const d: any = f.dados || {};
      for (const ind of Object.values(d.indicators || {}) as any[]) for (const it of ind?.items || []) if (it?.companyId) ids.add(Number(it.companyId));
      for (const it of d.profitability?.items || []) if (it?.companyId) ids.add(Number(it.companyId));
    }
    const clientes = ids.size ? await prisma.cliente.findMany({ where: { suporte_id: { in: [...ids] } }, select: { id: true, suporte_id: true, situacao: true } }) : [];
    const porSup = new Map(clientes.map(c => [c.suporte_id, c]));
    const comCliente = (it: any) => { const c = it?.companyId ? porSup.get(Number(it.companyId)) : undefined; return { ...it, cliente_id: c?.id || null, situacao: c?.situacao || null }; };

    const grupos = fotos.map(f => {
      const d: any = f.dados || {};
      const indicadores = Object.entries(d.indicators || {}).map(([chave, v]: [string, any]) => ({
        chave, nome: INDICADORES[chave] || chave, peso: d.weights?.[chave] ?? null,
        score: v?.score ?? null, ok: v?.ok ?? null, total: v?.total ?? null, itens: (v?.items || []).map(comCliente),
      }));
      const r = d.profitability || null;
      return {
        grupo_id: f.grupo_id, grupo_nome: f.grupo_nome, score: f.score, cobertura: f.cobertura, provisorio: f.provisorio,
        clientes: d.clientCount ?? (d.clientIds || []).length, processado_em: f.processado_em, indicadores,
        rentabilidade: r ? { custo_hora: r.costPerHour, receita: r.revenue, horas: r.hours, custo: r.cost, resultado: r.result, positivos: r.positive, negativos: r.negative, sem_dados: r.noData, itens: (r.items || []).map(comCliente) } : null,
      };
    });

    const desde = new Date(`${escolhida}T00:00:00Z`); desde.setUTCDate(desde.getUTCDate() - 30);
    const historico = (await prisma.saudeFilaSuporte.findMany({ where: { ref_date: { gte: desde, lte: new Date(`${escolhida}T00:00:00Z`) } }, select: { ref_date: true, grupo_id: true, grupo_nome: true, score: true }, orderBy: { ref_date: 'asc' } }))
      .map(h => ({ data: h.ref_date.toISOString().slice(0, 10), grupo_id: h.grupo_id, grupo_nome: h.grupo_nome, score: h.score }));

    return reply.send({ status: 'success', data: { datas, data: escolhida, grupos, historico, indicadores: INDICADORES } });
  });
}
