import React, { useState } from "react";
import { NokkerApiError, isClosedTask, localized, type BubbleBase, type TaskState, type TaskStep, type TaskStepState, type TaskStatus } from "@nokker-apps/sdk";
import { useStore } from "../context.js";
import { shellLang, tr } from "../i18n/index.js";
import { TaskCode } from "../atelier/TaskCode.js";

/**
 * Bulle `task` (core p2/desktop-l2) : « ce que fait l'agent », en direct. Aucun bouton venant du noyau (`actions: []`) ;
 * Arrête (`cancelTurn`) et Guide (`sendTaskGuide`) sont ceux du client, actifs tant que la tâche tourne ou attend.
 * Les libellés d'étapes viennent du noyau (français) ; `detail` est un texte NON FIABLE : jamais de HTML.
 */
export function stepStateLabel(s: TaskStepState): string {
  switch (s) {
    case "planned": return tr("task|planned");
    case "running": return tr("task|in progress");
    case "done": return tr("task|done");
    case "refused": return tr("task|refused");
    case "self": return tr("task|done by you");
    case "failed": return tr("task|failed");
    case "stopped": return tr("task|stopped");
    default: return String(s);
  }
}

/** Glyphe + mot : l'état ne repose jamais sur la couleur seule. */
const STEP_GLYPH: Record<TaskStepState, string> = { planned: "○", running: "◐", done: "✓", refused: "✕", self: "☞", failed: "!", stopped: "■" };

export function taskStatusLabel(s: TaskStatus): string {
  switch (s) {
    case "running": return tr("task|in progress");
    case "waiting": return tr("task|waiting for your answer");
    case "done": return tr("task|done");
    case "stopped": return tr("task|stopped");
    case "failed": return tr("task|failed");
    default: return String(s);
  }
}

/** Libellé d'une étape : TOUJOURS celui du noyau (`flow.LABELS`, relu par HPC) : une seule source, aucune réécriture côté client. */
export function stepLabel(st: TaskStep): string {
  return localized(shellLang(), st.label, st.label_en);
}

/** Titre de la tâche dans la langue de l'interface (`title_en` seulement pour un titre par défaut ; un nom de script reste tel quel). */
export function taskTitle(s: Pick<TaskState, "title" | "title_en">): string {
  return localized(shellLang(), s.title, s.title_en);
}

export const taskLive = (s: TaskStatus): boolean => s === "running" || s === "waiting";

