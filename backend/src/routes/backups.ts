// backend/src/routes/backups.ts
//
// Configurações › Backup. POST /backups dispara o backup completo do servidor (o mesmo das 3h e 14h) em segundo
// plano e responde na hora (202); GET /backups mostra se há um em andamento, a situação da última execução e os
// últimos backups do servidor. Corrigido em 03/12/2026: o export antigo salvava sem as mensagens do WhatsApp.
// Detalhes: docs/contexto/backup.md.

import { FastifyInstance } from 'fastify';
import { PrismaClient } from '@prisma/client';
import { requireAuth } from '@/middleware/auth';
import { dispararBackupServidor, situacaoBackups } from '../lib/backup';

export async function backupsRoutes(fastify: FastifyInstance, _options: { prisma: PrismaClient }) {
  fastify.post('/backups', { onRequest: [requireAuth] }, async (request, reply) => {
    try {
      const r = dispararBackupServidor();
      if (!r.iniciado) return reply.status(409).send({ error: r.motivo });
      request.log.info('[BACKUPS] backup completo do servidor disparado pela tela');
      return reply.status(202).send({ iniciado: true });
    } catch (err: any) {
      request.log.error(err, '[BACKUPS] Falha ao disparar o backup');
      return reply.status(500).send({ error: 'Falha ao iniciar o backup' });
    }
  });

  fastify.get('/backups', { onRequest: [requireAuth] }, async (request, reply) => {
    try {
      return reply.send(situacaoBackups());
    } catch (err: any) {
      request.log.error(err, '[BACKUPS] Falha ao listar backups');
      return reply.status(500).send({ error: 'Falha ao listar backups' });
    }
  });
}
