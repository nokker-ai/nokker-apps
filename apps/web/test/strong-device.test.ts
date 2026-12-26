import { afterEach, describe, expect, it } from "vitest";
import type { Device } from "@nokker-apps/sdk";
import { STRONG_STORAGE, forgetStrongDevice, readStrongDevice, strongDeviceName, syncStrongDevice } from "../src/devices/strong.js";

const mem = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage ??= {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
};
afterEach(() => mem.clear());

const dev = (id: string, status: Device["status"]): Device => ({ id, code: "abc123", name: "x", user: "alice", status, created_at: "2026-12-06T10:00:00Z", approved_at: null, approved_via: null }) as Device;

describe("appareil fort de ce navigateur (co-signature, APPROVALS.md §3.1ter)", () => {
  it("lit l'enregistrement, ignore un contenu illisible", () => {
    mem.set(STRONG_STORAGE, JSON.stringify({ deviceId: "dev_1", credentialIdB64Url: "cred" }));
    expect(readStrongDevice()).toEqual({ deviceId: "dev_1", credentialIdB64Url: "cred" });
    mem.set(STRONG_STORAGE, "pas du json");
    expect(readStrongDevice()).toBeNull();
    mem.set(STRONG_STORAGE, JSON.stringify({ deviceId: 3 }));
    expect(readStrongDevice()).toBeNull();
  });

  it("la passkey n'est « approuvée » qu'une fois vue approuvée par le noyau ; retirée si révoquée ou inconnue", () => {
    mem.set(STRONG_STORAGE, JSON.stringify({ deviceId: "dev_1", credentialIdB64Url: "cred" }));
    expect(syncStrongDevice([dev("dev_1", "pending")])?.approved).toBe(false);
    expect(syncStrongDevice([dev("dev_1", "approved")])?.approved).toBe(true);
    expect(readStrongDevice()?.approved).toBe(true); // retenu : les décisions de ce navigateur l'utilisent
    expect(syncStrongDevice([dev("dev_1", "revoked")])).toBeNull();
    expect(readStrongDevice()).toBeNull();
    mem.set(STRONG_STORAGE, JSON.stringify({ deviceId: "dev_2", credentialIdB64Url: "cred" }));
    expect(syncStrongDevice([dev("dev_9", "approved")])).toBeNull(); // inconnue du noyau
    expect(readStrongDevice()).toBeNull();
  });

  it("sans enregistrement : rien", () => {
    expect(syncStrongDevice([dev("dev_1", "approved")])).toBeNull();
    forgetStrongDevice();
    expect(readStrongDevice()).toBeNull();
  });

  it("nom d'appareil : navigateur et système, sans rien d'identifiant", () => {
    expect(strongDeviceName("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0 Safari/537.36")).toBe("passkey · Chrome · Linux");
    expect(strongDeviceName("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1")).toBe("passkey · Safari · iOS");
    expect(strongDeviceName("")).toBe("passkey");
  });
});
