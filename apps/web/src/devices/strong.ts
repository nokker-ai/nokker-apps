/**
 * Appareil FORT de CE navigateur (passkey avec vérification d'utilisateur) — APPROVALS.md §3.1ter, chemin A.
 *
 * Un navigateur connecté par code e-mail ne fait que se connecter : il ne décide jamais une carte forte. Pour qu'il le
 * puisse : il enregistre une passkey (`POST /v1/devices` avec la clé publique, `pending`, code court), puis un APPAREIL FORT
 * déjà en place du même compte la co-signe (WebAuthn UV sur `SHA-256(défi + ".cosign")`). Une fois `approved`, cette passkey
 * signe les décisions de CE navigateur (cartes fortes, mandats, décisions du foyer) à la place de la clé de connexion.
 */
import type { Device, NokkerClient } from "@nokker-apps/sdk";
import { registerPasskey, signDecisionWithPasskey } from "../webauthn.js";

export const STRONG_STORAGE = "nokker.web.strong_device";

export interface StrongDevice {
  deviceId: string;
  credentialIdB64Url: string;
  /** Vu `approved` par ce navigateur : seule une passkey approuvée signe les décisions. */
  approved?: boolean;
}

export function readStrongDevice(store: Pick<Storage, "getItem"> | undefined = typeof localStorage === "undefined" ? undefined : localStorage): StrongDevice | null {
  try {
    const raw = store?.getItem(STRONG_STORAGE);
    const v = raw ? (JSON.parse(raw) as Partial<StrongDevice>) : null;
    return v && typeof v.deviceId === "string" && typeof v.credentialIdB64Url === "string" ? (v as StrongDevice) : null;
  } catch {
    return null;
  }
}

function write(d: StrongDevice | null): void {
  try {
    if (d) localStorage.setItem(STRONG_STORAGE, JSON.stringify(d));
    else localStorage.removeItem(STRONG_STORAGE);
  } catch {
    /* stockage indisponible : la passkey ne sera pas retrouvée */
  }
}

export const forgetStrongDevice = (): void => write(null);

/** Marque la passkey de ce navigateur comme approuvée (ou la retire si le noyau ne la connaît plus ou l'a révoquée). */
export function syncStrongDevice(devices: readonly Device[]): StrongDevice | null {
  const mine = readStrongDevice();
  if (!mine) return null;
  const known = devices.find((d) => d.id === mine.deviceId);
  if (!known || known.status === "revoked") {
    forgetStrongDevice();
    return null;
  }
  const approved = known.status === "approved";
  if (!!mine.approved !== approved) write({ ...mine, approved });
  return { ...mine, approved };
}

/** Enregistre une passkey pour CE navigateur : l'appareil naît `pending` (aucun droit) avec son code court. */
export async function enrollStrongDevice(client: NokkerClient, name: string): Promise<Device> {
  const { publicKeySpkiB64Url, credentialIdB64Url } = await registerPasskey(name);
  const device = await client.enrollDevice({ name, public_key_spki: publicKeySpkiB64Url });
  write({ deviceId: device.id, credentialIdB64Url, approved: device.status === "approved" });
  return device;
}

/** Co-signe un appareil `pending` du compte avec la passkey APPROUVÉE de ce navigateur. */
export async function cosignWithThisDevice(client: NokkerClient, pending: Device, me: StrongDevice): Promise<Device> {
  const ch = await client.cosignChallenge(pending.id, me.deviceId);
  const webauthn = await signDecisionWithPasskey(me.credentialIdB64Url, ch.challenge, "cosign");
  return client.cosignDevice(pending.id, { approver_device_id: me.deviceId, challenge: ch.challenge, webauthn });
}

/** Nom d'appareil proposé (modifiable plus tard côté noyau) : navigateur + système, sans rien d'identifiant. */
export function strongDeviceName(ua: string = typeof navigator === "undefined" ? "" : navigator.userAgent): string {
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS X|Macintosh/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "";
  return ["passkey", browser, os].filter(Boolean).join(" · ") || "passkey";
}
