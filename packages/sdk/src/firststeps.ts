/**
 * « Premiers pas » (noyau : drapeau `first_steps` seul, indépendant du Guide ; 404 si éteint).
 *   GET  /v1/first-steps               → FirstStepsView  (en-tête `X-Nokker-Surface: pwa` en standalone : le noyau coche install_app)
 *   POST /v1/first-steps/{id}/confirm  → FirstStepResult (« Déjà fait » : étape `to_confirm`/`confirmable`)
 *   POST /v1/first-steps/{id}/skip     → FirstStepResult (« Passer »)
 * Contrat figé par features (core docs/GUIDE.md §10). Codes seulement : le client traduit d'après l'id ; un id inconnu est ignoré.
 * confirm/skip rendent {id, status} ; 409 `verifiable` : confirm d'une étape que le noyau vérifie lui-même.
 * Le fil est un vrai fil du noyau : `pinned: true`, `kind: "first_steps"` sur le Thread de /v1/threads.
 */
export type FirstStepId = "install_app" | "telegram" | "strong_device" | "mail" | "calendar" | "household" | "first_question";
export type FirstStepStatus = "done" | "todo" | "to_confirm" | "skipped" | "not_for_you";
export type FirstStepAction = "open_screen" | "telegram_link" | "oauth_google" | "oauth_microsoft" | "mail_imap" | "choose_mail" | "choose_calendar";

export interface FirstStep {
  id: FirstStepId | (string & {});
  status: FirstStepStatus;
  /** La fonction du noyau derrière l'étape. */
  feature?: string;
  /** Une `ViewId` du web : lien profond vers l'écran existant. */
  screen?: string;
  action?: FirstStepAction;
  confirmable?: boolean;
  /** `household` faite par ADHÉSION (membre non payeur : il a rejoint le foyer, il ne l'a pas créé). Champ ignoré s'il est inconnu. */
  variant?: "member" | (string & {});
}

export interface FirstStepsView {
  steps: FirstStep[];
  next: string | null;
  done: number;
  total: number;
  thread_id: string;
}
export interface FirstStepResult {
  id: string;
  status: FirstStepStatus;
}
