// Portal de implantação (fase 2): quadro, prazo (SLA), serviços e ficha de coleta. Puro (sem banco).
import { janelasDaJornada, sobreposicao, unirIntervalos, diaSP, JORNADA_PADRAO, type Jornada } from './cronometro';

// Demandas anteriores ao portal (no ar em 02/10/2026): ficam no CRM, mas não geram aviso nenhum
// (nem ao cliente, nem à gestão/técnico). O quadro mostra só as dos últimos 60 dias.
export const INICIO_PORTAL = new Date('2026-10-02T14:00:00Z');
export const ehLegado = (i: { data_assinatura?: Date | null }) => !i.data_assinatura || i.data_assinatura < INICIO_PORTAL;
export const DIAS_QUADRO = 60;
// Cargos de técnico: só veem e mexem nas demandas designadas a eles (o resto é da supervisão e do admin).
export const CARGOS_TECNICO = ['TECNICO', 'TECNICO_IMPLANTACAO', 'TECNICO_SUPORTE'];
export const ehCargoTecnico = (role?: string | null) => CARGOS_TECNICO.includes((role || '').toUpperCase());
// Portal recomeçou do zero em 02/10/2026 (pedido da Jessica): o que entrou antes não aparece
// no portal nem gera aviso automático. Nada foi apagado; continua no banco e no CRM.
export const CORTE_PORTAL = new Date('2026-10-02T03:00:00.000Z'); // 02/10/2026 00:00 de Brasília
/** Início da janela do quadro: últimos 60 dias, mas nunca antes do recomeço do portal. */
export const desdeQuadro = (agora = Date.now()) => new Date(Math.max(agora - DIAS_QUADRO * 864e5, CORTE_PORTAL.getTime()));
/**
 * Filtro do Quadro (Prisma): o que entrou nos últimos DIAS_QUADRO dias e TODO card ainda aberto, de qualquer idade
 * (desde o recomeço do portal). Pedido da Jessica, 08/12/2026: o card da Sara Lauriano (aberto) sumiu ao completar 60 dias.
 * Vai num AND para não brigar com outros OR do where.
 */
export const filtroQuadro = (agora = Date.now()) => ({
  AND: [
    { data_assinatura: { gte: CORTE_PORTAL } },
    { OR: [{ data_assinatura: { gte: desdeQuadro(agora) } }, { concluida_fila_em: null, data_conclusao: null, status: { not: 'CANCELADA' }, coluna: { notIn: ['FINALIZADO', 'CANCELADOS'] } }] },
  ] as any[],
});

// Colunas do quadro (as mesmas do Trello). Serviços usam o mesmo quadro, filtrado pelo módulo.
export const COLUNAS = [
  { key: 'BACKLOG', label: 'BackLog' },
  { key: 'A_FAZER', label: 'A fazer' },
  { key: 'EM_ANDAMENTO', label: 'Em andamento' },
  { key: 'ACOMPANHAMENTO', label: 'Acompanhamento e Treinamento' },
  { key: 'CONCLUIDO', label: 'Concluído' },
  { key: 'VALIDADO', label: 'Validado Supervisão' },
  { key: 'FINALIZADO', label: 'Finalizado' },
  { key: 'CANCELADOS', label: 'Cancelados' },
] as const;
export const CHAVES_COLUNA = COLUNAS.map(c => c.key) as string[];

/** Coluna da demanda: a escolhida no quadro ou, para as antigas, deduzida da etapa de execução. */
export function colunaDe(i: { coluna?: string | null; status?: string | null; etapa_execucao?: string | null }): string {
  if (i.coluna && CHAVES_COLUNA.includes(i.coluna)) return i.coluna;
  if (i.status === 'CANCELADA') return 'CANCELADOS';
  switch (i.etapa_execucao) {
    case 'FINALIZADO': return 'FINALIZADO';
    case 'EM_TREINAMENTO': return 'ACOMPANHAMENTO';
    case 'EM_ANALISE': case 'EM_CONVERSAO': case 'EM_CONFIGURACAO': return 'EM_ANDAMENTO';
    default: return 'A_FAZER';
  }
}

export const TIPOS_SERVICO: Record<string, { label: string; checklist: string[] }> = {
  TROCA_CNPJ: { label: 'Troca de CNPJ', checklist: ['Receber os dados do novo CNPJ', 'Backup do banco antes da troca', 'Alterar o cadastro da empresa e o certificado', 'Ajustar a numeração de NF-e e NFC-e', 'Emitir nota de teste', 'Validar com o cliente'] },
  COMUNICACAO: { label: 'Comunicação entre filiais', checklist: ['Instalar e configurar o Connect', 'Testar envio e recebimento entre as filiais', 'Validar estoque e preços sincronizados', 'Validar com o cliente'] },
  IMPRESSORA: { label: 'Impressora', checklist: ['Instalar o driver', 'Configurar no sistema', 'Imprimir teste', 'Validar com o cliente'] },
  BANCO_DADOS: { label: 'Banco de dados', checklist: ['Backup do banco', 'Executar o serviço no banco', 'Validar os dados', 'Validar com o cliente'] },
  OUTRO: { label: 'Outro serviço', checklist: ['Executar o serviço', 'Validar com o cliente'] },
};

// ─── Resumo da demanda (Visão geral do card de serviço) ───────────────────────
// "O que fazer" em uma frase + dados de/para, montado da venda e do histórico de CNPJ.
// Nunca leva valores: o texto financeiro da vendedora fica fora (é escopo da supervisão).
export type GrupoDados = { titulo: string; itens: [string, string][] };
export type ResumoDemanda = { acao: string; detalhes: [string, string][]; grupos: GrupoDados[]; aviso: string | null; observacao: string | null; autorizador: string | null };

const fmtCnpj = (v?: string | null) => {
  const n = (v || '').replace(/\D/g, '');
  return n.length === 14 ? n.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : (v || '').trim();
};
const digitos = (v?: string | null) => (v || '').replace(/\D/g, '');

type DadosEmpresa = { cnpj?: string | null; razao?: string | null; fantasia?: string | null; ie?: string | null; endereco?: string | null; cep?: string | null; telefone?: string | null; email?: string | null };
const CAMPOS_EMPRESA: [keyof DadosEmpresa, string][] = [['cnpj', 'CNPJ'], ['razao', 'Razão social'], ['fantasia', 'Nome fantasia'], ['ie', 'Inscrição estadual'], ['endereco', 'Endereço'], ['cep', 'CEP'], ['telefone', 'Telefone'], ['email', 'E-mail']];
/** Junta fontes na ordem de confiança: o primeiro valor preenchido de cada campo vence. */
const mesclar = (...fontes: (DadosEmpresa | null | undefined)[]): DadosEmpresa => {
  const out: DadosEmpresa = {};
  for (const [k] of CAMPOS_EMPRESA) for (const f of fontes) { const v = (f?.[k] || '').toString().trim(); if (v) { out[k] = v; break; } }
  return out;
};
const deCadastro = (c: any): DadosEmpresa | null => c ? {
  cnpj: c.cnpj, razao: c.razao_social, fantasia: c.nome_fantasia, ie: c.inscricao_estadual || c.inscricao,
  endereco: [c.endereco, c.numero_end, c.complemento, c.bairro, [c.cidade, c.estado].filter(Boolean).join('/')].filter(Boolean).join(', ') || null,
  cep: c.cep, telefone: c.telefone || c.telefone1, email: c.email,
} : null;
const itensEmpresa = (d: DadosEmpresa): [string, string][] =>
  CAMPOS_EMPRESA.filter(([k]) => d[k]).map(([k, l]) => [l, k === 'cnpj' ? fmtCnpj(d[k]) : String(d[k])]);

/** Troca de CNPJ: dados antigos e novos completos, das fontes que existirem (evento da ficha, histórico, resumo técnico, texto da vendedora, cadastro). */
function dadosTrocaCnpj(venda: any, historico: any, antes: any, cliente: any) {
  let salvo: any = null;
  try { salvo = venda?.observacoes ? JSON.parse(venda.observacoes) : null; } catch { salvo = null; }
  const tec = String(salvo?.resumo_tecnico || ''), txt = String(salvo?.resumo || '');
  const [tecAnt, tecNovo = ''] = tec.split(/▸\s*NOVOS DADOS/i);
  const pega = (re: RegExp, s: string) => (s.match(re)?.[1] || '').trim() || null;
  const deTexto = txt.match(/ANTIGO\s+(.+?)\s+-\s+NOVO\s+(.+)/i);
  const tecAntigo: DadosEmpresa = {
    cnpj: pega(/CNPJ ANTIGO:\s*(.+)/i, tecAnt), razao: pega(/Raz[ãa]o Social ANTIGA:\s*(.+)/i, tecAnt),
    fantasia: pega(/Nome Fantasia ANTIGO:\s*(.+)/i, tecAnt), ie: pega(/Inscri[çc][ãa]o Est\. ANTIGA:\s*(.+)/i, tecAnt), endereco: pega(/Endere[çc]o ANTIGO:\s*(.+)/i, tecAnt),
  };
  const tecNovos: DadosEmpresa = {
    cnpj: pega(/CNPJ NOVO:\s*(.+)/i, tecNovo), razao: pega(/Raz[ãa]o Social NOVA:\s*(.+)/i, tecNovo), fantasia: pega(/Nome Fantasia NOVO:\s*(.+)/i, tecNovo),
    ie: pega(/Inscri[çc][ãa]o Est\. NOVA:\s*(.+)/i, tecNovo), endereco: pega(/Endere[çc]o NOVO:\s*(.+)/i, tecNovo),
    cep: pega(/CEP:\s*(.+)/i, tecNovo), telefone: pega(/Telefone:\s*(.+)/i, tecNovo), email: pega(/E-mail:\s*(.+)/i, tecNovo),
  };
  const hAnt: DadosEmpresa | null = historico ? { cnpj: historico.cnpj_anterior, razao: historico.razao_social_anterior, fantasia: historico.nome_fantasia_anterior, ie: historico.inscricao_anterior } : null;
  const hNovo: DadosEmpresa | null = historico ? { cnpj: historico.cnpj_novo, razao: historico.razao_social_nova, fantasia: historico.nome_fantasia_nova } : null;
  const novoConhecido = mesclar(hNovo, tecNovos, { cnpj: pega(/CNPJ:\s*([\d./-]+)/i, txt), razao: deTexto?.[2]?.trim() });
  const antigoConhecido = mesclar(deCadastro(antes), hAnt, tecAntigo, { razao: deTexto?.[1]?.trim() });
  const cad = deCadastro(cliente);
  const cnpjCad = digitos(cad?.cnpj), cnpjNovo = digitos(novoConhecido.cnpj);
  const jaTrocado = !!cad && !!cnpjCad && (cnpjCad === cnpjNovo || (!cnpjNovo && !!historico));
  const aindaAntigo = !!cad && !!cnpjCad && !!cnpjNovo && cnpjCad !== cnpjNovo;
  return {
    antigo: aindaAntigo ? mesclar(antigoConhecido, cad) : antigoConhecido,
    novo: jaTrocado ? mesclar(cad, novoConhecido) : novoConhecido,
    jaTrocado, aindaAntigo,
  };
}

