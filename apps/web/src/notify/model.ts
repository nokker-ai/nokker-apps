/** Notifications d'une session (bulle `notify`) : qui écrit, et quand elles n'apprennent rien. */
import { mirrorOf } from "../sessions/origins.js";

/** Événement fenêtre : ouvrir le fil `id` de la machine `origin` (« Aller à la session » d'une notification de machine). */
export const OPEN_REMOTE_EVENT = "nokker:open-remote-thread";

/** Qui « écrit » : le nom de la session émettrice ; sinon ce qui précède « : » dans le titre (« MA-MACHINE: your session is done » →
 * « MA-MACHINE »), jamais le texte entier (« … is done is writing to you »). */
export function notifySender(fromTitle: string | null | undefined, title: string): string {
  const f = (fromTitle ?? "").trim();
  if (f) return f;
  const i = title.indexOf(":");
  return (i > 0 ? title.slice(0, i) : title).trim();
}

/** La notify vient du fil OUVERT : fil du cloud du même id, ou fil de la machine ouverte (miroir `tn_…:lokkal-<m>-<fil>`). */
export function notifyFromOpenThread(fromThread: string, currentId: string | null, currentOrigin: string): boolean {
  if (!currentId) return false;
  if (fromThread === currentId) return true;
  const m = mirrorOf(fromThread);
  if (!m) return false;
  if (currentOrigin !== "cloud") return m.machine === currentOrigin && m.thread === currentId;
  const c = mirrorOf(currentId); // copie en miroir ouverte dans le cloud
  return !!c && c.machine === m.machine && c.thread === m.thread;
}
