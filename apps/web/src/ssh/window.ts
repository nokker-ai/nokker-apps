/**
 * Fenêtre de diagnostic ssh d'un fil (core docs/SSH-SESSION-CARD.md) : l'état vient de l'événement `ssh.session` ET de sa relecture
 * `GET /v1/threads/{id}/ssh-session` (jamais de contenu de commande, de sortie ni de raison). Fonctions pures : l'état par fil, l'échéance, les messages d'erreur du bouton « Fermer ».
 */
import { NokkerApiError, type NokkerClient, type SshSessionEvent } from "@nokker-apps/sdk";
import { tr } from "../i18n/index.js";

export interface SshWindow {
  hosts: string[];
  /** Échéance en ms depuis l'époque. */
  until: number;
  used: number;
  max: number;
}
export type SshWindows = Readonly<Record<string, SshWindow>>;

/** Applique un événement : `opened` pose la fenêtre du fil ; `closed`, `expired`, `exhausted` la retirent. Aucun autre fil n'est touché. */
export function applySshEvent(windows: SshWindows, e: SshSessionEvent): SshWindows {
  if (e.state !== "opened") {
    if (!(e.thread_id in windows)) return windows;
    const { [e.thread_id]: _gone, ...rest } = windows;
    void _gone;
    return rest;
  }
  const until = Date.parse(e.until);
  if (!Number.isFinite(until)) return windows; // échéance illisible : on n'invente pas de fenêtre
  return { ...windows, [e.thread_id]: { hosts: [...e.hosts], until, used: e.used, max: e.max } };
}

/** La fenêtre à montrer pour ce fil à l'instant `now` : `null` sans fenêtre ou une fois l'échéance passée (le noyau enverra `expired`, mais on ne s'y fie pas). */
export function sshWindowOf(windows: SshWindows, threadId: string | null | undefined, now: number): SshWindow | null {
  const w = threadId ? windows[threadId] : undefined;
  return w && w.until > now ? w : null;
}

/** Relecture au chargement du fil et à la reconnexion du bus (`GET /v1/threads/{id}/ssh-session`, contrat de features) : la fenêtre ouverte, ou `null` (fermée, fonction
 * éteinte = 404, pas le propriétaire = 401 : jamais d'erreur affichée). Une autre erreur (réseau) laisse l'état tel quel : `undefined`. */
export async function readSshSession(client: NokkerClient, threadId: string): Promise<SshWindow | null | undefined> {
  try {
    const v = await client.getSshSession(threadId);
    if (!v || !v.open) return null;
    const until = Date.parse(v.until);
    return Number.isFinite(until) ? { hosts: [...v.hosts], until, used: v.used, max: v.max } : null;
  } catch {
    return undefined;
  }
}

/** Pose (ou retire, si `w` est `null`) la fenêtre relue d'un fil ; `undefined` (relecture impossible) ne change rien. */
export function applySshRead(windows: SshWindows, threadId: string, w: SshWindow | null | undefined): SshWindows {
  if (w === undefined) return windows;
  if (w === null) {
    if (!(threadId in windows)) return windows;
    const { [threadId]: _gone, ...rest } = windows;
    void _gone;
    return rest;
  }
  return { ...windows, [threadId]: w };
}

/** Le 401 du noyau pour « pas le propriétaire de la machine » (jeton local ou relayé du propriétaire seulement) : son message exact. */
const NOT_OWNER_MESSAGE = "jeton local requis";

/** Ce que lit la personne quand « Fermer » échoue. Le texte « seul le propriétaire… » est RÉSERVÉ au 401 « jeton local requis » ; tout autre échec
 * (401 d'un jeton périmé ou d'une session expirée, 403, 5xx, réseau) : « La session n'a pas pu être fermée ». */
export function sshCloseErrorText(e: unknown): string {
  const msg = e instanceof NokkerApiError ? (e.body as { error?: { message?: unknown } } | undefined)?.error?.message : undefined;
  if (e instanceof NokkerApiError && e.status === 401 && msg === NOT_OWNER_MESSAGE) return tr("Only the machine's owner can close this session.");
  return tr("The session could not be closed. Try again.");
}

/** Heure d'échéance « HH:MM » dans le fuseau du NAVIGATEUR de la personne (jamais l'UTC du noyau) ; `timeZone` ne sert qu'aux tests. */
export function formatUntil(ms: number, lang: string, timeZone?: string): string {
  return new Date(ms).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit", ...(timeZone ? { timeZone } : {}) });
}
