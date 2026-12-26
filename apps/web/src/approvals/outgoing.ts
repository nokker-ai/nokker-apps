/** « Ce qui va partir » : les arguments bruts (caviardés par le noyau : `arguments_display`), rendus pour être LUS tels qu'ils partiront.
 * Aucune normalisation : on rend visibles les caractères invisibles ou de sens d'écriture, on ne les retire jamais. */

/** Plafond de la vue repliée, en caractères (points de code) ; au-delà, « Tout voir ». */
export const FOLD_AT = 220;

/** Contrôles C0/C1 (sauf le saut de ligne), espaces de largeur nulle et marques de sens, formes d'isolation, BOM, trait d'union conditionnel, étiquettes, sélecteurs, séparateurs de ligne/paragraphe, espaces exotiques. */
const INVISIBLE = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u2000-\u200f\u2028-\u202f\u205f-\u206f\u3000\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff9-\ufffb]|[\u{e0000}-\u{e007f}\u{e0100}-\u{e01ef}\u{1d173}-\u{1d17a}]/u;

export function codeLabel(cp: number): string {
  return `⟨U+${cp.toString(16).toUpperCase().padStart(4, "0")}⟩`;
}

export type Seg = { text: string; invisible: boolean };

/** Découpe en segments : texte ordinaire / caractère rendu par son code. */
export function visibleSegments(s: string): Seg[] {
  const out: Seg[] = [];
  let cur = "";
  for (const ch of s) {
    if (INVISIBLE.test(ch)) {
      if (cur) out.push({ text: cur, invisible: false });
      cur = "";
      out.push({ text: codeLabel(ch.codePointAt(0)!), invisible: true });
    } else cur += ch;
  }
  if (cur) out.push({ text: cur, invisible: false });
  return out;
}

/** Le même rendu, en une chaîne (tests, décodage). */
export function visibleText(s: string): string {
  return visibleSegments(s)
    .map((x) => x.text)
    .join("");
}

/** Inverse de `visibleText` pour les codes qu'il a posés : ce qui est affiché, décodé, égale ce qui part. */
export function decodeVisible(s: string): string {
  return s.replace(/⟨U\+([0-9A-F]{4,6})⟩/g, (_m, h: string) => String.fromCodePoint(parseInt(h, 16)));
}

export function charCount(s: string): number {
  let n = 0;
  for (const _ of s) n++;
  return n;
}

/** Les `n` premiers caractères (points de code). */
export function head(s: string, n: number): string {
  let i = 0;
  let out = "";
  for (const ch of s) {
    if (i++ >= n) break;
    out += ch;
  }
  return out;
}

export type Host = { host: string; ascii: boolean; raw: string };

/** L'hôte d'une adresse (http, https, ftp, ws, wss), en punycode (ce que `URL` donne) ; `null` si la valeur n'est pas une adresse. `ascii` : l'hôte écrit dans la valeur était déjà ASCII. */
export function hostOf(v: string): Host | null {
  const t = v.trim();
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) return null;
  try {
    const u = new URL(t);
    if (!u.hostname) return null;
    const m = /^[a-z][a-z0-9+.-]*:\/\/(?:[^/?#@]*@)?(\[[^\]]*\]|[^/?#:]*)/i.exec(t);
    const raw = m ? m[1]! : u.hostname;
    return { host: u.hostname, ascii: /^[\x21-\x7e]*$/.test(raw) && raw.toLowerCase() === u.hostname, raw };
  } catch {
    return null;
  }
}

export type OutRow = { key: string; value: string; kind: "text" | "json"; redacted: number };
export type Outgoing = { ok: true; rows: OutRow[]; redacted: number } | { ok: false };

/** Construit les lignes clé par clé (une adresse ou un texte = une ligne ; objet ou liste = JSON indenté, une valeur par ligne). `null`/absent/pas un objet : le bloc ne peut pas être construit. */
export function buildOutgoing(a: { arguments_display?: unknown; arguments_redacted?: unknown }): Outgoing {
  const d = a.arguments_display;
  if (!d || typeof d !== "object" || Array.isArray(d)) return { ok: false };
  const rows: OutRow[] = [];
  for (const [key, v] of Object.entries(d as Record<string, unknown>)) {
    if (typeof v === "string") rows.push({ key, value: v, kind: "text", redacted: 0 });
    else if (v === null || typeof v === "number" || typeof v === "boolean") rows.push({ key, value: JSON.stringify(v), kind: "text", redacted: 0 });
    else rows.push({ key, value: JSON.stringify(v, null, 2), kind: "json", redacted: 0 });
  }
  const r = typeof a.arguments_redacted === "number" && a.arguments_redacted > 0 ? Math.floor(a.arguments_redacted) : 0;
  return { ok: true, rows, redacted: r };
}
