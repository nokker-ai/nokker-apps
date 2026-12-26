/** Groupes de date du tiroir : Épinglées, Aujourd'hui, Hier, 7 derniers jours, Plus ancien (ordre des lignes conservé). */
import { tr } from "../i18n/index.js";

export type DateGroup = "pinned" | "today" | "yesterday" | "week" | "older" | "automates";
/** « Automates » (fils créés par le CLI de banc ou un client non humain) ferme la liste ; replié par défaut. */
export const GROUP_ORDER: DateGroup[] = ["pinned", "today", "yesterday", "week", "older", "automates"];

const DAY = 86_400_000;
const dayStart = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Groupe d'une date ISO (jours civils locaux) ; une date illisible va dans « Plus ancien ». */
export function dateGroup(iso: string | null | undefined, now: Date = new Date()): DateGroup {
  const t = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return "older";
  const today = dayStart(now);
  if (t >= today) return "today"; // y compris une horloge légèrement en avance
  if (t >= today - DAY) return "yesterday";
  if (t >= today - 7 * DAY) return "week";
  return "older";
}

export function groupLabel(g: DateGroup): string {
  switch (g) {
    case "pinned":
      return tr("Pinned");
    case "today":
      return tr("Today");
    case "yesterday":
      return tr("Yesterday");
    case "week":
      return tr("Last 7 days");
    case "automates":
      return tr("Bots");
    default:
      return tr("Earlier");
  }
}

/** Range des éléments déjà triés dans leurs groupes (groupes vides omis). */
export function groupItems<T>(items: T[], groupOf: (x: T) => DateGroup): Array<{ group: DateGroup; items: T[] }> {
  const by = new Map<DateGroup, T[]>();
  for (const x of items) {
    const g = groupOf(x);
    by.set(g, [...(by.get(g) ?? []), x]);
  }
  return GROUP_ORDER.filter((g) => by.has(g)).map((g) => ({ group: g, items: by.get(g)! }));
}

/** Un fil d'automate (champ `automate` du noyau, capacité `thread_automate`) ; sans la capacité, rien n'est rangé à part. */
export const isAutomateThread = (t: { automate?: boolean } | null | undefined, capable: boolean): boolean => capable && t?.automate === true;

/** Groupe d'un fil du cloud : épinglé, automate (sans la capacité : jamais), sinon sa date. Un fil masqué n'est pas listé. */
export function threadGroup(t: { pinned?: boolean; automate?: boolean; updated_at: string }, capable: boolean, now: Date = new Date()): DateGroup {
  if (isAutomateThread(t, capable)) return "automates";
  return t.pinned ? "pinned" : dateGroup(t.updated_at, now);
}

/** Le groupe « Automates » est replié tant que la personne ne l'a pas ouvert ; son choix est gardé sur cet appareil (jamais bloquant). */
export const AUTOMATES_OPEN_KEY = "nokker.web.automatesOpen";
export function readAutomatesOpen(store: Pick<Storage, "getItem"> | null = safeStorage()): boolean {
  try {
    return store?.getItem(AUTOMATES_OPEN_KEY) === "1";
  } catch {
    return false;
  }
}
export function writeAutomatesOpen(open: boolean, store: Pick<Storage, "setItem" | "removeItem"> | null = safeStorage()): void {
  try {
    if (open) store?.setItem(AUTOMATES_OPEN_KEY, "1");
    else store?.removeItem(AUTOMATES_OPEN_KEY);
  } catch {
    /* stockage absent ou refusé : le choix ne survit pas au rechargement, rien de plus */
  }
}
function safeStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** « Masqués » : `GET /v1/threads?hidden=1` rend les masqués EN PLUS des autres fils ; on ne garde que ceux que le noyau dit masqués. */
export function onlyHidden<T extends { hidden?: boolean | null }>(threads: readonly T[]): T[] {
  return threads.filter((t) => t.hidden === true);
}
