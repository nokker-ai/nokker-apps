/**
 * Bulle « Prendre la main » (core docs/BROWSER-POOL.md, kind négocié `browser_control`) : le navigateur de Nina est bloqué (captcha,
 * vérification, connexion, double authentification) ; le noyau pose le lien de l'écran de SON navigateur.
 *
 * `screen_url` est un IDENTIFIANT (il donne le pilotage) : il ne sort que dans le `href` du bouton. Jamais affiché, jamais dans un titre,
 * un aria-label, un texte d'état, une erreur, un journal ni une mesure ; pas de préchargement ni d'iframe. Le lien s'ouvre dans une
 * FENÊTRE À PART (`target=_blank`, `noopener`) : l'app installée garde son écran (leçon du 07.12). L'état est relu au retour dans l'app
 * (visibilitychange) ; passé `expires_at` sans mise à jour : « lien expiré ». Pas d'action de bulle : le noyau attend la reprise tout
 * seul ; la personne écrit « c'est fait » dans le fil.
 */
import React, { useEffect, useState } from "react";
import type { BubbleBase, BrowserControlState } from "@nokker-apps/sdk";
import { useStore } from "../context.js";
import { kernelDate } from "../dates.js";
import { tr } from "../i18n/index.js";

function reasonText(r: BrowserControlState["reason"] | undefined): string {
  switch (r) {
    case "captcha":
      return tr("A captcha is blocking her.");
    case "challenge":
      return tr("A security check is blocking her.");
    case "login":
      return tr("She needs you to sign in.");
    case "2fa":
      return tr("She needs your verification code.");
    default:
      return tr("Something is blocking her.");
  }
}

/** Passé `expires_at`, sans mise à jour du noyau : le lien n'est plus proposé. */
export function linkExpired(s: Pick<BrowserControlState, "expires_at">, now = Date.now()): boolean {
  const exp = kernelDate(s.expires_at);
  return exp !== null && exp.getTime() <= now;
}

export function BrowserControl({ b }: { b: BubbleBase<"browser_control"> }): React.ReactElement {
  const { client } = useStore();
  const [live, setLive] = useState<BrowserControlState | null>(null);
  const s = live ?? b.state ?? ({} as BrowserControlState);
  const [, tick] = useState(0);
  const waiting = s.state === "waiting";

  // Retour dans l'app (après la fenêtre à part) : on relit l'état de la bulle ; la reprise n'attend pas le flux d'évènements.
  useEffect(() => {
    if (!waiting) return;
    const back = (): void => {
      if (document.visibilityState !== "visible") return;
      client.getBubble(b.id).then(
        (x) => setLive(x.state as unknown as BrowserControlState),
        () => undefined,
      );
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [waiting, client, b.id]);

  // L'expiration se constate à l'heure : un rendu au moment où le lien expire.
  useEffect(() => {
    const exp = kernelDate(s.expires_at);
    if (!waiting || !exp) return;
    const ms = exp.getTime() - Date.now();
    if (ms <= 0) return;
    const id = window.setTimeout(() => tick((n) => n + 1), Math.min(ms + 50, 2_147_000_000));
    return () => window.clearTimeout(id);
  }, [waiting, s.expires_at]);

  const expired = waiting && linkExpired(s);
  const host = s.url_host ?? "";
  return (
    <div className="bubble-body browser-control" data-browser-control={s.state ?? ""} data-reason={s.reason ?? ""}>
      <p className="bc-title"><strong>{tr("Nina needs you")}</strong></p>
      {host ? <p className="fine bc-host" data-bc-host>{tr("Blocked on {0}", host)}</p> : null}
      {waiting ? <p className="fine">{reasonText(s.reason)}</p> : null}
      {waiting && !expired && s.screen_url ? (
        <div className="bubble-actions">
          <a className="btn btn-brass" href={s.screen_url} target="_blank" rel="noopener noreferrer" data-take-over>
            {tr("Take over")}
          </a>
        </div>
      ) : null}
      {waiting && !expired && !s.screen_url ? <p className="fine" role="status" data-bc-telegram>{tr("Open Telegram to take over.")}</p> : null}
      {expired ? <p className="fine" role="status" data-bc-expired>{tr("Link expired: tell Nina where you are.")}</p> : null}
      {s.state === "resumed" ? <p className="fine" role="status" data-bc-resumed>{tr("Nina took over again.")}</p> : null}
      {s.state === "closed" ? <p className="fine" role="status" data-bc-closed>{tr("Session closed.")}</p> : null}
      {waiting && !expired ? <p className="fine">{tr("When it is done, tell Nina in this thread.")}</p> : null}
    </div>
  );
}