export function resumoDaDemanda(imp: { modulo?: string | null; tipo_servico?: string | null }, venda: any, historico: any, extra?: { antes?: any; cliente?: any }): ResumoDemanda | null {
  if (imp.modulo !== 'SERVICO') return null;
  const tipo = imp.tipo_servico || 'OUTRO';
  const textoLivre = venda?.observacoes && !String(venda.observacoes).trim().startsWith('{')
    ? String(venda.observacoes).split('\n').filter(l => l.trim() && !/Lançamento retroativo/i.test(l)).join('\n').trim() || null
    : null;
  const base = { observacao: textoLivre, autorizador: venda?.autorizador_nome || null, grupos: [] as GrupoDados[], aviso: null as string | null };

  if (tipo === 'TROCA_CNPJ') {
    const t = dadosTrocaCnpj(venda, historico, extra?.antes, extra?.cliente);
    const ant = fmtCnpj(t.antigo.cnpj), novo = fmtCnpj(t.novo.cnpj);
    const acao = ant && novo ? `Realizar a troca de CNPJ de ${ant} para ${novo}`
      : novo ? `Realizar a troca de CNPJ para ${novo}` : 'Realizar a troca de CNPJ (novos dados no cadastro do cliente)';
    const grupos: GrupoDados[] = [
      { titulo: 'Dados antigos', itens: itensEmpresa(t.antigo) },
      { titulo: t.jaTrocado ? 'Dados novos (já no cadastro do CRM)' : 'Dados novos', itens: itensEmpresa(t.novo) },
    ].filter(g => g.itens.length);
    return { ...base, acao, detalhes: [], grupos, aviso: t.aindaAntigo ? 'O cadastro do CRM ainda está com os dados antigos.' : null };
  }
  if (tipo === 'COMUNICACAO') {
    const det: any[] = Array.isArray(venda?.lojas_detalhe) ? venda.lojas_detalhe : [];
    const lojas = det.length ? det.map(l => [l.codigo, l.nome].filter(Boolean).join(' - ')) : (Array.isArray(venda?.lojas_nomes) ? venda.lojas_nomes.map(String) : []);
    return {
      acao: lojas.length > 1 ? `Configurar a comunicação entre ${lojas.length} lojas` : 'Incluir a loja na comunicação entre filiais',
      detalhes: lojas.map((l: string, k: number) => [`Loja ${k + 1}`, l] as [string, string]), ...base,
    };
  }
  const oQue = (venda?.descricao_servico || '').trim() || (venda?.parceiro?.nome || '').trim() || TIPOS_SERVICO[tipo]?.label || 'serviço';
  return { acao: `Executar: ${oQue}`, detalhes: [], ...base };
}

// Prazos padrão (configuráveis): dias corridos até a virada/finalização; serviços em dias úteis.
export type ConfigSla = { CONVERSAO: { virada: number; final: number }; BANCO_ZERADO: { virada: number; final: number }; SERVICO_DIAS_UTEIS: number };
export const SLA_PADRAO: ConfigSla = { CONVERSAO: { virada: 15, final: 30 }, BANCO_ZERADO: { virada: 10, final: 25 }, SERVICO_DIAS_UTEIS: 3 };

/** Soma dias úteis (seg a sex) a partir de uma data. */
export function somarDiasUteis(d: Date, n: number): Date {
  const r = new Date(d.getTime());
  let falta = n;
  while (falta > 0) {
    r.setTime(r.getTime() + 864e5);
    const sem = new Date(r.getTime() - 3 * 3600000).getUTCDay();
    if (sem !== 0 && sem !== 6) falta--;
  }
  return r;
}

export function prazosPadrao(o: { modulo: string; tipo_base?: string | null; inicio: Date; cfg?: ConfigSla }) {
  const cfg = o.cfg || SLA_PADRAO;
  if (o.modulo === 'SERVICO') return { prazo_virada: null, prazo_finalizacao: somarDiasUteis(o.inicio, cfg.SERVICO_DIAS_UTEIS) };
  const t = o.tipo_base === 'BANCO_ZERADO' ? cfg.BANCO_ZERADO : cfg.CONVERSAO;
  return { prazo_virada: new Date(o.inicio.getTime() + t.virada * 864e5), prazo_finalizacao: new Date(o.inicio.getTime() + t.final * 864e5) };
}

export type SituacaoSla = { situacao: 'NO_PRAZO' | 'EM_RISCO' | 'ESTOURADO' | 'CUMPRIDO' | 'CUMPRIDO_ATRASO' | 'AGUARDANDO_INICIO'; pct: number; prazo: Date };

/**
 * Situação do prazo: em risco a partir de 80% do tempo, estourado depois do prazo.
 * `pausaMs`: tempo de espera do cliente já somado ao prazo (não conta como tempo usado).
 * `aguardandoInicio`: pré-requisitos do cliente pendentes, o prazo ainda não começou (30/10/2026).
 */
export function situacaoSla(inicio: Date | null | undefined, prazo: Date | null | undefined, concluido?: Date | null, agora = new Date(), o: { pausaMs?: number; aguardandoInicio?: boolean } = {}): SituacaoSla | null {
  if (!inicio || !prazo) return null;
  const pausa = o.pausaMs || 0;
  const total = prazo.getTime() - inicio.getTime() - pausa;
  if (concluido) return { situacao: concluido <= prazo ? 'CUMPRIDO' : 'CUMPRIDO_ATRASO', pct: 100, prazo };
  if (o.aguardandoInicio) return { situacao: 'AGUARDANDO_INICIO', pct: 0, prazo };
  const pct = total > 0 ? Math.round(((agora.getTime() - inicio.getTime() - pausa) / total) * 100) : 100;
  return { situacao: agora > prazo ? 'ESTOURADO' : pct >= 80 ? 'EM_RISCO' : 'NO_PRAZO', pct: Math.max(0, pct), prazo };
}

/** Horas úteis (dentro da jornada) entre duas datas: base do lembrete da programação. */
export function horasUteisEntre(a: Date, b: Date, cfg: Jornada = JORNADA_PADRAO): number {
  if (b <= a) return 0;
  let ms = 0;
  for (let t = a.getTime() - 864e5; t <= b.getTime() + 864e5; t += 864e5) ms += sobreposicao([{ inicio: a, fim: b }], janelasDaJornada(diaSP(new Date(t)), cfg));
  return ms / 3600000;
}

// Ficha de coleta: campos que substituem a descrição em texto livre do cartão.
export const CAMPOS_COLETA: { key: string; label: string; tipo?: 'texto' | 'numero' | 'opcoes' | 'longo'; opcoes?: string[]; grupo: string }[] = [
  // Perguntas principais do primeiro contato (definidas pela Jessica em 02/10/2026)
  { key: 'faturamento', label: 'Faturamento mensal aproximado', grupo: 'Primeiro contato' },
  { key: 'etiquetas', label: 'Usa etiquetas (impressora de etiquetas)', tipo: 'opcoes', opcoes: ['Sim', 'Não'], grupo: 'Primeiro contato' },
  { key: 'colaboradores', label: 'Quantidade de colaboradores', tipo: 'numero', grupo: 'Primeiro contato' },
  { key: 'pbms', label: 'PBMs utilizadas', grupo: 'Primeiro contato' },
  { key: 'financeiro', label: 'Vai usar o financeiro', tipo: 'opcoes', opcoes: ['Sim', 'Não'], grupo: 'Primeiro contato' },
  { key: 'corretor_tributario', label: 'Corretor tributário', tipo: 'opcoes', opcoes: ['Sim', 'Não'], grupo: 'Primeiro contato' },
  { key: 'gerencial', label: 'Gerencial', tipo: 'opcoes', opcoes: ['Sim', 'Não'], grupo: 'Primeiro contato' },
  { key: 'sngpc', label: 'SNGPC (controlados)', tipo: 'opcoes', opcoes: ['Sim', 'Não'], grupo: 'Primeiro contato' },
  { key: 'banco_unico', label: 'Banco único', tipo: 'opcoes', opcoes: ['Sim', 'Não'], grupo: 'Primeiro contato' },
  { key: 'preco_unico', label: 'Preço único', tipo: 'opcoes', opcoes: ['Sim', 'Não'], grupo: 'Primeiro contato' },
  { key: 'tef', label: 'TEF (qual)', grupo: 'Primeiro contato' },
  { key: 'tipo_base', label: 'Tipo', tipo: 'opcoes', opcoes: ['Conversão de outro sistema', 'Banco zerado (do zero)'], grupo: 'Projeto' },
  { key: 'sistema_anterior', label: 'Sistema anterior', grupo: 'Projeto' },
  { key: 'volume_produtos', label: 'Volume aproximado de produtos', grupo: 'Projeto' },
  { key: 'controle_lote', label: 'Controle de lote, validade e controlados', tipo: 'opcoes', opcoes: ['Sim', 'Não', 'Parcial'], grupo: 'Projeto' },
  { key: 'maquinas', label: 'Máquinas (total)', tipo: 'numero', grupo: 'Primeiro contato' },
  { key: 'caixas', label: 'Caixas (PDV)', tipo: 'numero', grupo: 'Primeiro contato' },
  { key: 'terminais', label: 'Terminais de balcão', tipo: 'numero', grupo: 'Estrutura' },
  { key: 'usuarios', label: 'Usuários do sistema', tipo: 'numero', grupo: 'Estrutura' },
  { key: 'responsavel_sistema', label: 'Responsável pelo sistema na loja', grupo: 'Estrutura' },
  { key: 'internet', label: 'Internet (velocidade de download/upload)', grupo: 'Estrutura' },
  { key: 'filiais', label: 'Filiais', tipo: 'numero', grupo: 'Estrutura' },
  { key: 'usa_comunicacao', label: 'Comunicação entre filiais', tipo: 'opcoes', opcoes: ['Sim', 'Não'], grupo: 'Primeiro contato' },
  { key: 'balanca', label: 'Balança', tipo: 'opcoes', opcoes: ['Sim', 'Não'], grupo: 'Equipamentos' },
  { key: 'gaveta', label: 'Gaveta', tipo: 'opcoes', opcoes: ['Sim', 'Não'], grupo: 'Equipamentos' },
  { key: 'impressora_nfce', label: 'Impressora NFC-e (modelo)', grupo: 'Primeiro contato' },
  { key: 'outros_equipamentos', label: 'Outros equipamentos (Pin Pad, nobreak, etiquetas, coletor)', grupo: 'Equipamentos' },
  { key: 'regime_tributario', label: 'Regime tributário', tipo: 'opcoes', opcoes: ['Simples Nacional', 'Lucro Presumido', 'Lucro Real', 'MEI'], grupo: 'Fiscal' },
  { key: 'certificado', label: 'Certificado digital (tipo e validade)', grupo: 'Fiscal' },
  { key: 'inscricao_estadual', label: 'Inscrição estadual', grupo: 'Fiscal' },
  { key: 'csc', label: 'CSC da NFC-e e ambiente (produção/homologação)', grupo: 'Fiscal' },
  { key: 'contabilidade_nome', label: 'Contabilidade', grupo: 'Fiscal' },
  { key: 'contabilidade_contato', label: 'Contato da contabilidade', grupo: 'Fiscal' },
  { key: 'contabilidade_email', label: 'E-mail da contabilidade', grupo: 'Fiscal' },
  { key: 'integracoes', label: 'Integrações (TEF, PBM, Farmácia Popular, convênios, e-commerce)', tipo: 'longo', grupo: 'Fiscal' },
  { key: 'contato_nome', label: 'Contato principal na loja', grupo: 'Contato' },
  { key: 'contato_telefone', label: 'Telefone do contato', grupo: 'Contato' },
  { key: 'horario_funcionamento', label: 'Horário de funcionamento e dias de pico', grupo: 'Contato' },
  { key: 'janela_implantacao', label: 'Melhor janela para a implantação', grupo: 'Contato' },
  { key: 'treinamento_pessoas', label: 'Quem será treinado e quantas pessoas', grupo: 'Contato' },
  { key: 'treinamento_modalidade', label: 'Modalidade do treinamento', tipo: 'opcoes', opcoes: ['Presencial', 'Remoto', 'Híbrido'], grupo: 'Contato' },
  { key: 'observacoes', label: 'Observações', tipo: 'longo', grupo: 'Contato' },
];

