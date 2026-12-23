// Linha do tempo única e resumo 360 da ficha do cliente (auditoria 22/12/2026, cartões #145 e #146).
// Funções puras: recebem o que já foi lido do banco e devolvem a lista em ordem de data e o resumo
// do cabeçalho. A leitura fica em routes/clientes.ts (GET /clientes/:id/linha-do-tempo).

export type ItemLinhaTempo = {
  em: string;              // ISO
  tipo: 'conversa' | 'proposta' | 'contrato' | 'implantacao' | 'venda' | 'churn' | 'pesquisa' | 'evento' | 'documento' | 'cnpj';
  titulo: string;
  detalhe?: string | null;
  link?: string | null;    // tela do CRM para abrir
  alerta?: boolean;        // pede atenção (caso de churn aberto, nota baixa, etc.)
};

export type DadosCliente = {
  cliente: any;
  eventos?: any[];
  casos?: any[];
  vendas?: any[];
  pesquisas?: any[];
  documentos?: any[];
  trocasCnpj?: any[];
  implantacoes?: any[];
  contratos?: any[];
  propostas?: any[];
  conversas?: Array<{ id: string; contato_nome?: string | null; contato_numero?: string | null; ultima_em?: any; ultima_direcao?: string | null; ultima_texto?: string | null; total?: number }>;
};

