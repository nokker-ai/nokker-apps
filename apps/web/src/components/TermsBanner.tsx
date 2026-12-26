/**
 * Conditions modifiées AVEC la liste de ce qui change (`GET /v1/account` → `terms_changes`) : bandeau NON bloquant en tête
 * de l'app (date, § touchés, résumé), le texte complet à la demande, « J'ai compris » → `POST /v1/account/terms {version}`.
 * Sans `terms_changes`, c'est l'écran bloquant `TermsReaccept` qui s'applique.
 */
import React, { useCallback, useState } from "react";
import { NokkerApiError, type NokkerClient, type TermsChange } from "@nokker-apps/sdk";
import { Markdown } from "../Markdown.js";
import { t, type Lang } from "../onboarding/i18n.js";

/** `lang` : celle de l'interface (libellés) ; `termsLang` : celle du texte des conditions de ce compte. */
export function TermsBanner({ client, lang, termsLang, changes, onDone }: { client: NokkerClient; lang: Lang; termsLang: Lang; changes: TermsChange[]; onDone: () => void }): React.ReactElement {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState<string | null>(null);

  const fmtDate = (iso: string): string => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : new Intl.DateTimeFormat(lang, { dateStyle: "long" }).format(d);
  };

  const accept = useCallback(async () => {
    setBusy(true);
    setFailed(false);
    try {
      // La version à accepter est celle du texte courant ; 409 (le texte a encore changé) : on relit et on réessaie une fois.
      for (let i = 0; i < 2; i++) {
        const cur = await client.getCurrentTerms(termsLang);
        try {
          await client.acceptCurrentTerms(cur.version);
          onDone();
          return;
        } catch (e) {
          if (!(e instanceof NokkerApiError && e.status === 409) || i === 1) throw e;
        }
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }, [client, termsLang, onDone]);

  const read = (): void => {
    if (text !== null) return setText(null);
    client.getCurrentTerms(termsLang).then((d) => setText(d.text), () => setFailed(true));
  };

  return (
    <section className="terms-banner" role="region" aria-labelledby="terms-banner-title" data-terms-banner>
      <h2 className="terms-banner-title" id="terms-banner-title">
        {t(lang, "tbTitle")}
      </h2>
      <ul className="terms-banner-list">
        {changes.map((c, i) => (
          <li key={i}>
            <span className="terms-banner-meta">
              {fmtDate(c.date)}
            </span>{" · "}
            {c.summary}
          </li>
        ))}
      </ul>
      {text !== null ? (
        <div className="ob-terms" tabIndex={0} role="region" aria-label={t(lang, "termsTitle")}>
          <Markdown text={text} />
        </div>
      ) : null}
      {failed ? (
        <p className="ob-error" role="alert">
          {t(lang, "reaccFailed")}
        </p>
      ) : null}
      <div className="terms-banner-actions">
        <button type="button" className="ob-btn" onClick={read} aria-expanded={text !== null}>
          {t(lang, text !== null ? "tbHide" : "tbRead")}
        </button>
        <button type="button" className="ob-btn primary" disabled={busy} onClick={() => void accept()} data-terms-ack>
          {t(lang, "tbAck")}
        </button>
      </div>
    </section>
  );
}
