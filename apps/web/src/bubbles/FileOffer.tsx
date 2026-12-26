/**
 * Bulle « fichier » (core docs/FILE-OFFER.md) : Nina propose un fichier à télécharger — nom, type, taille, expiration, « Télécharger ».
 * Jamais le contenu dans la bulle. Téléchargement : GET /v1/files/{id} avec l'en-tête d'auth (blob puis `<a download>`) ; sur iOS / PWA
 * un blob n'est pas enregistrable, on demande un lien signé court (POST …/link) et on l'ouvre : la réponse est une pièce jointe, Safari
 * propose la feuille de partage sans quitter l'application.
 */
import React, { useEffect, useState } from "react";
import { NokkerApiError, type BubbleBase } from "@nokker-apps/sdk";
import { useStore } from "../context.js";
import { capability } from "../capabilities.js";
import { approvalPath, fileRoute, machineFail, type MachineFail } from "../files/model.js";
import { kernelDate } from "../dates.js";
import { shellLang, tr } from "../i18n/index.js";
import { fmtBytes } from "../mirror/model.js";

export function isIos(nav: { userAgent?: string; platform?: string; maxTouchPoints?: number } = typeof navigator === "undefined" ? {} : navigator): boolean {
  const ua = nav.userAgent ?? "";
  if (/iPhone|iPad|iPod/.test(ua)) return true;
  // iPadOS se présente comme un Mac : seul le tactile le trahit.
  return nav.platform === "MacIntel" && (nav.maxTouchPoints ?? 0) > 1;
}

type Fail = "expired" | "gone" | "failed";

function failOf(e: unknown): Fail {
  if (e instanceof NokkerApiError) return e.status === 410 ? "expired" : e.status === 404 ? "gone" : "failed";
  return "failed";
}

export function FileOffer({ b }: { b: BubbleBase<"file"> }): React.ReactElement {
  const { client, authMode, currentOrigin } = useStore();
  const s = b.state ?? ({} as BubbleBase<"file">["state"]);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<Fail | null>(null);
  // FILE-LOCAL.md : fichier resté sur la machine (capacité `local_files` ET `origin: "machine"`), servi par le noyau local ou par la passerelle.
  const route = fileRoute(s, capability("local_files"), authMode, currentOrigin);
  const [mFail, setMFail] = useState<MachineFail | null>(null);
  const [waitingFor, setWaitingFor] = useState<string | null>(null); // `approval_id` de la carte de sortie
  const [granted, setGranted] = useState(false);
  const exp = kernelDate(s.expires_at);
  const expired = fail === "expired" || (exp !== null && exp.getTime() < Date.now());
  const name = s.name || b.title;

  const save = (blob: Blob): void => {
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 10_000);
  };

  /** Téléchargement d'un fichier de la machine : iOS par lien signé (2 min), ailleurs en blob avec l'en-tête d'auth. */
  const fetchMachine = async (win: Window | null): Promise<void> => {
    if (!route || !s.file_id) return;
    if (isIos()) {
      const { url } = await client.machineFileLink(route.machineId, s.file_id);
      if (win && !win.closed) win.location.href = url;
      else window.location.assign(url);
    } else save(await client.getMachineFile(route.machineId, s.file_id));
    setWaitingFor(null);
  };

  // Carte de sortie en attente d'accord : on relit toutes les 3 s (sans toucher au geste de la personne) jusqu'à l'accord, le refus ou l'échec.
  useEffect(() => {
    if (waitingFor === null || !route || !s.file_id) return;
    let live = true;
    const t = window.setInterval(() => {
      const read = isIos() ? client.machineFileLink(route.machineId, s.file_id).then(() => "granted" as const) : client.getMachineFile(route.machineId, s.file_id).then((blob) => (save(blob), "saved" as const));
      read.then(
        (r) => {
          if (!live) return;
          setWaitingFor(null);
          setGranted(r === "granted");
        },
        (e) => {
          if (!live) return;
          const f = machineFail(e);
          if (f === "approval") return;
          setWaitingFor(null);
          setMFail(f === "gone" ? "failed" : f);
          if (f === "expired") setFail("expired");
        },
      );
    }, 3000);
    return () => {
      live = false;
      window.clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waitingFor, s.file_id]);

  const download = async (): Promise<void> => {
    if (!s.file_id || busy) return;
    setBusy(true);
    setFail(null);
    // iOS : la fenêtre s'ouvre DANS le geste (après un await, Safari la bloque), puis reçoit le lien signé. Naviguer l'app elle-même
    // vers le fichier (location.assign) laissait l'app installée sur l'aperçu, sans retour possible (07.12).
    const win = isIos() ? window.open("about:blank", "_blank") : null;
    setMFail(null);
    setGranted(false);
    try {
      if (route) {
        await fetchMachine(win);
      } else if (isIos()) {
        const { url } = await client.fileLink(s.file_id);
        if (win && !win.closed) win.location.href = url;
        else window.location.assign(url);
      } else {
        const blob = await client.getFile(s.file_id);
        const href = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = href;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(href), 10_000);
      }
    } catch (e) {
      if (win && !win.closed) win.close();
      if (route) {
        const f = machineFail(e);
        setMFail(f);
        if (f === "approval") setWaitingFor(e instanceof NokkerApiError ? (e.approvalId ?? "") : "");
        if (f === "expired") setFail("expired");
      } else setFail(failOf(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bubble-body file-offer" data-file-offer={s.file_id ?? ""}>
      <div className="file-offer-head">
        <strong className="file-offer-name" data-file-name>{name}</strong>
        <span className="file-offer-type" data-file-type>{(s.type ?? "").toUpperCase()}</span>
      </div>
      <p className="fine file-offer-meta" data-file-meta>
        {typeof s.size === "number" ? fmtBytes(s.size) : ""}
        {exp && !expired ? ` · ${tr("available until {0}", exp.toLocaleDateString(shellLang()))}` : ""}
      </p>
      {expired ? (
        <p className="fine" role="status" data-file-expired>{tr("This file has expired.")}</p>
      ) : (
        <div className="bubble-actions">
          <button type="button" className="btn" data-file-download disabled={busy || !s.file_id} onClick={() => void download()}>
            {busy ? tr("Preparing…") : tr("Download")}
          </button>
        </div>
      )}
      {waitingFor !== null ? (
        <p className="fine" role="status" data-file-waiting>
          {tr("Waiting for your approval on the machine.")}
          {route?.machineId && waitingFor ? (
            <>
              {" "}
              <a data-file-approve href={approvalPath(route.machineId, waitingFor)}>{tr("Review and decide")}</a>
            </>
          ) : null}
        </p>
      ) : null}
      {granted ? <p className="fine" role="status" data-file-granted>{tr("Approved: you can download it.")}</p> : null}
      {mFail === "changed" ? <p className="fine" role="alert" data-file-changed>{tr("This file changed on the machine after it was offered. Ask Nina to offer it again.")}</p> : null}
      {mFail === "offline" ? <p className="fine" role="alert" data-file-offline>{tr("The machine is offline. Turn it on or check its connection to download this file.")}</p> : null}
      {fail === "gone" || mFail === "gone" ? <p className="fine" role="alert" data-file-error>{tr("This file is no longer available.")}</p> : null}
      {fail === "failed" || mFail === "failed" ? <p className="fine" role="alert" data-file-error>{tr("The download failed. Try again.")}</p> : null}
    </div>
  );
}
