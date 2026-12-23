// Limpeza dos leads parados em "Novo lead" (cartão #121). Sem --gravar só mostra os números.
// Rodar no servidor, com o .env carregado: npx tsx scripts/higienizar-leads.ts [--gravar]
import { PrismaClient } from '@prisma/client';
import { higienizarLeads } from '../src/services/higiene-leads.service';

const prisma = new PrismaClient();
higienizarLeads(prisma, { gravar: process.argv.includes('--gravar') })
  .then(r => console.log(JSON.stringify(r, null, 2)))
  .catch(e => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