// ─── Virada e cobrança (fase 3) ─────────────────────────────────────────────
export const DIAS_VENCIMENTO = [1, 5, 10, 15, 20, 25];

/**
 * 1º vencimento: 30 dias depois do início de uso, no primeiro dia da lista (01, 05, 10, 15, 20, 25)
 * igual ou posterior a essa data; depois do dia 25 vai para o dia 01 do mês seguinte.
 * Ex.: 30º dia no dia 12 → dia 15; no dia 27 → dia 01 do mês seguinte.
 */
export function primeiroVencimento(inicioUso: Date): Date {
  const alvo = new Date(new Date(`${diaSP(inicioUso)}T12:00:00-03:00`).getTime() + 30 * 864e5);
  const [a, m, d] = diaSP(alvo).split('-').map(Number);
  const dia = DIAS_VENCIMENTO.find(x => x >= d);
  const [ano, mes, diaV] = dia ? [a, m, dia] : (m === 12 ? [a + 1, 1, 1] : [a, m + 1, 1]);
  return new Date(`${ano}-${String(mes).padStart(2, '0')}-${String(diaV).padStart(2, '0')}T12:00:00-03:00`);
}

// ─── Progresso e etapas para o cliente (fase 4) ─────────────────────────────
type ItemChk = { grupo: string; titulo: string; feito: boolean; ordem?: number; fase?: number | null };

/** Grupos que contam até a virada: Instalação (+ Conversão quando é conversão); serviço = checklist do serviço. */
export function gruposDoProgresso(modulo: string, tipoBase?: string | null): string[] {
  if (modulo === 'SERVICO') return ['SERVICO'];
  return tipoBase === 'BANCO_ZERADO' ? ['ONBOARDING', 'INSTALACAO'] : ['ONBOARDING', 'INSTALACAO', 'CONVERSAO'];
}

/** Percentual até a virada (a virada vale 100%). */
export function progresso(o: { modulo: string; tipo_base?: string | null; virada_fim_em?: Date | null; coluna?: string | null }, itens: ItemChk[]): number {
  if (o.virada_fim_em) return 100;
  if (o.modulo === 'SERVICO' && ['FINALIZADO', 'VALIDADO', 'CONCLUIDO'].includes(o.coluna || '')) return 100;
  const gs = gruposDoProgresso(o.modulo, o.tipo_base);
  const conta = itens.filter(i => gs.includes(i.grupo));
  if (!conta.length) return 0;
  const pct = Math.round((conta.filter(i => i.feito).length / conta.length) * 100);
  return o.modulo === 'SERVICO' ? pct : Math.min(99, pct); // implantação só chega a 100% com "Loja virada"
}

export const MARCOS_PCT = [{ marco: 'P30', pct: 30 }, { marco: 'P50', pct: 50 }, { marco: 'P80', pct: 80 }];

/**
 * Avisos devidos ao cliente, em ordem. Nunca repete (já registrados ficam de fora) e não dispara
 * vários de uma vez: dos percentuais alcançados só vai o maior; os menores ficam como PULADO.
 */
export function marcosDevidos(o: { pct: number; virada: boolean; fasesRealizadas: number[]; jaRegistrados: Set<string> }): { enviar: string[]; pular: string[] } {
  const enviar: string[] = [], pular: string[] = [];
  const novo = (m: string) => !o.jaRegistrados.has(m);
  if (novo('CONTRATO')) enviar.push('CONTRATO');
  const alcancados = MARCOS_PCT.filter(x => o.pct >= x.pct && novo(x.marco)).map(x => x.marco);
  if (o.virada) {
    pular.push(...alcancados, ...MARCOS_PCT.filter(x => o.pct < x.pct && novo(x.marco)).map(x => x.marco));
    if (novo('VIRADA')) enviar.push('VIRADA');
  } else if (alcancados.length) {
    pular.push(...alcancados.slice(0, -1));
    enviar.push(alcancados[alcancados.length - 1]);
  }
  for (const f of o.fasesRealizadas) if (novo(`TREINO_${f}`)) enviar.push(`TREINO_${f}`);
  return { enviar, pular };
}

// ─── Treinamento em fases (fase 5) ──────────────────────────────────────────
export const FASES_TREINAMENTO = [
  { ordem: 1, nome: 'Caixa e PDV', termos: /acesso padr|pr[ée]-?venda|cupom|devolu|acobertamento|fechamento de caixa/i },
  { ordem: 2, nome: 'Estoque, compras e cadastros', termos: /movimenta[cç][aã]o - entrada|produtos - cadastro|curva abc|sngpc|controle de estoque/i },
  { ordem: 3, nome: 'Financeiro e gestão', termos: /./ },
];
export const faseDoItemTreinamento = (titulo: string) => FASES_TREINAMENTO.find(f => f.termos.test(titulo))!.ordem;

/** Tipo do serviço a partir do nome do parceiro/descrição da venda. */
export function inferirTipoServico(texto: string): string {
  const t = (texto || '').toLowerCase();
  if (/cnpj/.test(t)) return 'TROCA_CNPJ';
  if (/comunica|filia|connect/.test(t)) return 'COMUNICACAO';
  if (/impressora/.test(t)) return 'IMPRESSORA';
  if (/banco|base de dados|dados/.test(t)) return 'BANCO_DADOS';
  return 'OUTRO';
}

// ─── Onboarding técnico (primeiro contato, antes de qualquer ação) ─────────
// Responsabilidade do técnico. Enquanto não estiver 100% (o último item é a aprovação do cliente),
// a implantação não avança: sem play em Instalação/Conversão, sem marcar outros itens, sem mover no quadro e sem virada.
// As 15 perguntas principais do primeiro contato (na ordem em que o técnico pergunta).
export const PERGUNTAS_PRIMEIRO_CONTATO = ['maquinas', 'faturamento', 'caixas', 'impressora_nfce', 'etiquetas', 'colaboradores', 'pbms', 'financeiro',
  'corretor_tributario', 'gerencial', 'sngpc', 'usa_comunicacao', 'banco_unico', 'preco_unico', 'tef'];
export const ITEM_PERGUNTAS = 'Perguntas principais do primeiro contato respondidas';
export const perguntasRespondidas = (coleta: any) => PERGUNTAS_PRIMEIRO_CONTATO.every(k => coleta && String(coleta[k] ?? '').trim() !== '');

export const ONBOARDING_SECOES: { secao: string; itens: string[] }[] = [
  { secao: 'Apresentação', itens: [
    'Apresentar-se ao cliente como técnico responsável pela implantação',
    ITEM_PERGUNTAS,
    'Confirmar o contato principal (nome, telefone e e-mail) e o canal de comunicação',
    'Explicar as etapas da implantação, os prazos e o que se espera do cliente',
  ] },
  { secao: 'Diagnóstico da empresa', itens: [
    'Razão social, nome fantasia e CNPJ confirmados',
    'Inscrição estadual, regime tributário e endereço completo',
    'Contador responsável e contato da contabilidade',
  ] },
  { secao: 'Estrutura', itens: [
    'Nº de lojas (única, matriz ou filiais), caixas, computadores e usuários',
    'Responsável pela administração do sistema na loja definido',
  ] },
  { secao: 'Infraestrutura', itens: [
    'Computadores ligados, Windows atualizado e acesso de administrador',
    'Rede e internet testadas (velocidade registrada)',
  ] },
  { secao: 'Equipamentos', itens: [
    'Equipamentos do caixa conferidos (leitor, impressora térmica, gaveta, Pin Pad, nobreak)',
    'Outros equipamentos conferidos (impressora de etiquetas, balança, coletor)',
  ] },
  { secao: 'Fiscal', itens: [
    'Certificado digital (A1/A3), CSC, inscrição estadual e ambiente (produção/homologação)',
  ] },
  { secao: 'Estoque e migração', itens: [
    'Sistema anterior, escopo da migração e volume aproximado de produtos',
    'Controle de lote, validade e medicamentos controlados definido',
  ] },
  { secao: 'Financeiro e integrações', itens: [
    'Módulos financeiros usados e formas de pagamento mapeados',
    'Integrações mapeadas (TEF, PBM, Farmácia Popular, convênios, e-commerce)',
  ] },
  { secao: 'Operação e treinamento', itens: [
    'Horário de funcionamento, dias de pico e melhor janela para a implantação',
    'Quem será treinado, quantas pessoas e modalidade (presencial ou remoto)',
  ] },
  { secao: 'Fechamento', itens: [
    'Pendências registradas com responsável e prazo',
    'Diagnóstico aprovado pelo cliente',
  ] },
];
export const ONBOARDING_ITENS = ONBOARDING_SECOES.flatMap(s => s.itens);
export const ITEM_APROVACAO = 'Diagnóstico aprovado pelo cliente';
export const SLA_ONBOARDING_DIAS_UTEIS = 2;

/** Onboarding técnico concluído? (demandas antigas e serviços não passam por ele) */
export function onboardingOk(i: { modulo?: string | null; data_assinatura?: Date | null; onboarding_concluido_em?: Date | null }, itens?: { grupo: string; feito: boolean }[]): boolean {
  if (i.modulo === 'SERVICO' || ehLegado(i) || i.onboarding_concluido_em) return true;
  const ob = (itens || []).filter(x => x.grupo === 'ONBOARDING');
  return ob.length > 0 && ob.every(x => x.feito);
}

export type EtapaOnboarding = 'SEM_TECNICO' | 'PRIMEIRO_CONTATO' | 'DIAGNOSTICO' | 'APROVACAO' | 'CONCLUIDO';

