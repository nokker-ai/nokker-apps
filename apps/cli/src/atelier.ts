/**
 * Atelier côté terminal (L5) — pur, testable sans Ink ni réseau : formatage de `/scripts`, résolution d'un script par id ou nom,
 * ligne d'étapes d'une bulle `task`, `guides_dropped`. TOUT ce qui vient d'une page web ou du modèle (dernière valeur, journal, nom,
 * objet, consignes) est du TEXTE NON FIABLE : une ligne, tronquée, sans séquence d'échappement terminal.
 */
import { localized, type AtelierScriptView, type TaskState, type TaskStep } from "@nokker-apps/sdk";
import { lang, t } from "./i18n/index.js";

/** Une ligne de texte sûre pour un terminal : sans caractère de contrôle (ESC, CSI…), espaces réduits, tronquée. */
export function oneLine(v: unknown, max = 80): string {
  const raw = v === null || v === undefined ? "" : typeof v === "string" ? v : (() => { try { return JSON.stringify(v); } catch { return String(v); } })();
  const clean = raw.replace(/[\u0000-\u001f\u007f-\u009f]/g, " ").replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

export function scriptStateWord(s: AtelierScriptView["state"]): string {
  switch (s) {
    case "active": return t("enabled");
    case "paused": return t("paused");
    case "broken": return t("broken");
    case "removed": return t("removed");
    default: return oneLine(s, 20);
  }
}

/** Libellé d'une étape : TOUJOURS celui du noyau (`flow.LABELS`, relu par HPC) : une seule source, une seule ligne sûre. */
export function stepText(st: Pick<TaskStep, "op" | "label" | "label_en">): string {
  return oneLine(localized(lang(), st.label, st.label_en), 60);
}

/** Titre d'une tâche dans la langue du terminal (`title_en` seulement pour un titre par défaut). */
export function taskTitleText(b: { title: string; state?: Pick<TaskState, "title_en"> }): string {
  return oneLine(localized(lang(), b.title, b.state?.title_en), 80);
}

/** « Cliquer : Enregistrer · 2/3 » : l'étape en cours (ou la dernière) et le compte des étapes faites. */
export function stepsLine(s: Pick<TaskState, "steps">): string {
  const steps = Array.isArray(s.steps) ? s.steps : [];
  if (!steps.length) return "";
  const cur = steps.find((x) => x.state === "running") ?? steps[steps.length - 1]!;
  const done = steps.filter((x) => x.state === "done").length;
  return `${stepText(cur)} · ${done}/${steps.length}`;
}

const STEP_MARK: Record<string, string> = { planned: "○", running: "◐", done: "✓", refused: "✕", self: "☞", failed: "!", stopped: "■" };

/** `/bubble` d'une bulle `task` : titre, état, étapes une par ligne, consignes non prises (texte brut, la dernière liste). */
export function formatTaskBubble(b: { title: string; id: string; state: TaskState }): string {
  const s = b.state;
  const lines = [`◇ ${taskTitleText(b)} [${s.source === "atelier" ? t("Workshop task") : t("Desktop task")} · ${oneLine(s.status, 20)}] (${b.id})`];
  if (s.notice) lines.push(`  ${oneLine(localized(lang(), s.notice, s.notice_en), 300)}`);
  for (const st of Array.isArray(s.steps) ? s.steps : []) {
    lines.push(`  ${STEP_MARK[st.state] ?? "·"} ${stepText(st)}${st.detail ? ` — ${oneLine(st.detail, 80)}` : ""}`);
  }
  for (const g of Array.isArray(s.guides_dropped) ? s.guides_dropped : []) {
    if (typeof g === "string") lines.push(`  ${t("Instruction not taken into account: the task was already over.")} ${oneLine(g, 200)}`);
  }
  return lines.join("\n");
}

/** `/scripts` : une ligne par script (id court, état, nom, prochain passage, dernière valeur). */
export function formatScripts(list: AtelierScriptView[]): string {
  const rows = list.filter((s) => s.state !== "removed");
  if (!rows.length) return t("No scheduled script yet. Ask Nokker to watch something for you.");
  const out = [t("Scheduled scripts:")];
  for (const s of rows) {
    const next = s.next_run_at ? ` · ${t("next: {0}", new Date(s.next_run_at).toLocaleString())}` : "";
    const last = oneLine(s.last_value, 60);
    out.push(`  ${s.id}  ${scriptStateWord(s.state).padEnd(8)} ${oneLine(s.name, 40)}${next}${last ? ` · ${t("Last value")}: ${last}` : ""}${s.pending ? ` · ${t("to approve")}` : ""}`);
  }
  out.push(t("/scripts pause|resume|run|rollback|remove <id|name>"));
  return out.join("\n");
}

/** Un script désigné par son id (entier ou préfixe) ou par son nom (insensible à la casse, préfixe) : `null` si rien, `"ambiguous"` si plusieurs. */
export function findScript(list: AtelierScriptView[], token: string): AtelierScriptView | "ambiguous" | null {
  const n = token.trim().toLowerCase();
  if (!n) return null;
  const live = list.filter((s) => s.state !== "removed");
  const exact = live.filter((s) => s.id.toLowerCase() === n || s.name.toLowerCase() === n);
  if (exact.length === 1) return exact[0]!;
  const near = live.filter((s) => s.id.toLowerCase().startsWith(n) || s.name.toLowerCase().includes(n));
  return near.length === 1 ? near[0]! : near.length > 1 ? "ambiguous" : null;
}
