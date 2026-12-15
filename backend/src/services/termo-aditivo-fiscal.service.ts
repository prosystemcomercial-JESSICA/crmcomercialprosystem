/**
 * Termo aditivo do Pacote de Arquivos Fiscais: monta o PDF a partir da venda confirmada e guarda nos
 * documentos do cliente (tipo CONTRATO). Uma vez por venda: se já existe, devolve o mesmo documento.
 */
import type { PrismaClient } from '@prisma/client';
import {
  PREFIXO_TERMO_FISCAL, gerarTermoAditivoFiscalPdf, nomeArquivoTermoFiscal, numeroTermo, proximoNumeroTermo,
} from '@/lib/termo-aditivo-fiscal-pdf';

const marcaVenda = (vendaId: string) => `[venda:${vendaId}]`;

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
  const data: Date = venda.data_confirmacao || new Date();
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
