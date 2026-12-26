import type { Key } from "../onboarding/i18n.js";

/** Au-delà, la passerelle est donnée pour hors ligne (le relais repasse bien plus souvent qu'une fois par 5 min). */
export const ONLINE_WINDOW_S = 300;

export interface SeenLabel {
  key: Key;
  vars: Record<string, string>;
  online: boolean;
}

/** Libellé du dernier contact du relais : « en ligne », « vue il y a 3 h », « jamais vue ». */
export function seenLabel(lastSeenAt: number | null, nowS: number): SeenLabel {
  if (lastSeenAt === null) return { key: "mcSeenNever", vars: {}, online: false };
  const ago = Math.max(0, nowS - lastSeenAt);
  if (ago < ONLINE_WINDOW_S) return { key: "mcOnline", vars: {}, online: true };
  if (ago < 3600) return { key: "mcSeenMin", vars: { n: String(Math.floor(ago / 60)) }, online: false };
  if (ago < 86400) return { key: "mcSeenHours", vars: { n: String(Math.floor(ago / 3600)) }, online: false };
  return { key: "mcSeenDays", vars: { n: String(Math.floor(ago / 86400)) }, online: false };
}

/** Libellé affiché : « en ligne » seulement si la machine l'est ; hors ligne mais vue il y a moins de 5 min : « vue à l'instant ». */
export function seenText(seen: SeenLabel, online: boolean): { key: Key; vars: Record<string, string> } {
  return online ? { key: "mcOnline", vars: {} } : seen.online ? { key: "mcSeenNow", vars: {} } : { key: seen.key, vars: seen.vars };
}

/** Le nom par défaut « commence par ton prénom » seulement si c'est vrai (compte sans prénom : « machine-8b6f »). */
export function nameStartsWithFirstName(name: string, firstName: string | null | undefined): boolean {
  const f = (firstName ?? "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return f.length > 0 && name.trim().toLowerCase().startsWith(f);
}

/** Forme d'un nom de passerelle (celle du relais, GATEWAY.md §4.1) : 3 à 30 minuscules, chiffres ou tirets, sans tiret au début, à la fin
 * ni double. Le noyau tranche (réservés, pris) ; ceci évite seulement un aller-retour pour une faute de frappe. */
export function validGatewayName(raw: string): boolean {
  const s = raw.trim().toLowerCase();
  return /^(?!-)(?!.*--)[a-z0-9-]{3,30}$/.test(s) && !s.endsWith("-");
}

/** En ligne : le noyau le dit (`online`) ; sinon (noyau d'avant) la fenêtre sur le dernier contact. */
export function isOnline(m: { online?: boolean; last_seen_at: number | null }, nowS: number): boolean {
  return typeof m.online === "boolean" ? m.online : seenLabel(m.last_seen_at, nowS).online;
}

/** Clé du message d'erreur d'un renommage. */
export function renameErrorKey(e: unknown): Key {
  const status = (e as { status?: number } | null)?.status;
  const body = (e as { body?: { error?: { code?: string } | string } } | null)?.body;
  const code = typeof body?.error === "string" ? body.error : body?.error?.code;
  if (code === "name_invalid") return "mcErrNameInvalid";
  if (code === "name_reserved") return "mcErrNameReserved";
  if (code === "name_taken" || status === 409) return "mcErrNameTaken";
  if (code === "rate" || status === 429) return "mcErrRenameRate";
  return "mcErrRename";
}

/** Date de liaison, courte, dans la langue de l'interface. */
export function linkedOn(createdAt: number, lang: "fr" | "en"): string {
  return new Date(createdAt * 1000).toLocaleDateString(lang === "en" ? "en-GB" : "fr-CH", { day: "numeric", month: "long", year: "numeric" });
}

/** Seule une passerelle `https://<nom>.nokker.app` (ou l'hôte factice du mock) devient un lien cliquable. */
export function gatewayHref(host: string): string | null {
  return /^[a-z0-9-]+\.(nokker\.app|gw\.example\.test)$/.test(host) ? `https://${host}` : null;
}
