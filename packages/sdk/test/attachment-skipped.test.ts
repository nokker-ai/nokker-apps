import { describe, expect, it } from "vitest";
import { EDITOR_TEXTS_FR, skippedReasonText } from "../src/index.js";

describe("attachment.skipped : un texte par raison (table gelée de HPC)", () => {
  it("too_small et unreadable : one/other, 4 langues, {count} remplacé", () => {
    expect(skippedReasonText("too_small", 1, "en")).toBe("I can't read this image: it is too small (under 32 pixels wide and high).");
    expect(skippedReasonText("too_small", 4, "fr")).toBe("Je ne peux pas lire 4 images : elles sont trop petites (moins de 32 pixels de large et de haut).");
    expect(skippedReasonText("unreadable", 1, "de")).toBe("Ich kann dieses Bild nicht lesen: Die Datei ist unlesbar oder beschädigt.");
    expect(skippedReasonText("unreadable", 3, "it")).toBe("Non riesco a leggere 3 immagini: i file sono illeggibili o danneggiati.");
  });
  it("no_vision et raison inconnue : null (chaque client garde son texte)", () => {
    expect(skippedReasonText("no_vision", 1, "fr")).toBeNull();
    expect(skippedReasonText("raison_future", 2, "en")).toBeNull();
  });
  it("textes par défaut de l'éditeur (français) : une ligne par raison, no_vision inchangé, un tour mixte = trois lignes distinctes", () => {
    const f = EDITOR_TEXTS_FR.imageSkippedFor!;
    expect(f("no_vision", 1)).toBe("Image non lue : le modèle n'a pas la vision.");
    expect(f("too_small", 1)).toContain("trop petite");
    expect(f("unreadable", 2)).toContain("illisibles");
    expect(new Set([f("too_small", 2), f("unreadable", 1), f("no_vision", 1)]).size).toBe(3);
  });
});
