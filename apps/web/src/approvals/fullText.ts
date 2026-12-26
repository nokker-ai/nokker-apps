import { cardTarget, faceTarget } from "@nokker-apps/sdk";

/** Le texte ENTIER de la carte, tel que le noyau le sert (`full_text`, caviardé comme `target`, plafond 8 000) ; `null` s'il n'y en a pas (noyau d'avant : l'affichage actuel reste, sans dire qu'il est entier).
 * Le web ne lit JAMAIS `arguments`. */
export function fullText(a: { full_text?: unknown }): string | null {
  return typeof a.full_text === "string" && a.full_text.trim() ? a.full_text : null;
}

/** La carte doit être LUE en entier avant d'être approuvée : le texte entier existe et la face n'en montre pas tout (commande plus longue que la face, ou contenu d'un fichier dont la face ne donne que le chemin). */
export function needsFullRead(a: { full_text?: unknown; target?: unknown }): boolean {
  const full = fullText(a);
  if (!full) return false;
  const target = cardTarget(a);
  const flat = full.replace(/\s*[\r\n]+\s*/g, " ").trim();
  return !(target && flat === faceTarget(target));
}

/** Le bas d'une zone défilante est atteint (à 2 px près), ou elle ne déborde pas ; jamais pour une zone sans mise en page (`<details>` fermé : hauteur 0). */
export function readToEnd(el: { scrollTop: number; clientHeight: number; scrollHeight: number }): boolean {
  if (el.clientHeight <= 0) return false;
  return el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
}

/** « Lu » : seulement avec « Détails » OUVERT (`detailsOpen` faux = fermé : jamais lu, même si la zone simulée est au bas) ET le bas atteint. `null` : pas de `<details>` autour. Garde indépendante de celle de `readToEnd`. */
export function countsAsRead(detailsOpen: boolean | null, el: { scrollTop: number; clientHeight: number; scrollHeight: number }): boolean {
  if (detailsOpen === false) return false;
  return readToEnd(el);
}

/** L'indice « Ouvre « Détails » et lis jusqu'en bas » : seulement si la carte DOIT être lue et ne l'est pas encore ; jamais pour une carte que le serveur dit non affichable en entier (`remote_approve: false` : c'est `command_not_viewable` qui parle). */
export function showReadHint(a: { remote_approve?: boolean | null; full_text?: unknown; target?: unknown }, seen: boolean): boolean {
  if (a.remote_approve === false) return false;
  return needsFullRead(a) && !seen;
}
