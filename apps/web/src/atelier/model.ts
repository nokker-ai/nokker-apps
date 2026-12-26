import type { AtelierScriptView } from "@nokker-apps/sdk";

/** Pastille de la vue : nombre de scripts vivants ; elle « attend quelqu'un » dès qu'un script est en panne ou a une réparation à approuver. */
export function atelierBadge(scripts: AtelierScriptView[]): { count: number; attention: boolean; needs: number } {
  const live = scripts.filter((s) => s.state !== "removed");
  const needs = live.filter((s) => s.state === "broken" || !!s.pending).length;
  return { count: live.length, attention: needs > 0, needs };
}

/** Une valeur lue sur une page, en texte court. Jamais interprétée : elle vient d'une page web. */
export function valueText(v: unknown, max = 300): string {
  if (v === null || v === undefined) return "";
  const t = typeof v === "string" ? v : (() => { try { return JSON.stringify(v); } catch { return String(v); } })();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

/** Quelle action chaque état permet (le noyau répond 409 sinon). */
export function allowedActions(s: AtelierScriptView): { pause: boolean; resume: boolean; run: boolean; remove: boolean; rollback: boolean } {
  const live = s.state === "active" || s.state === "broken" || s.state === "paused";
  return { pause: s.state === "active" || s.state === "broken", resume: s.state === "paused" || s.state === "broken", run: s.state === "active" || s.state === "broken", remove: live, rollback: live && s.version > 1 };
}

/**
 * Sonder `GET /v1/local/atelier/scripts` ? Seulement sur la machine Lokkal, et JAMAIS quand le noyau a dit (GET /v1/capabilities) qu'il ne
 * sert pas l'Atelier : le noyau n'annonce `atelier` que lorsqu'il est allumé, une clé absente d'une réponse lue vaut donc « éteint »
 * (`capability()` rend `false`). `null` (capacités illisibles : noyau plus ancien) : on sonde une fois, un 404 vaut « éteint ».
 */
export function shouldProbeAtelier(local: boolean, capability: boolean | null): boolean {
  return local && capability !== false;
}
