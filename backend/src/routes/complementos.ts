import { FastifyInstance } from 'fastify';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { ownerWhere, getUser, podeVerTudo, requireGestor } from '@/lib/scope';
import { CORTE_PORTAL, alertaPrazoDemanda } from '@/lib/implantacao/portal';
import { doTecnico } from '@/lib/implantacao/apoio';

export async function complementosRoutes(fastify: FastifyInstance, options: { prisma: PrismaClient }) {
  const { prisma } = options;

  // ===== HISTÓRICO DO LEAD =====
  fastify.get('/leads/:id/historico', async (request, reply) => {
    const { id } = request.params as { id: string };

    const [lead, atividades, propostas, contrato] = await Promise.all([
      prisma.lead.findUnique({ where: { id } }),
      prisma.atividade.findMany({
        where: { lead_id: id },
        orderBy: { created_at: 'desc' }
      }),
      prisma.proposta.findMany({
        where: { lead_id: id },
        orderBy: { created_at: 'desc' }
      }),
      prisma.contrato.findFirst({ where: { lead_id: id } })
    ]);

    if (!lead) return reply.status(404).send({ status: 'error', message: 'Lead não encontrado' });

    // Build timeline
    const timeline: any[] = [];

    timeline.push({
      tipo: 'CRIACAO',
      titulo: 'Lead criado',
      descricao: `Origem: ${lead.origem}`,
      data: lead.created_at,
      icon: '🎯'
    });

    atividades.forEach(a => {
      timeline.push({
        tipo: 'ATIVIDADE',
        titulo: a.titulo,
        descricao: a.resultado || a.descricao,
        subtipo: a.tipo,
        status: a.status,
        data: a.data_realizada || a.data_prevista || a.created_at,
        icon: { LIGACAO: '📞', EMAIL: '📧', REUNIAO: '📅', WHATSAPP: '💬', VISITA: '🏢', TAREFA: '✅' }[a.tipo] || '📝'
      });
    });

    propostas.forEach(p => {
      timeline.push({
        tipo: 'PROPOSTA',
        titulo: `Proposta: ${p.titulo}`,
        descricao: `R$ ${p.valor.toLocaleString('pt-BR')} · ${p.status}`,
        status: p.status,
        data: p.created_at,
        icon: '📄'
      });
    });

    if (contrato) {
      timeline.push({
        tipo: 'CONTRATO',
        titulo: 'Contrato fechado',
        descricao: `R$ ${contrato.valor.toLocaleString('pt-BR')} · ${contrato.recorrencia}`,
        status: contrato.status,
        data: contrato.created_at,
        icon: '✅'
      });
    }

    timeline.sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());

    return reply.send({ status: 'success', data: { lead, timeline } });
  });

  // ===== PLACAR COMERCIAL (parte 2 do plano, 14/10/2026) =====
  // Funil por origem (parte 4 do plano, 14/10/2026): qual canal e campanha trazem venda.
  fastify.get('/comercial/funil-origem', async (request, reply) => {
    if (!requireGestor(request, reply)) return;
    const dias = Math.max(7, Math.min(180, Number((request.query as any)?.dias) || 30));
    const { funilPorOrigem } = await import('../services/placar-comercial.service');
    return reply.send({ status: 'success', data: await funilPorOrigem(prisma, dias) });
  });

  // Painel de Leads da Laya (13/11/2026): canal, funil, conversão, desempenho e o que melhorar.
  fastify.get('/comercial/painel-leads', async (request, reply) => {
    if (!requireGestor(request, reply)) return;
    const dias = Math.max(7, Math.min(180, Number((request.query as any)?.dias) || 30));
    const { painelLeads } = await import('../services/painel-leads.service');
    return reply.send({ status: 'success', data: await painelLeads(prisma, dias) });
  });

  // O Rafael lê as conversas do maior gargalo e explica o porquê (1 a 2 min, uma chamada de IA).
  let porqueRodando = false;
  fastify.post('/comercial/painel-leads/porque', async (request, reply) => {
    if (!requireGestor(request, reply)) return;
    if (porqueRodando) return reply.code(409).send({ status: 'error', message: 'O Rafael já está lendo as conversas. Aguarde.' });
    porqueRodando = true;
    try {
      const { rafaelExplicaGargalo } = await import('../services/painel-leads.service');
      const porque = await rafaelExplicaGargalo(prisma);
      return reply.send({ status: 'success', message: `O Rafael leu ${porque.conversas_lidas} conversas.`, data: porque });
    } catch (e: any) {
      return reply.code(500).send({ status: 'error', message: `Não deu certo: ${e?.message || 'erro'}` });
    } finally { porqueRodando = false; }
  });

  fastify.get('/comercial/placar', async (request, reply) => {
    if (!requireGestor(request, reply)) return;
    const { placarComercial } = await import('../services/placar-comercial.service');
    return reply.send({ status: 'success', data: await placarComercial(prisma) });
  });

  // Analista de Resultados (21/10/2026): relatório de sexta guardado por semana; gerar de novo leva 1 a 3 min (IA).
  let analistaGerando = false;
  fastify.get('/comercial/analista', async (request, reply) => {
    if (!requireGestor(request, reply)) return;
    const { lerAnaliseResultados, semanasComAnalise } = await import('../services/analista-resultados.service');
    const semana = (request.query as any)?.semana || null;
    return reply.send({ status: 'success', data: { relatorio: await lerAnaliseResultados(prisma, semana), semanas: await semanasComAnalise(prisma), gerando: analistaGerando } });
  });
  fastify.post('/comercial/analista/gerar', async (request, reply) => {
    if (!requireGestor(request, reply)) return;
    if (!analistaGerando) {
      analistaGerando = true;
      import('../services/analista-resultados.service')
        .then(m => m.gerarAnaliseResultados(prisma))
        .catch(e => console.error('[ANALISTA] gerar:', e?.message || e))
        .finally(() => { analistaGerando = false; });
    }
    return reply.code(202).send({ status: 'success', data: { gerando: true } });
  });

  // ===== ALERTAS =====
  fastify.get('/alertas', async (request, reply) => {
    const now = new Date();
    const seteAtras = new Date(now);
    seteAtras.setDate(seteAtras.getDate() - 7);
    const tresDiasAtras = new Date(now);
    tresDiasAtras.setDate(tresDiasAtras.getDate() - 3);

    const user = getUser(request);
    const role = (user?.role || '').toUpperCase();
    const isCEO = role === 'CEO';
    const isAdmin = role === 'ADMIN';
    const isGestorComercial = isCEO || isAdmin || role === 'SUPERVISAO_COMERCIAL' || role === 'SUPERVISAO';

    // Cada alerta é escopado ao dono: vendedor vê só os seus; gestor vê todos.
    const escAtiv = ownerWhere(request, 'Atividade');
    const escLead = ownerWhere(request, 'Lead');
    const escProp = ownerWhere(request, 'Proposta');

    // CEO e ADMIN não precisam de alertas de leads sem atividade nem proposta expirando.
    // CEO não precisa de alertas de atividades (foco em novas vendas).
    // ADMIN foca em compromissos (atividades) + novas vendas.
    const [atrasadas, vencem_hoje, sem_atividade, propostas_expiram] = await Promise.all([
      // Atividades atrasadas — CEO não vê (não gerencia atividades de vendedores no sino)
      isCEO ? Promise.resolve([]) : prisma.atividade.findMany({
        where: { status: 'PENDENTE', data_prevista: { lt: now }, ...escAtiv },
        include: { lead: { select: { id: true, nome: true, empresa: true } } },
        orderBy: { data_prevista: 'asc' },
        take: 20
      }),
      // Atividades que vencem hoje — CEO não vê
      isCEO ? Promise.resolve([]) : prisma.atividade.findMany({
        where: {
          status: 'PENDENTE',
          data_prevista: {
            gte: new Date(now.getFullYear(), now.getMonth(), now.getDate()),
            lt: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
          },
          ...escAtiv
        },
        include: { lead: { select: { id: true, nome: true, empresa: true } } },
        take: 20
      }),
      // Leads sem atividade — só vendedores e supervisão comercial (não CEO/ADMIN)
      (isCEO || isAdmin) ? Promise.resolve([]) : prisma.lead.findMany({
        where: {
          status: { notIn: ['GANHO', 'PERDIDO'] },
          updated_at: { lt: seteAtras },
          ...escLead
        },
        orderBy: { updated_at: 'asc' },
        take: 15
      }),
      // Propostas expirando — só vendedores e supervisão (não CEO/ADMIN)
      (isCEO || isAdmin) ? Promise.resolve([]) : prisma.proposta.findMany({
        where: {
          status: { in: ['ENVIADA', 'VISUALIZADA'] },
          validade: { gt: now, lt: new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000) },
          ...escProp
        },
        include: { lead: { select: { id: true, nome: true, empresa: true } } },
        take: 10
      })
    ]);

    // Novos leads atribuídos pela supervisão (ainda não vistos pelo vendedor)
    const escNovo = ownerWhere(request, 'Lead');
    let novos_atribuidos: any[] = [];
    if (!isCEO && !isAdmin && (escNovo.OR || escNovo.responsavel_id)) {
      const uid = user?.id || '__no_user__';
      novos_atribuidos = await prisma.$queryRawUnsafe(
        `SELECT id, nome, empresa, atribuido_em FROM \`Lead\`
         WHERE atribuicao_vista = 0 AND atribuido_em IS NOT NULL
           AND (responsavel_id = ? OR created_by = ?)
         ORDER BY atribuido_em DESC LIMIT 20`, uid, uid
      ).catch(() => []);
    }

    // Follow-up: leads cuja PRÓXIMA AÇÃO de cadência já venceu (CEO não vê)
    let followup_pendente: any[] = [];
    if (!isCEO) {
      const uid = user?.id || '__no_user__';
      const verTudo = podeVerTudo(user);
      followup_pendente = await prisma.$queryRawUnsafe(
        `SELECT p.lead_id AS id, p.coluna_chave, p.tentativas, p.proxima_acao_em, l.nome, l.empresa
           FROM LeadQuadroPosicao p
           JOIN \`Lead\` l ON l.id = p.lead_id
          WHERE p.finalizado = 0 AND p.proxima_acao_em IS NOT NULL AND p.proxima_acao_em <= NOW()
            AND l.deleted_at IS NULL
            ${verTudo ? '' : 'AND (l.responsavel_id = ? OR l.created_by = ?)'}
          ORDER BY p.proxima_acao_em ASC LIMIT 30`,
        ...(verTudo ? [] : [uid, uid])
      ).catch(() => []);
    }

    // Implantações e serviços com prazo perto ou estourado (técnico + gestão, não CEO).
    // Mesma régua do portal (alertaPrazoDemanda): só o que entrou desde o recomeço do portal
    // (02/10/2026), etapa feita no portal conta como feita e a espera do cliente pausa o prazo.
    let implantacoes_prazo: any[] = [];
    if (!isCEO) {
      const uid = user?.id || '__no_user__';
      const verTudo = podeVerTudo(user);
      const candidatas = await prisma.implantacao.findMany({
        where: { status: { not: 'CANCELADA' }, data_assinatura: { gte: CORTE_PORTAL }, ...(verTudo ? {} : doTecnico(uid)) },
        select: {
          id: true, cliente_razao_social: true, modulo: true, status: true, coluna: true, etapa_execucao: true, data_assinatura: true,
          prazo_virada: true, prazo_finalizacao: true, data_instalacao: true, data_conclusao: true, virada_fim_em: true, concluida_fila_em: true,
          esperas: { select: { tipo: true, inicio: true, fim: true } },
        },
      }).catch(() => [] as any[]);
      implantacoes_prazo = candidatas
        .map((i: any) => ({ i, a: alertaPrazoDemanda(i, i.esperas || [], now) }))
        .filter(x => x.a)
        .sort((x, y) => x.a!.alvo.getTime() - y.a!.alvo.getTime())
        .slice(0, 30);
    }

    // ── Novas vendas adicionais/indicações (últimos 3 dias, qualquer vendedor)
    // CEO e ADMIN veem todas; outros não veem este bloco.
    let novas_vendas: any[] = [];
    if (isCEO || isAdmin) {
      novas_vendas = await (prisma as any).vendaAdicional.findMany({
        where: { created_at: { gte: tresDiasAtras } },
        include: {
          cliente: { select: { razao_social: true, nome_fantasia: true, nome: true } },
          parceiro: { select: { nome: true, categoria: true } },
        },
        orderBy: { created_at: 'desc' },
        take: 30,
      }).catch(() => []);
    }

    // ── Novos contratos comerciais (últimos 3 dias, qualquer vendedor) — CEO e ADMIN
    let novos_contratos: any[] = [];
    if (isCEO || isAdmin) {
      novos_contratos = await (prisma as any).contratoComercial.findMany({
        where: { created_at: { gte: tresDiasAtras } },
        select: {
          id: true, created_at: true,
          razao_social: true, nome_fantasia: true,
          plano_contratado: true, tipo_servico: true,
          vendedor_nome: true,
        },
        orderBy: { created_at: 'desc' },
        take: 20,
      }).catch(() => []);
    }

    // Parte 2 do plano (14/10/2026): interessado sem demonstração há 48 h (gestão) e proposta em rascunho há 1 dia
    // (gestão vê todas; vendedor, as dele). CEO não vê.
    const { interessadosSemDemo, propostasEmRascunho } = await import('../services/placar-comercial.service');
    const [interessados_sem_demo, propostas_rascunho] = isCEO ? [[], []] : await Promise.all([
      isGestorComercial ? interessadosSemDemo(prisma, now).catch(() => []) : Promise.resolve([]),
      propostasEmRascunho(prisma, now, podeVerTudo(user) ? null : (user?.id || '__no_user__')).catch(() => []),
    ]);

    // Programa de Ativos (parte 3, 14/10/2026): o vendedor vê quantos contatos da base faltam hoje.
    let ativos_hoje: { feitos_hoje: number; faltam_hoje: number; fila: any[] } | null = null;
    if (!isCEO && !podeVerTudo(user) && user?.id) {
      const { filaDoDiaAtivos } = await import('../services/ativos-fila.service');
      ativos_hoje = (await filaDoDiaAtivos(prisma, user.id, now).catch(() => null))?.vendedores?.[0] || null;
    }

    // Churn: retornos marcados que venceram ou são para hoje (26/10/2026). Gestão vê todos; os demais, os seus.
    const { retornosMarcados } = await import('../services/churn-retorno.service');
    const { estadoRetorno, textoRetorno } = await import('../lib/churn-retorno');
    const retornos_churn = isCEO ? [] : (await retornosMarcados(prisma, podeVerTudo(user) ? null : (user?.id || '__no_user__')).catch(() => [] as any[]))
      .filter((c: any) => ['VENCIDO', 'HOJE'].includes(estadoRetorno(c, now) || ''));

    const CATEGORIA_LABEL: Record<string, string> = {
      FISCAL: 'Pacote Fiscal', TEF: 'TEF', TRIBUTARIO: 'Tributário',
      COMUNICACAO: 'Comunicação', UPGRADE: 'Upgrade', TROCA_CNPJ: 'Troca CNPJ', OUTRO: 'Outro',
    };

    const alertas = [
      ...retornos_churn.map((c: any) => {
        const vencido = estadoRetorno(c, now) === 'VENCIDO';
        const sit = c.situacao_pedido === 'CANCELAMENTO' ? '🔴 pediu cancelamento · ' : c.situacao_pedido === 'OBSERVACAO' ? '🔵 em observação · ' : '';
        return {
          id: `churn-ret-${c.id}-${new Date(c.retorno_em).getTime()}`,
          tipo: 'CHURN_RETORNO',
          urgencia: (vencido ? 'ALTA' : 'MEDIA') as 'ALTA' | 'MEDIA',
          titulo: `${vencido ? 'Retorno de churn na hora' : 'Retorno de churn hoje'}: ${c.cliente?.nome_fantasia || c.cliente?.razao_social || c.cliente?.nome || 'cliente'}`,
          descricao: `${sit}${textoRetorno(c)}`,
          data: c.retorno_em,
          link: `/casos?caso=${c.id}`,
        };
      }),
      ...(ativos_hoje &&ativos_hoje.faltam_hoje > 0 && ativos_hoje.fila.length ? [{
        id: `ativos-hoje-${now.toISOString().slice(0, 10)}`,
        tipo: 'ATIVOS_HOJE',
        urgencia: 'MEDIA' as const,
        titulo: `Programa de Ativos: ${ativos_hoje.faltam_hoje} contato(s) para hoje`,
        descricao: `feitos hoje: ${ativos_hoje.feitos_hoje} de 8 · primeiro da fila: ${ativos_hoje.fila[0]?.cliente_nome || 'cliente'}`,
        data: now,
        link: `/ativos`,
      }] : []),
      ...(interessados_sem_demo as any[]).map(s => ({
        id: `isd-${s.id}`,
        tipo: 'INTERESSADO_SEM_DEMO',
        urgencia: 'ALTA' as const,
        titulo: `Interessado sem demonstração: ${s.nome || 'lead'}${s.empresa ? ` (${s.empresa})` : ''}`,
        descricao: `termômetro ${s.nota} · há mais de 48 h sem demonstração marcada`,
        data: s.desde || s.ultima_resposta || now,
        link: `/whatsapp?conversa=${s.conversaId}`,
      })),
      ...(propostas_rascunho as any[]).map(p => ({
        id: `prr-${p.id}`,
        tipo: 'PROPOSTA_RASCUNHO',
        urgencia: 'MEDIA' as const,
        titulo: `Proposta parada em rascunho: ${p.nome_fantasia || p.razao_social}`,
        descricao: `criada há ${Math.floor((now.getTime() - new Date(p.created_at).getTime()) / 86_400_000)} dia(s)${p.created_by_name ? ` por ${p.created_by_name}` : ''} · falta enviar`,
        data: p.created_at,
        link: `/propostas-comerciais`,
      })),
      // Novas vendas adicionais/indicações (CEO e ADMIN)
      ...novas_vendas.map((v: any) => {
        const nomeCliente = v.cliente?.razao_social || v.cliente?.nome_fantasia || v.cliente?.nome || 'Cliente';
        const cat = CATEGORIA_LABEL[v.parceiro?.categoria] || v.parceiro?.categoria || '';
        const dias = Math.floor((now.getTime() - new Date(v.created_at).getTime()) / 86_400_000);
        return {
          id: `nv-${v.id}`,
          tipo: 'NOVA_VENDA_ADICIONAL',
          urgencia: 'ALTA' as const,
          titulo: `Nova venda: ${v.parceiro?.nome || cat}`,
          descricao: `${nomeCliente} · ${cat}${dias === 0 ? ' · hoje' : ` · há ${dias} dia(s)`}`,
          data: v.created_at,
          link: `/indicacoes`,
        };
      }),
      // Novos contratos (CEO e ADMIN)
      ...novos_contratos.map((c: any) => {
        const nomeCliente = c.razao_social || c.nome_fantasia || 'Cliente';
        const dias = Math.floor((now.getTime() - new Date(c.created_at).getTime()) / 86_400_000);
        const tipo = c.tipo_servico === 'TROCA_CNPJ' ? 'Troca de CNPJ' : 'Novo contrato';
        const plano = c.plano_contratado ? ` · ${c.plano_contratado}` : '';
        const vendedor = c.vendedor_nome ? ` · ${c.vendedor_nome}` : '';
        return {
          id: `nc-${c.id}`,
          tipo: 'NOVO_CONTRATO',
          urgencia: 'ALTA' as const,
          titulo: `${tipo}: ${nomeCliente}`,
          descricao: `${plano}${vendedor}${dias === 0 ? ' · hoje' : ` · há ${dias} dia(s)`}`.replace(/^\s*·\s*/, '').trim(),
          data: c.created_at,
          link: `/contratos-comerciais`,
        };
      }),
      ...implantacoes_prazo.map(({ i, a }: any) => ({
        id: `imp-${i.id}`,
        tipo: 'IMPLANTACAO_PRAZO',
        urgencia: a.atrasada ? 'ALTA' : 'MEDIA',
        titulo: a.atrasada ? `${i.modulo === 'SERVICO' ? 'Serviço ATRASADO' : 'Implantação ATRASADA'}: ${i.cliente_razao_social}` : `Prazo de ${a.oque} próximo: ${i.cliente_razao_social}`,
        descricao: a.atrasada ? `${a.oque} atrasada em ${Math.abs(a.dias)} dia(s)` : a.dias === 0 ? `a ${a.oque} vence hoje` : `faltam ${a.dias} dia(s) para a ${a.oque}`,
        data: a.alvo,
        link: `/implantacoes`,
      })),
      ...novos_atribuidos.map((l: any) => ({
        id: `nl-${l.id}`,
        tipo: 'NOVO_LEAD_RECEBIDO',
        urgencia: 'ALTA',
        titulo: `Novo lead recebido: ${l.nome}`,
        descricao: `${l.empresa || ''} · atribuído a você — faça o primeiro contato`,
        data: l.atribuido_em,
        link: `/leads?id=${l.id}`
      })),
      ...followup_pendente.map((l: any) => ({
        id: `fup-${l.id}`,
        tipo: 'FOLLOWUP_PENDENTE',
        urgencia: 'MEDIA',
        titulo: `Follow-up: hora de retomar ${l.nome}`,
        descricao: `${l.empresa || ''} · ${l.tentativas || 0} tentativa(s) — próximo toque pendente`,
        data: l.proxima_acao_em,
        link: `/leads?id=${l.id}`
      })),
      ...atrasadas.map((a: any) => ({
        id: `at-${a.id}`,
        tipo: 'ATIVIDADE_ATRASADA',
        urgencia: 'ALTA',
        titulo: `Atividade atrasada: ${a.titulo}`,
        descricao: `${a.lead?.nome} ${a.lead?.empresa ? `· ${a.lead.empresa}` : ''} · ${a.tipo}`,
        data: a.data_prevista,
        link: `/leads?id=${a.lead_id}`
      })),
      ...vencem_hoje.map((a: any) => ({
        id: `vh-${a.id}`,
        tipo: 'VENCE_HOJE',
        urgencia: 'MEDIA',
        titulo: `Vence hoje: ${a.titulo}`,
        descricao: `${a.lead?.nome} ${a.lead?.empresa ? `· ${a.lead.empresa}` : ''}`,
        data: a.data_prevista,
        link: `/leads?id=${a.lead_id}`
      })),
      ...sem_atividade.map((l: any) => ({
        id: `sa-${l.id}`,
        tipo: 'SEM_ATIVIDADE',
        urgencia: 'BAIXA',
        titulo: `Lead sem atividade: ${l.nome}`,
        descricao: `${l.empresa || ''} · sem contato há ${Math.floor((now.getTime() - new Date(l.updated_at).getTime()) / 86400000)} dias`,
        data: l.updated_at,
        link: `/leads`
      })),
      ...propostas_expiram.map((p: any) => ({
        id: `pe-${p.id}`,
        tipo: 'PROPOSTA_EXPIRANDO',
        urgencia: 'ALTA',
        titulo: `Proposta expirando: ${p.titulo}`,
        descricao: `${p.lead?.nome} · R$ ${p.valor.toLocaleString('pt-BR')}`,
        data: p.validade,
        link: `/propostas`
      }))
    ];

    return reply.send({
      status: 'success',
      data: {
        alertas: alertas.sort((a, b) => {
          const priority = { ALTA: 0, MEDIA: 1, BAIXA: 2 };
          return priority[a.urgencia as keyof typeof priority] - priority[b.urgencia as keyof typeof priority];
        }),
        resumo: {
          total: alertas.length,
          alta: alertas.filter(a => a.urgencia === 'ALTA').length,
          media: alertas.filter(a => a.urgencia === 'MEDIA').length,
          baixa: alertas.filter(a => a.urgencia === 'BAIXA').length
        }
      }
    });
  });

  // ===== IMPORTAÇÃO DE LEADS (CSV) =====
  fastify.post('/leads/importar', async (request, reply) => {
    const body = z.object({
      leads: z.array(z.object({
        nome: z.string().min(1),
        email: z.string().optional(),
        telefone: z.string().optional(),
        empresa: z.string().optional(),
        cargo: z.string().optional(),
        origem: z.string().optional(),
        observacoes: z.string().optional()
      })).min(1).max(500)
    }).safeParse(request.body);

    if (!body.success) return reply.status(400).send({ status: 'error', message: 'Dados inválidos' });

    const user = (request as any).user;
    const created_by = user?.id || 'system';

    const results = { criados: 0, ignorados: 0, erros: [] as string[] };

    for (const lead of body.data.leads) {
      try {
        const data: any = {
          ...lead,
          origem: (lead.origem?.toUpperCase() as any) || 'MANUAL',
          created_by
        };
        if (!data.email || data.email === '') delete data.email;
        await prisma.lead.create({ data });
        results.criados++;
      } catch (e: any) {
        if (e.code === 'P2002') {
          results.ignorados++;
        } else {
          results.erros.push(`${lead.nome}: ${e.message}`);
        }
      }
    }

    return reply.send({
      status: 'success',
      data: results,
      message: `${results.criados} leads importados, ${results.ignorados} ignorados`
    });
  });

  // ===== PREVISÃO DE FECHAMENTO =====
  // Previsão de fechamento sobre dados concretos (21/10/2026): propostas comerciais vivas, ponderadas pelo status e pela
  // idade, mais os leads quentes/mornos do Analista; meta e realizado pelo módulo de contratos. Vendedor vê só as suas.
  fastify.get('/leads/previsao', async (request, reply) => {
    const user = getUser(request);
    const { calcularPrevisaoFechamento } = await import('../services/previsao-ciclo.service');
    const data = await calcularPrevisaoFechamento(prisma, { vendedorId: podeVerTudo(user) ? null : (user?.id || '__sem_usuario__') });
    return reply.send({ status: 'success', data });
  });

  // ===== NUTRIÇÃO — Leads para recontato =====
  fastify.get('/leads/nutricao', async (request, reply) => {
    const leads = await prisma.lead.findMany({
      where: { status: 'NUTRICAO' },
      orderBy: { updated_at: 'asc' },
      include: {
        _count: { select: { atividades: true, propostas: true } }
      }
    });

    const agora = new Date();
    const result = leads.map(l => {
      const diasSemContato = Math.floor((agora.getTime() - new Date(l.updated_at).getTime()) / 86400000);
      return { ...l, diasSemContato };
    });

    return reply.send({ status: 'success', data: result });
  });

  // Reativar lead da nutrição
  fastify.post('/leads/:id/reativar', async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      const lead = await prisma.lead.update({
        where: { id },
        data: { status: 'NOVO', etapa_funil: 'PROSPECCAO' }
      });
      return reply.send({ status: 'success', data: lead });
    } catch (err: any) {
      if (err.code === 'P2025') return reply.status(404).send({ status: 'error', message: 'Lead não encontrado' });
      throw err;
    }
  });
}
