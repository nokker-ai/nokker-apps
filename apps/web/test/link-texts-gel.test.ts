import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { FR_LINK } from "../src/i18n/fr-link.js";

/** Textes des liens des réponses GELÉS par HPC (hpc21, lot 745cfbd2) : {en, fr} tels quels. */
const GEL: Record<string, { en: string; sha: string }> = {
  "link.host_label": { en: "({0})", sha: "f468e5f666f9817e06de93f14cf749d7bd0d0e56653e6ca5403d056a750f77b5" },
  "link.confirm_title": { en: "This link can send information to {0}.", sha: "1633b2dd56c76db33b66fbe81afcb5e18f91a8e95391df0a74746cba92518519" },
  "link.confirm_full_address": { en: "Here is the full address:", sha: "e720a1bd6f43c3c1d24972a9f182af9871f8efdb9ff2e34f93a0e35166e61095" },
  "link.confirm_advice": { en: "If you do not recognise this site or this address, cancel.", sha: "c09e4690ab97a823e370943bd5a79d6e2d213fcae4fcbfb8711da7fc98231fb3" },
  "link.confirm_open": { en: "Open the link", sha: "665b7cf1a2a302ea701cc9627743ab03fb0fc76166c591dc012e87f331ee3a9b" },
  "link.confirm_cancel": { en: "Cancel", sha: "f94d5bdb708a4141d6d367b3a78cdcc8fc838b16aaf66d6077586769f6ae79a0" },
};
const sha = (o: unknown) => createHash("sha256").update(JSON.stringify(o), "utf8").digest("hex");

describe("liens des réponses : textes gelés", () => {
  for (const [k, g] of Object.entries(GEL)) it(`${k} : empreinte {en, fr}`, () => expect(sha({ en: g.en, fr: FR_LINK[g.en] })).toBe(g.sha));
});
