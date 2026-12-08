/**
 * Técnico de apoio do card (pedido da Jessica, 08/12/2026: "Felipe junto no card").
 * O card tem um técnico responsável (`tecnico_id`) e pode ter um de apoio (`tecnico_apoio_id`).
 * Os dois veem o card, mexem nele e recebem os avisos; os indicadores por técnico continuam no responsável.
 */
export type CardTecnicos = { tecnico_id?: string | null; tecnico_apoio_id?: string | null };

/** Filtro do Prisma: cards em que o usuário é o responsável ou o apoio. */
export const doTecnico = (uid: string) => ({ OR: [{ tecnico_id: uid }, { tecnico_apoio_id: uid }] });

/** O usuário trabalha neste card (responsável ou apoio)? */
export const ehTecnicoDoCard = (imp: CardTecnicos | null | undefined, uid?: string | null): boolean =>
  !!imp && !!uid && (imp.tecnico_id === uid || imp.tecnico_apoio_id === uid);

/** Quem recebe os avisos do card: o responsável e o apoio, sem repetir. */
export const tecnicosDoCard = (imp: CardTecnicos | null | undefined): string[] =>
  [...new Set([imp?.tecnico_id, imp?.tecnico_apoio_id].filter((x): x is string => !!x))];
