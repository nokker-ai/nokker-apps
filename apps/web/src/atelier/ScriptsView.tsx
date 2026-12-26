import React, { useCallback, useEffect, useState } from "react";
import { NokkerApiError, isAtelierInstall, parseAtelierCard, type AtelierJournalEntry, type AtelierScriptAction, type AtelierScriptView, type NokkerClient } from "@nokker-apps/sdk";
import { ApprovalCard } from "../bubbles/kinds.js";
import { tr } from "../i18n/index.js";
import { cronToText } from "./cron.js";
import { CodeToggle } from "./CodeView.js";
import { allowedActions, valueText } from "./model.js";

export function scriptStateLabel(s: AtelierScriptView["state"]): string {
  switch (s) {
    case "active": return tr("enabled");
    case "paused": return tr("paused");
    case "broken": return tr("broken");
    case "removed": return tr("removed");
    default: return String(s);
  }
}

const when = (iso: string | null): string => (iso ? new Date(iso).toLocaleString() : "—");

function Journal({ rows }: { rows: AtelierJournalEntry[] }): React.ReactElement {
  if (!rows.length) return <p className="fine">{tr("No run yet.")}</p>;
  return (
    <ul className="atelier-journal" data-atelier-journal>
      {rows.slice().reverse().map((j, i) => (
        <li key={`${j.at}-${i}`}>
          <span className="fine">{when(j.at)}</span>{" "}
          <span className={`chip ${j.status === "ok" ? "ok" : j.status === "failed" ? "ko" : ""}`}>{j.status === "ok" ? tr("ok") : j.status === "failed" ? tr("failed") : tr("run|skipped")}</span>
          {j.changed ? <span className="chip warn">{tr("changed")}</span> : null}
          {j.text ? <span className="fine"> {valueText(j.text, 200)}</span> : null}
          {j.network?.denied?.length ? <span className="fine"> · {tr("blocked: {0}", valueText(j.network.denied.join(", "), 120))}</span> : null}
        </li>
      ))}
    </ul>
  );
}

