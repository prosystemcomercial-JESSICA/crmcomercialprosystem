// Acerta a etapa do funil dos leads antigos a partir da etapa comercial (auditoria 22/12/2026, cartão #120).
// Sem --gravar só mostra o que mudaria. Com --gravar, guarda um backup (id, etapa_funil antiga) e atualiza.
// Também move os leads da etapa fantasma "Qcmtaoy_A_FAZER" (coluna antiga do kanban) para NOVO_LEAD.
// Não apaga nada. Rodar no servidor, na pasta backend, com o .env carregado:
//   set -a && . ./.env && set +a && node scripts/sincronizar-etapa-funil.cjs            (prévia)
//   set -a && . ./.env && set +a && node scripts/sincronizar-etapa-funil.cjs --gravar   (grava)
const fs = require('fs');
const { PrismaClient } = require('@prisma/client');

// Mesma regra de src/lib/etapa-funil.ts (copiada aqui porque o script roda sem tsx).
function etapaFunilDe(etapaComercial, status) {
  const e = String(etapaComercial || '').toUpperCase();
  const s = String(status || '').toUpperCase();
  if (s === 'PERDIDO' || e === 'PERDIDO') return 'PERDIDO';
  if (s === 'GANHO' || ['FECHADO', 'CONTRATO_ASSINADO', 'ACEITO', 'EXECUCAO_TECNICA'].includes(e)) return 'FECHAMENTO';
  if (e === 'SEM_PERFIL' || e === 'FORA_DO_PERFIL') return 'SEM_PERFIL';
  if (e === 'EM_NEGOCIACAO' || e === 'NEGOCIACAO') return 'NEGOCIACAO';
  if (e.startsWith('PROPOSTA')) return 'PROPOSTA';
  if (/DEMO|APRESENT/.test(e)) return 'APRESENTACAO';
  if (e === 'QUALIFICADO' || e === 'QUALIFICACAO') return 'QUALIFICACAO';
  if (e === 'FUP_NUTRICAO' || e === 'REATIVACAO') return 'REATIVACAO';
  return 'PROSPECCAO';
}

(async () => {
  const gravar = process.argv.includes('--gravar');
  const p = new PrismaClient();
  const leads = await p.lead.findMany({ select: { id: true, etapa_comercial: true, etapa_funil: true, status: true } });
  const fantasmas = leads.filter(l => /^[A-Za-z0-9]{6,}_A_FAZER$/.test(l.etapa_comercial || ''));
  const mudancas = [];
  for (const l of leads) {
    const ec = fantasmas.includes(l) ? 'NOVO_LEAD' : l.etapa_comercial;
    let nova = etapaFunilDe(ec, l.status);
    // Proposta aceita marca FECHAMENTO de propósito (propostas-comerciais.ts): só sai de lá para PERDIDO.
    if (l.etapa_funil === 'FECHAMENTO' && nova !== 'PERDIDO') nova = 'FECHAMENTO';
    if (nova !== l.etapa_funil || ec !== l.etapa_comercial) mudancas.push({ id: l.id, de: l.etapa_funil, para: nova, ec_de: l.etapa_comercial, ec_para: ec });
  }
  const resumo = {};
  for (const m of mudancas) { const k = `${m.de} -> ${m.para}`; resumo[k] = (resumo[k] || 0) + 1; }
  console.log(`Leads: ${leads.length}. Vão mudar: ${mudancas.length}. Etapa fantasma: ${fantasmas.length}.`);
  console.log(resumo);
  if (!gravar) { console.log('Prévia apenas. Rode com --gravar para aplicar.'); await p.$disconnect(); return; }
  const arq = `/root/backups/etapa-funil-antes-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  fs.mkdirSync('/root/backups', { recursive: true });
  fs.writeFileSync(arq, JSON.stringify(mudancas));
  console.log('Backup:', arq);
  let n = 0;
  for (const m of mudancas) {
    await p.lead.update({ where: { id: m.id }, data: { etapa_funil: m.para, ...(m.ec_para !== m.ec_de ? { etapa_comercial: m.ec_para } : {}) } });
    n++;
  }
  console.log(`Atualizados: ${n}.`);
  await p.$disconnect();
})().catch(e => { console.error(e); process.exit(1); });
