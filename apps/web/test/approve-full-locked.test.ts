import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** CHAQUE bouton qui approuve la carte d'accord dépend de `fullLocked` (texte entier non lu / action non montrable) : local « une fois », « pour la session », TOTP ET « Approuver (appareil) ». « Refuser » n'en dépend jamais. */
const src = readFileSync(new URL("../src/bubbles/kinds.tsx", import.meta.url), "utf8");
const button = (marker: string): string => {
  const i = src.indexOf(marker);
  expect(i, `bouton introuvable : ${marker}`).toBeGreaterThan(-1);
  const start = src.lastIndexOf("<button", i);
  return src.slice(start, src.indexOf(">", i));
};

describe("boutons qui approuvent : fullLocked", () => {
  for (const [name, marker] of [
    ["local une fois", 'guardLocal("approve", "once")'],
    ["local pour la session", 'guardLocal("approve", "session")'],
    ["appareil (passkey)", 'go("approve", false)'],
  ] as const) {
    it(`${name} : disabled dépend de fullLocked`, () => expect(button(marker)).toMatch(/disabled=\{[^}]*fullLocked[^}]*\}/));
  }
  it("TOTP : disabled dépend de fullLocked", () => {
    const m = /<button type="submit"[^>]*disabled=\{[^}]*\}/.exec(src);
    expect(m?.[0]).toMatch(/fullLocked/);
  });
  it("« Refuser » n'en dépend jamais", () => {
    for (const m of src.matchAll(/<button[^>]*data-refuse[^>]*>/g)) expect(m[0]).not.toContain("fullLocked");
    for (const m of src.matchAll(/<button[^>]*disabled=\{[^}]*\}[^>]*data-refuse/g)) expect(m[0]).not.toContain("fullLocked");
  });
});