/** Em que pé está o onboarding técnico do card (mostrado no próprio card do Quadro, 13/11/2026). */
export function etapaOnboarding(
  i: { tecnico_id?: string | null; designado_em?: Date | null; onboarding_concluido_em?: Date | null; onboarding_aprovado_em?: Date | null },
  itens: { grupo: string; titulo: string; feito: boolean }[],
  agora: Date,
): { etapa: EtapaOnboarding; feitos: number; total: number; prazo: Date | null; atrasado: boolean } {
  const ob = itens.filter(x => x.grupo === 'ONBOARDING');
  const feitos = ob.filter(x => x.feito).length, total = ob.length;
  const aprovado = ob.find(x => x.titulo === ITEM_APROVACAO)?.feito || !!i.onboarding_aprovado_em;
  const etapa: EtapaOnboarding = i.onboarding_concluido_em ? 'CONCLUIDO' : !i.tecnico_id ? 'SEM_TECNICO' : feitos === 0 ? 'PRIMEIRO_CONTATO' : feitos >= total - 1 && !aprovado ? 'APROVACAO' : 'DIAGNOSTICO';
  const prazo = i.designado_em ? somarDiasUteis(i.designado_em, SLA_ONBOARDING_DIAS_UTEIS) : null;
  return { etapa, feitos, total, prazo, atrasado: !i.onboarding_concluido_em && !!prazo && prazo < agora };
}

// Trilha real de implantação (Trello) — 3 grupos com os itens do técnico.
export const CHECKLIST_PADRAO: { grupo: string; itens: string[] }[] = [
  {
    grupo: 'INSTALACAO',
    itens: [
      'Instalação do servidor, terminais e Caixa',
      'Configuração de Balança, gaveta',
      'Configuração de impressora NFCE',
      'Configurar Uninfe e Certificado',
      'Configurar Gerencial',
      'Configurar o Copy (backup) Interno e Externo (Nuvem)',
      'Configurar o Connect (Comunicação entre filiais)',
      'Testar Cadastro de Clientes',
      'Teste de Cadastro de Produtos, verificar dados obrigatórios',
      'Teste de Movimentação - Entrada, Emissão de nota e Cancelamento',
      'Teste Financeiro - movimentação',
      'Validar relatórios 100% atualizados',
      'Instalar e Configurar Farmácias APP',
      'Emitir uma nota de saída NFCE em Operação',
    ],
  },
  {
    grupo: 'CONVERSAO',
    itens: [
      'Instalação do Banco de Dados',
      'Limpar tabelas para receber a nova versão',
      'Conversão dos dados do sistema X para Prosystem',
      'Validar Produtos (cód. barras, estoque, tributação, registro MS, custo, venda, lucro, promoção...)',
      'Validar Clientes (endereço completo, RG, CPF, crediário, limite de crédito)',
      'Validar Cadastro de Empresas e Prescritores',
      'Financeiro (plano de contas, contas a pagar/receber, dados de cartões)',
      'Movimentação (entrada, saída, verificar última nota NFE/NFCE)',
      'Gerar SPED Fiscal para validação de valores',
      'Incluir sequência das últimas 10 NFE emitidas na NFE_NUMERACAO',
    ],
  },
  {
    grupo: 'TREINAMENTO',
    itens: [
      'Configuração de Acesso padrão para Funcionários',
      'Movimentação - Entrada / Saída de nota',
      'Produtos - Cadastro',
      'Financeiro - Plano de Contas',
      'PDV - Pré-Venda / Orçamento',
      'Emissão de Cupom Fiscal NFCE',
      'PDV - Devolução',
      'PDV - NFE Acobertamento',
      'Fechamento de caixa',
      'Crediário / Convênio',
      'Sugestão de compras (Curva ABC) — ou apresentar a ferramenta',
      'Controlados / Receitas - Controle SNGPC',
      'Comunicação entre Filiais',
      'Controle de Estoque',
      'Metas de Funcionários',
      'PBM',
      'Recarga de celular - RV',
      'Prosystem Gerencial',
      'Ofertar o Imendes',
      'Mensagerias WhatsApp',
      'Prosystem Dashboard',
    ],
  },
];

// ─── Modelos de checklist por segmento e por sistema de origem (Fase 2) ─────
export type ModeloChecklist = { segmento: string; grupos: { INSTALACAO: string[]; CONVERSAO: string[]; TREINAMENTO: string[] } };
export type ExtraSistema = { sistema: string; itens: string[] };
const norm = (t?: string | null) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const listaDoPadrao = (g: string) => CHECKLIST_PADRAO.find(x => x.grupo === g)?.itens || [];

/** Checklist da implantação: modelo do segmento do cliente (ou o padrão) + itens extras do sistema de origem na conversão. */
export function checklistDoModelo(modelos: ModeloChecklist[] | undefined, extras: ExtraSistema[] | undefined, segmento?: string | null, sistemaAnterior?: string | null): { grupo: string; itens: string[] }[] {
  const m = (modelos || []).find(x => norm(x.segmento) && norm(segmento).includes(norm(x.segmento)));
  const grupos = ['INSTALACAO', 'CONVERSAO', 'TREINAMENTO'].map(g => ({ grupo: g, itens: (m?.grupos as any)?.[g]?.length ? (m!.grupos as any)[g] as string[] : listaDoPadrao(g) }));
  const extra = extrasDoSistema(extras, sistemaAnterior);
  if (extra.length) grupos.find(g => g.grupo === 'CONVERSAO')!.itens = [...grupos.find(g => g.grupo === 'CONVERSAO')!.itens, ...extra];
  return grupos;
}

// ─── Perfil da implantação: segmento do cliente + tipo de base (pedido da Jessica, 26/10/2026) ─────
// As listas acima foram escritas para farmácia e conversão. Varejo e padaria não usam PBM, SNGPC,
// Farmácias APP nem prescritores; banco zerado não tem conversão nem testes de conversão.
export type SegmentoPerfil = 'FARMACIA' | 'PADARIA' | 'VAREJO';
export type PerfilImplantacao = { segmento: SegmentoPerfil; zerado: boolean };
export const NOME_SEGMENTO: Record<SegmentoPerfil, string> = { FARMACIA: 'Farmácia', PADARIA: 'Padaria', VAREJO: 'Varejo' };
/** Segmento do cadastro do cliente → perfil. Sem segmento fica Farmácia (a base da Prosystem e o comportamento de antes). */
export function segmentoDoPerfil(segmento?: string | null): SegmentoPerfil {
  const s = norm(segmento);
  if (!s || /farm|drog|manipul/.test(s)) return 'FARMACIA';
  if (/padar|panific|confeit/.test(s)) return 'PADARIA';
  return 'VAREJO';
}
export const perfilDe = (segmento?: string | null, tipoBase?: string | null): PerfilImplantacao => ({ segmento: segmentoDoPerfil(segmento), zerado: tipoBase === 'BANCO_ZERADO' });
export const descreverPerfil = (p: PerfilImplantacao) => `${NOME_SEGMENTO[p.segmento]} · ${p.zerado ? 'banco zerado' : 'conversão'}`;

// Itens de farmácia: fora da farmácia somem (null) ou trocam de texto.
const SO_FARMACIA: Record<string, string | null> = {
  'Controle de lote, validade e medicamentos controlados definido': 'Controle de lote e validade definido (quando o produto exigir)',
  'Integrações mapeadas (TEF, PBM, Farmácia Popular, convênios, e-commerce)': 'Integrações mapeadas (TEF, convênios, e-commerce)',
  'Instalar e Configurar Farmácias APP': null,
  'Validar Produtos (cód. barras, estoque, tributação, registro MS, custo, venda, lucro, promoção...)': 'Validar Produtos (cód. barras, estoque, tributação, custo, venda, lucro, promoção...)',
  'Validar Cadastro de Empresas e Prescritores': 'Validar Cadastro de Empresas',
  'Controlados / Receitas - Controle SNGPC': null,
  'PBM': null,
};
// Itens de conversão no roteiro: no banco zerado trocam de texto.
const SO_CONVERSAO: Record<string, string | null> = {
  'Sistema anterior, escopo da migração e volume aproximado de produtos': 'Volume aproximado de produtos e quem fará o cadastro inicial (banco zerado)',
};
const CAMPOS_SO_FARMACIA = ['pbms', 'sngpc'];
const CAMPOS_SO_CONVERSAO = ['sistema_anterior'];

/** Ajusta uma lista de itens ao perfil (troca ou tira os que não fazem sentido). */
export function ajustarAoPerfil(itens: string[], p: PerfilImplantacao): string[] {
  const troca = (t: string) => {
    let r: string | null = t;
    if (p.segmento !== 'FARMACIA' && r in SO_FARMACIA) r = SO_FARMACIA[r];
    if (r && p.zerado && r in SO_CONVERSAO) r = SO_CONVERSAO[r];
    return r;
  };
  return itens.map(troca).filter((t): t is string => !!t);
}
export const onboardingSecoesDoPerfil = (p: PerfilImplantacao) => ONBOARDING_SECOES.map(s => ({ secao: s.secao, itens: ajustarAoPerfil(s.itens, p) })).filter(s => s.itens.length);
export const onboardingItensDoPerfil = (p: PerfilImplantacao) => onboardingSecoesDoPerfil(p).flatMap(s => s.itens);
export const perguntasDoPerfil = (p: PerfilImplantacao) => PERGUNTAS_PRIMEIRO_CONTATO.filter(k => p.segmento === 'FARMACIA' || !CAMPOS_SO_FARMACIA.includes(k));
export const perguntasRespondidasDoPerfil = (coleta: any, p: PerfilImplantacao) => perguntasDoPerfil(p).every(k => coleta && String(coleta[k] ?? '').trim() !== '');

