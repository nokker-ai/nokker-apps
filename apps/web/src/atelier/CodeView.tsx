import React, { useState } from "react";
import { NokkerApiError, type AtelierCode } from "@nokker-apps/sdk";
import { tr } from "../i18n/index.js";

/** Plafond d'affichage par fichier (le noyau borne déjà l'ensemble à 512 Kio). */
export const CODE_SHOWN_MAX = 200_000;

/**
 * Le code d'un script : écrit par le MODÈLE, donc non fiable (il peut contenir du HTML, des liens, des balises). Affiché UNIQUEMENT
 * comme nœud texte dans un `<pre>` : jamais `innerHTML`, jamais de markdown rendu, jamais de lien construit depuis ce contenu.
 */
export function CodeFiles({ files }: { files: Record<string, string> }): React.ReactElement {
  const names = Object.keys(files).slice(0, 50);
  return (
    <div className="code-files" data-code-files>
      {names.map((n) => {
        const t = String(files[n] ?? "");
        return (
          <section key={n} className="code-file">
            <p className="fine mono code-file-name">{n}</p>
            <pre className="code-pre" tabIndex={0}>{t.length > CODE_SHOWN_MAX ? `${t.slice(0, CODE_SHOWN_MAX)}\n…` : t}</pre>
          </section>
        );
      })}
    </div>
  );
}

/** « Voir le code » : charge à la demande (jamais à l'ouverture de la carte), lecture seule. */
export function CodeToggle({ load }: { load: () => Promise<AtelierCode> }): React.ReactElement {
  const [state, setState] = useState<"idle" | "loading" | "open" | "error">("idle");
  const [code, setCode] = useState<AtelierCode | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function open(): Promise<void> {
    if (state === "open") return setState("idle");
    setState("loading");
    try {
      setCode(await load());
      setState("open");
    } catch (e) {
      const c = e instanceof NokkerApiError ? (e.body as { error?: { code?: string } } | undefined)?.error?.code : undefined;
      setErr(c === "unknown_draft" ? tr("This draft is unknown or already installed.") : tr("Could not load the code."));
      setState("error");
    }
  }

  return (
    <div data-code-toggle>
      <button type="button" className="linkish" onClick={() => void open()} aria-expanded={state === "open"} disabled={state === "loading"} data-view-code>
        {state === "open" ? tr("Hide the code") : tr("View the code")}
      </button>
      {state === "error" && err ? <p className="fine" role="alert">{err}</p> : null}
      {state === "open" && code ? <CodeFiles files={code.files ?? {}} /> : null}
    </div>
  );
}
