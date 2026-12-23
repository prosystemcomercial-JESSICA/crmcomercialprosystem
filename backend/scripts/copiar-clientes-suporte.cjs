// Copia o cadastro de clientes (ativos e inativos) e os contatos do sistema de suporte (crm.prosystemnet.com)
// para o CRM Comercial. Pedido da Jessica (23/12/2026): "os dados do crm estão mais corretos, coloque os do crm no
// comercial", "seguir o suporte" na situação, "não duplique, apenas substitua com os dados corretos".
//
// Regras:
// - O suporte NÃO é tocado: este script só lê os JSON gerados por scripts/exportar-clientes-suporte.sh (leitura).
// - Casamento: suporte_id (reexecução) > CNPJ (só dígitos) > código do cliente. Sem par = cliente novo.
// - O valor do suporte substitui o do Comercial; valor vazio no suporte nunca apaga o do Comercial.
// - E-mail de teste (mail-tester, test-) não é copiado.
// - Situação: ATIVA se no suporte contract_status = active e is_active = 1; senão INATIVA.
// - Contatos: casados por suporte_id, depois telefone (DDD + 8 últimos dígitos), depois e-mail. Casou = atualiza;
//   não casou = cria com origem SUPORTE. Nenhum contato do Comercial é apagado.
// - Cada cliente alterado ganha um evento na linha do tempo com o antes e o depois.
// - Nenhuma mensagem é enviada a ninguém.
//
// Uso (no servidor, pasta backend, .env carregado):
//   node scripts/copiar-clientes-suporte.cjs [pasta]            prévia (não grava)
//   node scripts/copiar-clientes-suporte.cjs [pasta] --gravar   grava (backup JSON antes, em /root/backups)
const fs = require('fs');
const { PrismaClient } = require('@prisma/client');

const pasta = process.argv.slice(2).find(a => !a.startsWith('--')) || '/root/copia-crm-suporte';
const gravar = process.argv.includes('--gravar');
const HOJE = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
// Trava do radar diário: leitura estranha (vazia, cortada) ou mudança grande demais de uma vez não grava nada.
// Na correção inicial use --sem-trava. Limites: --max-situacao=N (padrão 25), --max-novos=N (padrão 40), --max-mensalidade=N (padrão 60).
const arg = (n, d) => { const a = process.argv.find(x => x.startsWith(`--${n}=`)); return a ? Number(a.split('=')[1]) : d; };
const semTrava = process.argv.includes('--sem-trava');
const dig = (s) => String(s ?? '').replace(/\D/g, '');
const vazio = (v) => v === null || v === undefined || String(v).trim() === '';
const chaveTel = (s) => { let d = dig(s); if (d.startsWith('55') && d.length >= 12) d = d.slice(2); if (d.length >= 10) return d.slice(0, 2) + d.slice(-8); return d.length >= 8 ? d.slice(-8) : ''; };
const emailRuim = (e) => /mail-tester\.com|^test-|@example\.|@teste\./i.test(String(e || ''));
const txt = (v) => (vazio(v) ? null : String(v).trim());
const num = (v) => (vazio(v) || isNaN(Number(v)) ? null : Number(v));
const data = (v) => { if (vazio(v)) return null; const d = new Date(String(v).length === 10 ? `${v}T12:00:00Z` : String(v).replace(' ', 'T') + 'Z'); return isNaN(d.getTime()) ? null : d; };
const igual = (a, b) => {
  if (a instanceof Date || b instanceof Date) return a && b && new Date(a).toISOString().slice(0, 10) === new Date(b).toISOString().slice(0, 10);
  if (typeof b === 'number' || typeof a === 'number') return Math.abs(Number(a) - Number(b)) < 0.005;
  return String(a ?? '').trim() === String(b ?? '').trim();
};
const mostra = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v === null || v === undefined ? '(vazio)' : String(v));

function dadosDoSuporte(e) {
  const d = {
    razao_social: txt(e.razao), nome_fantasia: txt(e.fantasia), cnpj: txt(e.cnpj), codigo: txt(e.codigo),
    mensalidade_base: num(e.mensalidade), inscricao_estadual: txt(e.ie), plano: txt(e.plano),
    email: emailRuim(e.email) ? null : txt(e.email), telefone: txt(e.tel),
    cep: txt(e.cep), endereco: txt(e.end), numero_end: txt(e.num), complemento: txt(e.compl), bairro: txt(e.bairro),
    cidade: txt(e.cidade), estado: txt(e.uf), responsavel_nome: txt(e.dono),
    suporte_id: e.id, suporte_status: txt(e.status), rede: txt(e.rede), rede_tipo: txt(e.rede_tipo),
    // filiais: no suporte é 1 em todas as empresas (valor padrão, não dado real): não copiado.
    maquinas: num(e.maquinas), data_implantacao: data(e.implantacao),
    dono_telefone: txt(e.dono_tel), supervisor_loja: txt(e.supervisor), supervisor_loja_tel: txt(e.supervisor_tel),
    boleto_whatsapp_tel: txt(e.boleto_tel), observacoes_suporte: txt(e.obs),
    situacao: e.status === 'active' && Number(e.ativo) === 1 ? 'ATIVA' : 'INATIVA',
  };
  for (const k of Object.keys(d)) if (d[k] === null) delete d[k];
  return d;
}

