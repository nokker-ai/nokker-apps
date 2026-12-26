/**
 * « Premiers pas » — view model (core docs/GUIDE.md §10). Le noyau n'envoie que des codes ; les phrases sont dans texts.ts.
 * Un id inconnu est ignoré (le lot 2 en ajoutera en fin de liste). Module pur : testable seul.
 */
import type { FirstStep, FirstStepsView } from "@nokker-apps/sdk";
import { FIRST_STEP_IDS, FIRST_STEP_TEXTS, FIRST_STEP_VARIANT_NAMES } from "./texts.js";

/** Étapes que ce client sait afficher, dans l'ordre du noyau. */
export function knownSteps(v: FirstStepsView | null): FirstStep[] {
  return (v?.steps ?? []).filter((s) => FIRST_STEP_IDS.includes(s.id));
}

/** « 4 / 7 » : le noyau compte hors not_for_you et skipped ; l'affichage ne recalcule pas, sauf id inconnu ignoré. */
export function progress(v: FirstStepsView | null): { done: number; total: number } {
  return { done: v?.done ?? 0, total: v?.total ?? 0 };
}

export type StepGesture =
  | { kind: "install" }
  | { kind: "telegram" }
  /** Boîte mail / agenda : le CHOIX (Google, Outlook / Microsoft, autre) : jamais un fournisseur imposé. */
  | { kind: "choose"; service: "mail" | "calendar" }
  | { kind: "screen"; screen: string }
  | { kind: "ask" }
  | { kind: "none" };

/** Le geste d'une étape à faire : d'après `action` du noyau, sinon `screen`. Jamais une URL ni un secret. */
export function gestureOf(s: FirstStep, served: readonly string[]): StepGesture {
  if (s.status === "done" || s.status === "skipped" || s.status === "not_for_you") return { kind: "none" };
  if (s.id === "install_app") return { kind: "install" };
  if (s.id === "first_question") return { kind: "ask" };
  if (s.action === "telegram_link") return { kind: "telegram" };
  // `choose_mail` / `choose_calendar` (noyau) ou, avant eux, les actions oauth_* / mail_imap : toujours le CHOIX côté web.
  if (s.action === "choose_mail") return { kind: "choose", service: "mail" };
  if (s.action === "choose_calendar") return { kind: "choose", service: "calendar" };
  if (s.id === "mail" || s.id === "calendar") return { kind: "choose", service: s.id as "mail" | "calendar" };
  if (s.screen && s.screen !== "chat" && served.includes(s.screen)) return { kind: "screen", screen: s.screen };
  return { kind: "none" };
}

/** Retour d'un fournisseur (`?return=first_steps`), lu une fois au chargement, avant que l'adresse ne soit nettoyée. */
let back = false;
export function captureFirstStepsReturn(search: string): void {
  back = new URLSearchParams(search).get("return") === "first_steps";
}
export function firstStepsReturn(): boolean {
  return back;
}
export function takeFirstStepsReturn(): boolean {
  const b = back;
  back = false;
  return b;
}

/** Nom affiché d'une étape : celui de sa variante si le noyau en donne une que nous connaissons, sinon le nom ordinaire. */
export function stepName(s: FirstStep, lang: "fr" | "en"): string {
  const v = s.variant ? FIRST_STEP_VARIANT_NAMES[s.id]?.[s.variant]?.[lang] : undefined;
  return v ?? FIRST_STEP_TEXTS[s.id]![lang].name;
}
