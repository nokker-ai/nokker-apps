import { describe, expect, it } from "vitest";
import { editorTexts, english } from "../../src/i18n.js";

describe("VS Code : texte d'image non lue par raison", () => {
  it("anglais : too_small, unreadable ; no_vision et inconnue gardent « no vision »", () => {
    const t = editorTexts(english, "en");
    expect(t.imageSkippedFor!("too_small", 1)).toBe("I can't read this image: it is too small (under 32 pixels wide and high).");
    expect(t.imageSkippedFor!("unreadable", 2)).toBe("I can't read 2 images: the files are unreadable or damaged.");
    expect(t.imageSkippedFor!("no_vision", 1)).toBe("Image not read: the model has no vision.");
    expect(t.imageSkippedFor!("inconnue", 1)).toBe("Image not read: the model has no vision.");
  });
  it("français : table gelée ; un tour mixte = une ligne par raison", () => {
    const t = editorTexts(english, "fr");
    expect(t.imageSkippedFor!("too_small", 3)).toContain("3 images");
    expect(new Set([t.imageSkippedFor!("too_small", 1), t.imageSkippedFor!("unreadable", 1)]).size).toBe(2);
  });
});
