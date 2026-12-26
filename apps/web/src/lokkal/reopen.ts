/**
 * Sessions de code à rouvrir après un redémarrage du noyau local (capacité `local_sessions_restore`, contrat provisoire de features) :
 * `GET /v1/local/sessions` rend `state: "to_reopen"` pour une session dont le bac n'est pas rouvert ; ses outils sont refusés tant que
 * `POST /v1/local/sessions {cwd, thread_id}` n'a pas été fait. `registry: "unreadable"` : tous les fils non rouverts sont sans outils.
 * Fonctions pures.
 */
import { NokkerApiError, type LocalSessionSummary } from "@nokker-apps/sdk";
import { tr } from "../i18n/index.js";

/** `thread_id` → vrai pour chaque session à rouvrir. Vide sans la capacité (le web se comporte comme avant). */
export function toReopenIds(sessions: LocalSessionSummary[], enabled: boolean): Record<string, true> {
  if (!enabled) return {};
  return Object.fromEntries(sessions.filter((s) => s.state === "to_reopen").map((s) => [s.thread_id, true as const]));
}

/** Alerte du registre : seulement avec la capacité ET si au moins un fil est à rouvrir (sinon il n'y a rien à dire). */
export function registryAlert(registry: string | undefined, ids: Record<string, true>, enabled: boolean): boolean {
  return enabled && registry === "unreadable" && Object.keys(ids).length > 0;
}

/** Échec de `POST /v1/local/sessions` à la réouverture. */
export function reopenErrorText(e: unknown): string {
  if (e instanceof NokkerApiError && e.status === 403) return tr("This folder is no longer allowed or does not exist, so the session cannot be reopened.");
  if (e instanceof NokkerApiError && e.status === 401) return tr("Session expired: sign in again.");
  return tr("The code session could not be reopened. Try again.");
}
