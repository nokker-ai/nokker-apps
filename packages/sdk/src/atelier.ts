/**
 * L'Atelier (core docs/ATELIER.md, p2/atelier) : scripts écrits par Nokker, essayés en bac, installés chez la personne.
 * Tout ce qui vient du modèle ou de pages web (code, `last_value`, journal, nom, objet, domaines) est du TEXTE NON FIABLE :
 * les clients l'affichent en texte brut, jamais en HTML, jamais en markdown, jamais en lien construit depuis ce contenu.
 */

/** Carte d'installation : `arguments.card` d'une approbation d'outil `atelier_install` (posée par le noyau). */
export interface AtelierCard {
  name: string;
  purpose: string;
  schedule: { cron: string; tz: string };
  domains: string[];
  folders: string[];
  notify: { channel: string; when: string };
  budget: { runs_per_day?: number; seconds_per_run?: number; memory_mb?: number; bytes_out_mb?: number; model_calls_per_day?: number };
  /** Texte fixe du noyau (relu par HPC), à afficher TEL QUEL : l'accord couvre la réparation à droits constants. */
  notice?: string;
  /** `notice` en anglais : une personne en anglais DOIT le lire avant d'approuver (l'accord couvre la réparation à droits constants) ; ADDITIF, absent sans version anglaise. */
  notice_en?: string;
  /** Id du script quand la carte approuve une RÉPARATION à droits changés. */
  repair_of?: string;
  /** Brouillon dont « Voir le code » charge le code (posé par le noyau dans `card`). */
  draft_id?: string;
}

export const ATELIER_INSTALL_TOOL = "atelier_install";

export const isAtelierInstall = (a: { tool_name?: string }): boolean => a.tool_name === ATELIER_INSTALL_TOOL;

const str = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");
const strs = (v: unknown, n: number, max: number): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, n).map((x) => x.slice(0, max)) : []);
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/** `arguments.card` lu défensivement (bornes, types) ; `null` si absent ou pas un objet. */
export function parseAtelierCard(args: Record<string, unknown> | undefined): AtelierCard | null {
  const c = args?.["card"];
  if (!c || typeof c !== "object" || Array.isArray(c)) return null;
  const o = c as Record<string, unknown>;
  const sch = (o["schedule"] && typeof o["schedule"] === "object" ? o["schedule"] : {}) as Record<string, unknown>;
  const nf = (o["notify"] && typeof o["notify"] === "object" ? o["notify"] : {}) as Record<string, unknown>;
  const bd = (o["budget"] && typeof o["budget"] === "object" ? o["budget"] : {}) as Record<string, unknown>;
  return {
    name: str(o["name"], 120),
    purpose: str(o["purpose"], 400),
    schedule: { cron: str(sch["cron"], 80), tz: str(sch["tz"], 60) },
    domains: strs(o["domains"], 50, 253),
    folders: strs(o["folders"], 50, 300),
    notify: { channel: str(nf["channel"], 20), when: str(nf["when"], 20) },
    notice: str(o["notice"], 600) || undefined,
    notice_en: str(o["notice_en"], 600) || undefined,
    repair_of: str(o["repair_of"], 80) || undefined,
    draft_id: str(o["draft_id"], 80) || undefined,
    budget: {
      runs_per_day: num(bd["runs_per_day"]),
      seconds_per_run: num(bd["seconds_per_run"]),
      memory_mb: num(bd["memory_mb"]),
      bytes_out_mb: num(bd["bytes_out_mb"]),
      model_calls_per_day: num(bd["model_calls_per_day"]),
    },
  };
}

/** `GET /v1/local/atelier/drafts/{id}/code` (brouillon) ou `.../scripts/{id}/code` (installé) : fichiers en texte brut (≤ 512 Kio). */
export interface AtelierCode {
  draft_id?: string;
  script_id?: string;
  version?: number;
  code_sha: string;
  digest?: string;
  files: Record<string, string>;
}

export type AtelierScriptState = "active" | "paused" | "broken" | "removed";

/** Une ligne du journal d'un script (≤ 20). `text` vient de pages web : texte non fiable. */
export interface AtelierJournalEntry {
  at: string;
  trigger: string;
  status: "ok" | "failed" | "skipped";
  text?: string;
  version?: number;
  changed?: boolean;
  seconds?: number;
  code?: string;
  network?: { bytes_out?: number; denied?: string[] };
}

/** Vue d'un script installé (`GET /v1/local/atelier/scripts[/{id}]`, jeton local ; 404 `disabled` si l'Atelier est éteint). */
export interface AtelierScriptView {
  id: string;
  name: string;
  purpose: string;
  state: AtelierScriptState;
  version: number;
  code_sha: string;
  approved_digest?: string;
  next_run_at: string | null;
  /** Dernière valeur lue sur une page : NON FIABLE, n'importe quel JSON. */
  last_value: unknown;
  last_ok_at: string | null;
  fails: number;
  schedule: { cron?: string; tz?: string };
  domains: string[];
  notify: { channel?: string; when?: string };
  journal: AtelierJournalEntry[];
  /** Réparation à droits changés qui attend une carte (pastille « à approuver »). */
  pending: null | { rights: string[]; draft_id: string; digest: string };
}

export type AtelierScriptAction = "pause" | "resume" | "remove" | "rollback" | "run";

// ---------------------------------------------------------------------------
// Code en direct d'une tâche de l'Atelier (SSE `task.code` + rattrapage `GET /v1/local/atelier/tasks/{id}/code`)
// ---------------------------------------------------------------------------

