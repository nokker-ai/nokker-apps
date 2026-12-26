/** Carte qui attend, navigateur sans appareil qui peut la décider : on dit tout de suite les chemins réels. */
import { useApproveLocked } from "./lock.js";
import React from "react";
import { tr } from "../i18n/index.js";
import type { DecideAbility } from "./canDecide.js";

export function NoStrongDevice({
  ability,
  telegramUrl,
  onRefuse,
  busy = false,
}: {
  ability: Exclude<DecideAbility, "yes">;
  telegramUrl: string | null;
  /** Refus par la session (`POST /v1/approvals/{id}/dismiss`) : sans preuve d'appareil, jamais une approbation. */
  onRefuse?: () => void;
  busy?: boolean;
}): React.ReactElement {
  const locked = useApproveLocked();
  return (
    <div className="approval-no-device" role="note" data-no-device={ability}>
      <p>{ability === "no_device" ? tr("This browser only signs in: it cannot approve actions.") : tr("This action needs a trusted device: a passkey on this device, or Telegram.")}</p>
      <div className="bubble-actions">
        {telegramUrl ? (
          <a className="btn btn-brass" href={telegramUrl} target="_blank" rel="noopener noreferrer" data-open-telegram {...(locked ? { inert: true, "aria-disabled": true } : {})}>
            {tr("Approve in Telegram")}
          </a>
        ) : null}
        <a className="btn" href="/account#acc-devices" data-register-passkey>
          {tr("Register a passkey on this device")}
        </a>
        {onRefuse ? (
          <button type="button" className="btn" disabled={busy} onClick={onRefuse} data-refuse>
            {tr("Reject")}
          </button>
        ) : null}
      </div>
      {telegramUrl ? null : <p className="fine">{tr("Or open the card from the message of the Nokker bot in Telegram.")}</p>}
    </div>
  );
}
