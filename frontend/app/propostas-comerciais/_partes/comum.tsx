'use client';

// Tipos, constantes, modelos de texto por segmento e campos da tela de Propostas Comerciais, usados pela página e pelas partes em _partes/.


export interface PropostaComercial {
  id: string;
  razao_social: string;
  nome_fantasia?: string;
  cnpj?: string;
  segmento?: string;
  cidade?: string;
  estado?: string;
  maquinas?: number;
  tipo_loja?: string;
  sistema_atual?: string;
  data_virada?: string;
  responsavel_nome?: string;
  responsavel_telefone?: string;
  responsavel_email?: string;
  responsavel_cpf?: string;
  responsavel_cargo?: string;
  responsavel_horario?: string;
  vendedor_id?: string;
  vendedor_nome?: string;
  vendedor_telefone?: string;
  supervisor_nome?: string;
  campanha?: string;
  validade?: string;
  origem?: string;
  plano_selecionado?: string;
  plano_recomendado?: string;
  mensalidade_basic?: number;
  mensalidade_pro?: number;
  mensalidade_plus?: number;
  modulos_inclusos?: string[];
  servicos_adicionais?: string[];
  valor_implantacao?: number;
  valor_conversao?: number;
  desconto?: number;
  valor_final?: number;
  entrada?: number;
  parcelas?: number;
  valor_parcela?: number;
  data_vencimento?: string;
  observacao_cobranca?: string;
  condicao_especial?: string;
  titulo_proposta?: string;
  frase_hero?: string;
  texto_valor?: string;
  observacoes?: string;
  status: string;
  public_token?: string;
  created_at: string;
}

// Telefone comercial fixo por vendedora (vai na proposta no lugar do telefone do cadastro).
// Jessica (vendedora e supervisora comercial): número do WhatsApp da empresa.
// Telefone que vai na proposta (diferente do cadastro, que recebe os avisos da gestão). Jessica Cardoso (conta ativa) e contas antigas dela.
export const TELEFONE_FIXO_VENDEDOR: Record<string, string> = {
  'd99bc07f-160a-42ad-8741-71dd57bcd36d': '27 99752-1370',
  'bd3cbf3c-8773-4377-b767-7125c9966bab': '27 99752-1370',
  'c8170a2f-f931-4f1b-b820-8b23baf2a5d8': '27 99752-1370',
};
// Observações de cobrança prontas (o texto continua editável depois de escolhido).
export const OBSERVACOES_COBRANCA: [string, string][] = [
  ['Entrada via Pix no aceite', 'O valor de entrada deve ser pago via Pix no ato do aceite da proposta. A implantação é agendada assim que o pagamento for confirmado.'],
  ['Entrada via Pix + mensalidades no boleto', 'O valor de entrada deve ser pago via Pix no ato do aceite da proposta. As mensalidades são cobradas por boleto bancário, enviado por e-mail antes de cada vencimento.'],
  ['Entrada via boleto', 'O valor de entrada será cobrado por boleto bancário, com vencimento em até 3 dias úteis após o aceite da proposta. A implantação é agendada após a confirmação do pagamento.'],
  ['Mensalidades no boleto', 'As mensalidades são cobradas por boleto bancário, enviado por e-mail antes de cada vencimento.'],
  ['Mensalidades no Pix', 'As mensalidades são pagas via Pix, com a chave e o valor enviados antes de cada vencimento.'],
  ['Implantação no cartão de crédito', 'O valor da implantação pode ser pago no cartão de crédito, em até 12x (com as taxas da operadora). As mensalidades são cobradas por boleto bancário.'],
  ['Implantação parcelada no boleto', 'O valor da implantação será parcelado em boletos mensais, conforme o número de parcelas desta proposta, junto com as mensalidades.'],
  ['Transferência bancária (TED)', 'O pagamento pode ser feito por transferência bancária (TED) para a conta da Prosystem informada na confirmação do aceite.'],
  ['1ª mensalidade após a implantação', 'A primeira mensalidade vence 30 dias após a conclusão da implantação do sistema.'],
];
export const telefoneVendedor = (id: string | null | undefined, padrao: string) => (id && TELEFONE_FIXO_VENDEDOR[id]) || padrao;

