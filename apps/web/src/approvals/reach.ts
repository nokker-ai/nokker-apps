/**
 * Carte d'accord dans le plateau court du téléphone (règle FINALE de MASTER, validée avec HPC, 23.12.2026). Une carte se LIT avant d'être approuvée.
 *  1. « Refuser », sous toutes ses formes : TOUJOURS actif (refuser n'est jamais dangereux).
 *  2. « Approuver » et « Approuver dans Telegram » : actifs si la carte ENTIÈRE est dans le plateau, OU si la personne est arrivée en BAS du défilement
 *     (scrollTop + clientHeight ≥ scrollHeight − 2, relu au défilement, au redimensionnement et au changement de contenu). Aucun IntersectionObserver
 *     dans la décision : une mesure géométrique synchrone, donc pas de cas « mesure absente ».
 *  3. La phrase gelée (« Fais défiler jusqu'aux boutons pour approuver. ») est TOUCHABLE et fait défiler le plateau vers le bas ; jamais de défilement
 *     automatique (il cacherait la raison, en haut de la carte).
 *  4. Une nouvelle demande, ou une cible modifiée, remet « Approuver » à INACTIF : le bas atteint ne vaut que pour la demande vue.
 * Hors plateau (grand écran : calque flottant) : aucun verrou, aucun texte.
 */

/** Le plateau a été défilé jusqu'en bas (à 2 px près). Plateau qui ne déborde pas : vrai. */
export const scrolledToEnd = (scrollTop: number, clientHeight: number, scrollHeight: number): boolean => scrollTop + clientHeight >= scrollHeight - 2;

/** La carte entière est dans la zone visible du plateau (tolérance 1 px, comme les mesures e2e). */
export const cardFits = (card: { top: number; bottom: number }, strip: { top: number; bottom: number }): boolean => card.top >= strip.top - 1 && card.bottom <= strip.bottom + 1;

export interface Geometry {
  /** La carte est dans le plateau du téléphone (sinon : aucun verrou). */
  inStrip: boolean;
  card: { top: number; bottom: number };
  strip: { top: number; bottom: number };
  scrollTop: number;
  clientHeight: number;
  scrollHeight: number;
}

/** « Approuver » est désactivé ? Jamais hors plateau ; jamais si la carte tient ; sinon il faut avoir ATTEINT LE BAS pour cette demande (`atEndForKey === key`). */
export function approveLocked(g: Geometry, key: string, atEndForKey: string | null): boolean {
  if (!g.inStrip) return false;
  if (cardFits(g.card, g.strip)) return false;
  return !(scrolledToEnd(g.scrollTop, g.clientHeight, g.scrollHeight) && atEndForKey === key);
}

/**
 * Le droit d'approuver est accordé POUR UNE demande (`allowedKey`), et la comparaison se fait au RENDU, sans délai : si B remplace A, le rendu de B voit
 * `allowedKey === A` ≠ B, donc « Approuver » est inactif dès le premier rendu de B (jamais une image de A sur un bouton qui approuve B).
 * Hors plateau : `ungated` (aucun verrou).
 */
export const approveAllowed = (ungated: boolean, allowedKey: string | null, key: string): boolean => ungated || allowedKey === key;

/** « Refuser » n'est jamais verrouillé par la visibilité (seul `busy` le désactive, côté carte). */
export const refuseLocked = (): false => false;

/** Empreinte de ce que la personne LIT : tout changement (autre demande, raison, cible, conseil, règle, niveau, état) remet « Approuver » à inactif. */
export const requestKey = (a: { id: string; args_sha256?: string | null; target?: string | null; reason?: string | null; advice?: string | null; rule?: string | null; strength?: string | null; status?: string | null; effect?: string | null } | null): string =>
  a ? JSON.stringify([a.id, a.args_sha256 ?? "", a.target ?? "", a.reason ?? "", a.advice ?? "", a.rule ?? "", a.strength ?? "", a.status ?? "", a.effect ?? ""]) : "";

/** Un toucher sur « voir la suite » descend de ~80 % de la hauteur visible du plateau (rien n'est sauté), jamais plus bas que le bas. */
export const STEP_FRACTION = 0.8;
export const stepScrollTop = (scrollTop: number, clientHeight: number, scrollHeight: number): number => Math.min(Math.max(0, scrollHeight - clientHeight), scrollTop + Math.round(clientHeight * STEP_FRACTION));