const iso = (d: any): string | null => {
  if (!d) return null;
  const t = new Date(d);
  return isNaN(t.getTime()) ? null : t.toISOString();
};
const reais = (v: any) => (typeof v === 'number' && isFinite(v) ? `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : null);
const corta = (s: any, n = 140) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

const CASO_FECHADO = new Set(['FINALIZADO', 'RECUPERADO', 'CANCELADO', 'EXCLUIDO']);
const PROPOSTA_ABERTA = new Set(['RASCUNHO', 'ENVIADA', 'VISUALIZADA', 'EM_NEGOCIACAO', 'ACEITA']);

export function montarLinhaDoTempo(d: DadosCliente, limite = 150): ItemLinhaTempo[] {
  const itens: ItemLinhaTempo[] = [];
  const add = (em: any, x: Omit<ItemLinhaTempo, 'em'>) => { const e = iso(em); if (e) itens.push({ em: e, ...x }); };

  for (const c of d.conversas || []) {
    add(c.ultima_em, {
      tipo: 'conversa',
      titulo: `WhatsApp com ${c.contato_nome || c.contato_numero || 'contato'}${c.total ? ` (${c.total} mensagens)` : ''}`,
      detalhe: c.ultima_texto ? `${c.ultima_direcao === 'ENTRADA' ? 'Cliente' : 'Nós'}: ${corta(c.ultima_texto)}` : null,
      link: `/whatsapp?conversa=${encodeURIComponent(c.id)}`,
    });
  }
  for (const p of d.propostas || []) {
    add(p.created_at, {
      tipo: 'proposta',
      titulo: `Proposta ${p.plano_selecionado || p.titulo_proposta || ''}`.trim() + ` · ${String(p.status || '').toLowerCase().replace(/_/g, ' ')}`,
      detalhe: [p.vendedor_nome && `Vendedor: ${p.vendedor_nome}`, reais(p.valor_final) && `Implantação ${reais(p.valor_final)}`].filter(Boolean).join(' · ') || null,
      link: '/propostas-comerciais',
    });
  }
  for (const c of d.contratos || []) {
    add(c.data_contrato || c.created_at, {
      tipo: 'contrato',
      titulo: `Contrato ${c.numero_contrato || ''} · ${c.plano_contratado || c.software_nome || ''}`.replace(/\s+·\s*$/, ''),
      detalhe: [reais(c.mensalidade) && `Mensalidade ${reais(c.mensalidade)}`, c.status && `Situação: ${String(c.status).toLowerCase()}`, c.zapsign_status && `Assinatura: ${c.zapsign_status}`].filter(Boolean).join(' · ') || null,
      link: '/contratos',
    });
  }
  for (const i of d.implantacoes || []) {
    add(i.data_conclusao || i.data_instalacao || i.created_at, {
      tipo: 'implantacao',
      titulo: `${i.tipo_servico || 'Implantação'} · ${String(i.etapa_execucao || i.status || '').toLowerCase().replace(/_/g, ' ')}`,
      detalhe: [i.tecnico_nome && `Técnico: ${i.tecnico_nome}`, i.data_conclusao ? 'Concluída' : null].filter(Boolean).join(' · ') || null,
      link: '/portal-tecnico',
    });
  }
  for (const v of d.vendas || []) {
    const desc = v.plano_novo ? `Upgrade ${v.plano_anterior || ''} → ${v.plano_novo}` : (v.descricao_servico || 'Venda adicional');
    add(v.data_venda || v.data_confirmacao || v.created_at, {
      tipo: 'venda',
      titulo: `${corta(desc, 80)} · ${String(v.status || '').toLowerCase()}`,
      detalhe: [reais(v.valor_venda), v.vendedor_nome && `por ${v.vendedor_nome}`].filter(Boolean).join(' ') || null,
      link: '/indicacoes',
    });
  }
  for (const c of d.casos || []) {
    const aberto = !CASO_FECHADO.has(String(c.status || '').toUpperCase());
    add(c.data_abertura_real || c.created_at, {
      tipo: 'churn',
      titulo: `Caso de churn · ${String(c.status || '').toLowerCase().replace(/_/g, ' ')}`,
      detalhe: corta(c.motivo_principal || c.descricao) || null,
      link: '/casos',
      alerta: aberto,
    });
  }
  for (const p of d.pesquisas || []) {
    const nota = typeof p.nota_geral === 'number' ? p.nota_geral : null;
    add(p.created_at, {
      tipo: 'pesquisa',
      titulo: `Pesquisa de satisfação${nota != null ? ` · nota ${nota}` : ''}`,
      detalhe: p.alerta_motivo ? corta(p.alerta_motivo) : (p.respondente_nome ? `Respondeu: ${p.respondente_nome}` : null),
      alerta: !!p.critico || (nota != null && nota <= 3),
    });
  }
  for (const e of d.eventos || []) {
    add(e.created_at, { tipo: 'evento', titulo: corta(e.titulo || e.tipo, 100), detalhe: [corta(e.descricao), e.feito_por_nome && `por ${e.feito_por_nome}`].filter(Boolean).join(' · ') || null });
  }
  for (const doc of d.documentos || []) {
    add(doc.created_at, { tipo: 'documento', titulo: `Documento: ${corta(doc.nome, 90)}`, detalhe: [doc.tipo, doc.enviado_por_nome && `por ${doc.enviado_por_nome}`].filter(Boolean).join(' · ') || null });
  }
  for (const t of d.trocasCnpj || []) {
    add(t.created_at, { tipo: 'cnpj', titulo: 'Troca de CNPJ', detalhe: [t.cnpj_anterior && `${t.cnpj_anterior} → ${t.cnpj_novo || ''}`, t.motivo].filter(Boolean).join(' · ') || null });
  }

  itens.sort((a, b) => (a.em < b.em ? 1 : a.em > b.em ? -1 : 0));
  return itens.slice(0, limite);
}

export type Resumo360 = {
  cliente_desde: string | null;
  meses_de_casa: number | null;
  mensalidade_base: number | null;
  adicionais_confirmados: number;
  ultimo_contato: { em: string; direcao: string | null; quem: string | null } | null;
  dias_sem_contato: number | null;
  pendencias: string[];
  oportunidades: string[];
};

export function resumo360(d: DadosCliente, agora = new Date()): Resumo360 {
  const c = d.cliente || {};
  const desde = iso(c.data_entrada) || iso(c.created_at);
  const meses = desde ? Math.max(0, Math.floor((agora.getTime() - new Date(desde).getTime()) / (30.44 * 864e5))) : null;

  const conversas = (d.conversas || []).filter(x => iso(x.ultima_em)).sort((a, b) => (iso(b.ultima_em)! > iso(a.ultima_em)! ? 1 : -1));
  const ult = conversas[0];
  const ultimo = ult ? { em: iso(ult.ultima_em)!, direcao: ult.ultima_direcao || null, quem: ult.contato_nome || ult.contato_numero || null } : null;
  const diasSem = ultimo ? Math.floor((agora.getTime() - new Date(ultimo.em).getTime()) / 864e5) : null;

  const pend: string[] = [];
  const casosAbertos = (d.casos || []).filter(x => !CASO_FECHADO.has(String(x.status || '').toUpperCase()));
  if (casosAbertos.length) pend.push(`${casosAbertos.length} caso(s) de churn aberto(s)`);
  const implAbertas = (d.implantacoes || []).filter(x => !x.data_conclusao && !['CONCLUIDO', 'CANCELADA', 'CANCELADO'].includes(String(x.etapa_execucao || x.status || '').toUpperCase()) && String(x.status || '').toUpperCase() !== 'CANCELADA');
  if (implAbertas.length) pend.push(`${implAbertas.length} implantação/serviço em andamento`);
  const vendasPend = (d.vendas || []).filter(x => String(x.status || '').toUpperCase() === 'PENDENTE');
  if (vendasPend.length) pend.push(`${vendasPend.length} venda(s) adicional(is) pendente(s)`);
  const propAbertas = (d.propostas || []).filter(x => PROPOSTA_ABERTA.has(String(x.status || '').toUpperCase()));
  if (propAbertas.length) pend.push(`${propAbertas.length} proposta(s) em aberto`);
  const notaBaixa = (d.pesquisas || []).find(p => p.critico || (typeof p.nota_geral === 'number' && p.nota_geral <= 3));
  if (notaBaixa) pend.push('Pesquisa de satisfação com nota baixa');
  if (diasSem != null && diasSem > 90 && String(c.situacao || '').toUpperCase() === 'ATIVA') pend.push(`Sem conversa há ${diasSem} dias`);

  const op: string[] = [];
  if (String(c.situacao || '').toUpperCase() === 'ATIVA') {
    if (!c.apresentou_plus) op.push('Plano Plus ainda não apresentado');
    if (!c.conhece_dashboard) op.push('Não conhece o Dashboard');
    if (!c.conhece_mensageria) op.push('Não conhece a mensageria');
    if (!c.conhece_gerencial) op.push('Não conhece o Gerencial');
    if (/farm|drog/i.test(String(c.segmento || '')) && !c.conhece_atencao_farma) op.push('Não conhece a Atenção Farmacêutica');
  }

  return {
    cliente_desde: desde,
    meses_de_casa: meses,
    mensalidade_base: typeof c.mensalidade_base === 'number' ? c.mensalidade_base : null,
    adicionais_confirmados: (d.vendas || []).filter(x => String(x.status || '').toUpperCase() === 'CONFIRMADA').length,
    ultimo_contato: ultimo,
    dias_sem_contato: diasSem,
    pendencias: pend,
    oportunidades: op,
  };
}

/** Só dígitos (CNPJ e telefone). */
export const digitos = (s: any) => String(s || '').replace(/\D/g, '');

/** Variações do telefone para achar a conversa (com e sem 55, com e sem o 9). */
export function variacoesTelefone(...tels: any[]): string[] {
  const out = new Set<string>();
  for (const t of tels) {
    let d = digitos(t);
    if (d.length < 10) continue;
    if (d.startsWith('55') && d.length >= 12) d = d.slice(2);
    const ddd = d.slice(0, 2), num = d.slice(2);
    const sem9 = num.length === 9 && num.startsWith('9') ? num.slice(1) : num;
    const com9 = num.length === 8 ? '9' + num : num;
    for (const n of new Set([num, sem9, com9])) { out.add('55' + ddd + n); out.add(ddd + n); }
  }
  return [...out];
}
