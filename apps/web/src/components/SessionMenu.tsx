import React, { useEffect, useRef, useState } from "react";
import { tr } from "../i18n/index.js";

/** Appui long (téléphone) : ouvre le menu de la ligne ; le clic qui suit l'appui n'ouvre pas la session. */
export function useLongPress(onLong: () => void, ms = 500): {
  handlers: { onTouchStart: () => void; onTouchEnd: () => void; onTouchMove: () => void; onContextMenu: (e: React.MouseEvent) => void };
  wasLong: () => boolean;
} {
  const timer = useRef<number | undefined>(undefined);
  const fired = useRef(false);
  const clear = (): void => window.clearTimeout(timer.current);
  return {
    handlers: {
      onTouchStart: () => {
        fired.current = false;
        clear();
        timer.current = window.setTimeout(() => {
          fired.current = true;
          onLong();
        }, ms);
      },
      onTouchEnd: clear,
      onTouchMove: clear,
      onContextMenu: (e) => {
        e.preventDefault();
        fired.current = true;
        onLong();
      },
    },
    wasLong: () => {
      const f = fired.current;
      fired.current = false;
      return f;
    },
  };
}

/** Menu « … » d'une session : Renommer, Épingler / Désépingler (seulement quand le noyau l'accepte). */
export function SessionMenu({ open, onOpen, onClose, onRename, onPin, pinned, onHide }: { open: boolean; onOpen: () => void; onClose: () => void; onRename: () => void; onPin?: () => void; pinned?: boolean; onHide?: () => void }): React.ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event): void => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const esc = (e: KeyboardEvent): void => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open, onClose]);
  return (
    <div className="session-menu" ref={ref}>
      <button type="button" className="icon-btn session-menu-btn" aria-label={tr("Session actions")} aria-haspopup="menu" aria-expanded={open} data-session-menu onClick={() => (open ? onClose() : onOpen())}>
        <span aria-hidden="true">⋯</span>
      </button>
      {open ? (
        <div className="session-menu-pop" role="menu">
          <button type="button" role="menuitem" data-session-rename autoFocus onClick={onRename}>
            {tr("Rename")}
          </button>
          {onPin ? (
            <button type="button" role="menuitem" data-session-pin onClick={onPin}>
              {pinned ? tr("Unpin") : tr("Pin")}
            </button>
          ) : null}
          {onHide ? (
            <button type="button" role="menuitem" data-session-hide onClick={onHide}>
              {tr("Hide")}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Renommage en place : Entrée enregistre, Échap annule ; un nom vide ou inchangé n'envoie rien. */
export function RenameForm({ value, onSubmit, onCancel }: { value: string; onSubmit: (title: string) => void; onCancel: () => void }): React.ReactElement {
  const [v, setV] = useState(value);
  return (
    <form
      className="session-rename"
      onSubmit={(e) => {
        e.preventDefault();
        const t = v.trim();
        if (!t || t === value) onCancel();
        else onSubmit(t);
      }}
    >
      <label className="sr-only" htmlFor="nk-rename-session">
        {tr("Rename")}
      </label>
      <input id="nk-rename-session" autoFocus value={v} maxLength={200} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === "Escape" && onCancel()} />
      <button type="submit" className="btn btn-brass">
        {tr("Rename")}
      </button>
    </form>
  );
}
