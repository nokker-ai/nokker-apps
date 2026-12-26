import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { tr } from "./i18n/index.js";
import { Verbatim } from "./approvals/Verbatim.js";
import { charCount, head } from "./approvals/outgoing.js";
import { linkInfo, needsConfirm, targetName } from "./linkGuard.js";

const SLOT = "\u0001";
const FOLD = 120;

/** Un lien d'une réponse. Honnête (texte = adresse) : un lien ordinaire. Sinon : le NOM DU SITE à côté (hôte complet, punycode, non cliquable) et, au clic, une CONFIRMATION qui montre l'hôte puis l'adresse entière en texte simple ; le lien n'a alors AUCUNE adresse dans le DOM (ni clic droit, ni clic du milieu, ni aperçu qui l'ouvre sans confirmation). */
export function GuardedLink({ href, text, children }: { href: string; text: string; children: React.ReactNode }): React.ReactElement {
  const [ask, setAsk] = useState(false);
  if (linkInfo(text, href).honest) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  }
  const host = targetName(href);
  const confirm = needsConfirm(text, href);
  // Sans adresse dans la page : l'ouverture passe TOUJOURS par ce code, avec ou sans confirmation.
  const open = (e: React.SyntheticEvent): void => {
    e.preventDefault();
    if (confirm) setAsk(true);
    else window.open(href, "_blank", "noopener,noreferrer");
  };
  return (
    <>
      <a
        role="link"
        tabIndex={0}
        className="guarded-link"
        data-guarded-link
        data-confirm={confirm ? "1" : "0"}
        data-href={href}
        onClick={open}
        onAuxClick={open}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") open(e);
        }}
      >
        {children}
      </a>
      {host ? (
        <span className="link-host mono" dir="ltr" data-link-host>
          {tr("({0})", host)}
        </span>
      ) : null}
      {ask && confirm ? <LinkConfirm href={href} host={host} onClose={() => setAsk(false)} /> : null}
    </>
  );
}

/** Une CARTE cliquable (résultat de recherche, aperçu d'une page, vignette) : le texte n'est jamais l'adresse. Même garde que le lien : aucune adresse dans la page (ni clic droit, ni clic du milieu), le NOM DU SITE réel (hôte complet) dans la carte, confirmation si l'adresse peut emporter quelque chose, ouverture par ce code seulement. */
export function GuardedCard({ href, className, title, label, children }: { href: string; className?: string; title?: string; label?: string; children: React.ReactNode }): React.ReactElement {
  const [ask, setAsk] = useState(false);
  const host = targetName(href);
  const confirm = needsConfirm("", href);
  const open = (e: React.SyntheticEvent): void => {
    e.preventDefault();
    if (confirm) setAsk(true);
    else window.open(href, "_blank", "noopener,noreferrer");
  };
  return (
    <>
      <a
        role="link"
        tabIndex={0}
        className={`${className ?? ""} guarded-card`.trim()}
        title={title}
        aria-label={label}
        data-guarded-link
        data-guarded-card
        data-confirm={confirm ? "1" : "0"}
        data-href={href}
        onClick={open}
        onAuxClick={open}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") open(e);
        }}
      >
        {children}
        {host ? (
          <span className="link-host mono" dir="ltr" data-link-host>
            {tr("({0})", host)}
          </span>
        ) : null}
      </a>
      {ask && confirm ? <LinkConfirm href={href} host={host} onClose={() => setAsk(false)} /> : null}
    </>
  );
}

function LinkConfirm({ href, host, onClose }: { href: string; host: string | null; onClose: () => void }): React.ReactElement {
  const cancel = useRef<HTMLButtonElement>(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    cancel.current?.focus();
    const key = (e: KeyboardEvent): void => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [onClose]);
  const n = charCount(href);
  const long = n > FOLD && !all;
  const [pre = "", post = ""] = tr("This link can send information to {0}.", SLOT).split(SLOT);
  return createPortal(
    <div className="link-confirm-back" data-link-confirm-back onClick={onClose}>
      <div className="link-confirm" role="alertdialog" aria-modal="true" aria-labelledby="link-confirm-t" data-link-confirm onClick={(e) => e.stopPropagation()}>
        <p id="link-confirm-t" className="link-confirm-title">
          {pre}
          <strong className="mono" dir="ltr" data-link-confirm-host>{host ?? ""}</strong>
          {post}
        </p>
        <p className="fine">{tr("Here is the full address:")}</p>
        <Verbatim text={long ? head(href, FOLD) : href} />
        {n > FOLD ? (
          <button type="button" className="linkish" data-link-toggle onClick={() => setAll(!all)}>
            {all ? tr("Collapse") : tr("Show all")}
          </button>
        ) : null}
        <p className="fine">{tr("⟨U+…⟩ marks an invisible character, or one that changes the writing direction: it is shown as is, not corrected.")}</p>
        <p>{tr("If you do not recognise this site or this address, cancel.")}</p>
        <div className="bubble-actions">
          <button type="button" className="btn btn-brass" ref={cancel} data-link-cancel onClick={onClose}>
            {tr("Cancel")}
          </button>
          <button
            type="button"
            className="btn"
            data-link-open
            onClick={() => {
              window.open(href, "_blank", "noopener,noreferrer");
              onClose();
            }}
          >
            {tr("Open the link")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
