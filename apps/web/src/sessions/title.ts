/** Titre d'une session : le nom donné, ou le titre provisoire du noyau tant qu'aucun titre n'a été généré. */
const PLACEHOLDER = /^(nouvelle session|new session)$/i;

/** Sans nom, le noyau pose « Nouvelle session » : on l'affiche en gris (« New session » / « Nouvelle session » selon la langue). */
export const isPlaceholderTitle = (t: string | null | undefined): boolean => !t || PLACEHOLDER.test(t.trim());

/** Nom à envoyer au noyau : le nom saisi, ou vide (le noyau décide / génère), jamais un texte inventé ici. */
export const titleToSend = (typed: string): string => typed.trim();
