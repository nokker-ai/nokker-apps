import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { FULL_READ_HINT_TEXTS, fullReadHint } from "../src/full-read-hint.js";

const fp = (o: unknown): string => {
  const sort = (v: unknown): unknown => (Array.isArray(v) ? v.map(sort) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, sort((v as Record<string, unknown>)[k])])) : v);
  return createHash("sha256").update(JSON.stringify(sort(o)), "utf8").digest("hex");
};

describe("indice gelé par HPC (24.12.2026) : lire jusqu'en bas pour approuver", () => {
  it("empreinte de l'objet {fr,en,de,it}", () => {
    expect(fp(FULL_READ_HINT_TEXTS)).toBe("008124c8fff74a39ba980f94d9da630af66f57b6b2072284e2a002f7e3fbde9f");
  });
  it("le texte dit qu'on peut refuser sans lire ; repli français", () => {
    expect(fullReadHint("fr")).toMatch(/Tu peux refuser sans lire\.$/);
    expect(fullReadHint("xx" as never)).toBe(fullReadHint("fr"));
  });
});