/** Arrête + Guide d'une tâche (barre permanente du fil, `TaskBar`) : actifs tant que la tâche tourne ou attend. */
export function TaskControls({ threadId, turnRunning = true }: { threadId: string; turnRunning?: boolean }): React.ReactElement {
  const store = useStore();
  const [text, setText] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function stop(): Promise<void> {
    if (busy) return;
    setBusy(true);
    try {
      await store.client.cancelTurn(threadId);
      setNote(tr("Stop requested."));
    } catch (e) {
      setNote(e instanceof NokkerApiError ? e.serverMessage : tr("Could not stop the task."));
    } finally {
      setBusy(false);
    }
  }

  async function guide(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    try {
      await store.client.sendTaskGuide(threadId, t);
      setText("");
      setNote(tr("Instruction sent: it is taken into account at the next step."));
    } catch (err) {
      const code = err instanceof NokkerApiError ? (err.body as { error?: { code?: string } } | undefined)?.error?.code : undefined;
      setNote(code === "no_task" ? tr("No turn is running: send a normal message instead.") : code === "too_many_guides" ? tr("Three instructions are already waiting: wait for the next step.") : err instanceof NokkerApiError && err.status === 404 ? tr("The desktop is switched off.") : err instanceof NokkerApiError ? err.serverMessage : tr("Could not send the instruction."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form className="task-controls" onSubmit={(e) => void guide(e)}>
        {/* Le Guide n'est pris qu'au pas suivant d'un tour en cours : sans tour, le noyau répond 409 `no_task` ; on propose alors un message normal. */}
        {turnRunning ? (
          <>
            <input type="text" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr("Add an instruction…")} aria-label={tr("Instruction for the task")} />
            <button type="submit" className="btn" disabled={busy || !text.trim()}>{tr("task|Guide")}</button>
          </>
        ) : (
          <p className="fine" data-task-no-turn>{tr("No turn is running: send a normal message instead.")}</p>
        )}
        <button type="button" className="btn danger" disabled={busy} onClick={() => void stop()}>{tr("task|Stop")}</button>
      </form>
      {note ? <p className="fine" role="status">{note}</p> : null}
    </>
  );
}

/** Étape en cours (ou la dernière) : une ligne pour la barre. */
export function currentStep(s: TaskState): TaskStep | undefined {
  const steps = Array.isArray(s.steps) ? s.steps : [];
  return steps.find((x) => x.state === "running") ?? steps[steps.length - 1];
}

/** Barre permanente en bas du fil tant qu'une tâche tourne ou attend : la bulle peut sortir de l'écran, Arrête et Guide restent à portée. */
export function TaskBar({ threadId }: { threadId: string | null }): React.ReactElement | null {
  const store = useStore();
  if (!threadId) return null;
  const b = store.bubbles.find((x) => x.kind === "task" && x.thread_id === threadId && !x.closed_at && taskLive((x.state as TaskState).status)) as (BubbleBase & { state: TaskState }) | undefined;
  if (!b) return null;
  const s = b.state;
  const cur = currentStep(s);
  return (
    <div className="task-bar" data-task-bar data-task-status={s.status} role="region" aria-label={tr("Running task")}>
      <p className="fine task-bar-line">
        <strong>{taskTitle(s)}</strong>
        {s.app ? ` · ${s.app}` : ""} · {taskStatusLabel(s.status)}
        {cur ? ` · ${stepLabel(cur)}` : ""}
      </p>
      <TaskControls threadId={threadId} turnRunning={store.sending || store.streaming !== null || store.live !== null || store.startedMessage !== null} />
    </div>
  );
}

export function TaskBody({ b }: { b: BubbleBase & { state: TaskState }; readOnly?: boolean }): React.ReactElement {
  const s = b.state;
  const store = useStore();
  const steps: TaskStep[] = Array.isArray(s.steps) ? s.steps : [];
  return (
    <div className="bubble-body task-body" data-task data-task-status={s.status}>
      <p className="fine" data-task-source>
        {s.source === "atelier" ? tr("Workshop task") : tr("Desktop task")}
        {s.app ? ` · ${s.app}` : ""} · {taskStatusLabel(s.status)}
      </p>
      {s.notice ? <p className="task-notice" data-task-notice>{localized(shellLang(), s.notice, s.notice_en)}</p> : null}
      {s.folded && s.folded > 0 ? <p className="fine">{tr("{0} earlier steps folded", s.folded)}</p> : null}
      <ol className="task-steps">
        {steps.map((st) => (
          <li key={st.id} className={`task-step ${st.state}`} data-step-state={st.state}>
            <span className="task-glyph" aria-hidden="true">{STEP_GLYPH[st.state] ?? "·"}</span>
            <span className="task-label">{stepLabel(st)}</span>
            {st.detail ? <span className="fine task-detail"> {st.detail}</span> : null}
            <span className="chip task-state">{stepStateLabel(st.state)}</span>
          </li>
        ))}
      </ol>
      {Array.isArray(s.guides_dropped) && s.guides_dropped.length ? (
        // Consignes que la tâche n'a pas prises : texte seul, la dernière liste, sans rejeu (la personne les renvoie si elle veut).
        <ul className="task-dropped" data-task-dropped>
          {s.guides_dropped.filter((g): g is string => typeof g === "string").map((g, i) => (
            <li key={i}><strong>{tr("Instruction not taken into account: the task was already over.")}</strong> <span className="mono">{g}</span></li>
          ))}
        </ul>
      ) : null}
      {s.source === "atelier" && s.task_id ? <TaskCode client={store.client} taskId={s.task_id} closed={isClosedTask(b)} /> : null}
    </div>
  );
}
