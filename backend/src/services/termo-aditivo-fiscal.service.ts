/**
 * Termo aditivo do Pacote de Arquivos Fiscais: monta o PDF a partir da venda confirmada e guarda nos
 * documentos do cliente (tipo CONTRATO). Uma vez por venda: se já existe, devolve o mesmo documento.
 */
import type { PrismaClient } from '@prisma/client';
import {
  PREFIXO_TERMO_FISCAL, gerarTermoAditivoFiscalPdf, nomeArquivoTermoFiscal, numeroTermo, proximoNumeroTermo,
} from '@/lib/termo-aditivo-fiscal-pdf';

const marcaVenda = (vendaId: string) => `[venda:${vendaId}]`;
// Cópia assinada devolvida pelo cliente. Marca diferente de propósito: não pode casar com `[venda:`.
const marcaAssinado = (vendaId: string) => `[assinado:${vendaId}]`;
export const PREFIXO_TERMO_ASSINADO = 'Termo_Assinado_Fiscal_';

export interface TermoFiscalResultado {
  documento_id: string;
  cliente_id: string;
  nome: string;
  numero: string;
  ja_existia: boolean;
}

export async function termoFiscalDaVenda(prisma: PrismaClient, vendaId: string) {
  const v = await prisma.vendaAdicional.findUnique({ where: { id: vendaId }, select: { cliente_id: true } });
  if (!v) return null;
  return prisma.clienteDocumento.findFirst({
    where: { cliente_id: v.cliente_id, descricao: { contains: marcaVenda(vendaId) } },
    select: { id: true, nome: true, cliente_id: true },
  });
}

export async function gerarTermoFiscalDaVenda(
  prisma: PrismaClient,
  vendaId: string,
  user?: { id?: string; nome?: string } | null,
): Promise<TermoFiscalResultado> {
  const venda: any = await prisma.vendaAdicional.findUnique({
    where: { id: vendaId },
    include: { cliente: true, parceiro: { select: { categoria: true } } },
  });
  if (!venda) throw new Error('Venda não encontrada.');
  if (venda.parceiro?.categoria !== 'FISCAL') throw new Error('O termo aditivo é só do Pacote de Arquivos Fiscais.');
  if (!venda.autorizador_nome || !venda.autorizador_cpf) throw new Error('Falta o nome completo e o CPF de quem autorizou.');

  const existente = await termoFiscalDaVenda(prisma, vendaId);
  if (existente) {
    const m = new RegExp(`^${PREFIXO_TERMO_FISCAL}(\\d+)_(\\d{4})`).exec(existente.nome);
    return {
      documento_id: existente.id, cliente_id: existente.cliente_id, nome: existente.nome,
      numero: m ? numeroTermo(Number(m[1]), Number(m[2])) : '', ja_existia: true,
    };
  }

  const cli = venda.cliente || {};
  // Data do termo: confirmação (Indicações) ou aceite (Kanban de serviços), senão hoje.
  const data: Date = venda.data_confirmacao || venda.aceite_em || new Date();
  const ano = Number(data.toLocaleDateString('pt-BR', { year: 'numeric', timeZone: 'America/Sao_Paulo' }));
  const anteriores = await prisma.clienteDocumento.findMany({
    where: { nome: { startsWith: PREFIXO_TERMO_FISCAL } },
    select: { nome: true },
  });
  const numero = proximoNumeroTermo(anteriores.map(a => a.nome), ano);
  const razao = (cli.razao_social || cli.nome || cli.empresa || 'Cliente').trim();
  const valor = Number(venda.acrescimo_mensal || venda.valor_venda || 0);
  if (!(valor > 0)) throw new Error('A venda está sem o valor mensal do serviço.');

  const pdf = await gerarTermoAditivoFiscalPdf({
    numero, ano, data,
    razao_social: razao,
    cnpj: cli.cnpj,
    endereco: cli.endereco, numero_endereco: cli.numero_end, bairro: cli.bairro,
    cidade: cli.cidade, estado: cli.estado, cep: cli.cep,
    valor_mensal: valor,
    dia_pagamento: cli.dia_vencimento,
    autorizador_nome: venda.autorizador_nome,
    autorizador_cpf: venda.autorizador_cpf,
  });

  const nome = nomeArquivoTermoFiscal(numero, ano, razao);
  const doc = await prisma.clienteDocumento.create({
    data: {
      cliente_id: venda.cliente_id,
      nome,
      tipo: 'CONTRATO',
      mime_type: 'application/pdf',
      tamanho: pdf.length,
      conteudo: pdf,
      descricao: `Termo aditivo ${numeroTermo(numero, ano)} · Pacote de Arquivos Fiscais · autorizado por ${venda.autorizador_nome} (CPF ${venda.autorizador_cpf}) ${marcaVenda(vendaId)}`,
      enviado_por: user?.id || null,
      enviado_por_nome: user?.nome || 'CRM (automático)',
    },
    select: { id: true },
  });
  return { documento_id: doc.id, cliente_id: venda.cliente_id, nome, numero: numeroTermo(numero, ano), ja_existia: false };
}

