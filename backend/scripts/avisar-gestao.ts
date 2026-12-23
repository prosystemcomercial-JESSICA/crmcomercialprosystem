// Manda um aviso à gestora aprovadora (WhatsApp + notificação no celular), o mesmo canal do aviso de "IA sem crédito".
// Usado pelos radares que rodam fora do servidor web (ex.: scripts/radar-clientes-suporte.sh).
// Uso: npx tsx scripts/avisar-gestao.ts "texto do aviso"
import { PrismaClient } from '@prisma/client';
import { enviarAvisoGestao } from '../src/services/assistente-gestao.service';

(async () => {
  const texto = process.argv.slice(2).join(' ').trim();
  if (!texto) { console.error('informe o texto'); process.exit(1); }
  const prisma = new PrismaClient();
  await enviarAvisoGestao(prisma, 'lead_qualificado', texto, { somenteAprovadora: true, url: '/clientes' });
  await prisma.$disconnect();
  process.exit(0);
})();
