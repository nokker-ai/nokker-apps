import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { SKIPPED_TEXTS, skippedText } from "../src/attachments/skipped.js";

/** json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(",", ":")) de HPC : clés triées, compact, UTF-8. */
function canon(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canon).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${canon((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v);
}
const sha = (v: unknown): string => createHash("sha256").update(canon(v), "utf8").digest("hex");
const pick = (t: Record<string, unknown>, langs: string[]): Record<string, unknown> => Object.fromEntries(langs.map((l) => [l, t[l]]));

describe("textes gelés de attachment.skipped (HPC, 23.12.2026) : empreintes", () => {
  it("too_small : 4 langues et {en, fr}", () => {
    expect(sha(SKIPPED_TEXTS.too_small)).toBe("eca510e51d97e5bd32ca606fe39aaecfafcc758cbe2462d2001bf404c2db5319");
    expect(sha(pick(SKIPPED_TEXTS.too_small, ["en", "fr"]))).toBe("2ece13dc7ef409dffde36394ed7713c4312db2e055cc5f5be8305b869228227a");
  });
  it("unreadable : 4 langues et {en, fr}", () => {
    expect(sha(SKIPPED_TEXTS.unreadable)).toBe("a88c9f2d934a04950ef87f08d39099d29ae649c08ee12c4df8853799c1a320d4");
    expect(sha(pick(SKIPPED_TEXTS.unreadable, ["en", "fr"]))).toBe("8c0015371485821b3345bdae4c558e61d017a06cc902d5f34b78525a0525e60c");
  });
});

describe("ligne affichée", () => {
  it("one si count = 1, other sinon, avec le nombre à la place de {count}", () => {
    expect(skippedText("too_small", 1, "en")).toBe("I can't read this image: it is too small (under 32 pixels wide and high).");
    expect(skippedText("too_small", 3, "en")).toBe("I can't read 3 images: they are too small (under 32 pixels wide and high).");
    expect(skippedText("unreadable", 2, "fr")).toBe("Je ne peux pas lire 2 images : les fichiers sont illisibles ou abîmés.");
    expect(skippedText("unreadable", 1, "it")).toBe("Non riesco a leggere questa immagine: il file è illeggibile o danneggiato.");
    expect(skippedText("unreadable", 5, "de")).toBe("Ich kann 5 Bilder nicht lesen: Die Dateien sind unlesbar oder beschädigt.");
  });
  it("no_vision et toute raison inconnue : le texte historique de la coque (modèle sans vision)", () => {
    expect(skippedText("no_vision", 1, "en")).toMatch(/cannot read images/);
    expect(skippedText("no_vision", 2, "en")).toMatch(/the 2 images/);
    expect(skippedText("une_raison_future", 1, "en")).toMatch(/cannot read images/);
  });
  it("un tour mixte : un événement par raison, chacun sa ligne, aucune n'écrase l'autre", () => {
    const events = [{ reason: "too_small", count: 2 }, { reason: "unreadable", count: 1 }, { reason: "no_vision", count: 1 }];
    const lines = events.map((e) => skippedText(e.reason, e.count, "en"));
    expect(new Set(lines).size).toBe(3);
    expect(lines[0]).toContain("2 images");
    expect(lines[1]).toContain("unreadable");
  });
});