// ─── Roteiro do onboarding marcado pela ficha (pedido da Jessica, 29/10/2026) ─────
// Itens do roteiro que só confirmam dados da ficha de coleta: marcam sozinhos quando os campos estão preenchidos.
// Os demais (apresentar-se, testar computadores, pendências, aprovação do cliente) são ações e continuam à mão.
export const ONBOARDING_PELA_FICHA: Record<string, string[]> = {
  'Confirmar o contato principal (nome, telefone e e-mail) e o canal de comunicação': ['contato_nome', 'contato_telefone', 'contato_email'],
  'Inscrição estadual, regime tributário e endereço completo': ['inscricao_estadual', 'regime_tributario'],
  'Contador responsável e contato da contabilidade': ['contabilidade_nome', 'contabilidade_contato'],
  'Nº de lojas (única, matriz ou filiais), caixas, computadores e usuários': ['filiais', 'caixas', 'maquinas', 'usuarios'],
  'Responsável pela administração do sistema na loja definido': ['responsavel_sistema'],
  'Rede e internet testadas (velocidade registrada)': ['internet'],
  'Equipamentos do caixa conferidos (leitor, impressora térmica, gaveta, Pin Pad, nobreak)': ['impressora_nfce', 'gaveta'],
  'Outros equipamentos conferidos (impressora de etiquetas, balança, coletor)': ['etiquetas', 'balanca'],
  'Certificado digital (A1/A3), CSC, inscrição estadual e ambiente (produção/homologação)': ['certificado', 'csc', 'inscricao_estadual'],
  'Sistema anterior, escopo da migração e volume aproximado de produtos': ['sistema_anterior', 'volume_produtos'],
  'Controle de lote, validade e medicamentos controlados definido': ['controle_lote'],
  'Módulos financeiros usados e formas de pagamento mapeados': ['financeiro', 'tef'],
  'Integrações mapeadas (TEF, PBM, Farmácia Popular, convênios, e-commerce)': ['integracoes'],
  'Horário de funcionamento, dias de pico e melhor janela para a implantação': ['horario_funcionamento', 'janela_implantacao'],
  'Quem será treinado, quantas pessoas e modalidade (presencial ou remoto)': ['treinamento_pessoas', 'treinamento_modalidade'],
};
/** Quem marcou o item quando foi a ficha (assim só o que a ficha marcou ela desmarca). */
export const MARCADO_PELA_FICHA = 'Ficha de coleta (automático)';
const ROTULO_EXTRA: Record<string, string> = { contato_email: 'E-mail para avisos e boletos' };
export const rotuloCampoColeta = (k: string) => CAMPOS_COLETA.find(c => c.key === k)?.label || ROTULO_EXTRA[k] || k;
/** Ficha da demanda como o roteiro lê: a coleta + o e-mail do contato (guardado fora da coleta). */
export const dadosDaFicha = (i: { coleta?: any; contato_email?: string | null }) => ({ ...((i.coleta as any) || {}), contato_email: i.contato_email || '' });
/** Campos da ficha que marcam este item do roteiro, no perfil (ou null quando o item é marcado à mão). */
export function camposDoItemOnboarding(titulo: string, p: PerfilImplantacao): string[] | null {
  if (titulo === ITEM_PERGUNTAS) return perguntasDoPerfil(p);
  const orig = Object.keys(ONBOARDING_PELA_FICHA).find(o => o === titulo || SO_FARMACIA[o] === titulo || SO_CONVERSAO[o] === titulo);
  if (!orig) return null;
  return ONBOARDING_PELA_FICHA[orig].filter(k => (p.segmento === 'FARMACIA' || !CAMPOS_SO_FARMACIA.includes(k)) && (!p.zerado || !CAMPOS_SO_CONVERSAO.includes(k)));
}
/** Situação de um item automático: os campos que ele pede e os que ainda faltam na ficha. */
export function itemPelaFicha(titulo: string, p: PerfilImplantacao, dados: Record<string, any>): { campos: string[]; faltam: string[] } | null {
  const campos = camposDoItemOnboarding(titulo, p);
  if (!campos) return null;
  return { campos, faltam: campos.filter(k => String(dados[k] ?? '').trim() === '') };
}
export function camposColetaDoPerfil(p: PerfilImplantacao) {
  return CAMPOS_COLETA
    .filter(c => (p.segmento === 'FARMACIA' || !CAMPOS_SO_FARMACIA.includes(c.key)) && (!p.zerado || !CAMPOS_SO_CONVERSAO.includes(c.key)))
    .map(c => p.segmento === 'FARMACIA' ? c
      : c.key === 'controle_lote' ? { ...c, label: 'Controle de lote e validade' }
      : c.key === 'integracoes' ? { ...c, label: 'Integrações (TEF, convênios, e-commerce)' } : c);
}
/** Checklist do perfil: modelo do segmento (ou padrão) ajustado; banco zerado não tem o grupo de conversão. */
export function checklistDoPerfil(modelos: ModeloChecklist[] | undefined, extras: ExtraSistema[] | undefined, segmento: string | null | undefined, sistemaAnterior: string | null | undefined, p: PerfilImplantacao) {
  return checklistDoModelo(modelos, extras, segmento, p.zerado ? null : sistemaAnterior)
    .filter(g => !(p.zerado && g.grupo === 'CONVERSAO'))
    .map(g => ({ grupo: g.grupo, itens: ajustarAoPerfil(g.itens, p) }));
}
/** Todos os textos padrão (de qualquer perfil): só esses podem sair num realinhamento; item criado à mão nunca sai. */
export const TITULOS_PADRAO = new Set<string>([
  ...ONBOARDING_ITENS, ...CHECKLIST_PADRAO.flatMap(g => g.itens),
  ...Object.values(SO_FARMACIA).filter((t): t is string => !!t), ...Object.values(SO_CONVERSAO).filter((t): t is string => !!t),
]);
/** O que muda no checklist de uma implantação para casar com o perfil: tira itens padrão não feitos que não cabem, põe os que faltam. */
export function realinhamento(atuais: { id: string; grupo: string; titulo: string; feito: boolean }[], esperados: { grupo: string; itens: string[] }[]) {
  const quer = new Map(esperados.map(g => [g.grupo, new Set(g.itens)]));
  const remover = atuais.filter(a => !a.feito && TITULOS_PADRAO.has(a.titulo) && quer.has(a.grupo) && !quer.get(a.grupo)!.has(a.titulo)).map(a => a.id);
  // Grupo de conversão inteiro no banco zerado: sai o que não foi feito.
  const semGrupo = atuais.filter(a => !a.feito && a.grupo === 'CONVERSAO' && !quer.has('CONVERSAO') && TITULOS_PADRAO.has(a.titulo)).map(a => a.id);
  const ja = new Set(atuais.map(a => `${a.grupo}|${a.titulo}`));
  const incluir = esperados.flatMap(g => g.itens.map((titulo, ordem) => ({ grupo: g.grupo, titulo, ordem })).filter(x => !ja.has(`${x.grupo}|${x.titulo}`)));
  return { remover: [...remover, ...semGrupo], incluir };
}

export function extrasDoSistema(extras: ExtraSistema[] | undefined, sistemaAnterior?: string | null): string[] {
  const s = norm(sistemaAnterior);
  if (!s) return [];
  return (extras || []).filter(x => norm(x.sistema) && s.includes(norm(x.sistema))).flatMap(x => x.itens);
}

// ─── Uma só verdade: a coluna do quadro manda, a etapa de execução acompanha (Fase 2) ─────
export function etapaDaColuna(coluna: string, i: { tecnico_id?: string | null; tipo_base?: string | null; etapa_execucao?: string | null }): string {
  switch (coluna) {
    case 'BACKLOG': case 'A_FAZER': return i.tecnico_id ? 'DESIGNADO' : 'AGUARDANDO_DESIGNACAO';
    case 'EM_ANDAMENTO': return i.tipo_base === 'CONVERSAO' ? 'EM_CONVERSAO' : 'EM_CONFIGURACAO';
    case 'ACOMPANHAMENTO': case 'CONCLUIDO': case 'VALIDADO': return 'EM_TREINAMENTO';
    case 'FINALIZADO': return 'FINALIZADO';
    default: return i.etapa_execucao || 'AGUARDANDO_DESIGNACAO';
  }
}
export function colunaDaEtapa(etapa: string): string {
  if (etapa === 'FINALIZADO') return 'FINALIZADO';
  if (etapa === 'EM_TREINAMENTO') return 'ACOMPANHAMENTO';
  if (['EM_ANALISE', 'EM_CONVERSAO', 'EM_CONFIGURACAO'].includes(etapa)) return 'EM_ANDAMENTO';
  return 'A_FAZER';
}
/** A coluna pedida combina com os marcos da implantação? Devolve o motivo quando não combina. */
export function colunaIncoerente(i: { modulo: string; virada_inicio_em?: Date | null; virada_fim_em?: Date | null }, para: string): string | null {
  if (i.modulo !== 'IMPLANTACAO' || para === 'CANCELADOS') return null;
  if (i.virada_fim_em && ['BACKLOG', 'A_FAZER', 'EM_ANDAMENTO'].includes(para)) return 'A loja já virou: a demanda fica em Acompanhamento e Treinamento ou depois.';
  if (i.virada_inicio_em && ['BACKLOG', 'A_FAZER'].includes(para)) return 'A virada já começou: a demanda fica em Em andamento ou depois.';
  if (!i.virada_fim_em && para === 'ACOMPANHAMENTO') return 'A loja ainda não virou. Use "Loja virada" na aba Virada para ir para Acompanhamento.';
  return null;
}

/**
 * Onboarding começou (Play na etapa Onboarding, item do roteiro marcado ou ficha salva pelo técnico):
 * o card passa sozinho para "Em andamento" (pedido da Jessica, 12/11/2026).
 * Só implantação nova, com técnico, ainda em BackLog/A fazer. Nunca puxa card de volta nem mexe em cancelado.
 */
export function colunaAoIniciarOnboarding(i: { modulo?: string | null; coluna?: string | null; status?: string | null; etapa_execucao?: string | null; tecnico_id?: string | null; data_assinatura?: Date | null }): 'EM_ANDAMENTO' | null {
  if (i.modulo !== 'IMPLANTACAO' || ehLegado(i) || !i.tecnico_id || i.status === 'CANCELADA') return null;
  return ['BACKLOG', 'A_FAZER'].includes(colunaDe(i)) ? 'EM_ANDAMENTO' : null;
}
/** Colunas liberadas antes de o onboarding terminar: "Em andamento" é onde o onboarding acontece. */
export const COLUNAS_ANTES_DO_ONBOARDING = ['BACKLOG', 'A_FAZER', 'EM_ANDAMENTO', 'CANCELADOS'];

// ─── Operação assistida: 5 dias úteis depois da loja virada (Fase 2) ─────
export const DIAS_ASSISTIDA = 5;
export const INICIO_ASSISTIDA = new Date('2026-10-03T03:00:00.000Z'); // viradas a partir de 03/10/2026
export const assistidaExigida = (i: { modulo: string; virada_fim_em?: Date | null; data_assinatura?: Date | null }) =>
  i.modulo === 'IMPLANTACAO' && !!i.virada_fim_em && i.virada_fim_em >= INICIO_ASSISTIDA && !ehLegado(i);
/** Os 5 dias úteis da operação assistida (YYYY-MM-DD, Brasília), a partir do dia útil seguinte à virada. */
export const diasAssistida = (viradaFim: Date) => Array.from({ length: DIAS_ASSISTIDA }, (_, k) => diaSP(somarDiasUteis(viradaFim, k + 1)));
export function statusAssistida(i: { modulo: string; virada_fim_em?: Date | null; data_assinatura?: Date | null }, feitos: { dia: string }[], agora = new Date()) {
  if (!assistidaExigida(i)) return null;
  const hoje = diaSP(agora), set = new Set(feitos.map(f => f.dia));
  const dias = diasAssistida(i.virada_fim_em!).map(dia => ({ dia, feito: set.has(dia), liberado: dia <= hoje }));
  const nFeitos = dias.filter(d => d.feito).length;
  return {
    dias, feitos: nFeitos, total: DIAS_ASSISTIDA, concluida: nFeitos >= DIAS_ASSISTIDA,
    pendentes: dias.filter(d => d.liberado && !d.feito).map(d => d.dia), // hoje ou atrasados
    proximo: dias.find(d => !d.feito && !d.liberado)?.dia || null,
  };
}
const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
const quandoSP = (d: Date) => d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' às');

