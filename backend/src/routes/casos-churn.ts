import { FastifyInstance } from 'fastify';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { CasoChurnService } from '@/services/caso-churn.service';
import { requireAuth, requireRole } from '@/middleware/auth';
import { ROLES_TRATAM_CHURN } from '@/lib/scope';
import { CreateCasoChurnSchema, UpdateCasoChurnSchema, ListCasoChurnSchema } from '@/types/dto';
import { listarExclusao, enviarAoCeo, marcarExclusao, relatorioExclusaoPdf, trilhaCancelamento } from '@/services/churn-exclusao.service';
import { ROLES_EXCLUSAO, podeSelecionarExclusao } from '@/lib/churn-exclusao';
import { STATUS_PERDA } from '@/lib/caso-churn-status';
import { SITUACOES_PEDIDO, TIPOS_RETORNO } from '@/lib/churn-retorno';
import { definirSituacaoPedido, marcarRetorno, concluirRetorno, desmarcarRetorno } from '@/services/churn-retorno.service';

export async function casosChurnRoutes(
  fastify: FastifyInstance,
  options: { prisma: PrismaClient }
) {
  const { prisma } = options;
  const service = new CasoChurnService(prisma);

  // POST /casos-churn — Criar novo caso
  fastify.post(
    '/casos-churn',
    {
      onRequest: [requireAuth, requireRole(ROLES_TRATAM_CHURN)]
    },
    async (request, reply) => {
      try {
        const body = CreateCasoChurnSchema.parse(request.body);
        const user = (request as any).user;

        const caso = await service.create(body, user.id);

        return reply.status(201).send({
          status: 'success',
          data: caso,
          message: 'Caso de churn criado com sucesso'
        });
      } catch (error: any) {
        console.error('[POST /casos-churn]', error);

        if (error.name === 'ZodError') {
          return reply.status(400).send({
            status: 'error',
            message: 'Validação falhou',
            errors: error.errors
          });
        }

        if (error.name === 'NotFoundError') {
          return reply.status(404).send({
            status: 'error',
            message: error.message
          });
        }

        if (error.name === 'BadRequestError') {
          return reply.status(400).send({
            status: 'error',
            message: error.message
          });
        }

        return reply.status(500).send({
          status: 'error',
          message: 'Erro ao criar caso'
        });
      }
    }
  );

  // GET /casos-churn — Listar casos com filtros
  fastify.get(
    '/casos-churn',
    { onRequest: requireAuth },
    async (request, reply) => {
      try {
        const query = ListCasoChurnSchema.parse(request.query);
        const result = await service.list(query, query.page, query.limit);

        // O front lê res.data.data.casos / .total — manter esse formato (o caso
        // existia mas a lista vinha vazia porque o front não achava .casos).
        return reply.status(200).send({
          status: 'success',
          data: {
            casos: result.data,
            total: result.pagination.total,
            page: result.pagination.page,
            limit: result.pagination.limit,
            totalPages: result.pagination.totalPages,
          },
          pagination: result.pagination,
        });
      } catch (error: any) {
        console.error('[GET /casos-churn]', error);

        if (error.name === 'ZodError') {
          return reply.status(400).send({
            status: 'error',
            message: 'Parâmetros inválidos'
          });
        }

        return reply.status(500).send({
          status: 'error',
          message: 'Erro ao listar casos'
        });
      }
    }
  );

  // GET /casos-churn/:id — Obter caso por ID
  // Gráficos de churn por mês: recuperados x perdidos, valores (mensalidade) perdidos e salvos, motivos.
  // Data de referência: resolução do caso (resolvido_em; sem ela, a última atualização).
  fastify.get('/casos-churn/graficos', { onRequest: requireAuth }, async (request, reply) => {
    const ano = Number((request.query as any)?.ano) || new Date().getFullYear();
    const ini = new Date(`${ano}-01-01T00:00:00-03:00`), fim = new Date(`${ano + 1}-01-01T00:00:00-03:00`);
    const PERDA = STATUS_PERDA;
    const casos: any[] = await prisma.casoChurn.findMany({
      select: { status: true, created_at: true, updated_at: true, resolvido_em: true, motivo_principal: true, fin_valor_atraso: true,
        cliente: { select: { mensalidade_base: true, mrr_perdido: true } } } as any,
    });
    const mesDe = (d: Date) => Number(d.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(5, 7)) - 1;
    const meses = Array.from({ length: 12 }, (_, i) => ({ mes: i + 1, abertos: 0, recuperados: 0, perdidos: 0, valor_perdido: 0, valor_recuperado: 0, divida_perdida: 0 }));
    const motivos: Record<string, { perdidos: number; recuperados: number }> = {};
    for (const c of casos) {
      if (c.created_at >= ini && c.created_at < fim) meses[mesDe(c.created_at)].abertos++;
      const perda = PERDA.includes(c.status), rec = c.status === 'RECUPERADO';
      if (!perda && !rec) continue;
      const quando: Date = c.resolvido_em || c.updated_at;
      if (quando < ini || quando >= fim) continue;
      const m = meses[mesDe(quando)];
      const mensal = Number(c.cliente?.mrr_perdido || c.cliente?.mensalidade_base || 0);
      const mot = (c.motivo_principal || 'Sem motivo informado').trim().slice(0, 60);
      motivos[mot] ||= { perdidos: 0, recuperados: 0 };
      if (perda) { m.perdidos++; m.valor_perdido += mensal; m.divida_perdida += Number(c.fin_valor_atraso || 0); motivos[mot].perdidos++; }
      else { m.recuperados++; m.valor_recuperado += Number(c.cliente?.mensalidade_base || 0); motivos[mot].recuperados++; }
    }
    const r2 = (v: number) => Math.round(v * 100) / 100;
    meses.forEach(m => { m.valor_perdido = r2(m.valor_perdido); m.valor_recuperado = r2(m.valor_recuperado); m.divida_perdida = r2(m.divida_perdida); });
    const tot = meses.reduce((a, m) => ({ recuperados: a.recuperados + m.recuperados, perdidos: a.perdidos + m.perdidos, valor_perdido: a.valor_perdido + m.valor_perdido, valor_recuperado: a.valor_recuperado + m.valor_recuperado, abertos: a.abertos + m.abertos }), { recuperados: 0, perdidos: 0, valor_perdido: 0, valor_recuperado: 0, abertos: 0 });
    const melhor = [...meses].sort((a, b) => b.recuperados - a.recuperados)[0];
    const pior = [...meses].sort((a, b) => b.perdidos - a.perdidos)[0];
    const anos = [...new Set(casos.map(c => Number((c.resolvido_em || c.created_at).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 4))))].sort((a, b) => b - a);
    return reply.send({ status: 'success', data: {
      ano, anos, meses,
      totais: { ...tot, valor_perdido: r2(tot.valor_perdido), valor_recuperado: r2(tot.valor_recuperado), taxa_recuperacao: tot.recuperados + tot.perdidos ? Math.round((tot.recuperados / (tot.recuperados + tot.perdidos)) * 100) : null },
      melhor_mes_recuperacao: melhor?.recuperados ? melhor.mes : null,
      pior_mes_perda: pior?.perdidos ? pior.mes : null,
      motivos: Object.entries(motivos).map(([motivo, v]) => ({ motivo, ...v })).sort((a, b) => (b.perdidos + b.recuperados) - (a.perdidos + a.recuperados)).slice(0, 8),
    } });
  });

  fastify.get('/casos-churn/:id', { onRequest: requireAuth }, async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const caso = await service.getById(id);

      return reply.status(200).send({
        status: 'success',
        data: caso
      });
    } catch (error: any) {
      if (error.name === 'NotFoundError') {
        return reply.status(404).send({
          status: 'error',
          message: error.message
        });
      }

      return reply.status(500).send({
        status: 'error',
        message: 'Erro ao obter caso'
      });
    }
  });

  // PATCH /casos-churn/:id — Atualizar caso
  fastify.patch(
    '/casos-churn/:id',
    { onRequest: [requireAuth, requireRole(ROLES_TRATAM_CHURN)] },
    async (request, reply) => {
      try {
        const { id } = request.params as { id: string };
        const body = UpdateCasoChurnSchema.parse(request.body);
        const user = (request as any).user;

        const caso = await service.update(id, body, user.id);

        return reply.status(200).send({
          status: 'success',
          data: caso,
          message: 'Caso atualizado com sucesso'
        });
      } catch (error: any) {
        console.error('[PATCH /casos-churn]', error);

        if (error.name === 'ZodError') {
          return reply.status(400).send({
            status: 'error',
            message: 'Validação falhou',
            errors: error.errors
          });
        }

        if (error.name === 'NotFoundError') {
          return reply.status(404).send({
            status: 'error',
            message: error.message
          });
        }

        if (error.name === 'BadRequestError') {
          return reply.status(400).send({
            status: 'error',
            message: error.message
          });
        }

        return reply.status(500).send({
          status: 'error',
          message: 'Erro ao atualizar caso'
        });
      }
    }
  );

  // POST /casos-churn/:id/reabrir — Reabrir caso RECUPERADO (só uma vez, mesmo motivo)
  fastify.post(
    '/casos-churn/:id/reabrir',
    { onRequest: [requireAuth, requireRole(ROLES_TRATAM_CHURN)] },
    async (request, reply) => {
      try {
        const { id } = request.params as { id: string };
        const body = z.object({ relato: z.string().min(1, 'Descreva o que aconteceu de novo') }).safeParse(request.body);
        if (!body.success) return reply.status(400).send({ status: 'error', message: 'Descreva o que aconteceu de novo' });
        const user = (request as any).user;

        const caso = await service.reabrir(id, body.data.relato, user.id);

        return reply.status(200).send({
          status: 'success',
          data: caso,
          message: 'Caso reaberto com sucesso'
        });
      } catch (error: any) {
        console.error('[POST /casos-churn/:id/reabrir]', error);

        if (error.name === 'NotFoundError') {
          return reply.status(404).send({ status: 'error', message: error.message });
        }
        if (error.name === 'BadRequestError') {
          return reply.status(400).send({ status: 'error', message: error.message });
        }

        return reply.status(500).send({ status: 'error', message: 'Erro ao reabrir caso' });
      }
    }
  );

  // ── ATUALIZAÇÕES (linha do tempo do caso) ─────────────────────────────────
  // GET lista as atualizações; POST adiciona uma (observação/contato/tentativa).
  fastify.get('/casos-churn/:id/atualizacoes', { onRequest: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const lista = await (prisma as any).atualizacaoCaso.findMany({
      where: { caso_churn_id: id }, orderBy: { created_at: 'desc' },
    }).catch(() => []);
    return reply.send({ status: 'success', data: lista });
  });

  fastify.post('/casos-churn/:id/atualizacoes', { onRequest: [requireAuth, requireRole(ROLES_TRATAM_CHURN)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const user = (request as any).user;
    const body = z.object({
      tipo: z.enum(['OBSERVACAO', 'CONTATO', 'TENTATIVA', 'FINANCEIRO']).default('OBSERVACAO'),
      texto: z.string().min(1, 'Escreva a atualização'),
      canal: z.enum(['TELEFONE', 'WHATSAPP', 'EMAIL', 'PRESENCIAL', 'OUTRO']).optional().or(z.literal('')),
      resultado: z.enum(['ATENDEU', 'NAO_ATENDEU', 'RETORNARA', 'SEM_RESPOSTA', 'RESOLVIDO']).optional().or(z.literal('')),
    }).safeParse(request.body);
    if (!body.success) return reply.status(400).send({ status: 'error', message: 'Escreva a atualização' });

    const caso = await prisma.casoChurn.findUnique({ where: { id }, select: { id: true } });
    if (!caso) return reply.status(404).send({ status: 'error', message: 'Caso não encontrado' });

    const item = await (prisma as any).atualizacaoCaso.create({
      data: {
        caso_churn_id: id, tipo: body.data.tipo, texto: body.data.texto,
        canal: body.data.canal || null, resultado: body.data.resultado || null,
        feito_por: user?.id, feito_por_nome: user?.nome,
      },
    });
    // Mexer no caso atualiza o updated_at (mantém "última movimentação").
    await prisma.casoChurn.update({ where: { id }, data: { updated_at: new Date() } }).catch(() => {});
    return reply.status(201).send({ status: 'success', data: item });
  });

  // ── SITUAÇÃO DO PEDIDO E RETORNO MARCADO (pedido da Jessica, 26/10/2026) ──────
  const erroRetorno = (reply: any, error: any, onde: string) => {
    if (error.name === 'ZodError') return reply.status(400).send({ status: 'error', message: 'Dados inválidos' });
    if (error.name === 'BadRequestError') return reply.status(400).send({ status: 'error', message: error.message });
    if (error.name === 'NotFoundError') return reply.status(404).send({ status: 'error', message: error.message });
    console.error(`[${onde}]`, error);
    return reply.status(500).send({ status: 'error', message: 'Erro ao salvar' });
  };
  const ator = (request: any) => ({ id: request.user?.id, nome: request.user?.nome });

  // PATCH /casos-churn/:id/situacao — etiqueta "em observação" / "pediu cancelamento" (null tira)
  fastify.patch('/casos-churn/:id/situacao', { onRequest: [requireAuth, requireRole(ROLES_TRATAM_CHURN)] }, async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const body = z.object({ situacao: z.enum(SITUACOES_PEDIDO).nullable() }).parse(request.body);
      return reply.send({ status: 'success', data: await definirSituacaoPedido(prisma, id, body.situacao, ator(request)) });
    } catch (error: any) { return erroRetorno(reply, error, 'PATCH /casos-churn/:id/situacao'); }
  });

  // PUT /casos-churn/:id/retorno — marca (ou remarca) o próximo retorno, com responsável
  fastify.put('/casos-churn/:id/retorno', { onRequest: [requireAuth, requireRole(ROLES_TRATAM_CHURN)] }, async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const body = z.object({
        em: z.string().min(1), tipo: z.enum(TIPOS_RETORNO).default('CONTATO'),
        obs: z.string().max(1000).optional().nullable(), responsavel_id: z.string().optional().nullable(),
      }).parse(request.body);
      return reply.send({ status: 'success', data: await marcarRetorno(prisma, id, body, ator(request)) });
    } catch (error: any) { return erroRetorno(reply, error, 'PUT /casos-churn/:id/retorno'); }
  });

  // POST /casos-churn/:id/retorno/concluir — retorno feito (vai para a linha do tempo)
  fastify.post('/casos-churn/:id/retorno/concluir', { onRequest: [requireAuth, requireRole(ROLES_TRATAM_CHURN)] }, async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const body = z.object({ texto: z.string().max(2000).optional().nullable() }).parse(request.body || {});
      return reply.send({ status: 'success', data: await concluirRetorno(prisma, id, body.texto || null, ator(request)) });
    } catch (error: any) { return erroRetorno(reply, error, 'POST /casos-churn/:id/retorno/concluir'); }
  });

  // DELETE /casos-churn/:id/retorno — desmarca sem registrar como feito
  fastify.delete('/casos-churn/:id/retorno', { onRequest: [requireAuth, requireRole(ROLES_TRATAM_CHURN)] }, async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      return reply.send({ status: 'success', data: await desmarcarRetorno(prisma, id, ator(request)) });
    } catch (error: any) { return erroRetorno(reply, error, 'DELETE /casos-churn/:id/retorno'); }
  });

  // ── RENEGOCIAÇÃO (dificuldade financeira) ─────────────────────────────────
  // PATCH /casos-churn/:id/renegociacao — salva os dados do acordo no caso.
  // Direto via Prisma (não passa pelo service/DTO) p/ não acoplar ao fluxo de caso.
  fastify.patch(
    '/casos-churn/:id/renegociacao',
    { onRequest: [requireAuth, requireRole(ROLES_TRATAM_CHURN)] },
    async (request, reply) => {
      try {
        const { id } = request.params as { id: string };
        const b = (request.body || {}) as any;
        const num = (v: any) => (v === '' || v === null || v === undefined ? null : Number(v));

        const existe = await prisma.casoChurn.findUnique({ where: { id } });
        if (!existe) {
          return reply.status(404).send({ status: 'error', message: 'Caso não encontrado' });
        }

        const ativa = b.reneg_ativa !== false; // marcar renegociação por padrão
        const parcelas = b.reneg_parcelas != null ? Math.max(1, Math.min(6, Number(b.reneg_parcelas))) : null;

        const caso = await prisma.casoChurn.update({
          where: { id },
          data: {
            reneg_ativa: ativa,
            reneg_como_mantido: b.reneg_como_mantido ?? null,
            reneg_resultado: b.reneg_resultado ?? null,
            reneg_valor_devido: num(b.reneg_valor_devido),
            reneg_valor_entrada: num(b.reneg_valor_entrada),
            reneg_parcelas: parcelas,
            reneg_responsavel: b.reneg_responsavel ?? null,
            reneg_responsavel_cpf: b.reneg_responsavel_cpf ?? null,
            reneg_data: b.reneg_data ? new Date(b.reneg_data) : (existe.reneg_data ?? new Date()),
            reneg_proximo_vencimento: b.reneg_proximo_vencimento ? new Date(b.reneg_proximo_vencimento) : null,
            // dificuldade financeira passa a ser o motivo registrado
            ...(ativa && !existe.motivo_principal ? { motivo_principal: 'Dificuldade financeira' } : {}),
          },
        });

        // Marca o cliente em risco (entra nos radares) e registra na ficha que há
        // uma renegociação ativa via o vínculo casoChurn (exibido em /clientes/:id).
        if (ativa) {
          await prisma.cliente.update({ where: { id: existe.clienteId }, data: { risco_atencao: true } }).catch(() => {});
          // Evento na timeline de monitoramento do cliente.
          const u = (request as any).user;
          await (prisma as any).eventoCliente.create({
            data: {
              cliente_id: existe.clienteId, tipo: 'RENEGOCIACAO',
              titulo: `Renegociação de débito${caso.reneg_valor_devido ? ` — R$ ${caso.reneg_valor_devido}` : ''}`,
              descricao: b.reneg_resultado || b.reneg_como_mantido || undefined,
              referencia_id: caso.id,
              metadados: { valor_devido: caso.reneg_valor_devido, entrada: caso.reneg_valor_entrada, parcelas: caso.reneg_parcelas, proximo_vencimento: caso.reneg_proximo_vencimento },
              feito_por: u?.id, feito_por_nome: u?.nome,
            },
          }).catch(() => {});
        }

        return reply.send({ status: 'success', data: caso, message: 'Renegociação salva' });
      } catch (error: any) {
        console.error('[PATCH /casos-churn/:id/renegociacao]', error);
        return reply.status(500).send({ status: 'error', message: 'Erro ao salvar renegociação' });
      }
    }
  );

  // GET /casos-churn/:id/renegociacao/pdf — gera o termo de renegociação (acordo).
  // Exige login desde 23/12/2026 (trava geral, cartão #93): o front baixa o PDF com o token
  // (apiClient.abrirTermoRenegociacaoPdf) e abre a cópia numa aba nova.
  fastify.get(
    '/casos-churn/:id/renegociacao/pdf',
    async (request, reply) => {
      try {
        const { id } = request.params as { id: string };
        const caso = await prisma.casoChurn.findUnique({
          where: { id },
          include: { cliente: true },
        });
        if (!caso) {
          return reply.status(404).send({ status: 'error', message: 'Caso não encontrado' });
        }
        if (!caso.reneg_valor_devido || caso.reneg_valor_devido <= 0) {
          return reply.status(400).send({ status: 'error', message: 'Informe o valor devido antes de gerar o documento' });
        }
        if (!caso.reneg_responsavel || !caso.reneg_responsavel_cpf) {
          return reply.status(400).send({ status: 'error', message: 'Informe o responsável e o CPF antes de gerar o documento' });
        }

        const { gerarRenegociacaoPdf } = await import('@/lib/renegociacao-pdf');
        const cli = caso.cliente as any;
        const pdf = await gerarRenegociacaoPdf({
          razao_social: cli.razao_social || cli.empresa || cli.nome,
          nome_fantasia: cli.nome_fantasia,
          cnpj: cli.cnpj,
          responsavel: caso.reneg_responsavel,
          responsavel_cpf: caso.reneg_responsavel_cpf,
          valor_devido: caso.reneg_valor_devido,
          valor_entrada: caso.reneg_valor_entrada,
          parcelas: caso.reneg_parcelas,
          como_mantido: caso.reneg_como_mantido,
          resultado: caso.reneg_resultado,
          data: caso.reneg_data,
          proximo_vencimento: (caso as any).reneg_proximo_vencimento,
        });

        const nomeArq = `Renegociacao_${(cli.razao_social || cli.nome || id).replace(/[^\w.-]/g, '_')}.pdf`;
        return reply
          .header('Content-Type', 'application/pdf')
          .header('Content-Disposition', `inline; filename="${nomeArq}"`)
          .send(pdf);
      } catch (error: any) {
        console.error('[GET /casos-churn/:id/renegociacao/pdf]', error);
        return reply.status(500).send({ status: 'error', message: 'Erro ao gerar documento' });
      }
    }
  );

  // DELETE /casos-churn/:id — Deletar (soft delete) caso
  fastify.delete(
    '/casos-churn/:id',
    { onRequest: [requireAuth, requireRole(['CEO'])] },
    async (request, reply) => {
      try {
        const { id } = request.params as { id: string };
        const caso = await service.delete(id);

        return reply.status(200).send({
          status: 'success',
          data: caso,
          message: 'Caso deletado com sucesso'
        });
      } catch (error: any) {
        if (error.name === 'NotFoundError') {
          return reply.status(404).send({
            status: 'error',
            message: error.message
          });
        }

        return reply.status(500).send({
          status: 'error',
          message: 'Erro ao deletar caso'
        });
      }
    }
  );

  // ── Envio ao CEO: retirar do suporte e suspender cobranças (pedido da Jessica, 15/10/2026) ──
  const erroExclusao = (reply: any, error: any, onde: string) => {
    if (error.name === 'ZodError') return reply.status(400).send({ status: 'error', message: 'Validação falhou', errors: error.errors });
    if (error.name === 'BadRequestError') return reply.status(400).send({ status: 'error', message: error.message });
    console.error(`[${onde}]`, error);
    return reply.status(500).send({ status: 'error', message: 'Erro ao processar o envio ao CEO' });
  };

  // Selecionar e enviar: gestão ou quem tem "administrar" no módulo Cancelamentos / Churn (ex.: Ana Clara).
  const podeSelecionar = async (request: any, reply: any) => {
    const user = request.user;
    if (!user) return reply.status(401).send({ status: 'error', message: 'Não autenticado' });
    const rows: any[] = await prisma.$queryRawUnsafe<any[]>('SELECT modulos_permissao FROM UsuarioCRM WHERE id = ? LIMIT 1', user.id).catch(() => []);
    if (!user.admin && !podeSelecionarExclusao(user.role, rows[0]?.modulos_permissao)) return reply.status(403).send({ status: 'error', message: 'Sem permissão para enviar casos de churn ao CEO' });
  };
  // GET /casos-churn/exclusao — casos perdidos com a situação do pedido ao CEO
  fastify.get('/casos-churn/exclusao', { onRequest: [requireAuth, podeSelecionar] }, async (_request, reply) => {
    try {
      return reply.send({ status: 'success', data: await listarExclusao(prisma) });
    } catch (error: any) { return erroExclusao(reply, error, 'GET /casos-churn/exclusao'); }
  });

  // POST /casos-churn/exclusao/enviar — envia os casos selecionados ao CEO
  fastify.post('/casos-churn/exclusao/enviar', { onRequest: [requireAuth, podeSelecionar] }, async (request, reply) => {
    try {
      const body = z.object({ ids: z.array(z.string().min(1)).min(1).max(100), observacao: z.string().max(500).optional().nullable(), canal: z.enum(['whatsapp', 'pdf']).optional() }).parse(request.body);
      const user = (request as any).user;
      const r = await enviarAoCeo(prisma, body.ids, body.observacao?.trim() || null, { id: user.id, nome: user.nome }, body.canal || 'whatsapp');
      return reply.send({ status: 'success', data: r });
    } catch (error: any) { return erroExclusao(reply, error, 'POST /casos-churn/exclusao/enviar'); }
  });

  // POST /casos-churn/exclusao/relatorio — PDF dos casos selecionados (para o Teams). Não muda nada no CRM.
  fastify.post('/casos-churn/exclusao/relatorio', { onRequest: [requireAuth, podeSelecionar] }, async (request, reply) => {
    try {
      const body = z.object({ ids: z.array(z.string().min(1)).min(1).max(100), observacao: z.string().max(500).optional().nullable() }).parse(request.body);
      const user = (request as any).user;
      const pdf = await relatorioExclusaoPdf(prisma, body.ids, body.observacao?.trim() || null, { id: user.id, nome: user.nome });
      const dia = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
      return reply
        .header('Content-Type', 'application/pdf')
        .header('Content-Disposition', `attachment; filename="Churn_suporte_cobrancas_${dia}.pdf"`)
        .send(pdf);
    } catch (error: any) { return erroExclusao(reply, error, 'POST /casos-churn/exclusao/relatorio'); }
  });

  // GET /casos-churn/:id/trilha — trilha completa do cancelamento (aba Exclusões › Concluídos). Só leitura.
  fastify.get('/casos-churn/:id/trilha', { onRequest: [requireAuth, podeSelecionar] }, async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      return reply.send({ status: 'success', data: await trilhaCancelamento(prisma, id) });
    } catch (error: any) { return erroExclusao(reply, error, 'GET /casos-churn/:id/trilha'); }
  });

  // PATCH /casos-churn/:id/exclusao — marca "retirado do suporte" ou "cobrança suspensa"
  fastify.patch('/casos-churn/:id/exclusao', { onRequest: [requireAuth, requireRole(ROLES_EXCLUSAO)] }, async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const body = z.object({ campo: z.enum(['suporte', 'cobranca']), feito: z.boolean() }).parse(request.body);
      const user = (request as any).user;
      return reply.send({ status: 'success', data: await marcarExclusao(prisma, id, body.campo, body.feito, { id: user.id, nome: user.nome }) });
    } catch (error: any) { return erroExclusao(reply, error, 'PATCH /casos-churn/:id/exclusao'); }
  });
}
