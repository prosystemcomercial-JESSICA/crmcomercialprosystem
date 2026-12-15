/**
 * Termo Aditivo do Pacote de Arquivos Fiscais (geração de arquivo fiscal no SOLUTION - FRENTE DE LOJA).
 *
 * Reproduz o modelo que a Prosystem preenchia à mão (pasta "PAC ARQUIVOS FISCAIS", ex.: termo 10/2025
 * da DROGARIA LUCIFARMA), com a mesma identidade visual do contrato. Campos variáveis:
 *   • número do termo (sequencial no ano: 01/2026, 02/2026...)   • data do termo (data da confirmação)
 *   • razão social, endereço e CNPJ do CONTRATANTE              • valor mensal (nº + extenso)
 *   • dia do pagamento                                         • quem autorizou (nome completo + CPF)
 * Pedido da Jessica (15/12/2026): ao confirmar a venda com nome e CPF de quem autorizou, o termo
 * vai pronto para os documentos (contrato) do cliente.
 */
import { fmtBRL } from '@/routes/contratos-comerciais';
import { CONTRATADA, FONTS, MARGEM_X, PdfPrinterRef, buildFooter, buildHeader, capExt } from '@/lib/contrato-pdf';

const SOFTWARE = 'SOLUTION - FRENTE DE LOJA';
export const PREFIXO_TERMO_FISCAL = 'Termo_Aditivo_Fiscal_';

export interface TermoFiscalDados {
  numero: number;
  ano: number;
  data: Date;
  razao_social: string;
  cnpj?: string | null;
  endereco?: string | null;
  numero_endereco?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  estado?: string | null;
  cep?: string | null;
  valor_mensal: number;
  dia_pagamento?: number | null;
  autorizador_nome: string;
  autorizador_cpf: string;
}

export function numeroTermo(numero: number, ano: number): string {
  return `${String(numero).padStart(2, '0')}/${ano}`;
}

/** Nome do arquivo guardado na ficha: "Termo_Aditivo_Fiscal_01_2026 DROGARIA X LTDA.pdf". */
export function nomeArquivoTermoFiscal(numero: number, ano: number, razao: string): string {
  const limpo = (razao || 'CLIENTE').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
  return `${PREFIXO_TERMO_FISCAL}${String(numero).padStart(2, '0')}_${ano} ${limpo}.pdf`;
}

/**
 * Primeiro número de cada ano. Em 2026 os termos 01 a 11 foram feitos à mão, fora do CRM;
 * a Jessica pediu (15/12/2026) que o sistema comece no 12/2026.
 */
export const PRIMEIRO_NUMERO_DO_ANO: Record<number, number> = { 2026: 12 };

