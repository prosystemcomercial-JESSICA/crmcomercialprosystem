// Etapa do funil derivada da etapa comercial (auditoria 22/12/2026, cartão #120).
//
// O lead tem dois campos: `etapa_comercial` (o que as telas e os agentes atualizam de verdade) e `etapa_funil`
// (o funil de 9 etapas da tabela FunilEtapa, usado pelo Painel do CEO, pelo funil e pelos relatórios). Quase
// ninguém atualizava o segundo: em 22/12, 3.463 dos 3.519 leads estavam em "Prospecção" nele.
//
// A regra abaixo traduz uma etapa na outra. Ela é aplicada automaticamente em toda gravação de lead que muda a
// etapa comercial sem dizer a etapa do funil (middleware em server.ts) e pelo script
// scripts/sincronizar-etapa-funil.ts, que acerta os leads antigos.

export type EtapaFunil = 'PROSPECCAO' | 'QUALIFICACAO' | 'APRESENTACAO' | 'PROPOSTA' | 'NEGOCIACAO' | 'FECHAMENTO' | 'PERDIDO' | 'SEM_PERFIL' | 'REATIVACAO';

export function etapaFunilDe(etapaComercial: string | null | undefined, status?: string | null): EtapaFunil {
  const e = String(etapaComercial || '').toUpperCase();
  const s = String(status || '').toUpperCase();
  if (s === 'PERDIDO' || e === 'PERDIDO') return 'PERDIDO';
  if (s === 'GANHO' || ['FECHADO', 'CONTRATO_ASSINADO', 'ACEITO', 'EXECUCAO_TECNICA'].includes(e)) return 'FECHAMENTO';
  if (e === 'SEM_PERFIL' || e === 'FORA_DO_PERFIL') return 'SEM_PERFIL';
  if (e === 'EM_NEGOCIACAO' || e === 'NEGOCIACAO') return 'NEGOCIACAO';
  if (e.startsWith('PROPOSTA')) return 'PROPOSTA';
  if (/DEMO|APRESENT/.test(e)) return 'APRESENTACAO';
  if (e === 'QUALIFICADO' || e === 'QUALIFICACAO') return 'QUALIFICACAO';
  if (e === 'FUP_NUTRICAO' || e === 'REATIVACAO') return 'REATIVACAO';
  return 'PROSPECCAO';
}

/**
 * Completa `data` de uma gravação de Lead: se a etapa comercial mudou e a etapa do funil não veio, preenche.
 * Devolve o mesmo objeto (mutado) para uso no middleware do Prisma.
 */
export function completarEtapaFunil<T extends Record<string, any>>(data: T | null | undefined): T | null | undefined {
  if (!data || typeof data !== 'object') return data;
  const ec = (data as any).etapa_comercial;
  const etapa = typeof ec === 'string' ? ec : (ec && typeof ec === 'object' && typeof ec.set === 'string' ? ec.set : null);
  if (!etapa || (data as any).etapa_funil !== undefined) return data;
  const st = (data as any).status;
  (data as any).etapa_funil = etapaFunilDe(etapa, typeof st === 'string' ? st : st?.set);
  return data;
}
