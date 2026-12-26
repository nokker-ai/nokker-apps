import { describe, expect, it } from "vitest";
import { NokkerApiError } from "@nokker-apps/sdk";
import { approvalPath, fileRoute, machineFail, precheckUpload, UPLOAD_MAX_BYTES, uploadErrorText } from "../src/files/model.js";

const MC = "mc_0123456789abcdef";
const err = (status: number, body?: unknown): NokkerApiError => new NokkerApiError("x", status, body);

describe("fichiers de la machine : aiguillage (FILE-LOCAL.md)", () => {
  it("bascule seulement si la capacité local_files est vraie ET l'origine est « machine »", () => {
    const s = { origin: "machine" as const, machine_id: MC };
    expect(fileRoute(s, true, "token", "cloud")).toEqual({ machineId: MC });
    expect(fileRoute(s, false, "token", "cloud")).toBeNull();
    expect(fileRoute(s, null, "token", "cloud")).toBeNull();
    expect(fileRoute({ machine_id: MC }, true, "token", "cloud")).toBeNull(); // pas d'origine : bulle nokker.ai, chemin d'avant
    expect(fileRoute(undefined, true, "token", "cloud")).toBeNull();
  });
  it("page de la machine (local, gateway) : le noyau lui-même, jamais de passerelle", () => {
    expect(fileRoute({ origin: "machine" }, true, "local", "cloud")).toEqual({ machineId: null });
    expect(fileRoute({ origin: "machine" }, true, "gateway", "cloud")).toEqual({ machineId: null });
  });
  it("fil d'une machine ouvert depuis le cloud : l'identifiant vient de l'état, sinon de l'origine du fil ; un identifiant mal formé ne passe pas", () => {
    expect(fileRoute({ origin: "machine" }, true, "token", MC)).toEqual({ machineId: MC });
    expect(fileRoute({ origin: "machine", machine_id: "evil/../x" }, true, "token", "cloud")).toBeNull();
    expect(fileRoute({ origin: "machine" }, true, "token", "cloud")).toBeNull();
  });
  it("chemin de la carte de sortie", () => {
    expect(approvalPath(MC, "ap_1")).toBe(`/approve/${MC}/ap_1`);
  });
});

describe("fichiers de la machine : lecture des échecs", () => {
  it("403 approval_required, 410 file_changed / expiré, 404, 502", () => {
    expect(machineFail(err(403, { error: { code: "approval_required", approval_id: "ap_1" } }))).toBe("approval");
    expect(machineFail(err(403, { error: { code: "egress_denied" } }))).toBe("failed");
    expect(machineFail(err(410, { error: { code: "file_changed" } }))).toBe("changed");
    expect(machineFail(err(410, { error: { code: "expired" } }))).toBe("expired");
    expect(machineFail(err(404))).toBe("gone");
    expect(machineFail(err(502))).toBe("offline");
    expect(machineFail(new Error("réseau"))).toBe("failed");
  });
  it("l'identifiant de la carte est lu dans l'erreur", () => {
    expect(err(403, { error: { code: "approval_required", approval_id: "ap_9" } }).approvalId).toBe("ap_9");
    expect(err(403, { error: { code: "approval_required" } }).approvalId).toBeUndefined();
  });
});

describe("dépôt : bornes et messages", () => {
  it("type hors liste et taille au-delà de 25 Mo refusés avant l'envoi", () => {
    expect(precheckUpload("notes.md", 10)).toBeNull();
    expect(precheckUpload("PHOTO.JPG", 10)).toBeNull();
    expect(precheckUpload("a.exe", 10)).toMatch(/cannot be sent/);
    expect(precheckUpload("sans-extension", 10)).toMatch(/cannot be sent/);
    expect(precheckUpload("gros.zip", UPLOAD_MAX_BYTES + 1)).toMatch(/too big/);
    expect(precheckUpload("pile.zip", UPLOAD_MAX_BYTES)).toBeNull();
  });
  it("413 dit la taille du serveur, 415, quota et machine éteinte parlent clairement", () => {
    expect(uploadErrorText(err(413, { error: { code: "too_large", size: 30 * 1024 * 1024 } }), "gros.zip", 1)).toMatch(/30 MiB.*25 MiB/);
    expect(uploadErrorText(err(415, { error: { code: "unsupported_type" } }), "a.bin", 1)).toMatch(/cannot be sent/);
    expect(uploadErrorText(err(409, { error: { code: "local_files_quota" } }), "a.zip", 1)).toMatch(/Too many files/);
    expect(uploadErrorText(err(502), "a.zip", 1)).toMatch(/machine is offline/);
    expect(uploadErrorText(new Error("x"), "a.zip", 1)).toMatch(/not sent/);
  });
});