/** Próximo número do ano a partir dos nomes dos termos já guardados. */
export function proximoNumeroTermo(nomesExistentes: string[], ano: number): number {
  let max = (PRIMEIRO_NUMERO_DO_ANO[ano] ?? 1) - 1;
  const re = new RegExp(`^${PREFIXO_TERMO_FISCAL}(\\d+)_${ano}\\b`);
  for (const n of nomesExistentes) {
    const m = re.exec(n || '');
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max + 1;
}

export function enderecoTermo(d: Pick<TermoFiscalDados, 'endereco' | 'numero_endereco' | 'bairro' | 'cidade' | 'estado' | 'cep'>): string {
  return [
    d.endereco,
    d.numero_endereco ? `N° ${d.numero_endereco}` : '',
    d.bairro,
    d.cidade,
    d.estado,
    d.cep ? `CEP: ${d.cep}` : '',
  ].filter(Boolean).join(', ').toUpperCase();
}

function dataExtenso(d: Date): string {
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' });
}

const S = {
  h1: { fontSize: 12, bold: true, alignment: 'center' as const, margin: [0, 0, 0, 14] as [number, number, number, number] },
  clausula: { fontSize: 10.5, bold: true, margin: [0, 10, 0, 4] as [number, number, number, number] },
  p: { fontSize: 10, alignment: 'justify' as const, margin: [0, 0, 0, 6] as [number, number, number, number], lineHeight: 1.25 },
};
const par = (text: any) => ({ text, style: 'p' });
const b = (text: string) => ({ text, bold: true });

/** Gera o termo aditivo e devolve o PDF. */
export function gerarTermoAditivoFiscalPdf(d: TermoFiscalDados): Promise<Buffer> {
  const num = numeroTermo(d.numero, d.ano);
  const valor = d.valor_mensal;
  const dia = String(d.dia_pagamento && d.dia_pagamento >= 1 && d.dia_pagamento <= 31 ? d.dia_pagamento : 5).padStart(2, '0');
  const content: any[] = [
    { text: `TERMO ADITIVO AO CONTRATO DE CONCESSÃO DE USO Nº ${num}`, style: 'h1' },
    par(`Pelo presente instrumento particular de Termo Aditivo ao Contrato de Concessão de Uso n. ${num}, ` +
      `celebrado no dia ${dataExtenso(d.data)}, as partes abaixo denominadas:`),
    par([b(`${CONTRATADA.razao},`), ' com sede à ', b(CONTRATADA.sede), ', inscrita no ', b('CNPJ'), ' sob o ',
      b(`N.º ${CONTRATADA.cnpj}`), ', aqui denominado como ', b('CONTRATADA'), ', e de outro lado como ', b('CONTRATANTE:')]),
    par(['A Empresa ', b(d.razao_social.toUpperCase()), ' com sede à ', b(enderecoTermo(d) || '___'), ' inscrita no ',
      b(`CNPJ: ${d.cnpj || '___'}`), ' e representado por seu representante legal abaixo assinado.']),
    par(b('Fica justo e contratado o seguinte:')),

    { text: 'CLÁUSULA PRIMEIRA - OBJETO E OBJETIVO DO TERMO ADITIVO', style: 'clausula' },
    par([b('1.1 - OBJETO DO TERMO ADITIVO:'), ' A ', b('CONTRATADA'), ' disponibiliza o serviço de Geração de Arquivo Fiscal no sistema ', b(`SOFTWARE: ${SOFTWARE}`), '.']),
    par([b('1.2 - OBJETIVO DO TERMO ADITIVO:'), ' Disponibilização de serviço não previsto no escopo do contrato original, acima identificado, de geração de arquivo fiscal no ',
      b(`SOFTWARE: ${SOFTWARE}`), ', Software original desenvolvido pela empresa ', b(CONTRATADA.razao), '.']),

    { text: 'CLÁUSULA SEGUNDA - VALIDADE E RESCISÃO DO ADITIVO', style: 'clausula' },
    par([b('2.1 -'), ' O presente aditivo poderá ser suspenso ou rescindido em qualquer tempo, e por qualquer das partes, não havendo qualquer penalidade, devendo ser observados apenas os devidos débitos referentes ao período em vigor.']),
    par([b('2.2 -'), ' Em caso de eventual rescisão deste aditivo, o contrato principal continua em vigor sem nenhuma alteração.']),

    { text: 'CLÁUSULA TERCEIRA - VALORES E DATA DE PAGAMENTO', style: 'clausula' },
    par([b('3.1 - VALOR DO ADITIVO:'), ` O valor do serviço disponibilizado por este aditivo, de geração de arquivo fiscal no SOFTWARE: ${SOFTWARE}, será de `,
      `${fmtBRL(valor)} (${capExt(valor)}) mensais, que deverá ser pago em moeda corrente nacional pela CONTRATANTE através de boleto mensal emitido pela CONTRATADA.`]),
    par([b('3.2 -'), ' A CONTRATANTE autoriza que o montante do preço convencionado neste instrumento, seja representado por duplicatas de prestação de serviços com cobrança bancária direta.']),
    par([b('3.2.1 -'), ' O aceite será considerado válido enquanto este aditivo estiver em vigor, ou até que seja comunicado por escrito sua descontinuidade. Caso a CONTRATANTE desinstale o software por motivos técnicos comprovados, e comunicado por escrito à CONTRATADA, ou haja problemas técnicos que impeçam a prestação do serviço, a continuidade da cobrança será suspensa até que o problema seja resolvido pela CONTRATADA.']),
    par([b('3.3 - DATA DO PAGAMENTO:'), ' O pagamento se dará no dia ', b(`${dia} de cada mês.`)]),

    { text: 'CLÁUSULA QUARTA – REAJUSTE', style: 'clausula' },
    par([b('4.1 -'), ' O valor mensal deste aditivo será automaticamente reajustado conforme o índice do IGP-M acumulado a cada doze (12) meses a contar da data da instalação do SOFTWARE, sendo a CONTRATANTE notificada por escrito com antecedência de 30 dias. Caso a CONTRATANTE não concorde com o reajuste, poderá rescindir o contrato sem aplicação de multa.']),
    par([b('4.2 -'), ' O pagamento da primeira mensalidade após o reajuste será considerado aceite, desde que a CONTRATADA tenha notificado a CONTRATANTE previamente.']),

    { text: 'CLÁUSULA QUINTA – DEVERES DA CONTRATADA', style: 'clausula' },
    par([b('5.1 – GERAÇÃO DO ARQUIVO FISCAL:'), ' Executar ou acompanhar a geração de arquivo fiscal, ', b('EXCLUSIVAMENTE'), ` no SOFTWARE: ${SOFTWARE}, de Segunda a Sexta-feira, das 08:00 às 17:00 exceto feriados, e enviar para a contabilidade.`]),
    par('O atendimento é realizado de forma remota, sabendo-se que para isso é necessário que a internet esteja funcionando corretamente.'),
    par('Para a execução do serviço os dados devem estar integralmente disponíveis na base de dados do sistema na data combinada para geração do arquivo.'),
    par(b('5.2 - Não faz parte do serviço técnico da CONTRATADA:')),
    { ul: [
      'Lançamento de informações, sejam notas de entrada ou saída, ou movimentações diversas no sistema;',
      'Alimentação de dados no sistema;',
      'Conferência de dados dos arquivos;',
      'Envio dos arquivos à secretaria de fazenda.',
    ], fontSize: 10, margin: [10, 0, 0, 6] },

    { text: 'CLÁUSULA SEXTA – DEVERES DA CONTRATANTE', style: 'clausula' },
    par([b('6.1 - DAS INFORMAÇÕES:'), ' É de responsabilidade da ', b('CONTRATANTE'), ' todas as informações registradas no ', b(`SOFTWARE: ${SOFTWARE}`), ' bem como as configurações e manutenção dos dados e suas respectivas cópias de segurança ', b('(BACKUP).')]),
    par([b('6.2 – DO PRAZO:'), ' É de responsabilidade da ', b('CONTRATANTE'), ' que todas as informações estejam registradas e disponíveis no ', b(`SOFTWARE: ${SOFTWARE}`), ' até 5 dias úteis antes do prazo final da entrega do arquivo.']),
    par([b('6.3 - NOTIFICAÇÕES:'), ' Caso a ', b('CONTRATANTE'), ' queira fazer qualquer reclamação relacionada ao atendimento deste aditivo, falta de atendimento ou solicitações em geral, o mesmo deverá fazer tal notificação por escrito e enviá-la à ', b('CONTRATADA.')]),
    par([b('6.4 - EQUIPAMENTO:'), ' A ', b('CONTRATANTE'), ' obriga-se a manter em funcionamento, acesso à ', b('INTERNET'), ', para suporte da ', b('CONTRATADA'), ' do ', b(`SOFTWARE: ${SOFTWARE}.`), ' O não cumprimento da presente exigência acarretará na desobrigação da ', b('CONTRATADA'), ' em efetuar o atendimento técnico, atendendo apenas por telefone.']),
    par([b('6.5 – SERVIÇO CONTÁBIL -'), ' A contratante deve disponibilizar serviço contábil disponível para realização de análise, validação, e envio dos arquivos à secretaria de fazenda.']),

    { text: 'CLÁUSULA SÉTIMA - CONDIÇÕES GERAIS', style: 'clausula' },
    par([b('7.1 –'), ' Este termo aditivo de contrato de prestação de serviços trata da relação entre a ', b('CONTRATADA e CONTRATANTE'), ' identificadas no preâmbulo deste documento, qualquer alteração de CNPJ deve ser objeto de nova contratação, mesmo se tratando de substituição do atual.']),
    par([b('7.2 –'), ' A prestação de serviço deste termo aditivo, trata da geração de arquivos fiscais dos meses correntes, não cobrindo eventuais necessidades de geração de arquivos anteriores.']),

    { text: `Vitória, ${dataExtenso(d.data)}.`, alignment: 'right', margin: [0, 16, 0, 10] as [number, number, number, number], fontSize: 10 },

    {
      unbreakable: true,
      stack: [
        { text: '___________________________________________________________', alignment: 'center', margin: [0, 50, 0, 0] as [number, number, number, number] },
        { text: CONTRATADA.razao, alignment: 'center', bold: true, fontSize: 10 },
        { text: `${CONTRATADA.representante} – CPF: ${CONTRATADA.representante_cpf}`, alignment: 'center', bold: true, fontSize: 10 },
        { text: 'CONTRATADA', alignment: 'center', bold: true, fontSize: 10 },

        { text: '___________________________________________________________', alignment: 'center', margin: [0, 60, 0, 0] as [number, number, number, number] },
        { text: d.razao_social.toUpperCase(), alignment: 'center', bold: true, fontSize: 10 },
        { text: `${d.autorizador_nome.toUpperCase()} – CPF: ${d.autorizador_cpf}`, alignment: 'center', bold: true, fontSize: 10 },
        { text: 'CONTRATANTE', alignment: 'center', bold: true, fontSize: 10 },

        { text: 'TESTEMUNHAS:', alignment: 'center', bold: true, margin: [0, 40, 0, 30] as [number, number, number, number], fontSize: 10 },
        { columns: [
          { text: '_____________________________', alignment: 'center' },
          { text: '_____________________________', alignment: 'center' },
        ] },
      ],
    },
  ];

  const docDefinition = {
    pageSize: 'A4',
    pageMargins: [MARGEM_X, 64, MARGEM_X, 74] as [number, number, number, number],
    info: { title: nomeArquivoTermoFiscal(d.numero, d.ano, d.razao_social).replace(/\.pdf$/, ''), author: 'Prosystem' },
    header: () => buildHeader(),
    footer: (p: number, t: number) => buildFooter(p, t),
    content,
    styles: S,
    defaultStyle: { font: 'Roboto', fontSize: 10 },
  };

  const printer = new PdfPrinterRef(FONTS);
  const pdfDoc = printer.createPdfKitDocument(docDefinition);
  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    pdfDoc.on('data', (c: Buffer) => chunks.push(c));
    pdfDoc.on('end', () => resolve(Buffer.concat(chunks)));
    pdfDoc.on('error', reject);
    pdfDoc.end();
  });
}
