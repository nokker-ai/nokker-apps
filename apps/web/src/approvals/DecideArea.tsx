import React from "react";
import { tr } from "../i18n/index.js";
import { ApproveLockContext } from "./lock.js";

/**
 * Zone de décision d'une carte d'accord (porte `gate` de useApproveGate). Tant que « Approuver » est verrouillé (carte pas encore atteinte, plateau court du
 * téléphone), une phrase gelée par HPC (« voir la suite ») dit comment le déverrouiller : elle est TOUCHABLE et descend d'environ 80 % du plateau (jamais jusqu'en bas d'un coup) ; collée en bas
 * du plateau sur un dégradé. « Refuser » n'est jamais verrouillé. Aucun effet hors plateau.
 */
export function DecideArea({ gate, children }: { gate: { locked: boolean; scrollStep: () => void }; children: React.ReactNode }): React.ReactElement {
  return (
    <ApproveLockContext.Provider value={gate.locked}>
      <div className="approval-decide" data-approve-locked={gate.locked ? "1" : "0"}>
        {children}
      </div>
      {gate.locked ? (
        <button type="button" className="approval-scroll-hint" data-approval-scroll-hint onClick={gate.scrollStep}>
          {tr("Scroll down to the buttons to approve.")}
        </button>
      ) : null}
    </ApproveLockContext.Provider>
  );
}
