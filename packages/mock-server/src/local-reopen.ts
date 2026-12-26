/**
 * Sessions de code à rouvrir après un redémarrage du noyau local (`MOCK_REOPEN=1`, contrat provisoire de features) :
 *  - `GET /v1/local/sessions` rend `state: "open" | "to_reopen"` par session et `registry: "ok" | "unreadable"` ;
 *  - `POST /v1/local/sessions {cwd, thread_id}` (la réouverture) remet la session en `open` ;
 *  - routes de test : `POST /v1/dev/local-restart` (toutes les sessions ouvertes passent `to_reopen`, comme après un redémarrage),
 *    `POST /v1/dev/local-registry {unreadable: boolean}`.
 * Capacité `local_sessions_restore` (mode local) quand le drapeau est allumé.
 */
import type { MockState } from "./state.js";

export const reopenOn = (): boolean => process.env.MOCK_REOPEN === "1";

interface Reopen {
  toReopen: Set<string>;
  unreadable: boolean;
}
const states = new WeakMap<MockState, Reopen>();
const of = (s: MockState): Reopen => {
  let r = states.get(s);
  if (!r) states.set(s, (r = { toReopen: new Set(), unreadable: false }));
  return r;
};

export const sessionState = (s: MockState, id: string): "open" | "to_reopen" => (of(s).toReopen.has(id) ? "to_reopen" : "open");
export const registryState = (s: MockState): "ok" | "unreadable" => (of(s).unreadable ? "unreadable" : "ok");
/** La session vient d'être (ré)ouverte par `POST /v1/local/sessions`. */
export const markOpened = (s: MockState, id: string): void => void of(s).toReopen.delete(id);

/** Routes de test ; `true` si la requête est traitée. */
export function handleReopenDev(state: MockState, method: string, path: string, body: Record<string, unknown>, send: (status: number, obj: unknown) => void): boolean {
  if (method !== "POST") return false;
  if (path === "/v1/dev/local-restart") {
    const r = of(state);
    for (const id of state.localSessions.keys()) r.toReopen.add(id);
    send(200, { to_reopen: [...r.toReopen] });
    return true;
  }
  if (path === "/v1/dev/local-registry") {
    of(state).unreadable = body.unreadable === true;
    send(200, { registry: registryState(state) });
    return true;
  }
  return false;
}
