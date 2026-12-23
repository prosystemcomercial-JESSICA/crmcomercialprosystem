// NPS automático (cartão #128): conferir e ligar/desligar a pesquisa por e-mail.
//   npx tsx scripts/nps-automatico.ts            → situação e simulação (não envia nada)
//   npx tsx scripts/nps-automatico.ts --ligar [--por-dia=20]
//   npx tsx scripts/nps-automatico.ts --desligar
import { PrismaClient } from '@prisma/client';
import { filaSemestral, obterConfigNps, salvarConfigNps } from '../src/services/nps-automatico.service';

const prisma = new PrismaClient();
(async () => {
  const args = process.argv.slice(2);
  const porDia = Number((args.find(a => a.startsWith('--por-dia=')) || '').split('=')[1]) || undefined;
  if (args.includes('--ligar')) await salvarConfigNps(prisma, { ativo: true, por_dia: porDia }, 'script');
  if (args.includes('--desligar')) await salvarConfigNps(prisma, { ativo: false, por_dia: porDia }, 'script');
  const cfg = await obterConfigNps(prisma);
  const sim = await filaSemestral(prisma);
  console.log(JSON.stringify({ config: cfg, receberiam: { pos_virada: sim.posVirada, semestral: sim.semestral }, pulados: sim.pulados }, null, 2));
  await prisma.$disconnect();
})().catch(async e => { console.error(e?.message || e); await prisma.$disconnect(); process.exit(1); });
