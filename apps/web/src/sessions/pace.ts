/** Rythme d'un tour : après combien de silence on dit à la personne que ça prend plus de temps que d'habitude. */
export const SLOW_AFTER_MS = 8000;

/** `silentMs` : temps écoulé depuis l'envoi ou depuis le dernier signe du noyau (jeton reçu). */
export const isSlow = (silentMs: number, after: number = SLOW_AFTER_MS): boolean => silentMs >= after;