export const BLANK_FORM = {
  razao_social: '',
  nome_fantasia: '',
  cnpj: '',
  segmento: '',
  cidade: '',
  estado: '',
  maquinas: '',
  tipo_loja: '',
  sistema_atual: '',
  data_virada: '',
  responsavel_nome: '',
  responsavel_telefone: '',
  responsavel_email: '',
  responsavel_cpf: '',
  responsavel_cargo: '',
  responsavel_horario: '',
  vendedor_id: '',
  vendedor_nome: '',
  vendedor_telefone: '',
  supervisor_nome: '',
  campanha: '',
  validade: '',
  origem: '',
  plano_selecionado: '',
  plano_recomendado: '',
  mensalidade_basic: '',
  mensalidade_pro: '',
  mensalidade_plus: '',
  modulos_inclusos: [] as string[],
  servicos_adicionais: [] as string[],
  valor_implantacao: '',
  valor_conversao: '',
  desconto: '',
  valor_final: '',
  entrada: '',
  parcelas: '',
  valor_parcela: '',
  data_vencimento: '',
  observacao_cobranca: '',
  condicao_especial: '',
  titulo_proposta: '',
  frase_hero: '',
  texto_valor: '',
  observacoes: '',
  status: 'RASCUNHO',
};

// ── Projeto Multi-loja ──────────────────────────────────────────────────────
export interface LojaProjeto {
  razao_social: string;
  cnpj: string;
  maquinas: string;
  tipo_loja: string;
  plano: string;
  mensalidade: string;      // MRR desta loja
  valor_implantacao: string;
  entrada: string;
  parcelas: string;
  valor_parcela: string;
  servicos_adicionais: string; // texto livre: "Comunicação entre Empresas, TEF..."
}

export const LOJA_BLANK: LojaProjeto = {
  razao_social: '', cnpj: '', maquinas: '', tipo_loja: '', plano: '',
  mensalidade: '', valor_implantacao: '', entrada: '', parcelas: '',
  valor_parcela: '', servicos_adicionais: '',
};

// Serviço de Comunicação entre Empresas: compartilhado pelo projeto (não pertence
// a uma loja só). Setup próprio (parcelável) + acréscimo de mensalidade POR LOJA.
export interface ComunicacaoProjeto {
  ativo: boolean;
  valor_implantacao: string;   // setup total da comunicação
  entrada: string;
  parcelas: string;
  valor_parcela: string;
  acrescimo_por_loja: string;  // acréscimo mensal em CADA loja
}

export const COMUNICACAO_BLANK: ComunicacaoProjeto = {
  ativo: false, valor_implantacao: '', entrada: '', parcelas: '', valor_parcela: '', acrescimo_por_loja: '',
};

export const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  RASCUNHO:      { label: 'Rascunho',       color: 'var(--t-text-muted)', bg: '#f3f4f6' },
  ENVIADA:       { label: 'Enviada',         color: '#2563eb', bg: '#dbeafe' },
  VISUALIZADA:   { label: 'Visualizada',     color: '#7c3aed', bg: '#ede9fe' },
  EM_NEGOCIACAO: { label: 'Em Negociação',   color: '#d97706', bg: '#fef3c7' },
  ACEITA:        { label: 'Aceita',          color: '#16a34a', bg: '#dcfce7' },
  RECUSADA:      { label: 'Recusada',        color: '#dc2626', bg: '#fee2e2' },
  PERDIDA:       { label: 'Perdida',         color: '#9ca3af', bg: '#f3f4f6' },
};

// Normaliza qualquer status do backend para uma COLUNA visível do quadro,
// para o card NUNCA sumir. Propostas que viraram contrato (assinado ou em
// geração) ficam na coluna "Aceita".
export const COLUNA_DO_STATUS = (status: string): string => {
  if (['CONTRATO_EM_GERACAO', 'CONTRATO_ENVIADO', 'CONTRATO_ASSINADO', 'ACEITO'].includes(status)) return 'ACEITA';
  if (status === 'EXPIRADA' || status === 'DECLINADA') return 'RECUSADA';
  return STATUS_CONFIG[status] ? status : 'RASCUNHO';
};

