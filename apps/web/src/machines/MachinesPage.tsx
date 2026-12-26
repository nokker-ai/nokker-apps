/** Page `/machines` (« mes machines ») : les machines Lokkal liées au compte, leur passerelle, et les délier. */
import React, { useCallback, useEffect, useState } from "react";
import type { LinkedMachine } from "@nokker-apps/sdk";
import { BRAND } from "@nokker-apps/brand";
import { uiLang } from "../components/ConnectorsTab.js";
import { linkIssue } from "../link/code.js";
import { t, type Key } from "../onboarding/i18n.js";
import { useNokker } from "../store.js";
import { Welcome } from "../welcome/Welcome.js";
import { gatewayHref, isOnline, linkedOn, nameStartsWithFirstName, renameErrorKey, seenLabel, seenText, validGatewayName } from "./model.js";

type Load = { kind: "loading" } | { kind: "failed" } | { kind: "ready"; machines: LinkedMachine[] };

export function MachinesPage(): React.ReactElement {
  const store = useNokker();
  const L = uiLang();
  const { client, access } = store;
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [asking, setAsking] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<string | null>(null);
  const [failedId, setFailedId] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  // Renommer : la machine en cours, le nom saisi, l'erreur ; copier : la machine dont l'adresse vient d'être copiée.
  const [renaming, setRenaming] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [renameErr, setRenameErr] = useState<Key | null>(null);
  const [renameBusy, setRenameBusy] = useState(false);
  const [renamed, setRenamed] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [firstName, setFirstName] = useState<string | null>(null);

  const refresh = useCallback(async (): Promise<void> => {
    setLoad({ kind: "loading" });
    try {
      setLoad({ kind: "ready", machines: (await client.listMachines()).machines });
    } catch {
      setLoad({ kind: "failed" });
    }
  }, [client]);

  useEffect(() => {
    if (access === "ready") void refresh();
  }, [access, refresh]);
  useEffect(() => {
    if (access !== "ready") return;
    client.getAccount().then((a) => setFirstName(a.first_name ?? null), () => setFirstName(null));
  }, [access, client]);

  if (access !== "ready" && access !== "booting") return <Welcome {...store} lang={L} />;

  const revoke = async (m: LinkedMachine): Promise<void> => {
    setRevoking(m.machine_id);
    setFailedId(null);
    try {
      await client.revokeMachine(m.machine_id);
      setDone(m.name);
      setAsking(null);
      await refresh();
    } catch (err) {
      // 404 : déjà déliée ailleurs — la liste rafraîchie le montre.
      if (linkIssue(err) === "unknown") {
        setAsking(null);
        await refresh();
      } else setFailedId(m.machine_id);
    } finally {
      setRevoking(null);
    }
  };

  const nowS = Date.now() / 1000;

  const copy = async (m: LinkedMachine, address: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(m.machine_id);
      setTimeout(() => setCopied((c) => (c === m.machine_id ? null : c)), 2500);
    } catch {
      /* presse-papiers refusé : l'adresse reste lisible et sélectionnable */
    }
  };
  const saveName = async (m: LinkedMachine): Promise<void> => {
    if (!validGatewayName(newName)) return setRenameErr("mcErrNameInvalid");
    setRenameBusy(true);
    setRenameErr(null);
    try {
      const r = await client.renameMachine(m.machine_id, newName.trim().toLowerCase());
      setRenamed(r.host);
      setRenaming(null);
      await refresh();
    } catch (e) {
      setRenameErr(renameErrorKey(e));
    } finally {
      setRenameBusy(false);
    }
  };

  return (
    <div className="ob">
      <main className="ob-card wl-card mc-card" aria-labelledby="mc-title">
        <header className="wl-logo">
          <img className="only-light" src="/brand/nokker-emblem-light.svg" alt="" width={56} height={56} />
          <img className="only-dark" src="/brand/nokker-emblem-dark.svg" alt="" width={56} height={56} />
          <span className="ob-brand">{BRAND.productName}</span>
        </header>
        <h1 id="mc-title" className="ob-title">{t(L, "mcTitle")}</h1>
        <p>{t(L, "mcIntro")}</p>

        {done ? <p className="ob-status" role="status">{t(L, "mcRevoked", { machine: done })}</p> : null}
        {renamed ? <p className="ob-status" role="status" data-renamed>{t(L, "mcRenameDone", { host: renamed })}</p> : null}

        {access === "booting" || load.kind === "loading" ? <p className="ob-status" role="status">{t(L, "mcLoading")}</p> : null}

        {load.kind === "failed" ? (
          <div role="alert">
            <p className="ob-error">{t(L, "mcErrLoad")}</p>
            <button type="button" className="ob-btn" onClick={() => void refresh()}>{t(L, "mcRetry")}</button>
          </div>
        ) : null}

        {load.kind === "ready" && load.machines.length === 0 ? (
          <section className="mc-empty">
            <p>{t(L, "mcEmpty")}</p>
            <a className="ob-btn primary" href="/link">{t(L, "mcHaveCode")}</a>
          </section>
        ) : null}

        {load.kind === "ready" && load.machines.length > 0 ? (
          <ul className="mc-list">
            {load.machines.map((m) => {
              const seen = seenLabel(m.last_seen_at, nowS);
              const online = isOnline(m, nowS);
              const isLokkal = m.kind !== "phone";
              const href = m.url && gatewayHref(m.host) ? m.url : gatewayHref(m.host);
              const address = href ?? "";
              const busy = revoking === m.machine_id;
              return (
                <li key={m.machine_id} className="mc-item" data-machine={m.machine_id}>
                  <div className="mc-head">
                    <span className={`mc-dot${online ? " on" : ""}`} aria-hidden="true" />
                    <strong className="mc-name">{m.name}</strong>
                    <span className="mc-seen" data-online={online ? "1" : "0"}>{((s) => (online ? t(L, s.key, s.vars) : `${t(L, "mcOfflineShort")} · ${t(L, s.key, s.vars)}`))(seenText(seen, online))}</span>
                  </div>
                  {isLokkal && address ? (
                    <p className="mc-address">
                      <span className="fine">{t(L, "mcAddress")} </span>
                      <a className="mono" href={address} target="_blank" rel="noopener noreferrer" data-gateway-url>{address.replace(/^https:\/\//, "")}</a>{" "}
                      <button type="button" className="ob-btn small" onClick={() => void copy(m, address)} data-copy>
                        {copied === m.machine_id ? t(L, "mcCopied") : t(L, "mcCopy")}
                      </button>
                    </p>
                  ) : null}
                  {isLokkal && !online ? <p className="ob-note" data-offline>{t(L, "mcOffline")}</p> : null}
                  {isLokkal && m.name_is_default ? <p className="ob-note" data-default-name>{t(L, nameStartsWithFirstName(m.name, firstName) ? "mcDefaultName" : "mcDefaultNameChosen")}</p> : null}
                  <p className="mc-meta">
                    {isLokkal && address ? null : <><span className="mc-host" data-kind={m.kind ?? "lokkal"}>{m.kind === "phone" ? t(L, "mcPhone") : m.host}</span> · </>}{t(L, "mcLinkedOn", { date: linkedOn(m.created_at, L) })}
                  </p>
                  {asking === m.machine_id ? (
                    <div className="mc-confirm">
                      <p>{t(L, "mcRevokeAsk", { machine: m.name })}</p>
                      {failedId === m.machine_id ? <p className="ob-error" role="alert">{t(L, "mcErrRevoke")}</p> : null}
                      <div className="lk-actions">
                        <button type="button" className="ob-btn danger" disabled={busy} onClick={() => void revoke(m)}>
                          {busy ? t(L, "mcRevoking") : t(L, "mcRevokeConfirm")}
                        </button>
                        <button type="button" className="ob-btn" disabled={busy} onClick={() => setAsking(null)}>{t(L, "mcCancel")}</button>
                      </div>
                    </div>
                  ) : (
                    <div className="lk-actions">
                      {href ? (
                        <a className="ob-btn" href={href} target="_blank" rel="noopener noreferrer">{t(L, "mcOpen")}</a>
                      ) : null}
                      {isLokkal ? (
                        <button type="button" className="ob-btn" data-rename={m.machine_id} onClick={() => { setRenamed(null); setRenameErr(null); setNewName(""); setRenaming(renaming === m.machine_id ? null : m.machine_id); }}>
                          {t(L, "mcRename")}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="ob-btn danger"
                        onClick={() => {
                          setDone(null);
                          setFailedId(null);
                          setAsking(m.machine_id);
                        }}
                      >
                        {t(L, "mcRevoke")}
                      </button>
                    </div>
                  )}
                  {renaming === m.machine_id ? (
                    <form className="ob-form mc-rename" onSubmit={(e) => { e.preventDefault(); void saveName(m); }}>
                      <label htmlFor={`mc-name-${m.machine_id}`}>{t(L, "mcRenameLabel")}</label>
                      <input id={`mc-name-${m.machine_id}`} type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={30} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={m.name} />
                      {renameErr ? <p className="ob-error" role="alert" data-rename-error>{t(L, renameErr)}</p> : null}
                      <div className="lk-actions">
                        <button type="submit" className="ob-btn primary" disabled={renameBusy || !newName.trim()}>{t(L, "mcRenameSave")}</button>
                        <button type="button" className="ob-btn" onClick={() => setRenaming(null)}>{t(L, "mcCancel")}</button>
                      </div>
                    </form>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}

        {load.kind === "ready" ? (
          <section className="mc-link" data-link-machine>
            <h2 className="ob-sub">{t(L, "mcLinkTitle")}</h2>
            <p>{t(L, "mcLinkHow")}</p>
            <a className="ob-btn primary" href="/link">{t(L, "mcLinkGo")}</a>
          </section>
        ) : null}
      </main>
    </div>
  );
}
