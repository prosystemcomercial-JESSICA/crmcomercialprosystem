// Mede se os agentes estão aprendendo (só leitura; não grava nada no banco).
// Uso no servidor: node scripts/medir-aprendizado-agentes.cjs > /tmp/aprendizado.json
// Saída: JSON com treinamentos do Rafael (nota antes, problemas), revisões, correções por agente e semana,
// decisões do Rafael aprovador (aprovada/editada/descartada), instruções ativas, mural e uso de IA por agente.
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const semana = d => { const x = new Date(d); x.setUTCHours(0, 0, 0, 0); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
const inc = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };

(async () => {
  const out = {};
  // 1) Treinamentos do Rafael
  const treinos = await prisma.especialistaDoc.findMany({ where: { tipo: 'TREINAMENTO' }, orderBy: { created_at: 'asc' } });
  out.treinamentos = treinos.map(t => {
    const problemas = [...t.conteudo.matchAll(/^### \d+\. (.+)$/gm)].map(m => m[1].trim());
    const f = t.fontes || {};
    return { id: t.id, agente: t.agente_alvo, em: t.created_at, titulo: t.titulo, status: t.status, nota_antes: f.nota_antes ?? null, conversas: f.conversas ?? null, regras: (f.regras || []), problemas, resumo: (t.conteudo.split('\n').find(l => l && !l.startsWith('#') && !l.startsWith('**')) || '').slice(0, 400) };
  });
  // 2) Outros documentos do Rafael por tipo/origem/status
  const docs = await prisma.especialistaDoc.groupBy({ by: ['tipo', 'origem', 'status'], _count: true });
  out.docs = docs.map(d => ({ tipo: d.tipo, origem: d.origem, status: d.status, n: d._count }));
  // 3) Revisões diárias: conversas mal conduzidas por dia
  const revs = await prisma.especialistaDoc.findMany({ where: { origem: 'revisao' }, orderBy: { created_at: 'asc' }, select: { created_at: true, conteudo: true } });
  out.revisoes = revs.map(r => ({ em: r.created_at, de_lado: +(r.conteudo.match(/## Deixadas de lado \((\d+)\)/) || [])[1] || 0, mal: +(r.conteudo.match(/## Conversas não satisfatórias \((\d+)\)/) || [])[1] || 0, graves: (r.conteudo.match(/🔴/g) || []).length, problemas: [...r.conteudo.matchAll(/^- [🔴🟡] \*\*[^*]+\*\*: (.+)$/gmu)].map(m => m[1].slice(0, 200)) }));
  // 4) Correções do Rafael por agente e semana (mural)
  const notas = await prisma.agenteNota.findMany({ select: { de: true, para: true, tipo: true, assunto: true, texto: true, created_at: true, ref: true } });
  const notasTipo = {}; const correcoes = {}; const correcoesTexto = {}; const licoes = [];
  for (const n of notas) {
    inc(notasTipo, `${n.de}>${n.para}:${n.tipo}`);
    if (n.de === 'rafael' && n.assunto.startsWith('Correção na conversa')) {
      correcoes[n.para] = correcoes[n.para] || {}; inc(correcoes[n.para], semana(n.created_at));
      (correcoesTexto[n.para] = correcoesTexto[n.para] || []).push({ em: n.created_at, ref: n.ref, texto: n.texto.slice(0, 300) });
    }
    if (n.de === 'rafael' && n.assunto.startsWith('Lição da revisão')) licoes.push({ em: n.created_at, texto: n.texto.slice(0, 300) });
  }
  out.notasTipo = notasTipo; out.correcoesPorSemana = correcoes; out.correcoesTexto = correcoesTexto; out.licoes = licoes;
  // Conversas corrigidas mais de uma vez (o mesmo cliente com erro repetido)
  const porRef = {}; for (const [ag, l] of Object.entries(correcoesTexto)) for (const c of l) if (c.ref) inc(porRef, `${ag}|${c.ref}`);
  out.conversasCorrigidasVariasVezes = Object.entries(porRef).filter(([, n]) => n > 1).map(([k, n]) => ({ agente: k.split('|')[0], ref: k.split('|')[1], vezes: n })).sort((a, b) => b.vezes - a.vezes).slice(0, 40);
  // 5) Rafael aprovador: decisões por agente e semana
  const sdrs = new Map((await prisma.sdrLead.findMany({ select: { id: true, agente: true } })).map(s => [s.id, s.agente]));
  const msgs = await prisma.sdrMensagem.findMany({ select: { sdrId: true, status: true, decidido_por: true, created_at: true } });
  const dec = {};
  for (const m of msgs) { const ag = sdrs.get(m.sdrId) || '?'; const k = `${ag}|${semana(m.created_at)}`; dec[k] = dec[k] || {}; inc(dec[k], `${m.status}${m.decidido_por ? ':' + (m.decidido_por === 'rafael' ? 'rafael' : 'pessoa') : ''}`); }
  out.decisoesPorAgenteSemana = dec;
  // 6) Instruções ativas por agente (o motor lê só as 40 mais antigas de agente + equipe)
  const ins = await prisma.agenteInstrucao.findMany({ where: { ativa: true }, select: { agente: true, texto: true, created_at: true, criado_por: true }, orderBy: { created_at: 'asc' } });
  const insAg = {}; for (const i of ins) (insAg[i.agente] = insAg[i.agente] || []).push({ em: i.created_at, por: i.criado_por, tam: i.texto.length, ini: i.texto.slice(0, 90) });
  out.instrucoesAtivas = insAg;
  out.instrucoesInativas = await prisma.agenteInstrucao.groupBy({ by: ['agente'], where: { ativa: false }, _count: true });
  // 7) Mensagens enviadas por agente e semana (WhatsApp)
  const desde = new Date(Date.now() - 120 * 864e5);
  const env = await prisma.whatsappMensagem.findMany({ where: { direcao: 'SAIDA', created_at: { gte: desde }, enviada_por: { not: null } }, select: { enviada_por: true, created_at: true } });
  const envio = {}; for (const m of env) { envio[m.enviada_por] = envio[m.enviada_por] || {}; inc(envio[m.enviada_por], semana(m.created_at)); }
  out.enviosPorSemana = envio;
  // 8) SdrLead por agente e status
  const sl = await prisma.sdrLead.groupBy({ by: ['agente', 'status'], _count: true });
  out.sdrLeads = sl.map(x => ({ agente: x.agente, status: x.status, n: x._count }));
  // 9) Uso de IA por agente (ia.agentes.<dia>) e erros (ia.erros.<dia>)
  const cfg = await prisma.configuracaoIntegracao.findMany({ where: { OR: [{ chave: { startsWith: 'ia.agentes.' } }, { chave: { startsWith: 'ia.erros.' } }] }, select: { chave: true, valor: true } });
  out.usoIa = cfg.map(c => ({ chave: c.chave, valor: (() => { try { return JSON.parse(c.valor); } catch { return c.valor; } })() }));
  // 10) Conversas da Jessica com os agentes (Escritório)
  const am = await prisma.agenteMensagem.groupBy({ by: ['agente', 'tipo'], _count: true });
  out.jessicaComAgentes = am.map(x => ({ agente: x.agente, tipo: x.tipo, n: x._count }));
  // 11) Notas do Rafael aos agentes ao longo do tempo (nota_antes) já vai em treinamentos.
  console.log(JSON.stringify(out));
  await prisma.$disconnect();
})().catch(async e => { console.error(e); await prisma.$disconnect(); process.exit(1); });
