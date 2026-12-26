import { visibleSegments } from "./approvals/outgoing.js";

/** Liens des réponses : un lien dont le TEXTE n'est pas exactement l'adresse peut cacher où il mène (et y envoyer une donnée). */

export type LinkInfo = {
  /** Le texte du lien EST l'adresse (à l'espace près autour) : rien à signaler. */
  honest: boolean;
  /** Seuls http et https ont un hôte à montrer ; `mailto:` n'en a pas. */
  host: string | null;
};

/** L'hôte COMPLET en punycode (ce que `URL` donne), jamais réduit au domaine ; `null` si ce n'est pas une adresse http(s). */
export function hostOfHref(href: string): string | null {
  if (!/^https?:\/\//i.test(href)) return null;
  try {
    return new URL(href).hostname || null;
  } catch {
    return null;
  }
}

export function linkInfo(text: string, href: string): LinkInfo {
  return { honest: text.trim() === href, host: hostOfHref(href) };
}

/** Seuils (d'après les liens réels des réponses de Nina : chemins de 0 à 53 caractères, étiquettes d'hôte de 3 à 9) : un chemin de plus de PATH_LONG caractères, ou une étiquette d'hôte de plus de LABEL_LONG, a de la place pour emporter quelque chose. */
export const PATH_LONG = 64;
export const LABEL_LONG = 24;

/** Un nom de site « étrange » : étiquette longue, punycode (`xn--`), adresse IP, identifiant avant l'@, port. */
export function oddHost(href: string): boolean {
  try {
    const u = new URL(href);
    const h = u.hostname;
    if (u.username || u.password || u.port) return true;
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.includes(":")) return true;
    return h.split(".").some((l) => l.length > LABEL_LONG || l.startsWith("xn--"));
  } catch {
    return true;
  }
}

/** Le texte du lien est le NOM du site (l'hôte, avec ou sans « www. »), et l'adresse n'a ni chemin, ni « ? », ni « # » : la personne lit le nom, rien à confirmer. */
export function textIsSiteName(text: string, href: string): boolean {
  try {
    const u = new URL(href);
    if ((u.pathname !== "/" && u.pathname !== "") || u.search || u.hash) return false;
    const bare = (x: string): string => x.trim().toLowerCase().replace(/^www\./, "");
    return bare(text) === bare(u.hostname);
  } catch {
    return false;
  }
}

/** L'adresse a-t-elle de la place pour emporter une donnée ? « ? » ou « # », un chemin LONG, un nom de site étrange, un caractère invisible. LIMITE : un chemin court (jusqu'à PATH_LONG caractères) ou un sous-domaine peut porter quelques caractères sans question ; le nom du site affiché à côté reste la protection principale. */
export function addressCanCarry(href: string): boolean {
  if (visibleSegments(href).some((x) => x.invisible)) return true;
  if (/^mailto:/i.test(href)) return href.includes("?");
  try {
    const u = new URL(href);
    return !!u.search || !!u.hash || u.pathname.length > PATH_LONG || oddHost(href);
  } catch {
    return true;
  }
}

/** Confirmation au clic : le texte n'est pas l'adresse, il n'est pas non plus le nom du site, ET l'adresse peut emporter quelque chose. */
export function needsConfirm(text: string, href: string): boolean {
  if (linkInfo(text, href).honest || textIsSiteName(text, href)) return false;
  return addressCanCarry(href);
}

/** Le NOM montré pour un lien : l'hôte complet (http, https) ; pour `mailto:`, l'adresse de messagerie (sans `?objet=…`). */
export function targetName(href: string): string | null {
  const h = hostOfHref(href);
  if (h) return h;
  if (/^mailto:/i.test(href)) return href.replace(/^mailto:/i, "").split("?")[0] || null;
  return null;
}
