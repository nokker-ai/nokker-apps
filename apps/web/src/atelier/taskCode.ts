import { useEffect, useState, useSyncExternalStore } from "react";
import { applyTaskCode, emptyTaskCode, mergeTaskCodeSnapshot, type NokkerClient, type TaskCodeEvent, type TaskCodeState } from "@nokker-apps/sdk";

/**
 * Code en direct des tâches de l'Atelier (SSE `task.code`) : un petit magasin HORS du magasin React de la coque (le flux est dense et ne
 * concerne que la fenêtre ouverte). Les morceaux arrivent même sans fenêtre ouverte ; le rattrapage (`GET …/tasks/{id}/code`) comble
 * ce qui a précédé l'ouverture ou une coupure. Tout est du texte : jamais interprété.
 */
const states = new Map<string, TaskCodeState>();
const listeners = new Set<() => void>();
const MAX_TASKS = 20;

const emit = (): void => {
  for (const l of listeners) l();
};

function put(taskId: string, s: TaskCodeState): void {
  states.delete(taskId);
  states.set(taskId, s);
  while (states.size > MAX_TASKS) states.delete(states.keys().next().value as string);
  emit();
}

/** Appelé par la coque à chaque événement `task.code`. */
export function taskCodeFeed(e: TaskCodeEvent): void {
  if (typeof e.task_id !== "string" || typeof e.seq !== "number") return;
  put(e.task_id, applyTaskCode(states.get(e.task_id) ?? emptyTaskCode(), e));
}

export function taskCodeSnapshotApply(taskId: string, snap: Parameters<typeof mergeTaskCodeSnapshot>[1]): void {
  put(taskId, mergeTaskCodeSnapshot(states.get(taskId) ?? emptyTaskCode(), snap));
}

export const taskCodeOf = (taskId: string): TaskCodeState | undefined => states.get(taskId);

/** Tests. */
export function taskCodeReset(): void {
  states.clear();
  emit();
}

/** L'état du code d'une tâche ; au montage, un rattrapage (404 `unknown_task` ou erreur : on garde ce que le flux a donné). */
export function useTaskCode(client: NokkerClient, taskId: string, enabled: boolean): { s: TaskCodeState | undefined; settled: boolean } {
  const [settled, setSettled] = useState(false);
  const s = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
    () => states.get(taskId),
  );
  useEffect(() => {
    if (!enabled || !taskId) return;
    let live = true;
    client.getTaskCode(taskId).then(
      (snap) => {
        if (live) taskCodeSnapshotApply(taskId, snap);
        if (live) setSettled(true);
      },
      () => live && setSettled(true),
    );
    return () => {
      live = false;
    };
  }, [client, taskId, enabled]);
  return { s, settled };
}
