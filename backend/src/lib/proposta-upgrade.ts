// Proposta de upgrade de plano (17/12/2026, pedido da Jessica): a venda UPGRADE de Cross-sell › Vendas gera um
// link público com a proposta (problemas que o novo plano resolve, comparativo, mensalidade antes/depois e mão de
// obra parcelada). Puro: link assinado pelo id da venda (HMAC, sem coluna nova no banco) e os dados da página.
// Os recursos citados vêm só da tabela oficial "Planos Prosystem 2025" (docs/comercial/base-conhecimento-comercial.md).
import { createHmac, timingSafeEqual } from 'crypto';

export type Linha = 'farma' | 'loja';
export type Nivel = 'MEI' | 'Basic' | 'Pro' | 'Plus';

// ── Link assinado ────────────────────────────────────────────────────────────
const assinatura = (vendaId: string, segredo: string) =>
  createHmac('sha256', segredo).update(`proposta-upgrade:${vendaId}`).digest('base64url').slice(0, 22);

/** Token público: "<id da venda>.<assinatura>". Trocar o id na URL não abre a proposta de outro cliente. */
export const tokenPropostaUpgrade = (vendaId: string, segredo: string) => `${vendaId}.${assinatura(vendaId, segredo)}`;

/** Devolve o id da venda se o token for válido; null se não for. */
export function vendaDoToken(token: string, segredo: string): string | null {
  const [id, sig] = String(token || '').split('.');
  if (!id || !sig || !/^[a-z0-9]{10,40}$/i.test(id)) return null;
  const certo = Buffer.from(assinatura(id, segredo));
  const veio = Buffer.from(sig);
  return certo.length === veio.length && timingSafeEqual(certo, veio) ? id : null;
}