// ─── Próximo passo e pré-requisitos de cada etapa (Fase 1 do plano de UX, 03/10/2026) ─────
// Uma regra só, usada pela faixa do card, pela linha do cartão no quadro e pelos bloqueios das rotas.

type DemandaPP = {
  modulo: string; tipo_base?: string | null; status?: string | null; coluna?: string | null; etapa_execucao?: string | null;
  tecnico_id?: string | null; data_assinatura?: Date | null; onboarding_concluido_em?: Date | null; coleta?: any;
  tela_suporte_arquivo_id?: string | null; virada_inicio_em?: Date | null; virada_fim_em?: Date | null;
  virada_agendada_para?: Date | null;
  aceite_status?: string | null;
};
type ItemPP = { grupo: string; titulo: string; feito: boolean };

// Itens do checklist que precisam estar feitos antes da virada (achados pelo título; se o card não tem o item, não trava).
const CRITICOS_INICIAR_VIRADA: { grupo: string; re: RegExp; nome: string; so?: string }[] = [
  { grupo: 'INSTALACAO', re: /certificado/i, nome: 'Configurar Uninfe e certificado digital' },
  { grupo: 'INSTALACAO', re: /backup|copy/i, nome: 'Configurar o backup (Copy) interno e externo' },
  { grupo: 'CONVERSAO', re: /^convers[aã]o dos dados/i, nome: 'Conversão dos dados', so: 'CONVERSAO' },
  { grupo: 'CONVERSAO', re: /^validar produtos/i, nome: 'Validar produtos convertidos', so: 'CONVERSAO' },
];
const CRITICOS_CONCLUIR_VIRADA: { grupo: string; re: RegExp; nome: string; so?: string }[] = [
  { grupo: 'INSTALACAO', re: /nota de sa[ií]da nfce|nfce em opera/i, nome: 'Emitir uma NFC-e de saída em operação' },
];

const fichaOk = (i: DemandaPP) => !!(i.coleta?.regime_tributario && i.coleta?.contato_nome);
const criticosPendentes = (lista: typeof CRITICOS_INICIAR_VIRADA, i: DemandaPP, itens: ItemPP[]) =>
  lista.filter(c => !c.so || i.tipo_base === c.so)
    .filter(c => { const it = itens.find(x => x.grupo === c.grupo && c.re.test(x.titulo)); return !!it && !it.feito; })
    .map(c => c.nome);

type TesteConv = { resultado: string };
/** Testes de conversão (Produtos, Clientes, Estoque...): na conversão, nenhum pode ficar pendente ou divergente antes da virada. */
export function pendenciasTestes(i: DemandaPP, testes?: TesteConv[]): string[] {
  if (i.tipo_base !== 'CONVERSAO' || !testes?.length) return [];
  const pend = testes.filter(t => t.resultado === 'PENDENTE').length, div = testes.filter(t => t.resultado === 'DIVERGENTE').length;
  return [...(pend ? [`Testes de conversão: ${pend} sem conferir`] : []), ...(div ? [`Testes de conversão: ${div} com divergência`] : [])];
}

/** O que falta para "Iniciar virada". Vazio = liberado. */
export function pendenciasIniciarVirada(i: DemandaPP, itens: ItemPP[], testes?: TesteConv[]): string[] {
  if (ehLegado(i)) return [];
  const p: string[] = [];
  if (!onboardingOk(i, itens)) p.push('Concluir o onboarding técnico (primeiro contato)');
  if (!fichaOk(i)) p.push('Ficha de coleta: regime tributário e contato principal');
  p.push(...criticosPendentes(CRITICOS_INICIAR_VIRADA, i, itens));
  p.push(...pendenciasTestes(i, testes));
  if (!i.tela_suporte_arquivo_id) p.push('Anexar a tela de liberação do Suporte');
  return p;
}

/** O que falta para "Loja virada". Vazio = liberado. */
export function pendenciasConcluirVirada(i: DemandaPP, itens: ItemPP[]): string[] {
  if (ehLegado(i)) return [];
  const p: string[] = [];
  if (!i.virada_inicio_em) p.push('Iniciar a virada');
  p.push(...criticosPendentes(CRITICOS_CONCLUIR_VIRADA, i, itens));
  return p;
}

/** O que falta para pedir a validação da supervisão (ir para "Concluído"). Vazio = liberado. */
export function pendenciasValidacao(i: DemandaPP, itens: ItemPP[], fases: { realizada_em: Date | null }[], correcoesAbertas: number, assistida?: { dia: string }[]): string[] {
  const p: string[] = [];
  const a = assistida ? statusAssistida(i, assistida) : null;
  if (a && !a.concluida) p.push(`Operação assistida: ${a.feitos} de ${a.total} dias checados`);
  if (i.modulo === 'SERVICO') {
    const s = itens.filter(x => x.grupo === 'SERVICO');
    if (s.some(x => !x.feito)) p.push(`Checklist do serviço: ${s.filter(x => x.feito).length} de ${s.length} itens`);
  } else {
    if (!i.virada_fim_em) p.push('Concluir a virada (Loja virada)');
    if (fases.length && fases.some(f => !f.realizada_em)) p.push(`Treinamento: ${fases.filter(f => f.realizada_em).length} de ${fases.length} fases realizadas`);
  }
  if (correcoesAbertas) p.push(`Resolver ${correcoesAbertas} correção(ões) aberta(s)`);
  return p;
}

export type ProximoPasso = {
  chave: 'CANCELADA' | 'FINALIZADA' | 'FINALIZAR' | 'VALIDAR' | 'DESIGNAR' | 'EXECUTAR' | 'ONBOARDING' | 'COLETA' | 'AGENDAR_VIRADA' | 'PREPARAR' | 'INICIAR_VIRADA' | 'CONCLUIR_VIRADA' | 'ASSISTIDA' | 'ASSISTIDA_ANDAMENTO' | 'TREINAMENTO' | 'CORRECOES' | 'PEDIR_VALIDACAO';
  titulo: string; detalhe?: string; quem: 'TECNICO' | 'GESTAO' | 'NINGUEM';
  aba?: string; etapa?: string; pendencias?: string[];
};

/** Próximo passo da demanda: o que fazer agora, quem faz, em qual aba e em qual etapa do cronômetro. */
export function proximoPasso(i: DemandaPP, itens: ItemPP[], fases: { realizada_em: Date | null }[], correcoesAbertas: number, extra: { assistida?: { dia: string }[]; agora?: Date; testes?: TesteConv[] } = {}): ProximoPasso {
  const col = colunaDe(i);
  if (i.status === 'CANCELADA' || col === 'CANCELADOS') return { chave: 'CANCELADA', titulo: 'Demanda cancelada', quem: 'NINGUEM' };
  if (col === 'FINALIZADO') return { chave: 'FINALIZADA', titulo: 'Demanda finalizada', quem: 'NINGUEM' };
  if (col === 'VALIDADO') return { chave: 'FINALIZAR', titulo: 'Validada: falta finalizar', quem: 'GESTAO',
    detalhe: i.aceite_status === 'ASSINADO' ? 'Termo de aceite assinado pelo cliente' : i.aceite_status === 'ENVIADO' ? 'Termo de aceite aguardando a assinatura do cliente' : i.aceite_status === 'RECUSADO' ? 'O cliente recusou o termo de aceite' : 'Termo de aceite ainda não enviado' };
  if (col === 'CONCLUIDO') return { chave: 'VALIDAR', titulo: 'Aguardando a validação da supervisão', quem: 'GESTAO' };
  if (!i.tecnico_id) return { chave: 'DESIGNAR', titulo: 'Designar o técnico responsável', quem: 'GESTAO' };
  const correcoes: ProximoPasso = { chave: 'CORRECOES', titulo: 'Resolver as correções', detalhe: `${correcoesAbertas} aberta(s)`, quem: 'TECNICO', aba: 'correcoes', etapa: 'CORRECAO' };
  const pedir: ProximoPasso = { chave: 'PEDIR_VALIDACAO', titulo: 'Pedir a validação da supervisão', detalhe: 'Tudo pronto do seu lado', quem: 'TECNICO' };
  if (i.modulo === 'SERVICO') {
    const s = itens.filter(x => x.grupo === 'SERVICO');
    if (s.some(x => !x.feito)) return { chave: 'EXECUTAR', titulo: 'Executar o serviço', detalhe: `${s.filter(x => x.feito).length} de ${s.length} itens do checklist`, quem: 'TECNICO', aba: 'checklist', etapa: 'INSTALACAO' };
    return correcoesAbertas ? correcoes : pedir;
  }
  const ob = itens.filter(x => x.grupo === 'ONBOARDING');
  if (!onboardingOk(i, itens)) return { chave: 'ONBOARDING', titulo: 'Primeiro contato com o cliente', detalhe: ob.length ? `${ob.filter(x => x.feito).length} de ${ob.length} itens do roteiro` : 'O roteiro é criado quando o técnico é designado', quem: 'TECNICO', aba: 'onboarding', etapa: 'ONBOARDING' };
  const etapaPrep = i.tipo_base === 'CONVERSAO' ? 'CONVERSAO' : 'INSTALACAO';
  if (!i.virada_inicio_em && !i.virada_fim_em) {
    if (!fichaOk(i) && !ehLegado(i)) return { chave: 'COLETA', titulo: 'Completar a ficha de coleta', detalhe: 'Faltam o regime tributário e/ou o contato principal', quem: 'TECNICO', aba: 'ficha', etapa: etapaPrep };
    if (!i.virada_agendada_para && !ehLegado(i)) return { chave: 'AGENDAR_VIRADA', titulo: 'Agendar a virada com o cliente', detalhe: 'Data e hora combinadas; o cliente recebe a data e um lembrete 1 dia antes', quem: 'TECNICO', aba: 'virada' };
    const agenda = i.virada_agendada_para ? `Virada agendada para ${quandoSP(i.virada_agendada_para)}` : null;
    const pend = pendenciasIniciarVirada(i, itens, extra.testes);
    if (pend.length) {
      const grupos = i.tipo_base === 'CONVERSAO' ? ['INSTALACAO', 'CONVERSAO'] : ['INSTALACAO'];
      const prep = itens.filter(x => grupos.includes(x.grupo));
      const soTela = pend.length === 1 && /Suporte/.test(pend[0]);
      const soTestes = pend.every(x => /^Testes de conversão/.test(x));
      return { chave: 'PREPARAR', titulo: 'Preparar a virada', detalhe: `${prep.filter(x => x.feito).length} de ${prep.length} itens de ${i.tipo_base === 'CONVERSAO' ? 'instalação e conversão' : 'instalação'}${agenda ? ` · ${agenda}` : ''}`, quem: 'TECNICO', aba: soTela ? 'virada' : soTestes ? 'testes' : 'checklist', etapa: etapaPrep, pendencias: pend };
    }
    return { chave: 'INICIAR_VIRADA', titulo: 'Iniciar a virada da loja', detalhe: agenda ? `Pré-requisitos completos · ${agenda}` : 'Pré-requisitos completos', quem: 'TECNICO', aba: 'virada', etapa: 'INSTALACAO' };
  }
  if (!i.virada_fim_em) {
    const pend = pendenciasConcluirVirada(i, itens);
    return { chave: 'CONCLUIR_VIRADA', titulo: 'Concluir a virada (Loja virada)', detalhe: pend.length ? undefined : 'Virada em andamento', quem: 'TECNICO', aba: pend.length ? 'checklist' : 'virada', etapa: 'INSTALACAO', pendencias: pend.length ? pend : undefined };
  }
  // Operação assistida corre junto com o treinamento: a checagem do dia vem primeiro.
  const a = statusAssistida(i, extra.assistida || [], extra.agora);
  if (a && a.pendentes.length) return { chave: 'ASSISTIDA', titulo: `Operação assistida: checagem ${a.pendentes.length > 1 ? `de ${a.pendentes.length} dias` : `de ${ddmm(a.pendentes[0])}`}`, detalhe: `${a.feitos} de ${a.total} dias checados (vendas, NFC-e e estoque)`, quem: 'TECNICO', aba: 'assistida', etapa: 'ASSISTIDA' };
  if (fases.length && fases.some(f => !f.realizada_em)) {
    const feitas = fases.filter(f => f.realizada_em).length;
    return { chave: 'TREINAMENTO', titulo: `Treinamento: fase ${feitas + 1} de ${fases.length}`, detalhe: `${feitas} de ${fases.length} fases realizadas`, quem: 'TECNICO', aba: 'treinamento', etapa: 'TREINAMENTO' };
  }
  if (correcoesAbertas) return correcoes;
  if (a && !a.concluida) return { chave: 'ASSISTIDA_ANDAMENTO', titulo: 'Operação assistida em andamento', detalhe: `${a.feitos} de ${a.total} dias checados${a.proximo ? ` · próxima checagem ${ddmm(a.proximo)}` : ''}`, quem: 'TECNICO', aba: 'assistida' };
  return pedir;
}

