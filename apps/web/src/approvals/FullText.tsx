import React, { useEffect, useRef } from "react";
import { countsAsRead } from "./fullText.js";

/**
 * Le texte entier d'une carte (`full_text`), dans « Détails » : une zone qui défile, le texte tel quel (jamais interprété). `onSeen` est appelé quand la personne est ARRIVÉE EN BAS (ou que tout tient) avec
 * « Détails » OUVERT : un `<details>` fermé n'a pas de mise en page, il ne compte jamais.
 */
export function ApprovalFullText({ text, chars, onSeen }: { text: string; chars?: number | null; onSeen: () => void }): React.ReactElement {
  const ref = useRef<HTMLPreElement>(null);
  const seen = useRef(onSeen);
  seen.current = onSeen;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const details = el.closest("details");
    const check = (): void => {
      if (countsAsRead(details ? details.open : null, el)) seen.current();
    };
    check();
    el.addEventListener("scroll", check, { passive: true });
    details?.addEventListener("toggle", check);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(check) : null;
    ro?.observe(el);
    return () => {
      el.removeEventListener("scroll", check);
      details?.removeEventListener("toggle", check);
      ro?.disconnect();
    };
  }, [text]);
  return (
    <pre ref={ref} className="approval-full mono" tabIndex={0} data-approval-full data-chars={chars ?? undefined}>
      {text}
    </pre>
  );
}
