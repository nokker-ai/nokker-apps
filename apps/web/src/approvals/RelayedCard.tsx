/**
 * `approval` bubble of a card posted by a LINKED machine (RELAYED-CARDS-FRONT.md, 21.12.2026): the card lives in the
 * machines' mailbox of nokker.ai, never in the account's cards. Read by `GET /v1/link/machines/{m}/approvals/{id}`
 * (never `/v1/approvals/{id}`: 404). The signature (passkey / device key) is the job of the page
 * `/approve/<machine_id>/<approval_id>`, which already does it all: this bubble shows the card and leads there.
 */
import { useEffect, useState } from "react";
import { NokkerApiError, type RemoteApproval } from "@nokker-apps/sdk";
import { useStore } from "../context.js";
import { tr } from "../i18n/index.js";
import { approvalStatusLabel } from "../ops/model.js";
import { isFinal } from "./remote.js";

export const MACHINE_ID = /^mc_[0-9a-f]{16}$/;
export const relayedPath = (machineId: string, approvalId: string): string => `/approve/${encodeURIComponent(machineId)}/${encodeURIComponent(approvalId)}`;
/** What the person reads when the machine card cannot be read (404: unknown machine, relay off, card never posted). */
export const relayedNotFoundText = (): string => tr("Card not found: open it from the decision page of your machine.");
const POLL_MS = 5000;

export function RelayedApprovalCard({ machineId, approvalId, rev }: { machineId: string; approvalId: string; rev?: number }) {
  const store = useStore();
  const [a, setA] = useState<RemoteApproval | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    let timer: number | undefined;
    const read = (): void => {
      store.client.getMachineApproval(machineId, approvalId).then(
        (x) => {
          if (!live) return;
          setA(x);
          setErr(null);
          // `forwarded`: the machine checks the proof then gives the final status: read again.
          if (!isFinal(x.status)) timer = window.setTimeout(read, POLL_MS);
        },
        (e) => live && setErr(e instanceof NokkerApiError && e.status === 404 ? relayedNotFoundText() : String(e)),
      );
    };
    read();
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [machineId, approvalId, rev, store.client]);
  if (!a) return <div className="bubble-body">{err ? <span className="error" data-relayed-error>{err}</span> : <span className="fine">…</span>}</div>;
  const headline = a.summary?.headline ?? null;
  return (
    <div className="bubble-body" data-relayed-card={a.status}>
      {a.reason ? <p className="notify-text">{a.reason}</p> : null}
      {headline ? <p className="fine">{headline}</p> : null}
      <p className="fine" data-relayed-status>{approvalStatusLabel(a.status)}{a.outcome ? ` · ${approvalStatusLabel(a.outcome)}` : ""}</p>
      {a.error ? <p className="error">{a.error}</p> : null}
      {!isFinal(a.status) && a.status !== "forwarded" ? (
        <a className="btn" data-relayed-open href={relayedPath(machineId, approvalId)}>
          {tr("Review and decide")}
        </a>
      ) : null}
    </div>
  );
}
