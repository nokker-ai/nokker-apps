import React, { useState } from "react";
import { useStore } from "../context.js";
import { tr } from "../i18n/index.js";

/** Bandeau d'un fil de code à rouvrir (après un redémarrage du noyau local) : dit que ce n'est PAS une simple conversation, montre le
 * dossier et rouvre la session (`POST /v1/local/sessions {cwd, thread_id}`). Rien sans la capacité `local_sessions_restore`. */
export function ReopenBanner(): React.ReactElement | null {
  const store = useStore();
  const [busy, setBusy] = useState(false);
  const id = store.current?.id;
  const cwd = id ? store.codeSessions[id] : undefined;
  const alert = store.registryUnreadable;
  if (!id || !cwd || !store.toReopen[id]) return null;
  const reopen = async (): Promise<void> => {
    setBusy(true);
    try {
      await store.reopenCodeSession(id);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={`reopen-banner ${alert ? "alert" : ""}`} role={alert ? "alert" : "status"} data-reopen-banner>
      <p>{alert ? tr("The list of code sessions could not be read: no session can use its tools until you reopen it.") : tr("This code session has been closed since the machine restarted: its tools are refused until you reopen it.")}</p>
      <p className="mono fine" title={cwd}>{cwd}</p>
      <button type="button" className="btn" disabled={busy} onClick={() => void reopen()} data-reopen-session>
        {busy ? tr("Reopening…") : tr("Reopen the session")}
      </button>
    </div>
  );
}
