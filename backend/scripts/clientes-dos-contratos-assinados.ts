// Cartão #127 (23/12/2026): põe na base os clientes de contratos NOVOS já assinados que ficaram sem cadastro
// (antes só o botão "Gerar cadastro" criava o cliente). Sem --gravar só mostra o que faria.
// Cliente que já existe só é ligado e completado nos campos vazios (plano, mensalidade e setup atuais ficam).
//   npx tsx scripts/clientes-dos-contratos-assinados.ts            (simulação)
//   npx tsx scripts/clientes-dos-contratos-assinados.ts --gravar   (grava)
import { PrismaClient } from '@prisma/client';
import { deveGerarClienteNaAssinatura, cnpjDigitos } from '../src/lib/cliente-do-contrato';
import { gerarClienteDoContrato } from '../src/services/contrato-cliente.service';

const prisma = new PrismaClient();
const gravar = process.argv.includes('--gravar');

(async () => {
  const contratos = await prisma.contratoComercial.findMany({
    where: { status: 'ASSINADO', cliente_id: null }, orderBy: { signed_at: 'asc' },
  });
  const alvo = contratos.filter(c => deveGerarClienteNaAssinatura(c as any));
  const comCnpj = await prisma.cliente.findMany({ where: { cnpj: { not: null } }, select: { id: true, cnpj: true, codigo: true, situacao: true } });
  console.log(`${gravar ? 'GRAVANDO' : 'SIMULAÇÃO'}: ${alvo.length} contrato(s) assinado(s) sem cadastro de cliente`);
  for (const c of alvo) {
    const ja = comCnpj.find(x => cnpjDigitos(x.cnpj) && cnpjDigitos(x.cnpj) === cnpjDigitos(c.cnpj));
    const acao = ja ? `liga ao cliente já existente (código ${ja.codigo || '-'}, ${ja.situacao})` : 'cria cliente novo';
    console.log(`- ${c.numero_contrato} | assinado ${c.signed_at?.toISOString().slice(0, 10) || '-'} | ${(c.nome_fantasia || c.razao_social || '').trim()} → ${acao}`);
    if (gravar) {
      const r = await gerarClienteDoContrato(prisma, c.id, {}, { soVazios: true }); // contrato antigo: não troca plano/mensalidade atuais
      console.log(`  ${r?.criado ? 'criado' : 'ligado'}: ${r?.cliente?.id}`);
    }
  }
  await prisma.$disconnect();
})().catch(async e => { console.error(e); await prisma.$disconnect(); process.exit(1); });
