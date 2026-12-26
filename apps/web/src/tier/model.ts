/** Sélecteur de palier par fil (MODEL-PICKER.md §3) : libellés, disponibilité, état « indisponible ». Fonctions pures. */
import { NokkerApiError, type Thread, type ThreadTier, type ThreadTierReason } from "@nokker-apps/sdk";
import { tr } from "../i18n/index.js";

export const TIER_ORDER: ThreadTier[] = ["auto", "ship", "deep", "astral"];

/** Valeur du noyau → libellé visible. La valeur `astral` du contrat s'affiche « Astral ». */
export function tierLabel(t: ThreadTier): string {
  switch (t) {
    case "ship":
      return tr("Ship");
    case "deep":
      return tr("Deep");
    case "astral":
      return tr("Astral");
    default:
      return tr("Auto");
  }
}

export const tierChoice = (t: Pick<Thread, "tier_choice"> | null | undefined): ThreadTier => t?.tier_choice ?? "auto";

/** Choix proposés : Auto toujours, les autres seulement s'ils sont servis ET autorisés (`tier_available`). */
export function tierOptions(t: Pick<Thread, "tier_available"> | null | undefined): ThreadTier[] {
  const av = new Set(t?.tier_available ?? []);
  return TIER_ORDER.filter((x) => x === "auto" || av.has(x));
}

/** Raison explicite donnée par le noyau (`tier_unavailable_reason`), jamais déduite ; toujours nulle en Auto. */
export function tierReason(t: Pick<Thread, "tier_choice" | "tier_unavailable_reason"> | null | undefined): ThreadTierReason | null {
  return tierChoice(t) === "auto" ? null : (t?.tier_unavailable_reason ?? null);
}

/** Ce que la personne lit quand le palier forcé n'a pas servi (le noyau a répondu par un message dans le fil : jamais de repli silencieux). */
export function tierReasonText(reason: ThreadTierReason, tier: ThreadTier): string {
  switch (reason) {
    case "deep_cap":
      return tr("Deep is out of reach today: daily limit reached or not included in your plan.");
    case "down":
      return tr("{0} is not answering right now.", tierLabel(tier));
    case "refused_class":
      return tr("This conversation cannot be sent to {0}.", tierLabel(tier));
    default:
      return tr("{0} is not available here.", tierLabel(tier));
  }
}

/** Échec de `PUT …/tier` : on décide sur le STATUT (400/403/404 sans code ; 409 `tier_unavailable` avec `available`, choix précédent conservé). */
export function tierErrorText(e: unknown, tier: ThreadTier): string {
  if (!(e instanceof NokkerApiError)) return e instanceof Error ? e.message : String(e);
  const b = (e.body as { error?: { code?: string; available?: unknown } } | undefined)?.error;
  switch (e.status) {
    case 409: {
      const av = Array.isArray(b?.available) ? (b.available as ThreadTier[]) : [];
      const names = ["auto" as ThreadTier, ...av].map(tierLabel).join(", ");
      return tr("{0} is not available here. Your choice is unchanged. Available: {1}.", tierLabel(tier), names);
    }
    case 403:
      return tr("Only the owner of the session can change its tier.");
    case 404:
      return tr("Session not found.");
    case 400:
      return tr("This tier cannot be chosen for this session.");
    default:
      return e.serverMessage;
  }
}

/** Pastille d'en-tête : « Auto · Ship » (palier servi), « Deep (forced) », Astral porte « outside Switzerland ». */
export function tierPillText(t: Pick<Thread, "tier_choice" | "tier_effective"> | null | undefined): string {
  const c = tierChoice(t);
  if (c === "auto") return t?.tier_effective && t.tier_effective !== "auto" ? tr("Auto · {0}", tierLabel(t.tier_effective)) : tr("Auto");
  return tr("{0} (forced)", tierLabel(c));
}

export const tierOutsideSwitzerland = (t: Pick<Thread, "tier_choice"> | null | undefined): boolean => tierChoice(t) === "astral";
