/**
 * Bulles que le web n'affiche pas : celles de la maison connectée (`home`, `home_watch`), posées par le noyau à chaque
 * entité touchée ou lue. Aucun rendu ici (le web n'en a pas) : elles sont écartées de la liste de l'interface, donc du
 * compteur, de « Ranger les bulles » et du calque, sans message « type non géré ». Les données restent chez le noyau.
 *
 * Les tâches (`task`) fermées sont conservées dans le fil (relire étapes et code) mais l'interface reste sobre : seules les
 * `CLOSED_TASKS_MAX` plus récentes de chaque fil occupent la pile ; les plus anciennes restent dans l'historique du fil.
 */
import { capClosedTasks, CLOSED_TASKS_MAX } from "@nokker-apps/sdk";

export { capClosedTasks, CLOSED_TASKS_MAX };

type Row = { id: string; kind: string; thread_id?: string | null; closed_at?: string | null; updated_at?: string };

const HIDDEN_KINDS: ReadonlySet<string> = new Set(["home", "home_watch"]);

export function visibleBubbles<T extends Row>(list: readonly T[]): T[] {
  return capClosedTasks(list.filter((b) => !HIDDEN_KINDS.has(b.kind)));
}
