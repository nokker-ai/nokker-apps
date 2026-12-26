/**
 * « Premiers pas » : le noyau calcule chaque étape sur l'état RÉEL du compte, donc une étape peut être faite ailleurs (écran Foyer,
 * Connecteurs, un autre appareil). La coque relit `/v1/first-steps` : au retour dans le fil, après un geste d'écriture sur les
 * connecteurs ou le foyer (`pokeFirstSteps`, appelé par le client HTTP de l'app), et toutes les POLL_MS tant que la liste est visible
 * avec une étape à faire. Module sans dépendance : testable seul.
 */
export const POLL_MS = 15_000;

/** Une écriture (POST/PUT/PATCH/DELETE) sur ces routes peut changer une étape. */
const WATCHED = /^\/v1\/(connectors|household|telegram|account\/devices|approvals\/devices|devices)(\/|\?|$)/;
export function changesFirstSteps(method: string, path: string): boolean {
  const m = method.toUpperCase();
  return m !== "GET" && m !== "HEAD" && WATCHED.test(path);
}

type Fn = () => void;
const subs = new Set<Fn>();
export function onFirstStepsPoke(fn: Fn): () => void {
  subs.add(fn);
  return () => void subs.delete(fn);
}
export function pokeFirstSteps(): void {
  for (const f of [...subs]) f();
}

/** Faut-il relire en boucle ? Panneau visible ET au moins une étape à faire ou à confirmer. */
export function shouldPoll(visible: boolean, steps: ReadonlyArray<{ status: string }> | undefined): boolean {
  return visible && !!steps?.some((s) => s.status === "todo" || s.status === "to_confirm");
}
