/**
 * Ordre des bulles dans le plateau (le plus haut d'abord) : sur téléphone le plateau est court (50 dvh, il défile) ; ce qu'il faut décider ou
 * suivre doit être en haut, jamais sous une notification.
 *   3 : une approbation encore à décider (une carte d'ACCORD reste toujours au-dessus de tout, visible et cliquable) ;
 *   2 : un guide « montre-moi » en cours (il attend un geste : « Fait » / « Je ne trouve pas ») ;
 *   1 : une notification ;
 *   0 : le reste. À rang égal, la plus récente d'abord (`created_at`).
 */
interface Ranked {
  kind: string;
  status?: string;
  closed_at?: string | null;
  created_at?: string;
}

/** Approbation encore à décider (ni terminée ni échouée). */
export const isPendingApproval = (b: Ranked): boolean => b.kind === "approval" && b.status !== "done" && b.status !== "failed";

/** Guide en cours : ni terminé, ni échoué, ni fermé. */
export const isActiveGuide = (b: Ranked): boolean => b.kind === "pointer" && b.status !== "done" && b.status !== "failed" && !b.closed_at;

export const bubbleTier = (b: Ranked): 0 | 1 | 2 | 3 => (isPendingApproval(b) ? 3 : isActiveGuide(b) ? 2 : b.kind === "notify" ? 1 : 0);

/** Clé de tri décroissante (à comparer avec localeCompare, la plus grande d'abord). */
export const bubbleRank = (b: Ranked): string => `${bubbleTier(b)}${b.created_at ?? ""}`;

/** Classe du plateau en ligne : `has-approval` tant qu'au moins une approbation est À DÉCIDER (le plateau téléphone passe de 50 à 70 dvh, theme.css : une carte d'accord se lit ENTIÈRE avant d'être approuvée). */
export const APPROVAL_STRIP_CLASS = "has-approval";
export function inlineStripClass(list: readonly (Ranked & { leaving?: boolean })[]): string {
  return list.some((b) => !b.leaving && isPendingApproval(b)) ? `bubble-inline ${APPROVAL_STRIP_CLASS}` : "bubble-inline";
}

/** Le guide « montre-moi » fait défiler le plateau jusqu'à ses réponses (PointerBody) SAUF tant qu'une carte d'accord est en attente : ce défilement
 * faisait passer la raison de l'accord au-dessus du bord et re-désactivait « Approuver ». Le guide reste atteignable à la main. */
export const guideMayScroll = (stripClass: string): boolean => !stripClass.split(/\s+/).includes(APPROVAL_STRIP_CLASS);