// ─── Fase 3: tarefas do cliente, saúde do card e passagem ao suporte ─────

/** O que a loja entrega no começo da implantação (editável em Configurações). Pedido da Jessica em 26/10/2026. */
export const TAREFAS_CLIENTE_PADRAO = [
  'Certificado digital A1 (arquivo .pfx); a senha o técnico pega por telefone',
  'Código CSC da NFC-e',
  'Dados do contador',
  'Regime tributário',
  'Inscrição estadual',
];
/** Lista antiga (até 26/10/2026): configuração salva igual a ela passa a usar a nova. */
export const TAREFAS_CLIENTE_ANTIGAS = [
  'Certificado digital A1 (arquivo .pfx); a senha o técnico pega por telefone',
  'XMLs das notas de entrada e saída do último mês',
  'Lista de quem vai usar o sistema (nome e função)',
];
/** Pedida pelo técnico depois do primeiro contato (não entra no pedido inicial). */
export const TAREFA_LISTA_USUARIOS = 'Lista de quem vai usar o sistema';

export type CampoTarefa = { key: string; label: string; tipo?: 'texto' | 'email' | 'opcoes'; opcoes?: string[]; obrigatorio?: boolean };
export type FormularioTarefa = {
  descricao: string;
  exige_arquivo: boolean;
  detalhe?: string; // vai entre parênteses na mensagem do WhatsApp
  campos?: CampoTarefa[]; // formulário de campos fixos
  lista?: CampoTarefa[]; // uma linha por pessoa (ex.: nome e função)
  /** Copia a resposta para a ficha de coleta (só preenche o que está vazio). */
  coleta?: (v: Record<string, string>, linhas: Record<string, string>[]) => Record<string, string | number>;
};
const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
/** Itens com formulário próprio na página do cliente, achados pelo título. Título fora daqui: resposta livre ou arquivo. */
export const FORMULARIOS_TAREFA: Record<string, FormularioTarefa> = {
  'certificado digital a1 (arquivo .pfx); a senha o tecnico pega por telefone': {
    descricao: 'Envie o arquivo .pfx. Não escreva a senha aqui: o técnico pega com você por telefone.', exige_arquivo: true,
  },
  'codigo csc da nfc-e': {
    descricao: 'Código de segurança para emitir NFC-e. Se não tiver, peça ao seu contador ou gere no portal da SEFAZ.', exige_arquivo: false,
    campos: [{ key: 'csc_id', label: 'ID do CSC (ex.: 000001)', obrigatorio: true }, { key: 'csc', label: 'Código CSC', obrigatorio: true }],
    coleta: v => ({ csc: `ID ${v.csc_id} · CSC ${v.csc}` }),
  },
  'dados do contador': {
    descricao: 'Quem cuida da contabilidade da loja.', exige_arquivo: false, detalhe: 'nome, CPF ou CNPJ, CRC e e-mail',
    campos: [
      { key: 'nome', label: 'Nome do contador ou do escritório', obrigatorio: true },
      { key: 'documento', label: 'CPF ou CNPJ', obrigatorio: true },
      { key: 'crc', label: 'CRC', obrigatorio: true },
      { key: 'email', label: 'E-mail', tipo: 'email', obrigatorio: true },
    ],
    coleta: v => ({ contabilidade_nome: v.nome, contabilidade_contato: `CPF/CNPJ ${v.documento} · CRC ${v.crc}`, contabilidade_email: v.email }),
  },
  'regime tributario': {
    descricao: 'Se tiver dúvida, o seu contador sabe.', exige_arquivo: false, detalhe: 'Simples Nacional, Lucro Presumido, Lucro Real ou MEI',
    campos: [{ key: 'regime', label: 'Regime tributário', tipo: 'opcoes', opcoes: ['Simples Nacional', 'Lucro Presumido', 'Lucro Real', 'MEI'], obrigatorio: true }],
    coleta: v => ({ regime_tributario: v.regime }),
  },
  'inscricao estadual': {
    descricao: 'Número da inscrição estadual da loja (está no cartão do CNPJ ou com o contador).', exige_arquivo: false,
    campos: [{ key: 'ie', label: 'Inscrição estadual', obrigatorio: true }],
    coleta: v => ({ inscricao_estadual: v.ie }),
  },
  [semAcento(TAREFA_LISTA_USUARIOS)]: {
    descricao: 'Uma linha por pessoa. Cada uma recebe o próprio acesso ao sistema.', exige_arquivo: false, detalhe: 'nome e função de cada pessoa',
    lista: [{ key: 'nome', label: 'Nome', obrigatorio: true }, { key: 'funcao', label: 'Função (ex.: caixa, balconista, gerente)', obrigatorio: true }],
    coleta: (_v, linhas) => ({ usuarios: linhas.length, treinamento_pessoas: linhas.map(l => `${l.nome} (${l.funcao})`).join(', ') }),
  },
};
export const formularioDaTarefa = (titulo: string): FormularioTarefa | null => FORMULARIOS_TAREFA[semAcento(titulo)] || null;

/**
 * Confere a resposta do cliente num item com formulário e monta o texto que a equipe lê (um campo por linha).
 * Devolve o erro para o cliente quando falta algo.
 */
export function respostaDoFormulario(f: FormularioTarefa, valores: Record<string, unknown> = {}, linhas: Record<string, unknown>[] = []):
  { erro: string } | { texto: string; coleta: Record<string, string | number> } {
  const limpo = (x: unknown) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (f.campos) {
    const v: Record<string, string> = {};
    for (const c of f.campos) {
      v[c.key] = limpo(valores[c.key]);
      if (c.obrigatorio && !v[c.key]) return { erro: `Preencha: ${c.label}.` };
      if (c.tipo === 'opcoes' && v[c.key] && !c.opcoes?.includes(v[c.key])) return { erro: `Escolha uma opção em: ${c.label}.` };
      if (c.tipo === 'email' && v[c.key] && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v[c.key])) return { erro: 'Confira o e-mail.' };
    }
    return { texto: f.campos.map(c => `${c.label}: ${v[c.key] || '—'}`).join('\n'), coleta: f.coleta ? f.coleta(v, []) : {} };
  }
  if (f.lista) {
    const ls = linhas.slice(0, 60).map(l => Object.fromEntries(f.lista!.map(c => [c.key, limpo(l?.[c.key])]))).filter(l => Object.values(l).some(Boolean));
    if (!ls.length) return { erro: 'Adicione pelo menos uma pessoa.' };
    const falta = ls.find(l => f.lista!.some(c => c.obrigatorio && !l[c.key]));
    if (falta) return { erro: `Preencha ${f.lista.map(c => c.label.split(' (')[0].toLowerCase()).join(' e ')} de todas as linhas.` };
    return { texto: ls.map((l, k) => `${k + 1}. ${f.lista!.map(c => l[c.key]).join(' · ')}`).join('\n'), coleta: f.coleta ? f.coleta({}, ls) : {} };
  }
  return { erro: 'Este item não tem formulário.' };
}
export const PRAZO_TAREFA_CLIENTE_DIAS_UTEIS = 3;
export const MAX_LEMBRETES_TAREFA = 3; // depois do aviso inicial; acabou, a supervisão é avisada
/** Espera "Cliente" aberta sozinha por tarefa vencida: começa com este texto (para fechar sozinha também). */
export const MOTIVO_ESPERA_TAREFA = 'Tarefa do cliente vencida';

export type Saude = { nivel: 'VERDE' | 'AMARELO' | 'VERMELHO'; motivos: string[] };
/**
 * Saúde do card: soma prazo, tempo sem trabalho, esperas, correções graves e tarefas do cliente vencidas.
 * Só vale para quem está em execução (Concluído, Validado, Finalizado e Cancelado ficam verdes).
 */
export function saudeDoCard(p: {
  coluna: string; sla?: { situacao: string } | null; tecnico_id?: string | null; designado_em?: Date | null; data_assinatura?: Date | null;
  ultima_sessao?: Date | null; esperas_abertas: { inicio: Date }[]; correcoes_altas: number; tarefas_vencidas: number;
}, agora = new Date()): Saude {
  if (['CONCLUIDO', 'VALIDADO', 'FINALIZADO', 'CANCELADOS'].includes(p.coluna)) return { nivel: 'VERDE', motivos: [] };
  const verm: string[] = [], amar: string[] = [];
  const dias = (d?: Date | null) => (d ? Math.floor((agora.getTime() - d.getTime()) / 864e5) : 0);
  if (p.sla?.situacao === 'ESTOURADO') verm.push('Prazo estourado');
  else if (p.sla?.situacao === 'EM_RISCO') amar.push('Prazo em risco');
  if (p.correcoes_altas) verm.push(`${p.correcoes_altas} correção(ões) grave(s) aberta(s)`);
  if (!p.tecnico_id) { if (dias(p.data_assinatura) >= 1) amar.push(`Sem técnico há ${dias(p.data_assinatura)} dia(s)`); }
  else if (!p.esperas_abertas.length) {
    const parado = dias(p.ultima_sessao && p.designado_em ? (p.ultima_sessao > p.designado_em ? p.ultima_sessao : p.designado_em) : p.ultima_sessao || p.designado_em);
    if (parado >= 5) verm.push(`Ninguém trabalhou há ${parado} dias`);
    else if (parado >= 3) amar.push(`Ninguém trabalhou há ${parado} dias`);
  }
  const espera = p.esperas_abertas.reduce((m, e) => Math.max(m, dias(e.inicio)), 0);
  if (espera >= 2) amar.push(`Parada em espera há ${espera} dias`);
  if (p.tarefas_vencidas) amar.push(`${p.tarefas_vencidas} tarefa(s) do cliente vencida(s)`);
  return verm.length ? { nivel: 'VERMELHO', motivos: [...verm, ...amar] } : amar.length ? { nivel: 'AMARELO', motivos: amar } : { nivel: 'VERDE', motivos: [] };
}