/** Événement SSE `task.code` : `text` est un AJOUT (≤ 2 Kio, coupé sur fin de ligne) ; `seq` croît par tâche, toutes tentatives confondues ;
 * `done: true` sur le dernier morceau d'une tentative. Texte brut, fichiers à la suite, chacun précédé de « # ── nom ── ». */
export interface TaskCodeEvent {
  type: "task.code";
  task_id: string;
  thread_id: string;
  attempt: number;
  draft_id: string;
  seq: number;
  text: string;
  done?: boolean;
  /** L5b : `true` tant que le modèle écrit (le code n'est PAS encore contrôlé) ; morceaux de lignes complètes. */
  live?: boolean;
  /** L5b : texte du noyau (relu par HPC), à afficher TEL QUEL, jamais réécrit ni traduit. */
  note?: string;
  /** `note` en anglais (repli : le français). */
  note_en?: string;
  /** L5b, sur le dernier événement d'une tentative : `accepted` (le contrôle a accepté la forme et les droits du brouillon : PAS « vérifié »), `refused`, `interrupted`. */
  status?: TaskCodeStatus;
}

export type TaskCodeStatus = "accepted" | "refused" | "interrupted";

export interface TaskCodeAttempt {
  attempt: number;
  draft_id: string;
  text: string;
  done: boolean;
  live?: boolean;
  status?: string;
  note?: string;
  note_en?: string;
}

/** Réponse de `GET /v1/local/atelier/tasks/{task_id}/code` (jeton propriétaire ; 404 `unknown_task`). */
export interface TaskCodeSnapshot {
  task_id: string;
  seq: number;
  attempts: TaskCodeAttempt[];
  /** `true` : relu du disque après un redémarrage ou au-delà des tâches en mémoire ; UNE seule tentative (la dernière), pas l'historique. */
  saved?: boolean;
}

/** Plafond d'affichage du code d'une tentative (le noyau écrit « code tronqué à l'affichage » au-delà de 200 Kio). */
export const TASK_CODE_MAX = 200_000;

export interface TaskCodeState {
  seq: number;
  attempts: TaskCodeAttempt[];
  truncated: boolean;
  /** Le code vient du disque du noyau : seule la dernière tentative est gardée. */
  saved?: boolean;
}

export const emptyTaskCode = (): TaskCodeState => ({ seq: 0, attempts: [], truncated: false });

const capText = (t: string): { text: string; cut: boolean } => (t.length > TASK_CODE_MAX ? { text: t.slice(0, TASK_CODE_MAX), cut: true } : { text: t, cut: false });

/** Ajoute un morceau (pur). Un `seq` déjà vu ou plus ancien est ignoré (doublon SSE / rattrapage) ; un trou n'est pas comblé ici. */
export function applyTaskCode(s: TaskCodeState, e: Pick<TaskCodeEvent, "attempt" | "draft_id" | "seq" | "text" | "done" | "live" | "note" | "note_en" | "status">): TaskCodeState {
  if (e.seq <= s.seq) return s;
  const attempts = s.attempts.map((a) => ({ ...a }));
  let a = attempts.find((x) => x.attempt === e.attempt);
  if (!a) {
    a = { attempt: e.attempt, draft_id: e.draft_id, text: "", done: false };
    attempts.push(a);
    attempts.sort((x, y) => x.attempt - y.attempt);
  }
  const { text, cut } = capText(a.text + (typeof e.text === "string" ? e.text : ""));
  a.text = text;
  if (e.done === true) a.done = true;
  if (typeof e.draft_id === "string" && e.draft_id) a.draft_id = e.draft_id;
  if (typeof e.live === "boolean") a.live = e.live;
  if (e.done === true) a.live = false;
  if (typeof e.note === "string" && e.note) a.note = e.note.slice(0, 600);
  if (typeof e.note_en === "string" && e.note_en) a.note_en = e.note_en.slice(0, 600);
  if (e.status === "accepted" || e.status === "refused" || e.status === "interrupted") a.status = e.status;
  return { seq: e.seq, attempts, truncated: s.truncated || cut };
}

/** Rattrapage : l'instantané remplace l'état s'il est plus récent ; les morceaux SSE déjà appliqués au-delà de `snap.seq` ne sont pas rejoués ici. */
export function mergeTaskCodeSnapshot(s: TaskCodeState, snap: TaskCodeSnapshot): TaskCodeState {
  if (snap.seq < s.seq) return s;
  let truncated = s.truncated;
  const attempts = (Array.isArray(snap.attempts) ? snap.attempts : []).map((a) => {
    const c = capText(typeof a.text === "string" ? a.text : "");
    truncated = truncated || c.cut;
    // Le rattrapage ne porte pas `note` : on garde celle que le flux a déjà donnée pour cette tentative (jamais réécrite).
    const prev = s.attempts.find((x) => x.attempt === a.attempt);
    if (!a.note && prev?.note) a = { ...a, note: prev.note };
    if (!a.note_en && prev?.note_en) a = { ...a, note_en: prev.note_en };
    return { attempt: a.attempt, draft_id: String(a.draft_id ?? ""), text: c.text, done: a.done === true, ...(typeof a.live === "boolean" ? { live: a.live } : {}), ...(typeof a.status === "string" && a.status ? { status: a.status } : {}), ...(typeof a.note === "string" && a.note ? { note: a.note.slice(0, 600) } : {}), ...(typeof a.note_en === "string" && a.note_en ? { note_en: a.note_en.slice(0, 600) } : {}) };
  });
  return { seq: snap.seq, attempts, truncated, ...(snap.saved === true ? { saved: true } : {}) };
}