// ── Métricas do painel ──
// "Fechada" inclui os estados de contrato: o aceite do cliente já move a proposta
// para CONTRATO_EM_GERACAO, então parar em ACEITA subestimaria o fechamento.
export const ST_FECHADAS = ['ACEITA', 'CONTRATO_EM_GERACAO', 'CONTRATO_ENVIADO', 'CONTRATO_ASSINADO', 'ACEITO'];
export const ST_PERDIDAS = ['RECUSADA', 'PERDIDA', 'EXPIRADA', 'DECLINADA'];
// Mesma lista de MOTIVOS_PERDA do backend (lib/assistente/sdr.ts).
export const MOTIVOS_RECUSA: [string, string][] = [
  ['PRECO', 'Preço'], ['SEM_ORCAMENTO', 'Sem orçamento agora'], ['TIMING', 'Não é o momento'],
  ['JA_TEM_FORNECEDOR', 'Fechou / segue com outro sistema'], ['FUNCIONALIDADE_AUSENTE', 'Faltou algum recurso'],
  ['SEM_INTERESSE', 'Sem interesse'], ['OUTRO', 'Outro'],
];

// O campo `segmento` é texto livre ("Farmácia / Drogaria", "Padaria", "Outro"…),
// então agrupamos por palavra-chave em 5 baldes fixos. Mesma regra do backend
// (segmentoDe) — manipulação é reconhecida ANTES do farmácia genérico, senão
// "farm" já capturaria "Farmácia de Manipulação".
export const grupoSegmento = (s?: string | null): 'FARMACIA' | 'MANIPULACAO' | 'PADARIA' | 'VAREJO' | 'OUTROS' => {
  const t = (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (/manipula/.test(t)) return 'MANIPULACAO';
  if (/farm|drog/.test(t)) return 'FARMACIA';
  if (/padar|confeit|pao|paes/.test(t)) return 'PADARIA';
  if (/varejo|loja|mercado|mercearia|comercio/.test(t)) return 'VAREJO';
  return 'OUTROS';
};

export const LABEL_SEGMENTO: Record<string, string> = {
  FARMACIA: 'Farmácia / Drogaria', MANIPULACAO: 'Farmácia de Manipulação',
  PADARIA: 'Padaria', VAREJO: 'Varejo', OUTROS: 'Outros',
};
export const COR_SEGMENTO: Record<string, string> = {
  FARMACIA: '#0891b2', MANIPULACAO: '#0d9488', PADARIA: '#d97706', VAREJO: '#7c3aed', OUTROS: '#64748b',
};

export const fmtDias = (d?: number | null) => (d == null || d === 0 ? '—' : `${Number(d).toFixed(1)}d`);

export const MODULOS = [
  'Frente de Caixa', 'Estoque', 'Financeiro', 'Relatórios', 'Multi-empresa',
  'Controle de Acesso', 'Vendas Online', 'Delivery', 'NFe/NFCe', 'SAT/MFE',
];

export const SERVICOS = [
  'TEF', 'Pacote Fiscal', 'Dashboard', 'WhatsApp / Mensageria',
  'Imendes / Avant', 'Migração / Conversão de Dados',
  'Treinamento', 'Suporte Prioritário',
];

// Segmentos oficiais (menu suspenso) — a proposta inteira é direcionada pelo segmento.
export const SEGMENTOS = ['Farmácia / Drogaria', 'Farmácia de Manipulação', 'Padaria', 'Varejo'];

// Planos por segmento: Farmácia/Manipulação → linha Farma; Padaria/Varejo → MEI + Loja.
export const PLANOS_FARMA = ['Farma Basic', 'Farma Pro', 'Farma Plus'];
export const PLANOS_LOJA  = ['MEI', 'Loja Basic', 'Loja Pro', 'Loja Plus'];
export const planosPorSegmento = (seg?: string): string[] =>
  /farm|manipula/i.test(seg || '') ? PLANOS_FARMA : PLANOS_LOJA;

// ── Conteúdo automático por segmento (título, frase hero, texto de valor) ──
// Ao escolher o segmento, a proposta é preenchida e direcionada para ele.
export type SegTpl = { titulo: string; hero: string; valor: string };
export const SEGMENTO_TEMPLATES: Record<string, SegTpl> = {
  'Farmácia / Drogaria': {
    titulo: 'Proposta Comercial Prosystem — Gestão para Farmácias e Drogarias',
    hero: 'A farmácia que vende mais, controla o estoque e nunca perde uma venda por ruptura.',
    valor: 'O Prosystem foi feito para farmácias e drogarias: PBM e Farmácia Popular integrados, '
      + 'controle de uso contínuo, atenção farmacêutica, SNGPC e inteligência tributária do setor. '
      + 'Sua equipe vende mais rápido no balcão, o estoque se controla sozinho e a gestão enxerga tudo em tempo real.',
  },
  'Farmácia de Manipulação': {
    titulo: 'Proposta Comercial Prosystem — Gestão para Farmácias de Manipulação',
    hero: 'Da fórmula ao balcão: controle total da manipulação, do estoque e da rentabilidade.',
    valor: 'O Prosystem atende a farmácia de manipulação de ponta a ponta: controle de fórmulas e '
      + 'matérias-primas, rastreabilidade, atenção farmacêutica, SNGPC e inteligência tributária. '
      + 'Mais agilidade na produção, menos perdas e uma gestão que mostra a margem real de cada fórmula.',
  },
  'Padaria': {
    titulo: 'Proposta Comercial Prosystem — Gestão para Padarias e Panificadoras',
    hero: 'Produção, balcão e delivery sob controle — sua padaria vendendo mais todos os dias.',
    valor: 'O Prosystem organiza a padaria do forno ao caixa: controle de produção, balança e pesáveis, '
      + 'estoque de insumos, frente de caixa ágil e delivery integrado. '
      + 'Menos desperdício, fila mais rápida e a gestão acompanhando o resultado de cada turno.',
  },
  'Varejo': {
    titulo: 'Proposta Comercial Prosystem — Gestão para o Varejo',
    hero: 'O sistema completo que faz seu varejo vender mais e crescer com controle.',
    valor: 'O Prosystem dá ao seu varejo uma operação afiada: frente de caixa rápida, controle de estoque, '
      + 'financeiro completo, NF-e/NFC-e e relatórios gerenciais. '
      + 'Tudo num só lugar, com a inteligência para você decidir com base em dados — não no achismo.',
  },
};
export const tplDoSegmento = (seg?: string): SegTpl | undefined => {
  if (!seg) return undefined;
  if (SEGMENTO_TEMPLATES[seg]) return SEGMENTO_TEMPLATES[seg];
  // fallback por palavra-chave (compatível com propostas antigas)
  if (/manipula/i.test(seg)) return SEGMENTO_TEMPLATES['Farmácia de Manipulação'];
  if (/farm|drogaria/i.test(seg)) return SEGMENTO_TEMPLATES['Farmácia / Drogaria'];
  if (/padar|panific/i.test(seg)) return SEGMENTO_TEMPLATES['Padaria'];
  return SEGMENTO_TEMPLATES['Varejo'];
};

// Versões do conteúdo por segmento: cada proposta sorteia uma (e o botão "Gerar outra versão"
// troca), para as propostas não ficarem iguais. {empresa} vira o nome do cliente (ou some).
export type SegVar = { hero: string; valor: string };
export const SEGMENTO_VARIACOES: Record<string, SegVar[]> = {
  'Farmácia / Drogaria': [
    { hero: 'A farmácia que vende mais, controla o estoque e nunca perde uma venda por ruptura.',
      valor: 'O Prosystem foi feito para farmácias e drogarias: PBM e Farmácia Popular integrados, controle de uso contínuo, atenção farmacêutica, SNGPC e inteligência tributária do setor. Sua equipe vende mais rápido no balcão, o estoque se controla sozinho e a gestão enxerga tudo em tempo real.' },
    { hero: '{empresa} com balcão ágil, estoque na medida e margem sob controle.',
      valor: 'Com o Prosystem, {empresa} ganha um balcão que atende rápido, com PBM e Farmácia Popular integrados, SNGPC em dia e compras sugeridas pelo giro real de cada produto. Menos ruptura, menos produto parado e decisões com base nos números da loja.' },
    { hero: 'Menos tempo com planilha, mais tempo atendendo quem entra pela porta.',
      valor: 'O Prosystem cuida da parte pesada da farmácia: estoque e validade, SNGPC, tributação do setor e fechamento de caixa. Sua equipe foca no atendimento, com histórico do cliente de uso contínuo na tela e a gestão acompanhando vendas e rentabilidade de onde estiver.' },
    { hero: 'Gestão de farmácia de verdade: do balcão ao financeiro, sem retrabalho.',
      valor: 'Vendas, convênios, PBM, Farmácia Popular, estoque, compras e financeiro conversando no mesmo sistema. O Prosystem tira o retrabalho do dia a dia, reduz perdas por vencimento e mostra onde a farmácia ganha e onde perde dinheiro.' },
    { hero: 'O cliente volta quando é bem atendido. O Prosystem ajuda você a lembrar dele.',
      valor: 'Controle de uso contínuo, atenção farmacêutica e histórico de compras para fidelizar quem já compra com você. Somado a um estoque inteligente, SNGPC e inteligência tributária, o Prosystem faz {empresa} vender mais para os mesmos clientes, com mais margem.' },
  ],
  'Farmácia de Manipulação': [
    { hero: 'Da fórmula ao balcão: controle total da manipulação, do estoque e da rentabilidade.',
      valor: 'O Prosystem atende a farmácia de manipulação de ponta a ponta: controle de fórmulas e matérias-primas, rastreabilidade, atenção farmacêutica, SNGPC e inteligência tributária. Mais agilidade na produção, menos perdas e uma gestão que mostra a margem real de cada fórmula.' },
    { hero: '{empresa} com cada fórmula rastreada e cada centavo da margem à vista.',
      valor: 'Orçamento rápido, controle de matérias-primas por lote e validade, rastreabilidade completa e SNGPC em dia. Com o Prosystem, {empresa} produz com segurança e sabe exatamente quanto ganha em cada fórmula entregue.' },
    { hero: 'Produção organizada, laboratório sem perdas e cliente atendido no prazo.',
      valor: 'O Prosystem organiza o fluxo da manipulação, do pedido à entrega: fila de produção, baixa automática de insumos, controle de validade e histórico do paciente. Menos desperdício de matéria-prima e uma gestão que enxerga o laboratório inteiro.' },
    { hero: 'Segurança regulatória sem papelada: a manipulação no controle.',
      valor: 'Rastreabilidade, SNGPC, atenção farmacêutica e tributação do setor tratadas pelo sistema, com o estoque de matérias-primas sempre atualizado. Sua equipe foca na qualidade das fórmulas e a gestão acompanha resultado e rentabilidade em tempo real.' },
  ],
  'Padaria': [
    { hero: 'Produção, balcão e delivery sob controle — sua padaria vendendo mais todos os dias.',
      valor: 'O Prosystem organiza a padaria do forno ao caixa: controle de produção, balança e pesáveis, estoque de insumos, frente de caixa ágil e delivery integrado. Menos desperdício, fila mais rápida e a gestão acompanhando o resultado de cada turno.' },
    { hero: '{empresa} com fila andando, produção na medida e sobra no mínimo.',
      valor: 'Caixa rápido com balança integrada, etiquetas de pesáveis, controle de produção por turno e estoque de insumos. O Prosystem mostra o que vende em cada horário para {empresa} produzir na medida certa e perder menos no fim do dia.' },
    { hero: 'Do forno ao caixa sem anotação em caderno.',
      valor: 'Ficha técnica dos produtos, custo real de cada receita, produção programada e fechamento de caixa por turno. O Prosystem tira a padaria do improviso e mostra quanto ela ganha em cada pão, bolo e salgado.' },
    { hero: 'Mais vendas no balcão e no delivery, com a gestão na palma da mão.',
      valor: 'Frente de caixa ágil, comandas, delivery integrado e controle de estoque de insumos no mesmo sistema. A gestão acompanha vendas, perdas e margem de qualquer lugar, e a equipe atende mais gente com menos erro.' },
  ],
  'Varejo': [
    { hero: 'O sistema completo que faz seu varejo vender mais e crescer com controle.',
      valor: 'O Prosystem dá ao seu varejo uma operação afiada: frente de caixa rápida, controle de estoque, financeiro completo, NF-e/NFC-e e relatórios gerenciais. Tudo num só lugar, com a inteligência para você decidir com base em dados — não no achismo.' },
    { hero: '{empresa} com caixa rápido, estoque certo e o financeiro em dia.',
      valor: 'Vendas, estoque, compras, financeiro e notas fiscais no mesmo sistema. O Prosystem mostra os produtos que giram e os que ficam parados, para {empresa} comprar melhor e vender com mais margem.' },
    { hero: 'Menos tempo na burocracia, mais tempo vendendo.',
      valor: 'Emissão de NF-e e NFC-e, fechamento de caixa, contas a pagar e a receber e relatórios prontos. O Prosystem tira a burocracia do caminho e deixa a gestão enxergar o resultado da loja em tempo real.' },
    { hero: 'Crescer com controle: da primeira loja às próximas.',
      valor: 'Frente de caixa ágil, estoque integrado, financeiro completo e visão gerencial por loja. O Prosystem acompanha o crescimento do seu varejo sem trocar de sistema no meio do caminho.' },
  ],
};
export const familiaSegmento = (seg?: string) => (!seg ? undefined
  : SEGMENTO_VARIACOES[seg] ? seg : /manipula/i.test(seg) ? 'Farmácia de Manipulação' : /farm|drogaria/i.test(seg) ? 'Farmácia / Drogaria' : /padar|panific/i.test(seg) ? 'Padaria' : 'Varejo');
/** Aplica {empresa}; sem nome do cliente, tira o marcador de forma natural. */
export const comEmpresa = (t: string, empresa?: string) => {
  const e = (empresa || '').trim();
  if (e) return t.replace(/\{empresa\}/g, e);
  return t.replace(/^\{empresa\} com /, 'Sua empresa com ').replace(/\{empresa\}/g, 'sua empresa');
};
/** Versão do conteúdo: índice sorteado (ou o próximo, ao pedir outra versão). */
export const variacaoDoSegmento = (seg: string | undefined, indice: number, empresa?: string): SegVar | undefined => {
  const f = familiaSegmento(seg);
  const vs = f ? SEGMENTO_VARIACOES[f] : undefined;
  if (!vs?.length) return undefined;
  const v = vs[((indice % vs.length) + vs.length) % vs.length];
  return { hero: comEmpresa(v.hero, empresa), valor: comEmpresa(v.valor, empresa) };
};
export const sortearIndice = () => Math.floor(Math.random() * 1000);
export const TIPOS_LOJA = ['Nova Implantação', 'Migração', 'Upgrade', 'Filial', 'Reativação'];
export const ORIGENS = ['Indicação', 'Prospecção', 'WhatsApp', 'Visita', 'Tráfego Pago', 'Cliente Antigo', 'Evento'];
export const ESTADOS_BR = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];

export const fmtBRL = (v?: number | null) =>
  v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// Nome do cliente vira um "slug" legível no link (sem acento/espaço). Apenas cosmético.
export const slugify = (s?: string) =>
  (s || 'cliente')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')   // remove acentos
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'cliente';

export function FormField({ label, children, col }: { label: string; children: React.ReactNode; col?: number }) {
  return (
    <div style={{ gridColumn: col === 2 ? 'span 2' : undefined }}>
      <label style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--t-text-secondary)', display: 'block', marginBottom: 6 }}>
        {label}
      </label>
      {children}
    </div>
  );
}
