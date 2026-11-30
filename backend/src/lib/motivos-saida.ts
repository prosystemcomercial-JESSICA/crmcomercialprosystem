// Motivo de saída em lista fechada (30/11/2026, manual da Mila seção 13). As categorias são as mesmas que
// categoriaSaida (lib/relatorio-retencao.ts) deduz do texto livre, para o Relatório de Retenção e a Mila falarem a
// mesma língua. O texto livre continua obrigatório: é o detalhe nas palavras do cliente.
import { categoriaSaida } from './relatorio-retencao';

export const MOTIVOS_SAIDA = [
  'Fechou a loja / encerrou',
  'Loja vendida / nova gestão',
  'Migração de rede / grupo',
  'Indicação da contabilidade',
  'Trocou de sistema (funções)',
  'Deixou de usar sem avisar',
  'Não chegou a usar',
  'Preço',
  'Suporte / atendimento',
  'Erros / adaptação ao sistema',
  'Inadimplência',
  'Troca de CNPJ (continua cliente)',
  'Não informou o motivo',
  'Outros',
] as const;
export type MotivoSaida = (typeof MOTIVOS_SAIDA)[number];

/** Possibilidade de ação (manual, seção 8). */
export const RECUPERAVEL = ['RECUPERAVEL', 'ESTRUTURAL', 'NAO_CONFIRMADO'] as const;

/** Categoria escolhida na lista; sem ela (registros antigos), a deduzida do texto. */
export function categoriaDoCliente(c: { motivo_categoria?: string | null; motivo_inativacao?: string | null }): string {
  return c.motivo_categoria && (MOTIVOS_SAIDA as readonly string[]).includes(c.motivo_categoria) ? c.motivo_categoria : categoriaSaida(c.motivo_inativacao);
}
