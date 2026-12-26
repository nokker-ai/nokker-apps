import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { FR_CARD } from "../src/i18n/fr-card.js";

/** Textes GELÉS par HPC (hpc12) : {en, fr} tels quels, empreinte sha256 du JSON canonique. */
const GEL: Record<string, { en: string; sha: string }> = {
  "card.show_all": { en: "Show all", sha: "ce0d0184004821e658925e3225f123ac713038dcf97de8353178c1246b0fdcc5" },
  "card.collapse": { en: "Collapse", sha: "4a77b16563f5052abef04e54248d74a8a3dcb36235b7f61e37b8e4bdec625f17" },
  "card.invisible_legend": { en: "⟨U+…⟩ marks an invisible character, or one that changes the writing direction: it is shown as is, not corrected.", sha: "e7e115d7f6c4c41797e2a572fac1dc78435fa4acc362168bd0a7652e7c66032c" },
};
const sha = (o: unknown) => createHash("sha256").update(JSON.stringify(o), "utf8").digest("hex");

describe("confirmation des liens : textes gelés (hpc12)", () => {
  for (const [k, g] of Object.entries(GEL)) it(`${k} : empreinte {en, fr}`, () => expect(sha({ en: g.en, fr: FR_CARD[g.en] })).toBe(g.sha));
});
