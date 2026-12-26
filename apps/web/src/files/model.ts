/** Fichiers de la machine (FILE-LOCAL.md) côté web : aiguillage, lecture des erreurs, bornes de dépôt. Fonctions pures. */
import { NokkerApiError } from "@nokker-apps/sdk";
import { tr } from "../i18n/index.js";
import { fmtBytes } from "../mirror/model.js";

export const MACHINE_ID = /^mc_[0-9a-f]{16}$/;
export const UPLOAD_MAX_BYTES = 25 * 1024 * 1024;
/** Extensions acceptées au dépôt (liste fermée du contrat ; le noyau contrôle aussi la signature). */
export const UPLOAD_EXTS = ["zip", "pdf", "png", "jpg", "jpeg", "md", "txt", "csv", "json"] as const;
export const UPLOAD_ACCEPT = UPLOAD_EXTS.map((e) => `.${e}`).join(",");

/** `null` : le noyau de la machine lui-même (même origine : jamais de carte) ; sinon `mc_…` : par la passerelle de nokker.ai. */
export interface FileRoute {
  machineId: string | null;
}

/** Quel client sert ce fichier ? `null` = l'ancien chemin de nokker.ai (`/v1/files`). Le web bascule SEULEMENT si la capacité
 * `local_files` est vraie ET que l'état dit `origin: "machine"`. */
export function fileRoute(
  state: { origin?: string; machine_id?: string } | null | undefined,
  cap: boolean | null,
  authMode: string | null,
  currentOrigin: string,
): FileRoute | null {
  if (cap !== true || state?.origin !== "machine") return null;
  if (authMode === "local" || authMode === "gateway") return { machineId: null };
  const m = [state.machine_id, currentOrigin].find((x): x is string => typeof x === "string" && MACHINE_ID.test(x));
  return m ? { machineId: m } : null;
}

export type MachineFail = "approval" | "changed" | "expired" | "gone" | "offline" | "failed";

/** Échec d'un téléchargement : on décide sur le statut et le code (403 `approval_required`, 410 `file_changed`, 410 expiré, 404, 502). */
export function machineFail(e: unknown): MachineFail {
  if (!(e instanceof NokkerApiError)) return "failed";
  if (e.status === 403 && e.code === "approval_required") return "approval";
  if (e.status === 410) return e.code === "file_changed" ? "changed" : "expired";
  if (e.status === 404) return "gone";
  if (e.status === 502 || e.status === 503 || e.status === 504) return "offline";
  return "failed";
}

export const approvalPath = (machineId: string, approvalId: string): string => `/approve/${encodeURIComponent(machineId)}/${encodeURIComponent(approvalId)}`;

/** Contrôle avant l'envoi : le message d'erreur à lire, ou `null` si le fichier peut partir. */
export function precheckUpload(name: string, size: number): string | null {
  const ext = name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";
  if (!(UPLOAD_EXTS as readonly string[]).includes(ext)) return tr("This kind of file cannot be sent. Accepted: zip, pdf, png, jpg, md, txt, csv, json.");
  if (size > UPLOAD_MAX_BYTES) return tr("“{0}” is too big ({1}). The limit is {2}.", name, fmtBytes(size), fmtBytes(UPLOAD_MAX_BYTES));
  return null;
}

/** Ce que la personne lit quand le dépôt échoue (413 avec la taille, 415, quota, machine éteinte). */
export function uploadErrorText(e: unknown, name: string, size: number): string {
  if (e instanceof NokkerApiError) {
    if (e.status === 413) {
      const s = (e.body as { error?: { size?: unknown } } | undefined)?.error?.size;
      return tr("“{0}” is too big ({1}). The limit is {2}.", name, fmtBytes(typeof s === "number" ? s : size), fmtBytes(UPLOAD_MAX_BYTES));
    }
    if (e.status === 415) return tr("This kind of file cannot be sent. Accepted: zip, pdf, png, jpg, md, txt, csv, json.");
    if (e.code === "local_files_quota") return tr("Too many files are waiting on the machine (20 at most). Try again later.");
    if (e.status === 502 || e.status === 503 || e.status === 504) return tr("The machine is offline: the file was not sent.");
  }
  return tr("The file was not sent. Try again.");
}
