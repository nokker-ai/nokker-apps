import React, { useState } from "react";
import { localized, type NokkerClient, type TaskCodeState } from "@nokker-apps/sdk";
import { shellLang, tr } from "../i18n/index.js";
import { useTaskCode } from "./taskCode.js";

/**
 * Le code d'une tâche de l'Atelier, en lecture seule (zone `<pre>`) : écrit par le MODÈLE, donc TEXTE BRUT, jamais interprété (pas de
 * HTML, pas de markdown, pas de lien). Une tentative = un essai ; la dernière est montrée par défaut. Tant que la tentative n'est pas
 * terminée, l'étiquette « en cours d'écriture, pas encore contrôlé » reste affichée (jamais « vérifié » : le contrôle du noyau vérifie la forme et
 * les droits, pas ce que fait le script ; le statut `accepted` ne se traduit jamais par « vérifié ») (le noyau n'envoie le code qu'une fois le brouillon
 * validé pour l'instant ; le flux pendant l'écriture viendra ensuite).
 */
/** Le statut final d'une tentative en un mot neutre ; `accepted` n'est JAMAIS rendu par « vérifié ». */
export function attemptStatusLabel(s: string): string {
  switch (s) {
    case "accepted": return tr("accepted");
    case "refused": return tr("refused");
    case "interrupted": return tr("interrupted");
    default: return s;
  }
}

export function TaskCodeView({ s }: { s: TaskCodeState }): React.ReactElement | null {
  const [pick, setPick] = useState<number | null>(null);
  if (!s.attempts.length) return null;
  const cur = s.attempts.find((a) => a.attempt === pick) ?? s.attempts[s.attempts.length - 1]!;
  return (
    <section className="task-code" data-task-code>
      {s.attempts.length > 1 ? (
        <div className="chip-row" role="tablist" aria-label={tr("Attempts")}>
          {s.attempts.map((a) => (
            <button key={a.attempt} type="button" role="tab" aria-selected={a.attempt === cur.attempt} className={`chip-btn${a.attempt === cur.attempt ? " on" : ""}`} onClick={() => setPick(a.attempt)}>
              {tr("Attempt {0}", a.attempt)}
            </button>
          ))}
        </div>
      ) : null}
      {/* Le texte du noyau (note) est affiché TEL QUEL ; sans note, tant que la tentative n'est pas terminée, notre étiquette fixe. Jamais « vérifié » :
          `accepted` = le contrôle a accepté la forme et les droits, pas ce que fait le script. */}
      {cur.note ? <p className="fine" data-task-code-note>{localized(shellLang(), cur.note, cur.note_en)}</p> : cur.done ? null : <p className="fine" data-task-code-writing>{tr("Being written, not checked yet.")}</p>}
      {cur.status ? <span className={`chip ${cur.status === "accepted" ? "" : "warn"}`} data-task-code-status={cur.status}>{attemptStatusLabel(cur.status)}</span> : null}
      <pre className="code-pre" tabIndex={0} data-task-code-text>{cur.text}</pre>
      {s.truncated ? <p className="fine">{tr("Code truncated for display.")}</p> : null}
      {s.saved ? <p className="fine" data-task-code-saved>{tr("Only the last attempt is kept.")}</p> : null}
    </section>
  );
}

/** `closed` : la tâche est terminée (bulle conservée) ; sans code retrouvé, on le dit (le code d'un script installé reste lisible par « Voir le code »). */
export function TaskCode({ client, taskId, closed = false }: { client: NokkerClient; taskId: string; closed?: boolean }): React.ReactElement | null {
  const { s, settled } = useTaskCode(client, taskId, true);
  if (s && s.attempts.length) return <TaskCodeView s={s} />;
  return closed && settled ? <p className="fine" data-task-code-gone>{tr("The code of this attempt is no longer available here.")}</p> : null;
}
