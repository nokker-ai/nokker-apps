/**
 * Ce navigateur peut-il DÉCIDER cette carte ? Le savoir d'avance évite un bouton qui échoue en 403 (« strong_device_required »).
 *  - un appareil connecté par code e-mail, Google ou SSO ne fait que se connecter : il ne décide JAMAIS (APPROVALS.md §3.1ter) ;
 *  - une carte forte (ou « à payer ») ne se décide qu'à la passkey (WebAuthn UV) : la clé logicielle de connexion ne suffit pas.
 */
import type { Device, NokkerClient } from "@nokker-apps/sdk";
import { readStoredDeviceKey } from "../auth.js";

const cache = new WeakMap<NokkerClient, { at: number; p: Promise<Device | null> }>();
/** L'appareil de connexion de CE navigateur, tel que le noyau le décrit (une lecture par minute et par client, partagée par toutes les
 * cartes affichées) ; `null` sans clé rangée ou si la liste ne se lit pas : on ne bloque alors rien. */
export function thisDevice(client: NokkerClient): Promise<Device | null> {
  const hit = cache.get(client);
  if (hit && Date.now() - hit.at < 60_000) return hit.p;
  const p = (async () => {
    const key = await readStoredDeviceKey();
    if (!key) return null;
    return (await client.listDevices()).find((d) => d.id === key.deviceId) ?? null;
  })().catch(() => null);
  cache.set(client, { at: Date.now(), p });
  return p;
}

/** Appareil de connexion seulement : `approved_via` par code e-mail, Google ou SSO (jamais invitation, Telegram, TOTP, hôte, co-signature). */
export function isLoginOnly(via: string | null | undefined): boolean {
  const v = (via ?? "").toLowerCase();
  return v === "email" || v === "email-code" || v === "google" || v.startsWith("sso");
}

export type DecideAbility = "yes" | "no_device" | "need_passkey";

export function decideAbility(o: {
  /** Carte forte ou « à payer ». */
  strong: boolean;
  authMode: string | null;
  /** Une passkey de CE navigateur, approuvée (appareil fort co-signé ou d'invitation). */
  passkeyApproved: boolean;
  /** L'appareil de connexion de ce navigateur tel que le noyau le décrit ; absent : on ne bloque pas. */
  device?: (Pick<Device, "approved_via"> & { can_decide?: boolean }) | null;
}): DecideAbility {
  if (o.passkeyApproved) return "yes"; // la passkey approuvée décide tout, cartes ordinaires comprises
  if (o.device && (o.device.can_decide === false || isLoginOnly(o.device.approved_via))) return "no_device";
  if (o.strong && o.authMode !== "passkey") return "need_passkey";
  return "yes";
}

/** Lien vers la Mini App Telegram d'approbation de CETTE carte : `<url de la Mini App>?startapp=<id>` (APPROVALS.md §2, notifier
 * Telegram). L'adresse de la Mini App vient du noyau (`telegram_url` de la carte, `telegram_mini_app_url` des capacités) ou de la
 * configuration du web ; seule une adresse https://t.me/… est acceptée. `null` : on ne sait pas où est la Mini App. */
export function telegramApproveUrl(approvalId: string, base: string | null | undefined): string | null {
  const b = (base ?? "").trim();
  if (!/^https:\/\/t\.me\/[A-Za-z0-9_]{3,}(\/[A-Za-z0-9_]+)?$/.test(b)) return null;
  return `${b}?startapp=${encodeURIComponent(approvalId)}`;
}

/** Lien Telegram de la carte : le `telegram_url` du noyau est déjà le lien complet `https://t.me/<bot>[/<app>]?startapp=<carte>`
 * (champ absent si Telegram n'est pas lié) ; sinon l'adresse de la Mini App de la configuration + l'id de la carte. */
export function approvalTelegramUrl(approval: { id: string; telegram_url?: string | null }, fallbackBase?: string | null): string | null {
  const u = (approval.telegram_url ?? "").trim();
  if (/^https:\/\/t\.me\/[A-Za-z0-9_]{3,}(\/[A-Za-z0-9_]+)?\?startapp=[A-Za-z0-9_%.~-]+$/.test(u)) return u;
  return telegramApproveUrl(approval.id, fallbackBase);
}
