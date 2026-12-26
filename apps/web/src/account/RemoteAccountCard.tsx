import React, { useEffect, useState } from "react";
import type { NokkerClient } from "@nokker-apps/sdk";
import { nokkerAccountUrl } from "../gateway/auth.js";
import { t, type Lang } from "../onboarding/i18n.js";

/** Lokkal : ce qui se gère sur le compte nokker.ai (formule, usage, connecteurs, export, suppression). */
export function RemoteAccountCard({ lang, client }: { lang: Lang; client?: NokkerClient }): React.ReactElement {
  // Compte lié à cette machine : `GET /v1/local/link/status` (jamais /v1/account, qui répond 403 ici). Absent ou en
  // erreur : la ligne n'apparaît pas, sans message.
  const [account, setAccount] = useState<string | null>(null);
  useEffect(() => {
    if (!client) return;
    let live = true;
    client.getLocalLinkStatus().then(
      (r) => live && setAccount(r.state === "approved" && r.account ? r.account : null),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [client]);
  return (
    <section className="ob-conn" aria-labelledby="acc-remote" data-account-remote>
      <h3 id="acc-remote">{t(lang, "accRemoteTitle")}</h3>
      <p className="ob-note">{t(lang, "accRemoteBody")}</p>
      {account ? <p className="ob-note" data-account-linked>{t(lang, "accRemoteLinked", { account })}</p> : null}
      <a className="ob-btn primary" href={nokkerAccountUrl()} target="_blank" rel="noopener noreferrer" data-account-remote-link>
        {t(lang, "accRemoteOpen")}
      </a>
    </section>
  );
}
