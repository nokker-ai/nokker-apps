/**
 * Fenêtre de diagnostic ssh (`MOCK_SSH_SESSION=1`, core docs/SSH-SESSION-CARD.md ; AUCUNE capacité n'existe côté noyau à 10bd0d1a, le mock n'en
 * publie donc pas) :
 *  - `GET /v1/threads/{id}/ssh-session` : relecture (`{open}`) ; 404 sans le drapeau (route inconnue) ; 401 si `x-mock-not-owner: 1` ;
 *  - `POST /v1/threads/{id}/ssh-session/close` : 200 `{closed, used}` (`closed: false` s'il n'y avait pas de fenêtre) et événement `ssh.session`
 *    `closed` ; 401 `jeton local requis` quand l'en-tête de test `x-mock-not-owner: 1` est posé (le non-propriétaire du noyau) ;
 *  - route de test `POST /v1/dev/ssh-session {thread_id | title, state?, hosts?, minutes?, used?, max?}` : ouvre une fenêtre (défaut) ou pose l'état
 *    donné (`closed|expired|exhausted`) et publie l'événement.
 */
import type { MockState } from "./state.js";

export const sshOn = (): boolean => process.env.MOCK_SSH_SESSION === "1";

interface Win {
  hosts: string[];
  until: number;
  used: number;
  max: number;
}
const wins = new WeakMap<MockState, Map<string, Win>>();
const of = (s: MockState): Map<string, Win> => {
  let m = wins.get(s);
  if (!m) wins.set(s, (m = new Map()));
  return m;
};

const view = (w: Win): { hosts: string[]; until: string; used: number; max: number } => ({ hosts: w.hosts, until: new Date(w.until).toISOString(), used: w.used, max: w.max });

export const SSH_CLOSE_RE = /^\/v1\/threads\/([^/]+)\/ssh-session\/close$/;
export const SSH_READ_RE = /^\/v1\/threads\/([^/]+)\/ssh-session$/;

/** `true` si la requête est traitée. `headers` : en-têtes de la requête (minuscules). */
export function handleSshSession(state: MockState, method: string, path: string, headers: Record<string, string | string[] | undefined>, body: Record<string, unknown>, send: (status: number, obj: unknown) => void): boolean {
  // Relecture (contrat de features, noyau 34823979) : 200 `{open: false}` ou `{open: true, thread_id, hosts, until, used, max}` ; 401 `jeton local requis` pour un non-propriétaire.
  const rd = method === "GET" ? SSH_READ_RE.exec(path) : null;
  if (rd) {
    if (headers["x-mock-not-owner"] === "1") return send(401, { error: { message: "jeton local requis" } }), true;
    const id = decodeURIComponent(rd[1]!);
    const w = of(state).get(id);
    return send(200, w && w.until > Date.now() ? { open: true, thread_id: id, ...view(w) } : { open: false }), true;
  }
  if (method !== "POST") return false;
  const m = SSH_CLOSE_RE.exec(path);
  if (m) {
    if (headers["x-mock-not-owner"] === "1") return send(401, { error: { message: "jeton local requis" } }), true;
    const id = decodeURIComponent(m[1]!);
    const w = of(state).get(id);
    of(state).delete(id);
    if (w) state.publish({ type: "ssh.session", thread_id: id, state: "closed", ...view(w) });
    return send(200, { closed: !!w, used: w?.used ?? 0 }), true;
  }
  if (path === "/v1/dev/ssh-session") {
    const byTitle = body.title ? [...state.threads.values()].find((r) => r.thread.title === String(body.title))?.thread.id : undefined;
    const id = String(body.thread_id ?? byTitle ?? "");
    if (!id) return send(400, { error: { message: "thread_id ou title (d'un fil existant) requis" } }), true;
    const st = String(body.state ?? "opened") as "opened" | "closed" | "expired" | "exhausted";
    const prev = of(state).get(id);
    const w: Win = { hosts: Array.isArray(body.hosts) ? (body.hosts as string[]) : prev?.hosts ?? ["prod-1"], until: Date.now() + Number(body.minutes ?? 30) * 60_000, used: Number(body.used ?? prev?.used ?? 0), max: Number(body.max ?? prev?.max ?? 100) };
    if (st === "opened") of(state).set(id, w);
    else of(state).delete(id);
    state.publish({ type: "ssh.session", thread_id: id, state: st, ...view(w) });
    return send(200, { ok: true, state: st }), true;
  }
  return false;
}
