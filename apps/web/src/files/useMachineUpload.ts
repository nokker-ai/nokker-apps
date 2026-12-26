/** Dépôt d'un fichier pour Nina sur la machine (FILE-LOCAL.md §3) : état des pièces du composeur (envoi, progression, erreur). */
import { useCallback, useContext, useRef, useState } from "react";
import type { FileAttachment, NokkerClient } from "@nokker-apps/sdk";
import { capability } from "../capabilities.js";
import { StoreContext } from "../context.js";
import { fileRoute, precheckUpload, uploadErrorText, type FileRoute } from "./model.js";

export interface PendingFile {
  id: string;
  name: string;
  size: number;
  /** 0..1 pendant l'envoi. */
  progress: number;
  upload_id?: string;
  error?: string;
}

export interface MachineUpload {
  /** Le dépôt est possible ici : capacité `local_files` ET un fil de machine (ou la page de la machine elle-même). */
  available: boolean;
  files: PendingFile[];
  busy: boolean;
  add(file: File): void;
  remove(id: string): void;
  /** Pièces prêtes à joindre au message. */
  ready(): FileAttachment[];
  clear(): void;
  restore(items: PendingFile[]): void;
}

let seq = 0;

export function useMachineUpload(client: NokkerClient | undefined, threadId: string | null | undefined): MachineUpload {
  const store = useContext(StoreContext);
  const route: FileRoute | null = store && client ? fileRoute({ origin: "machine" }, capability("local_files"), store.authMode, store.currentOrigin) : null;
  const [files, setFiles] = useState<PendingFile[]>([]);
  const live = useRef(true);
  const patch = useCallback((id: string, p: Partial<PendingFile>): void => setFiles((cur) => cur.map((f) => (f.id === id ? { ...f, ...p } : f))), []);

  const add = (file: File): void => {
    if (!route || !client) return;
    const id = `pf${++seq}`;
    const why = precheckUpload(file.name, file.size);
    if (why) return void setFiles((cur) => [...cur, { id, name: file.name, size: file.size, progress: 0, error: why }]);
    setFiles((cur) => [...cur, { id, name: file.name, size: file.size, progress: 0 }]);
    client.uploadMachineFile(route.machineId, file, file.name, threadId ?? undefined, (p) => live.current && patch(id, { progress: p })).then(
      (r) => patch(id, { upload_id: r.upload_id, progress: 1 }),
      (e) => patch(id, { error: uploadErrorText(e, file.name, file.size) }),
    );
  };

  return {
    available: route !== null,
    files,
    busy: files.some((f) => !f.upload_id && !f.error),
    add,
    remove: (id) => setFiles((cur) => cur.filter((f) => f.id !== id)),
    ready: () => files.flatMap((f) => (f.upload_id ? [{ kind: "file" as const, upload_id: f.upload_id, name: f.name }] : [])),
    clear: () => setFiles([]),
    restore: (items) => setFiles((cur) => (cur.length ? cur : items)),
  };
}
