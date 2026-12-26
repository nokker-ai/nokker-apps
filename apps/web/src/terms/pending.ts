/**
 * Conditions à réaccepter : tant que la personne n'a pas accepté (bandeau ou écran bloquant), le noyau refuse la lecture
 * à voix haute. Le drapeau est lu par « Écouter » pour s'éteindre avec sa raison, au lieu d'échouer au clic.
 */
import { useSyncExternalStore } from "react";

let pending = false;
const subs = new Set<() => void>();

export function setTermsPending(v: boolean): void {
  if (pending === v) return;
  pending = v;
  subs.forEach((f) => f());
}

export function termsPending(): boolean {
  return pending;
}

export function useTermsPending(): boolean {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    () => pending,
    () => false,
  );
}
