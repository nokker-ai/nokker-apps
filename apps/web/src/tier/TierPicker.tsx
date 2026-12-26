import React, { useEffect, useRef, useState } from "react";
import type { ThreadTier } from "@nokker-apps/sdk";
import { useStore } from "../context.js";
import { tr } from "../i18n/index.js";
import { capability } from "../capabilities.js";
import { tierChoice, tierErrorText, tierLabel, tierOptions, tierOutsideSwitzerland, tierPillText, tierReason, tierReasonText } from "./model.js";

/** Pastille + menu du palier d'un fil, dans l'en-tête. Derrière la capacité `thread_tier` ; fils du cloud seulement. */
export function TierPicker(): React.ReactElement | null {
  const store = useStore();
  const t = store.current;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event): void => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent): void => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  if (capability("thread_tier") !== true || !t || store.currentOrigin !== "cloud") return null;
  const choose = async (tier: ThreadTier): Promise<void> => {
    setOpen(false);
    setBusy(true);
    try {
      await store.client.setThreadTier(t.id, tier); // le noyau annonce le changement par `thread.tier` (autres onglets compris)
    } catch (e) {
      store.toast(tierErrorText(e, tier), "error"); // 409 : choix précédent conservé, message + liste ; 400/403/404 par statut
    } finally {
      setBusy(false);
    }
  };
  const cur = tierChoice(t);
  const reason = tierReason(t);
  const down = reason !== null;
  const abroad = tierOutsideSwitzerland(t);
  return (
    <div className="tier-picker" ref={ref} data-tier={cur}>
      <button type="button" className={`origin-pill tier-pill ${abroad ? "abroad" : ""} ${down ? "down" : ""}`} aria-haspopup="menu" aria-expanded={open} disabled={busy} title={t.model_name ?? undefined} onClick={() => setOpen((o) => !o)}>
        {tierPillText(t)}
        {abroad ? <span className="tier-abroad"> · {tr("outside Switzerland")}</span> : null}
      </button>
      {down ? (
        <span className="tier-down" role="status" data-tier-down>
          {reason ? tierReasonText(reason, cur) : null}{" "}
          <button type="button" className="btn btn-ghost" onClick={() => void choose(cur)}>
            {tr("Retry")}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => void choose("auto")}>
            {tr("Back to Auto")}
          </button>
        </span>
      ) : null}
      {open ? (
        <div className="session-menu-pop tier-pop" role="menu">
          {tierOptions(t).map((o) => (
            <button key={o} type="button" role="menuitemradio" aria-checked={o === cur} onClick={() => void choose(o)}>
              {tierLabel(o)}
              {o === "astral" ? ` · ${tr("outside Switzerland")}` : ""}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
