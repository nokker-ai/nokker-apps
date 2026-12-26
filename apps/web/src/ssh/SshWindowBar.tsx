/**
 * Ligne « fenêtre de diagnostic ssh ouverte » au-dessus du composer (core docs/SSH-SESSION-CARD.md) : hôtes, échéance, commandes utilisées /
 * maximum, et le bouton « Fermer ». Rien sans événement `ssh.session` : sans le drapeau du noyau, jamais rien ici.
 */
import React, { useEffect, useState } from "react";
import { useStore } from "../context.js";
import { shellLang, tr } from "../i18n/index.js";
import { formatUntil, sshWindowOf } from "./window.js";

const hhmm = (ms: number): string => formatUntil(ms, shellLang());

export function SshWindowBar({ threadId }: { threadId: string | null | undefined }): React.ReactElement | null {
  const store = useStore();
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);
  const w = sshWindowOf(store.sshWindows, threadId, now);
  if (!w || !threadId) return null;
  return (
    <div className="hook-notice" role="status" data-ssh-window>
      <span>{tr("Diagnostic session on {0} until {1} — commands: {2} of {3}.", w.hosts.join(", "), hhmm(w.until), w.used, w.max)}</span>
      <button
        type="button"
        className="btn"
        data-ssh-close
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void store.closeSshWindow(threadId).finally(() => setBusy(false));
        }}
      >
        {tr("Close")}
      </button>
    </div>
  );
}
