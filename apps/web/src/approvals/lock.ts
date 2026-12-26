import { createContext, useContext } from "react";

/** Vrai tant que « Approuver » d'une carte d'accord est désactivé (approvals/useApproveGate.ts). « Refuser » ne le lit jamais. */
export const ApproveLockContext = createContext(false);
export const useApproveLocked = (): boolean => useContext(ApproveLockContext);