export interface TermoFiscalLinha {
  venda_id: string;
  cliente_id: string;
  cliente: string;
  numero: string;
  documento_id: string;
  nome: string;
  gerado_em: Date;
  valor_mensal: number | null;
  vendedor_nome: string | null;
  autorizador_nome: string | null;
  etapa: string | null;
  status: string | null;
  assinado: { documento_id: string; nome: string; em: Date; por: string | null } | null;
}

/**
 * Termos aditivos fiscais gerados, com a situação da assinatura. Mostrados na aba de termos aditivos
 * do módulo Contratos; NÃO são ContratoComercial (não contam como contrato novo, só como cross-sell).
 */
export async function listarTermosFiscais(prisma: PrismaClient): Promise<TermoFiscalLinha[]> {
  const docs = await prisma.clienteDocumento.findMany({
    where: { OR: [{ nome: { startsWith: PREFIXO_TERMO_FISCAL } }, { nome: { startsWith: PREFIXO_TERMO_ASSINADO } }] },
    select: { id: true, nome: true, descricao: true, cliente_id: true, created_at: true, enviado_por_nome: true },
    orderBy: { created_at: 'desc' },
  });
  const assinados = new Map<string, (typeof docs)[number]>();
  for (const d of docs) {
    const m = /\[assinado:([^\]]+)\]/.exec(d.descricao || '');
    if (m && !assinados.has(m[1])) assinados.set(m[1], d); // mais novo primeiro
  }
  const termos = docs
    .map(d => ({ d, venda: /\[venda:([^\]]+)\]/.exec(d.descricao || '')?.[1] }))
    .filter((x): x is { d: (typeof docs)[number]; venda: string } => !!x.venda && x.d.nome.startsWith(PREFIXO_TERMO_FISCAL));
  const vendas = await prisma.vendaAdicional.findMany({
    where: { id: { in: termos.map(t => t.venda) } },
    select: {
      id: true, acrescimo_mensal: true, valor_venda: true, vendedor_nome: true, autorizador_nome: true, etapa: true, status: true,
      cliente: { select: { razao_social: true, nome_fantasia: true, nome: true } },
    },
  });
  const porId = new Map(vendas.map(v => [v.id, v]));
  return termos.map(({ d, venda }) => {
    const v: any = porId.get(venda);
    const m = new RegExp(`^${PREFIXO_TERMO_FISCAL}(\\d+)_(\\d{4})`).exec(d.nome);
    const a = assinados.get(venda);
    return {
      venda_id: venda, cliente_id: d.cliente_id,
      cliente: (v?.cliente?.razao_social || v?.cliente?.nome_fantasia || v?.cliente?.nome || '').trim(),
      numero: m ? numeroTermo(Number(m[1]), Number(m[2])) : '',
      documento_id: d.id, nome: d.nome, gerado_em: d.created_at,
      valor_mensal: v ? Number(v.acrescimo_mensal || v.valor_venda || 0) || null : null,
      vendedor_nome: v?.vendedor_nome ?? null, autorizador_nome: v?.autorizador_nome ?? null,
      etapa: v?.etapa ?? null, status: v?.status ?? null,
      assinado: a ? { documento_id: a.id, nome: a.nome, em: a.created_at, por: a.enviado_por_nome } : null,
    };
  });
}

/** Guarda a cópia assinada do termo (PDF ou foto) na ficha do cliente, ligada à venda. */
export async function guardarTermoAssinado(
  prisma: PrismaClient,
  vendaId: string,
  arquivo: { conteudo: Buffer; mime_type: string },
  user?: { id?: string; nome?: string } | null,
) {
  const termo = await termoFiscalDaVenda(prisma, vendaId);
  if (!termo) throw new Error('Esta venda ainda não tem termo aditivo gerado.');
  const ext = arquivo.mime_type === 'application/pdf' ? 'pdf' : (arquivo.mime_type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
  const base = termo.nome.slice(PREFIXO_TERMO_FISCAL.length).replace(/\.pdf$/i, '');
  const m = /^(\d+)_(\d{4})/.exec(base);
  const nome = `${PREFIXO_TERMO_ASSINADO}${base}.${ext}`;
  return prisma.clienteDocumento.create({
    data: {
      cliente_id: termo.cliente_id, nome, tipo: 'CONTRATO', mime_type: arquivo.mime_type,
      tamanho: arquivo.conteudo.length, conteudo: arquivo.conteudo,
      descricao: `Termo aditivo ${m ? numeroTermo(Number(m[1]), Number(m[2])) : ''} ASSINADO pelo cliente · Pacote de Arquivos Fiscais ${marcaAssinado(vendaId)}`,
      enviado_por: user?.id || null, enviado_por_nome: user?.nome || null,
    },
    select: { id: true, nome: true, created_at: true },
  });
}
