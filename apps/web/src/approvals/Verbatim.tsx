import React from "react";
import { visibleSegments } from "./outgoing.js";

/** Un texte rendu tel quel : texte simple (jamais un lien, jamais interprété), chasse fixe, gauche→droite forcé ; les caractères invisibles ou de sens d'écriture par leur code (⟨U+202E⟩). */
export function Verbatim({ text, inline }: { text: string; inline?: boolean }): React.ReactElement {
  const body = visibleSegments(text).map((s, i) =>
    s.invisible ? (
      <span key={i} className="approval-out-inv" data-invisible>
        {s.text}
      </span>
    ) : (
      <React.Fragment key={i}>{s.text}</React.Fragment>
    ),
  );
  return inline ? (
    <span className="approval-out-val mono" dir="ltr" data-out-val>{body}</span>
  ) : (
    <pre className="approval-out-val mono" dir="ltr" data-out-val tabIndex={0}>{body}</pre>
  );
}