/** Resumo que o suporte lê antes de atender o cliente (montado na validação). Sem dados financeiros. */
export function montarResumoSuporte(p: {
  imp: { cliente_razao_social: string; modulo: string; tipo_base?: string | null; sistema_anterior?: string | null; tipo_servico?: string | null; data_assinatura?: Date | null; virada_fim_em?: Date | null; tecnico_nome?: string | null; coleta?: any };
  observacoes: { texto: string; autor_nome?: string | null }[]; correcoes: { titulo: string; situacao: string }[]; campos: { key: string; label: string }[];
}): string {
  const i = p.imp, c = i.coleta || {};
  const data = (d?: Date | null) => (d ? d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—');
  const linhas: string[] = [];
  linhas.push(i.modulo === 'SERVICO'
    ? `Serviço: ${(i.tipo_servico && TIPOS_SERVICO[i.tipo_servico]?.label) || 'outro'} · assinado em ${data(i.data_assinatura)} · técnico ${i.tecnico_nome || '—'}`
    : `Implantação ${i.tipo_base === 'BANCO_ZERADO' ? 'banco zerado' : `conversão${i.sistema_anterior ? ` de ${i.sistema_anterior}` : ''}`} · virada em ${data(i.virada_fim_em)} · técnico ${i.tecnico_nome || '—'}`);
  if (c.decisor_nome || c.decisor_telefone) linhas.push(`Decisor: ${[c.decisor_nome, c.decisor_telefone].filter(Boolean).join(' · ')}`);
  if (c.contato_nome || c.contato_telefone) linhas.push(`Contato do dia a dia: ${[c.contato_nome, c.contato_telefone].filter(Boolean).join(' · ')}`);
  const respostas = p.campos.filter(f => c[f.key] && !['contato_nome', 'contato_telefone', 'decisor_nome', 'decisor_telefone'].includes(f.key)).map(f => `${f.label}: ${String(c[f.key]).slice(0, 200)}`);
  if (respostas.length) linhas.push('', 'Como a loja trabalha:', ...respostas.map(r => `• ${r}`));
  if (p.correcoes.length) linhas.push('', 'Correções feitas na implantação:', ...p.correcoes.map(o => `• ${o.titulo}${o.situacao !== 'RESOLVIDA' ? ' (em aberto)' : ''}`));
  if (p.observacoes.length) linhas.push('', 'Observações da equipe:', ...p.observacoes.map(o => `• ${o.texto.replace(/\s+/g, ' ').slice(0, 300)}${o.autor_nome ? ` (${o.autor_nome.split(' ')[0]})` : ''}`));
  return linhas.join('\n');
}

// ─── Portal completo (05/10/2026): prazo pausado na espera do cliente e indicadores ─────

type EsperaPrazo = { tipo: string; inicio: Date; fim?: Date | null };
/** Esperas que pausam o prazo do técnico: o cliente no meio do trabalho e os pré-requisitos para começar. */
export const TIPOS_ESPERA_CLIENTE = ['CLIENTE', 'PRE_REQUISITO'];
/**
 * Tempo em que a demanda ficou esperando o CLIENTE (abertas contam até agora). Esse tempo não conta contra o técnico.
 * Esperas que se sobrepõem (pré-requisito e tarefa vencida ao mesmo tempo) contam uma vez só.
 */
export function msEsperaCliente(esperas: EsperaPrazo[], agora = new Date()): number {
  const ints = esperas.filter(e => TIPOS_ESPERA_CLIENTE.includes(e.tipo)).map(e => ({ inicio: e.inicio, fim: e.fim || agora }));
  return unirIntervalos(ints).reduce((t, i) => t + Math.max(0, i.fim.getTime() - i.inicio.getTime()), 0);
}
/** Pré-requisito do cliente ainda pendente: o prazo da demanda não começou. */
export const aguardandoPreRequisito = (esperas: EsperaPrazo[]) => esperas.some(e => e.tipo === 'PRE_REQUISITO' && !e.fim);
/** Situação do prazo já com a espera do cliente descontada e os pré-requisitos considerados. */
export function slaDaDemanda(inicio: Date | null | undefined, prazo: Date | null | undefined, esperas: EsperaPrazo[], concluido?: Date | null, agora = new Date()): SituacaoSla | null {
  const ate = concluido || agora;
  return situacaoSla(inicio, prazoAjustado(prazo, esperas, ate), concluido, agora, { pausaMs: msEsperaCliente(esperas, ate), aguardandoInicio: !concluido && aguardandoPreRequisito(esperas) });
}

/**
 * Pré-requisitos (30/10/2026, pedido da Jessica): itens do cliente sem os quais o técnico não consegue começar
 * (equipamento, certificado, contador). Enquanto faltar algum, o prazo não começa: a espera PRE_REQUISITO vai da
 * assinatura até a entrega do último item, e o prazo é somado com esse tempo (começa do zero na entrega).
 * Cliente devolveu errado (item volta a pendente): a espera reabre.
 */
export const PRE_REQUISITO_PADRAO = /certificado|equipament|computador|contador|contabil/i;
export const MOTIVO_PRE_REQUISITO = 'Pré-requisitos do cliente';
export function esperaPreRequisito(inicioDemanda: Date, tarefas: { titulo: string; status: string; enviada_em?: Date | null; concluida_em?: Date | null }[], agora = new Date()) {
  if (!tarefas.length) return null;
  const pendentes = tarefas.filter(t => t.status === 'PENDENTE');
  const entregas = tarefas.map(t => (t.enviada_em || t.concluida_em || agora).getTime());
  const fim = pendentes.length ? null : new Date(Math.max(inicioDemanda.getTime(), ...entregas));
  return { inicio: inicioDemanda, fim, motivo: `${MOTIVO_PRE_REQUISITO}: ${(pendentes.length ? pendentes : tarefas).map(t => t.titulo).join('; ')}`.slice(0, 1000), pendentes: pendentes.map(t => t.titulo) };
}
/** Prazo com a espera do cliente somada: o relógio do técnico pausa enquanto a loja não entrega o que precisa. */
export function prazoAjustado(prazo: Date | null | undefined, esperas: EsperaPrazo[], agora = new Date()): Date | null {
  if (!prazo) return null;
  return new Date(prazo.getTime() + msEsperaCliente(esperas, agora));
}

/**
 * Alerta de prazo da demanda no sino (Alertas): mesma régua do portal.
 * Fica de fora o que entrou antes do recomeço do portal (02/10/2026), o que está em coluna
 * final ou cancelado e a etapa já feita no portal (virada_fim_em / concluida_fila_em) ou no
 * fluxo antigo (data_instalacao / data_conclusao). A espera do cliente pausa o prazo.
 * Avisa a partir de `antecedenciaDias` antes do prazo; depois dele, é atrasada.
 */
export function alertaPrazoDemanda(i: any, esperas: EsperaPrazo[], agora = new Date(), antecedenciaDias = 3):
  { oque: string; alvo: Date; dias: number; atrasada: boolean } | null {
  if (i.status === 'CANCELADA' || !i.data_assinatura || new Date(i.data_assinatura) < CORTE_PORTAL) return null;
  if (['CONCLUIDO', 'VALIDADO', 'FINALIZADO', 'CANCELADOS'].includes(colunaDe(i))) return null;
  const servico = i.modulo === 'SERVICO';
  const viradaFeita = !!(i.data_instalacao || i.virada_fim_em);
  const fimFeito = !!(i.data_conclusao || i.concluida_fila_em);
  let oque: string, prazo: Date | null = null;
  if (!servico && !viradaFeita && i.prazo_virada) { oque = 'virada/instalação'; prazo = new Date(i.prazo_virada); }
  else if (!fimFeito && i.prazo_finalizacao) { oque = servico ? 'conclusão do serviço' : 'finalização'; prazo = new Date(i.prazo_finalizacao); }
  else return null;
  if (aguardandoPreRequisito(esperas)) return null; // prazo ainda não começou
  const alvo = prazoAjustado(prazo, esperas, agora)!;
  const dias = Math.ceil((alvo.getTime() - agora.getTime()) / 864e5);
  if (dias > antecedenciaDias) return null;
  return { oque, alvo, dias, atrasada: dias < 0 };
}

/** Metas dos indicadores (editáveis em Configurações). */
export type MetasIndicadores = {
  virada_conversao_dias: number; virada_zerado_dias: number; viradas_no_prazo_pct: number;
  retrabalho_por_virada: number; horas_por_implantacao: number; satisfacao_min: number; remarcacoes_max: number;
};
export const METAS_PADRAO: MetasIndicadores = {
  virada_conversao_dias: 15, virada_zerado_dias: 10, viradas_no_prazo_pct: 90,
  retrabalho_por_virada: 1, horas_por_implantacao: 20, satisfacao_min: 4.5, remarcacoes_max: 2,
};

export type ViradaInd = { tecnico_id: string | null; tecnico_nome: string | null; tipo_base: string | null; data_assinatura: Date | null; virada_fim_em: Date; prazo_virada: Date | null; esperas: EsperaPrazo[] };
/** Números das viradas de um período: tempo médio até a virada (dias corridos, sem a espera do cliente) e % no prazo. */
export function indicadoresViradas(viradas: ViradaInd[]) {
  const dias = (v: ViradaInd) => v.data_assinatura ? Math.max(0, (v.virada_fim_em.getTime() - v.data_assinatura.getTime() - msEsperaCliente(v.esperas, v.virada_fim_em)) / 864e5) : null;
  const media = (xs: (number | null)[]) => { const ok = xs.filter((x): x is number => x != null); return ok.length ? Math.round((ok.reduce((a, b) => a + b, 0) / ok.length) * 10) / 10 : null; };
  const comPrazo = viradas.filter(v => v.prazo_virada);
  const noPrazo = comPrazo.filter(v => v.virada_fim_em <= prazoAjustado(v.prazo_virada, v.esperas, v.virada_fim_em)!);
  return {
    total: viradas.length,
    dias_conversao: media(viradas.filter(v => v.tipo_base === 'CONVERSAO').map(dias)),
    dias_zerado: media(viradas.filter(v => v.tipo_base === 'BANCO_ZERADO').map(dias)),
    no_prazo_pct: comPrazo.length ? Math.round((noPrazo.length / comPrazo.length) * 100) : null,
  };
}