(async () => {
  // CNPJ repetido no suporte (cadastro antigo + novo da mesma loja): o ativo, e depois o mais recente, vem primeiro e
  // é o que vale; o outro só junta os contatos no mesmo cliente (nunca cria um segundo cliente).
  const vale = (e) => (e.status === 'active' && Number(e.ativo) === 1 ? 2 : 0) + (String(e.atualizado || '') > '' ? 0 : 0);
  const E = JSON.parse(fs.readFileSync(`${pasta}/empresas.json`, 'utf8'))
    .sort((a, b) => vale(b) - vale(a) || String(b.atualizado || '').localeCompare(String(a.atualizado || '')));
  const C = JSON.parse(fs.readFileSync(`${pasta}/contatos.json`, 'utf8'));
  const p = new PrismaClient();
  const clientes = await p.cliente.findMany({ include: { contatos: true } });
  const porSup = new Map(), porCnpj = new Map(), porCod = new Map();
  for (const c of clientes) {
    if (c.suporte_id) porSup.set(c.suporte_id, c);
    const k = dig(c.cnpj); if (k && !porCnpj.has(k)) porCnpj.set(k, c);
    const kc = txt(c.codigo); if (kc && !porCod.has(kc)) porCod.set(kc, c);
  }
  const contatosPorEmpresa = new Map();
  for (const k of C) { if (!contatosPorEmpresa.has(k.empresa)) contatosPorEmpresa.set(k.empresa, []); contatosPorEmpresa.get(k.empresa).push(k); }

  const plano = []; // { tipo, cliente?, dados, mudancas, contatosCriar, contatosAtualizar, trocaCnpj, situacao }
  const usados = new Set();
  const vistosPorCliente = new Map();
  for (const e of E) {
    let c = porSup.get(e.id) || porCnpj.get(dig(e.cnpj)) || (txt(e.codigo) ? porCod.get(txt(e.codigo)) : null) || null;
    if (!c) { const ja = plano.find(i => !i.c && dig(i.e.cnpj) && dig(i.e.cnpj) === dig(e.cnpj)); if (ja) { ja.extras = (ja.extras || []).concat(e.id); continue; } }
    const soContatos = !!(c && usados.has(c.id)); // 2º cadastro do suporte para o mesmo cliente: não mexe nos dados
    const d = dadosDoSuporte(e);
    const item = { e, c, dados: {}, mudancas: [], contatosCriar: [], contatosAtualizar: [], trocaCnpj: null, situacao: null };
    if (c && !soContatos) {
      usados.add(c.id);
      for (const [k, v] of Object.entries(d)) {
        if (k === 'cnpj' && dig(c.cnpj) === dig(v)) continue; // mesmo CNPJ com outra pontuação: mantém
        if (k === 'segmento') continue;
        if (!igual(c[k], v)) { item.dados[k] = v; item.mudancas.push({ campo: k, de: c[k] ?? null, para: v }); }
      }
      // nome exibido acompanha o nome fantasia quando era igual a ele (ou à razão social)
      if (item.dados.nome_fantasia && (igual(c.nome, c.nome_fantasia) || igual(c.nome, c.razao_social) || vazio(c.nome))) item.dados.nome = item.dados.nome_fantasia;
      if (vazio(c.data_entrada) && d.data_implantacao) item.dados.data_entrada = d.data_implantacao;
      if (item.dados.cnpj && !vazio(c.cnpj)) item.trocaCnpj = { de: c.cnpj, para: item.dados.cnpj };
      if (item.dados.situacao) {
        item.situacao = item.dados.situacao;
        if (item.situacao === 'INATIVA') { if (vazio(c.inativado_em)) item.dados.inativado_em = new Date(); if (vazio(c.motivo_inativacao)) item.dados.motivo_inativacao = 'Inativo no sistema de suporte (crm.prosystemnet.com), cópia de ' + HOJE; }
      }
    } else if (!c) {
      item.dados = { ...d, nome: d.nome_fantasia || d.razao_social || `Cliente ${d.codigo || e.id}`, data_entrada: d.data_implantacao || null };
      if (d.situacao === 'INATIVA') { item.dados.inativado_em = new Date(); item.dados.motivo_inativacao = 'Inativo no sistema de suporte (crm.prosystemnet.com), cópia de ' + HOJE; }
    }
    if (Object.keys(item.dados).length || !c) item.dados.suporte_sincronizado_em = new Date();

    // Contatos (de todos os cadastros do suporte que caem neste cliente; "vistos" é compartilhado por cliente)
    const existentes = c ? c.contatos : [];
    const chaveCli = c ? c.id : `novo:${dig(e.cnpj) || e.id}`;
    if (!vistosPorCliente.has(chaveCli)) vistosPorCliente.set(chaveCli, new Set());
    const vistos = vistosPorCliente.get(chaveCli);
    for (const k of contatosPorEmpresa.get(e.id) || []) {
      const telK = chaveTel(k.wa_n || k.wa || k.tel_n || k.tel);
      const mail = emailRuim(k.email) ? '' : String(k.email || '').trim().toLowerCase();
      const chave = telK || mail || `id${k.id}`;
      if (vistos.has(chave)) continue; // repetido dentro do próprio suporte
      vistos.add(chave);
      const novo = {
        nome: txt(k.nome) || 'Contato', telefone: txt(k.tel) || txt(k.wa), whatsapp: txt(k.wa), email: mail || null,
        cargo: txt(k.cargo), papel: txt(k.papel), principal: Number(k.principal) === 1, observacoes: txt(k.obs),
        pode_acesso_remoto: k.remoto == null ? null : Number(k.remoto) === 1, pode_alteracao_fiscal: k.fiscal == null ? null : Number(k.fiscal) === 1,
        pode_financeiro: k.financeiro == null ? null : Number(k.financeiro) === 1, pode_servicos_pagos: k.pagos == null ? null : Number(k.pagos) === 1,
        suporte_id: k.id,
      };
      const par = existentes.find(x => x.suporte_id === k.id) || (telK && existentes.find(x => chaveTel(x.telefone) === telK || chaveTel(x.whatsapp) === telK)) || (mail && existentes.find(x => String(x.email || '').toLowerCase() === mail));
      if (par) {
        const upd = {};
        for (const [f, v] of Object.entries(novo)) if (v !== null && v !== '' && !igual(par[f], v) && !(f === 'principal' && v === false)) upd[f] = v;
        if (Object.keys(upd).length) item.contatosAtualizar.push({ id: par.id, upd });
      } else {
        for (const f of Object.keys(novo)) if (novo[f] === null) delete novo[f];
        item.contatosCriar.push({ ...novo, origem: 'SUPORTE' });
      }
    }
    if (!c || item.mudancas.length || item.contatosCriar.length || item.contatosAtualizar.length) plano.push(item);
  }

  // Resumo
  const novos = plano.filter(i => !i.c), alterados = plano.filter(i => i.c && i.mudancas.length);
  const porCampo = {}; for (const i of alterados) for (const m of i.mudancas) porCampo[m.campo] = (porCampo[m.campo] || 0) + 1;
  console.log(`Suporte: ${E.length} empresas, ${C.length} contatos. Comercial: ${clientes.length} clientes.`);
  console.log(`Clientes novos: ${novos.length} (${novos.filter(i => i.dados.situacao === 'ATIVA').length} ativos). Clientes com dados atualizados: ${alterados.length}.`);
  console.log(`Situação muda: ${plano.filter(i => i.situacao).map(i => `${i.c.nome} -> ${i.situacao}`).join('; ') || 'nenhum'}`);
  console.log(`Troca de CNPJ: ${plano.filter(i => i.trocaCnpj).map(i => `${i.c.nome}: ${i.trocaCnpj.de} -> ${i.trocaCnpj.para}`).join('; ') || 'nenhuma'}`);
  console.log('Campos alterados:', JSON.stringify(porCampo));
  console.log(`Contatos novos: ${plano.reduce((s, i) => s + i.contatosCriar.length, 0)}. Contatos atualizados: ${plano.reduce((s, i) => s + i.contatosAtualizar.length, 0)}.`);
  console.log('Novos:', novos.map(i => `${i.dados.nome} (${i.dados.situacao})`).join('; '));
  const nSit = plano.filter(i => i.situacao).length, nMens = porCampo.mensalidade_base || 0;
  const travas = [];
  if (E.length < 1000) travas.push(`leitura com só ${E.length} empresas (esperado mais de 1.000)`);
  if (C.length < 500) travas.push(`leitura com só ${C.length} contatos`);
  if (nSit > arg('max-situacao', 25)) travas.push(`${nSit} trocas de situação`);
  if (novos.length > arg('max-novos', 40)) travas.push(`${novos.length} clientes novos`);
  if (nMens > arg('max-mensalidade', 60)) travas.push(`${nMens} mensalidades mudando`);
  if (travas.length && !semTrava) {
    console.log(`TRAVA: nada foi gravado (${travas.join('; ')}). Confira e, se estiver certo, rode à mão com --gravar --sem-trava.`);
    await p.$disconnect(); process.exitCode = 3; return;
  }
  if (!gravar) { console.log('Prévia apenas. Rode com --gravar para aplicar.'); await p.$disconnect(); return; }
  if (!plano.length) { console.log('Nada mudou no suporte desde a última cópia.'); await p.$disconnect(); return; }

  // Backup do que vai mudar
  const ids = plano.filter(i => i.c).map(i => i.c.id);
  const antes = await p.cliente.findMany({ where: { id: { in: ids } }, include: { contatos: true } });
  fs.mkdirSync('/root/backups', { recursive: true });
  const arq = `/root/backups/copia-suporte-antes-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  fs.writeFileSync(arq, JSON.stringify(antes));
  console.log(`Backup: ${arq} (${antes.length} clientes)`);

  let feitos = 0;
  for (const i of plano) {
    await p.$transaction(async (tx) => {
      let id;
      if (i.c) {
        id = i.c.id;
        if (Object.keys(i.dados).length) await tx.cliente.update({ where: { id }, data: i.dados });
        if (i.trocaCnpj) await tx.historicoCnpjCliente.create({ data: { cliente_id: id, cnpj_anterior: i.trocaCnpj.de, razao_social_anterior: i.c.razao_social, nome_fantasia_anterior: i.c.nome_fantasia, inscricao_anterior: i.c.inscricao_estadual, cnpj_novo: i.trocaCnpj.para, razao_social_nova: i.dados.razao_social || i.c.razao_social, nome_fantasia_nova: i.dados.nome_fantasia || i.c.nome_fantasia, motivo: 'CNPJ conforme o sistema de suporte (crm.prosystemnet.com), cópia de ' + HOJE, trocado_por_nome: 'Cópia do suporte' } });
        if (i.situacao) await tx.eventoCliente.create({ data: { cliente_id: id, tipo: i.situacao === 'ATIVA' ? 'REATIVACAO' : 'DESATIVACAO', titulo: i.situacao === 'ATIVA' ? 'Reativado conforme o sistema de suporte' : 'Desativado conforme o sistema de suporte', descricao: `No crm.prosystemnet.com: ${i.e.status}${Number(i.e.ativo) === 1 ? '' : ' (desligado)'}.`, feito_por_nome: 'Cópia do suporte' } });
        if (i.mudancas.length) await tx.eventoCliente.create({ data: { cliente_id: id, tipo: 'OBSERVACAO', titulo: 'Cadastro atualizado com os dados do sistema de suporte', descricao: i.mudancas.filter(m => !['suporte_id', 'suporte_status', 'observacoes_suporte'].includes(m.campo)).map(m => `${m.campo}: ${mostra(m.de)} → ${mostra(m.para)}`).join('\n').slice(0, 60000), metadados: { origem: 'crm.prosystemnet.com', suporte_id: i.e.id, mudancas: i.mudancas.map(m => ({ campo: m.campo, de: mostra(m.de), para: mostra(m.para) })) }, feito_por_nome: 'Cópia do suporte' } });
      } else {
        const novo = await tx.cliente.create({ data: i.dados });
        id = novo.id;
        await tx.eventoCliente.create({ data: { cliente_id: id, tipo: 'OBSERVACAO', titulo: 'Cliente incluído a partir do sistema de suporte', descricao: `Cadastro copiado do crm.prosystemnet.com (empresa ${i.e.id}, código ${i.e.codigo || '-'}).`, feito_por_nome: 'Cópia do suporte' } });
      }
      for (const k of i.contatosCriar) await tx.contatoCliente.create({ data: { ...k, cliente_id: id } });
      for (const k of i.contatosAtualizar) await tx.contatoCliente.update({ where: { id: k.id }, data: k.upd });
    }, { timeout: 60000 });
    feitos++;
  }
  console.log(`Gravado: ${feitos} clientes.`);
  await p.$disconnect();
})().catch(e => { console.error(e); process.exit(1); });