/** Endereço público da proposta (frontend). O nome da loja no fim é só para o link ficar legível. */
export function urlPropostaUpgrade(base: string | null | undefined, token: string, nome?: string | null): string {
  const raiz = (base || 'https://comercial.prosystemnet.com').trim().replace(/\/+$/, '').replace(/\/api$/, '');
  const slug = String(nome || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return `${raiz}/u/${token}${slug ? `/${slug}` : ''}`;
}

// ── Planos ───────────────────────────────────────────────────────────────────
const ORDEM: Nivel[] = ['MEI', 'Basic', 'Pro', 'Plus'];

/** Nível do plano a partir do texto ("Farma Pro", "Plus", "Loja Basic"...). */
export function nivelDoPlano(txt: string | null | undefined): Nivel | null {
  const t = String(txt || '').toLowerCase();
  if (/\bplus\b/.test(t)) return 'Plus';
  if (/\bpro\b/.test(t)) return 'Pro';
  if (/\bbasic\b|\blite\b/.test(t)) return 'Basic';
  if (/\bmei\b/.test(t)) return 'MEI';
  return null;
}

/** Linha Farma (farmácia, drogaria, manipulação) ou Loja (varejo, padaria e demais). */
export function linhaDoCliente(c: { plano?: string | null; segmento?: string | null; nome?: string | null; nome_fantasia?: string | null; razao_social?: string | null }): Linha {
  const t = [c.plano, c.segmento, c.nome, c.nome_fantasia, c.razao_social].filter(Boolean).join(' ')
    .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  return /farma|farmac|drog|manipul/.test(t) ? 'farma' : 'loja';
}

export const nomePlano = (linha: Linha, n: Nivel) => (n === 'MEI' ? 'MEI' : `${linha === 'farma' ? 'Farma' : 'Loja'} ${n}`);

// ── Benefícios: o problema do dia a dia e o recurso que resolve ─────────────
export interface Beneficio { problema: string; solucao: string; recurso: string; pilar: 'controle' | 'previsibilidade' | 'visao' | 'equipe' | 'cliente' | 'operacao'; video?: string; }

const DE_BASIC: Beneficio[] = [
  { pilar: 'operacao', recurso: 'Orçamento, Caixa Central e NF-e', problema: 'A loja cresceu e o sistema de entrada já não dá conta da nota fiscal e do caixa.', solucao: 'Orçamento, Caixa Central, NF-e, TEF e balanço no mesmo sistema.' },
];
const DE_PRO_COMUM: Beneficio[] = [
  { pilar: 'controle', recurso: 'Conferência cega e auditoria', problema: 'Mercadoria chega diferente da nota e ninguém sabe quem excluiu aquela venda.', solucao: 'Conferência cega na entrada e auditoria completa de quem fez o quê no sistema.' },
  { pilar: 'controle', recurso: 'Financeiro do caixa', problema: 'Sangria, cheque e fechamento de caixa conferidos no caderno.', solucao: 'Caixa, cheques e sangrias controlados, com alerta e bloqueio de sangria.' },
  { pilar: 'cliente', recurso: 'Encomendas e entregas', problema: 'O cliente pede um produto em falta e a venda se perde.', solucao: 'Encomendas que avisam quando o produto chega e entregas com taxa, troco e entregador.' },
  { pilar: 'equipe', recurso: 'Registro de ponto', problema: 'Horário da equipe controlado fora do sistema.', solucao: 'Registro de ponto que pode bloquear venda de quem não bateu o ponto.' },
  { pilar: 'operacao', recurso: 'Gerencial e integrações', problema: 'Nota de compra digitada à mão e sistemas que não conversam.', solucao: 'Gerencial que baixa os XML da SEFAZ, integrações (Imendes, Avant, Farmácia Popular, Tray e outras) e atendimento em plantão.' },
];
const DE_PRO_FARMA: Beneficio[] = [
  { pilar: 'operacao', recurso: 'PBM, SNGPC e prescritores', problema: 'Controlados e convênios de PBM tratados em sistemas separados.', solucao: 'SNGPC completo, PBMs, cadastro de prescritores e atualização de preços pelo dicionário.' },
];
const DE_PLUS_COMUM: Beneficio[] = [
  { pilar: 'previsibilidade', recurso: 'Fluxo de caixa', problema: 'Só no fim do mês dá para saber se o dinheiro fecha.', solucao: 'Fluxo de caixa com o que entra e o que sai, dia a dia, para planejar compras e pagamentos com antecedência.' },
  { pilar: 'controle', recurso: 'Banco e boleto', problema: 'Contas a pagar, a receber e boletos espalhados em planilha e no aplicativo do banco.', solucao: 'Contas bancárias e boletos controlados dentro do sistema, junto com as vendas.' },
  { pilar: 'previsibilidade', recurso: 'DRE', problema: 'A loja vende bem, mas não dá para dizer quanto sobra de lucro.', solucao: 'DRE com receitas, custos e despesas, comparado com o fluxo de caixa: o resultado real da loja.' },
  { pilar: 'visao', recurso: 'Dashboard', problema: 'Para saber como a loja está, é preciso estar lá ou montar relatório.', solucao: 'Painel de indicadores em gráficos: CMV, ticket médio, desconto médio e vendas, para decidir em minutos.' },
  // 17/12/2026: benefícios passados pela Jessica (também no comparativo da proposta comercial como Plus).
  { pilar: 'controle', recurso: 'Leitor biométrico', problema: 'Senha anotada, emprestada ou esquecida: não dá para saber quem deu o desconto, cancelou a venda ou liberou a sangria.', solucao: 'Login e liberações pela digital (ControliD). Chega de senha perdida: cada ação fica no nome de quem fez, com auditoria e segurança financeira.' },
  { pilar: 'visao', recurso: 'Indicador de perda de vendas', problema: 'O cliente sai sem comprar e ninguém registra por quê.', solucao: 'Cada venda perdida tem o motivo anotado (falta de produto, preço, demora), para corrigir o que está fazendo a loja deixar de vender.' },
  { pilar: 'equipe', recurso: 'Metas de funcionário', problema: 'A equipe não tem meta clara e a venda depende de quem está no balcão.', solucao: 'Metas por fabricante ou grupo, com acompanhamento de cada funcionário.' },
];
const DE_PLUS_FARMA: Beneficio[] = [
  { pilar: 'cliente', recurso: 'Clientes de uso contínuo', problema: 'O cliente do remédio de uso contínuo compra na concorrência quando o remédio acaba.', solucao: 'O sistema avisa 9 dias antes do remédio acabar e o relatório de próxima compra vira um pós-venda humanizado.', video: 'https://youtu.be/6yPJDugeGi4' },
  { pilar: 'cliente', recurso: 'Atenção farmacêutica', problema: 'O cliente que volta todo mês é atendido como se fosse a primeira vez.', solucao: 'Ficha de acompanhamento do paciente, com as características de cada cliente.' },
  { pilar: 'operacao', recurso: 'Manipulação', problema: 'Fórmulas manipuladas controladas fora do sistema da drogaria.', solucao: 'Manipulação no mesmo sistema, para quando a loja trabalhar com fórmulas.' },
];
const DE_PLUS_LOJA: Beneficio[] = [
  { pilar: 'controle', recurso: 'Políticas de preço', problema: 'Desconto dado no improviso, sem regra, corroendo a margem.', solucao: 'Políticas de preço definidas no sistema, iguais para toda a equipe.' },
  { pilar: 'visao', recurso: 'Análises e processamentos', problema: 'Decisões de compra e preço tomadas no feeling.', solucao: 'Análises e processamentos gerenciais para enxergar o que vende, o que gira e o que dá margem.' },
  { pilar: 'operacao', recurso: 'Controle de mesas', problema: 'Pedidos de mesa anotados em papel, com risco de esquecer item.', solucao: 'Controle de mesas no sistema, com comandas.' },
];

/** Vídeos do canal da Prosystem para a seção "Veja funcionando" (passados pela Jessica em 17/12/2026). */
export interface Video { titulo: string; url: string; capa: string; tipo: 'video' | 'playlist'; linha?: Linha; nivel: Nivel }
export const VIDEOS: Video[] = [
  { tipo: 'video', nivel: 'Plus', linha: 'farma', titulo: 'Indicador de Perda de Vendas: descubra por que sua farmácia está deixando de vender', url: 'https://www.youtube.com/watch?v=wxIS-FTf758', capa: 'https://i.ytimg.com/vi/wxIS-FTf758/hqdefault.jpg' },
  { tipo: 'video', nivel: 'Plus', linha: 'farma', titulo: 'Clientes de Uso Contínuo: a chave para um pós-venda eficiente e humanizado', url: 'https://www.youtube.com/watch?v=6yPJDugeGi4', capa: 'https://i.ytimg.com/vi/6yPJDugeGi4/hqdefault.jpg' },
  { tipo: 'playlist', nivel: 'Plus', titulo: 'Universidade Prosystem: Gestão e Indicadores', url: 'https://www.youtube.com/playlist?list=PLa1DszppLb8M', capa: 'https://i.ytimg.com/vi/N_b84ndWU9I/hqdefault.jpg' },
  { tipo: 'playlist', nivel: 'Plus', titulo: 'Universidade Prosystem: Relatórios Gerenciais', url: 'https://www.youtube.com/playlist?list=PLNR_s5hG9il8', capa: 'https://i.ytimg.com/vi/WjR2QYLrFQs/hqdefault.jpg' },
  { tipo: 'playlist', nivel: 'Pro', titulo: 'Ferramentas Essenciais e Especiais da Prosystem', url: 'https://www.youtube.com/playlist?list=PLURFGpQtbypKiAL60CYHXTiapL1ZS838b', capa: 'https://i.ytimg.com/vi/TOIQqnxyd0w/hqdefault.jpg' },
];

/** Vídeos que fazem sentido para o upgrade (da linha do cliente e de um nível que ele ainda não tem). */
export function videosDoUpgrade(linha: Linha, de: Nivel | null, para: Nivel): Video[] {
  const iDe = de ? ORDEM.indexOf(de) : 0;
  const iPara = ORDEM.indexOf(para);
  return VIDEOS.filter(v => (!v.linha || v.linha === linha) && ORDEM.indexOf(v.nivel) <= iPara && (ORDEM.indexOf(v.nivel) > iDe || v.tipo === 'playlist'));
}

/** Benefícios que o cliente ganha ao sair de `de` para `para` (soma dos degraus no caminho). */
export function beneficiosDoUpgrade(linha: Linha, de: Nivel | null, para: Nivel): Beneficio[] {
  const iDe = de ? ORDEM.indexOf(de) : 0;
  const iPara = ORDEM.indexOf(para);
  const out: Beneficio[] = [];
  for (let i = iDe + 1; i <= iPara; i++) {
    const n = ORDEM[i];
    if (n === 'Basic') out.push(...DE_BASIC);
    if (n === 'Pro') out.push(...DE_PRO_COMUM, ...(linha === 'farma' ? DE_PRO_FARMA : []));
    if (n === 'Plus') out.push(...DE_PLUS_COMUM, ...(linha === 'farma' ? DE_PLUS_FARMA : DE_PLUS_LOJA));
  }
  return out;
}

/** Comparativo da tabela oficial: [recurso, a partir de qual nível]. */
export function comparativo(linha: Linha): { recurso: string; desde: Nivel }[] {
  return [
    { recurso: 'Orçamento, Caixa Central, NF-e, TEF, balanço', desde: 'Basic' },
    { recurso: 'Conferência cega, encomendas, entregas, auditoria', desde: 'Pro' },
    { recurso: 'Financeiro do caixa (cheques e sangrias), registro de ponto', desde: 'Pro' },
    { recurso: 'Gerencial, integrações e atendimento em plantão', desde: 'Pro' },
    ...(linha === 'farma' ? [{ recurso: 'PBM, SNGPC, prescritores, atualização de preços', desde: 'Pro' as Nivel }] : []),
    { recurso: 'Fluxo de caixa, banco e boleto', desde: 'Plus' },
    { recurso: 'DRE', desde: 'Plus' },
    { recurso: 'Dashboard (painel de indicadores em gráficos)', desde: 'Plus' },
    { recurso: 'Metas de funcionário', desde: 'Plus' },
    { recurso: 'Leitor biométrico (login e liberações pela digital)', desde: 'Plus' },
    { recurso: 'Indicador de perda de vendas', desde: 'Plus' },
    ...(linha === 'farma' ? [{ recurso: 'Clientes de uso contínuo (aviso de próxima compra)', desde: 'Plus' as Nivel }] : []),
    ...(linha === 'farma'
      ? [{ recurso: 'Atenção farmacêutica e manipulação', desde: 'Plus' as Nivel }]
      : [{ recurso: 'Políticas de preço, análises e controle de mesas', desde: 'Plus' as Nivel }]),
  ];
}

export const temNoPlano = (n: Nivel | null, desde: Nivel) => !!n && ORDEM.indexOf(n) >= ORDEM.indexOf(desde);

// ── Mão de obra (setup) ──────────────────────────────────────────────────────
export interface Pagamento { total: number; entrada: number; parcelas: number; valorParcela: number; primeiroVenc: string | null; }

export function pagamentoMaoDeObra(v: { valor_venda?: number | null; setup_forma?: string | null; setup_entrada?: number | null; setup_parcelas?: number | null; setup_primeiro_venc?: Date | string | null; primeiro_vencimento?: Date | string | null }): Pagamento {
  const total = Math.max(0, Number(v.valor_venda || 0));
  const entrada = v.setup_forma === 'ENTRADA_PARCELAS' ? Math.min(total, Math.max(0, Number(v.setup_entrada || 0))) : 0;
  const parcelas = Math.max(1, Number(v.setup_parcelas || 1));
  const saldo = total - entrada;
  const venc = v.setup_primeiro_venc || v.primeiro_vencimento;
  return { total, entrada, parcelas, valorParcela: Math.round((saldo / parcelas) * 100) / 100, primeiroVenc: venc ? new Date(venc).toISOString() : null };
}

export const DIAS_VALIDADE = 15;

// ── Dados da página pública (só o necessário: nada de CPF, comissão ou observação interna) ──
export interface DadosPropostaUpgrade {
  loja: { nome: string; razao: string; cnpj: string; cidade: string; uf: string; codigo: string; responsavel: string; clienteDesde: number | null };
  linha: Linha;
  planoAtual: string; planoNovo: string; nivelAtual: Nivel | null; nivelNovo: Nivel;
  mensalidadeAtual: number; mensalidadeNova: number; acrescimo: number;
  maoDeObra: Pagamento;
  beneficios: Beneficio[];
  videos: Video[];
  comparativo: { recurso: string; atual: boolean; novo: boolean }[];
  emitidaEm: string; validaAte: string;
  vendedor: { nome: string; telefone: string };
  cancelada: boolean;
}

export function montarPropostaUpgrade(venda: any, cliente: any, vendedor: { nome?: string | null; telefone?: string | null }): DadosPropostaUpgrade {
  const linha = linhaDoCliente(cliente || {});
  const nivelAtual = nivelDoPlano(venda.plano_anterior) || nivelDoPlano(cliente?.plano);
  const nivelNovo = nivelDoPlano(venda.plano_novo) || 'Plus';
  const mAtual = Number(venda.mensalidade_anterior ?? cliente?.mensalidade_base ?? 0);
  const acrescimo = Number(venda.acrescimo_mensal || 0);
  const mNova = Number(venda.mensalidade_nova || (mAtual + acrescimo));
  const emitida = new Date(venda.data_venda || venda.created_at || Date.now());
  const valida = new Date(emitida.getTime() + DIAS_VALIDADE * 864e5);
  return {
    loja: {
      nome: cliente?.nome_fantasia || cliente?.nome || cliente?.razao_social || '',
      razao: cliente?.razao_social || cliente?.nome || '',
      cnpj: formatarCnpj(cliente?.cnpj),
      cidade: cliente?.cidade || '', uf: cliente?.estado || '',
      codigo: cliente?.codigo ? String(cliente.codigo) : '',
      responsavel: cliente?.responsavel_nome || '',
      clienteDesde: anoDe(cliente?.data_entrada || cliente?.data_cadastro),
    },
    linha,
    planoAtual: nivelAtual ? nomePlano(linha, nivelAtual) : (venda.plano_anterior || 'Plano atual'),
    planoNovo: nomePlano(linha, nivelNovo),
    nivelAtual, nivelNovo,
    mensalidadeAtual: mAtual, mensalidadeNova: mNova, acrescimo: Math.round((mNova - mAtual) * 100) / 100,
    maoDeObra: pagamentoMaoDeObra(venda),
    beneficios: beneficiosDoUpgrade(linha, nivelAtual, nivelNovo),
    videos: videosDoUpgrade(linha, nivelAtual, nivelNovo),
    comparativo: comparativo(linha).map(r => ({ recurso: r.recurso, atual: temNoPlano(nivelAtual, r.desde), novo: temNoPlano(nivelNovo, r.desde) })),
    emitidaEm: emitida.toISOString(), validaAte: valida.toISOString(),
    vendedor: { nome: vendedor?.nome || 'Comercial Prosystem', telefone: vendedor?.telefone || '' },
    cancelada: venda.status === 'CANCELADO',
  };
}

export function formatarCnpj(c: string | null | undefined): string {
  const d = String(c || '').replace(/\D/g, '');
  return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : String(c || '');
}

function anoDe(d: any): number | null {
  if (!d) return null;
  const y = new Date(d).getFullYear();
  return Number.isFinite(y) && y > 1990 ? y : null;
}
