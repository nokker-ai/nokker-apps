/**
 * Sonde « le noyau sert-il les sessions de code ? » (`GET /v1/code/sessions`) qui décide si la vue Code existe. Une seule requête sans reprise cachait la vue
 * jusqu'au rechargement dès qu'elle échouait une fois (réseau, 429, 5xx, requête avortée). Désormais :
 *  - réponse → « présent » ; 403/404 → « absent » (le noyau dit non) ; toute autre erreur (réseau, 5xx, 429, 401…) → on RÉESSAIE ;
 *  - délai CROISSANT 1,5 s puis 3 s, 2 reprises au plus (3 requêtes en tout), JAMAIS une boucle ; après quoi « inconnu » (on ne conclut pas) ;
 *  - l'appelant re-sonde à la reconnexion du bus (App.tsx), seulement tant que la vue n'est pas là.
 */
export const PROBE_DELAYS_MS: readonly number[] = [1500, 3000];
export const PROBE_MAX_REQUESTS = PROBE_DELAYS_MS.length + 1;

export type ProbeResult = "present" | "absent" | "unknown";

/** Le noyau répond « pas pour toi » : 403 (fonction coupée pour ce compte) ou 404 (route absente). */
export const isDefinitiveNo = (err: unknown): boolean => {
  const st = (err as { status?: unknown } | null)?.status;
  return st === 403 || st === 404;
};

export async function probeCodeSessions(
  call: () => Promise<unknown>,
  opts: { sleep?: (ms: number) => Promise<void>; live?: () => boolean } = {},
): Promise<ProbeResult> {
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const live = opts.live ?? (() => true);
  for (let i = 0; i < PROBE_MAX_REQUESTS; i++) {
    try {
      await call();
      return "present";
    } catch (err) {
      if (isDefinitiveNo(err)) return "absent";
      const delay = PROBE_DELAYS_MS[i];
      if (delay === undefined || !live()) return "unknown";
      await sleep(delay);
      if (!live()) return "unknown";
    }
  }
  return "unknown";
}
