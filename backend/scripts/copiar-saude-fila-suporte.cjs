// Copia a saúde da fila (foto diária de cada grupo técnico) do sistema de suporte para o Comercial (SaudeFilaSuporte).
// Lê só o JSON de scripts/exportar-saude-fila-suporte.sh (o suporte não é tocado). Uma linha por dia e grupo: grava
// a foto nova e atualiza a do dia se o suporte recalculou (ex.: provisória → final). Nunca apaga.
// SQL direto (não depende do Prisma Client gerado ter o modelo, para rodar também entre um deploy e outro).
// Uso: node scripts/copiar-saude-fila-suporte.cjs [pasta] [--gravar]
const fs = require('fs');
const crypto = require('crypto');
const { PrismaClient } = require('@prisma/client');
const pasta = process.argv.slice(2).find(a => !a.startsWith('--')) || '/root/copia-crm-suporte';
const gravar = process.argv.includes('--gravar');
const id = () => 'sf' + crypto.randomBytes(11).toString('hex');
(async () => {
  const fotos = JSON.parse(fs.readFileSync(`${pasta}/saude-fila.json`, 'utf8').trim() || 'null') || [];
  const p = new PrismaClient();
  let novas = 0, atualizadas = 0, iguais = 0;
  for (const f of fotos) {
    const ref = String(f.ref_date).slice(0, 10);
    const grupo = Number(f.grupo_id);
    const dados = typeof f.dados === 'string' ? f.dados : JSON.stringify(f.dados);
    const nome = f.grupo_nome || (JSON.parse(dados) || {}).groupName || `Grupo ${grupo}`;
    const score = f.score == null ? null : Number(f.score);
    const cob = f.cobertura == null ? null : Number(f.cobertura);
    const prov = Number(f.provisorio) === 1 ? 1 : 0;
    const proc = f.processado_em ? String(f.processado_em).slice(0, 19) : null;
    const [atual] = await p.$queryRawUnsafe('SELECT id, score, DATE_FORMAT(processado_em, "%Y-%m-%d %H:%i:%s") proc FROM SaudeFilaSuporte WHERE ref_date = ? AND grupo_id = ?', ref, grupo);
    if (atual && atual.proc === proc && Number(atual.score) === score) { iguais++; continue; }
    if (gravar) {
      if (atual) await p.$executeRawUnsafe('UPDATE SaudeFilaSuporte SET grupo_nome=?, score=?, cobertura=?, provisorio=?, dados=CAST(? AS JSON), processado_em=?, copiado_em=NOW(3) WHERE id=?', nome, score, cob, prov, dados, proc, atual.id);
      else await p.$executeRawUnsafe('INSERT INTO SaudeFilaSuporte (id, ref_date, grupo_id, grupo_nome, score, cobertura, provisorio, dados, processado_em, copiado_em) VALUES (?,?,?,?,?,?,?,CAST(? AS JSON),?,NOW(3))', id(), ref, grupo, nome, score, cob, prov, dados, proc);
    }
    atual ? atualizadas++ : novas++;
  }
  console.log(`Saúde da fila: ${fotos.length} fotos lidas; novas ${novas}, atualizadas ${atualizadas}, iguais ${iguais}.${gravar ? '' : ' (prévia)'}`);
  await p.$disconnect();
})().catch(e => { console.error(e); process.exit(1); });
