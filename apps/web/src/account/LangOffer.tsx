import { useEffect, useState } from "react";
import type { AccountLang, NokkerClient } from "@nokker-apps/sdk";
import { readJson, writeJson } from "../viewState.js";
import { tr } from "../i18n/index.js";

const KEY = "langOffer";

/** La question dans la langue proposée, pour qu'une personne germanophone ou italophone la comprenne même dans une interface FR ou EN. */
export const NATIVE_OFFER: Record<"de" | "it", string> = { de: "Benachrichtigungen auf Deutsch?", it: "Notifiche in italiano?" };

/** Langue que le navigateur annonce, si le noyau la connaît pour les notifications et que ce n'est pas l'anglais. */
export function detectOfferLang(nav: string | undefined): Exclude<AccountLang, "en"> | null {
  const c = (nav ?? "").trim().slice(0, 2).toLowerCase();
  return c === "fr" || c === "de" || c === "it" ? c : null;
}

/** La proposition a-t-elle lieu d'être : compte en langue PAR DÉFAUT, une langue détectée, jamais répondu. */
export function shouldOffer(info: { lang?: string; lang_is_default?: boolean }, detected: AccountLang | null, answered: string): boolean {
  return answered === "" && info.lang_is_default === true && detected !== null && info.lang !== detected;
}

/**
 * Une seule fois, SANS rien poser d'office : « Utiliser le français pour tes notifications ? » [Oui] [Non] quand le compte est
 * resté sur sa langue par défaut (les notifications Telegram n'ont pas de navigateur pour la deviner). Le choix est mémorisé.
 */
export function LangOffer({ client }: { client: Pick<NokkerClient, "getAccount" | "setAccountLang"> }): React.ReactElement | null {
  const [offer, setOffer] = useState<Exclude<AccountLang, "en"> | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (readJson<string>(KEY, "") !== "") return;
    const detected = detectOfferLang(typeof navigator !== "undefined" ? navigator.language : undefined);
    if (!detected) return;
    let live = true;
    client.getAccount().then(
      (a) => live && shouldOffer(a, detected, readJson<string>(KEY, "")) && setOffer(detected),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [client]);
  if (!offer) return null;
  const text = offer === "fr" ? tr("Use French for your notifications?") : offer === "de" ? tr("Use German for your notifications?") : tr("Use Italian for your notifications?");
  const answer = async (yes: boolean): Promise<void> => {
    setBusy(true);
    try {
      if (yes) {
        await client.setAccountLang(offer);
        if (offer === "fr") writeJson("lang", "fr"); // l'interface suit (le français a son catalogue)
      }
      writeJson(KEY, yes ? "yes" : "no");
      setOffer(null);
      if (yes && offer === "fr") window.location.reload();
    } catch {
      setBusy(false); // pas mémorisé : la proposition reste, réessayer
    }
  };
  return (
    <div className="pwa-update" role="status" data-lang-offer>
      <span>
        {text}
        {offer !== "fr" ? <span lang={offer} data-lang-offer-native> {NATIVE_OFFER[offer]}</span> : null}
      </span>
      <button type="button" className="ob-btn primary" disabled={busy} onClick={() => void answer(true)}>
        {tr("Yes")}
      </button>
      <button type="button" className="ob-btn" disabled={busy} onClick={() => void answer(false)}>
        {tr("No")}
      </button>
    </div>
  );
}