function ScriptCard({ s, client, onChanged }: { s: AtelierScriptView; client: NokkerClient; onChanged: () => void }): React.ReactElement {
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<null | "remove" | "rollback">(null);
  const [note, setNote] = useState<string | null>(null);
  const [cardId, setCardId] = useState<string | null>(null);
  const can = allowedActions(s);
  const sched = s.schedule.cron ? cronToText(s.schedule.cron) ?? tr("Schedule: {0}", s.schedule.cron) : "";

  const act = useCallback(async (a: AtelierScriptAction): Promise<void> => {
    setBusy(true);
    setConfirm(null);
    try {
      if (a === "run") await client.atelierScriptAction(s.id, "run");
      else await client.atelierScriptAction(s.id, a);
      setNote(a === "run" ? tr("Run requested.") : null);
      onChanged();
    } catch (e) {
      setNote(e instanceof NokkerApiError && e.status === 409 ? tr("Not possible in this state.") : tr("The action failed."));
    } finally {
      setBusy(false);
    }
  }, [client, s.id, onChanged]);

  // Une réparation à droits changés pose une carte `atelier_install` ORDINAIRE : on retrouve celle qui attend par `pending.draft_id`
  // (lu dans `card`, jamais ailleurs dans les arguments) et on la montre ici, avec ses boutons habituels.
  const openCard = useCallback(async (): Promise<void> => {
    try {
      const want = s.pending?.draft_id;
      const found = (await client.listApprovals("pending")).find((a) => isAtelierInstall(a) && parseAtelierCard(a.arguments)?.draft_id === want);
      if (found) setCardId(found.id);
      else setNote(tr("The card is not waiting any more."));
    } catch {
      setNote(tr("The action failed."));
    }
  }, [client, s.pending?.draft_id]);

  return (
    <article className="atelier-script" data-atelier-script data-script-state={s.state}>
      <header>
        <strong>{s.name}</strong> <span className="chip" data-script-state-chip>{scriptStateLabel(s.state)}</span>
        {s.pending ? <span className="chip warn" data-script-pending>{tr("to approve")}</span> : null}
      </header>
      <p className="fine">{s.purpose}</p>
      <dl className="kv atelier-kv">
        <dt>{tr("When")}</dt><dd>{sched}{s.next_run_at ? ` · ${tr("next: {0}", when(s.next_run_at))}` : ""}</dd>
        <dt>{tr("Allowed sites")}</dt><dd>{s.domains.length ? s.domains.join(", ") : tr("none")}</dd>
        <dt>{tr("Last value")}</dt><dd data-script-last>{valueText(s.last_value) || "—"}{s.last_ok_at ? ` (${when(s.last_ok_at)})` : ""}</dd>
        <dt>{tr("Version")}</dt><dd>{s.version}{s.fails ? ` · ${s.fails === 1 ? tr("1 failure") : tr("{0} failures in a row", s.fails)}` : ""}</dd>
      </dl>
      {s.pending ? (
        <p className="fine" data-script-pending-text>{tr("A repair that changes its rights is waiting for your approval.")}{s.pending.rights.length ? ` ${tr("Rights: {0}", valueText(s.pending.rights.join(", "), 200))}` : ""}</p>
      ) : null}
      {s.pending && !cardId ? <button type="button" className="btn btn-brass" onClick={() => void openCard()} data-script-open-card>{tr("Show the card")}</button> : null}
      {cardId ? <div data-script-card><ApprovalCard approvalId={cardId} uid={`script-${s.id}`} /></div> : null}
      <div className="bubble-actions">
        {can.pause ? <button type="button" className="btn" disabled={busy} onClick={() => void act("pause")}>{tr("Pause")}</button> : null}
        {can.resume ? <button type="button" className="btn" disabled={busy} onClick={() => void act("resume")}>{tr("Resume")}</button> : null}
        {can.run ? <button type="button" className="btn" disabled={busy} onClick={() => void act("run")}>{tr("Run now")}</button> : null}
        {can.rollback ? <button type="button" className="btn" disabled={busy} onClick={() => setConfirm("rollback")}>{tr("Go back to the previous version")}</button> : null}
        {can.remove ? <button type="button" className="btn danger" disabled={busy} onClick={() => setConfirm("remove")}>{tr("Remove")}</button> : null}
      </div>
      {confirm ? (
        <p className="fine" role="alertdialog" data-script-confirm>
          {confirm === "remove" ? tr("Remove this script? It will stop running.") : tr("Go back to the previous version of this script?")}{" "}
          <button type="button" className="btn" disabled={busy} onClick={() => void act(confirm)} data-script-confirm-yes>{tr("Yes")}</button>{" "}
          <button type="button" className="btn" onClick={() => setConfirm(null)}>{tr("Cancel")}</button>
        </p>
      ) : null}
      {note ? <p className="fine" role="status">{note}</p> : null}
      <details>
        <summary>{tr("Journal")}</summary>
        <Journal rows={s.journal ?? []} />
      </details>
      <CodeToggle load={() => client.getAtelierScriptCode(s.id)} />
    </article>
  );
}

/** Liste des scripts installés (L5, docs/ATELIER.md §5) : états, journal, pause / reprise / lancer / retour arrière / retrait. */
export function ScriptsView({ client, scripts, reload }: { client: NokkerClient; scripts: AtelierScriptView[]; reload: () => void }): React.ReactElement {
  const rows = scripts.filter((s) => s.state !== "removed");
  return (
    <section className="atelier-scripts" data-atelier-scripts>
      <h2>{tr("Scheduled scripts")}</h2>
      {rows.length === 0 ? <p className="fine">{tr("No scheduled script yet. Ask Nokker to watch something for you.")}</p> : null}
      {rows.map((s) => <ScriptCard key={s.id} s={s} client={client} onChanged={reload} />)}
    </section>
  );
}

/** Sonde + rafraîchissement : `null` tant que l'Atelier n'est pas servi (404 : vue absente). */
export function useAtelierScripts(client: NokkerClient, on: boolean): { scripts: AtelierScriptView[] | null; reload: () => void } {
  const [scripts, setScripts] = useState<AtelierScriptView[] | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!on) return setScripts(null);
    let live = true;
    let timer: ReturnType<typeof setInterval> | null = null;
    const load = (): void => {
      client.listAtelierScripts().then(
        (r) => live && setScripts(r),
        (e: unknown) => {
          if (!live) return;
          setScripts(null);
          // 404 : l'Atelier est éteint sur cette machine (`local.atelier.enabled`) : une seule sonde, pas de relance toutes les minutes.
          if (e instanceof NokkerApiError && e.status === 404 && timer) clearInterval(timer);
        },
      );
    };
    load();
    timer = setInterval(load, 60_000);
    return () => {
      live = false;
      if (timer) clearInterval(timer);
    };
  }, [client, on, n]);
  return { scripts, reload: () => setN((x) => x + 1) };
}
