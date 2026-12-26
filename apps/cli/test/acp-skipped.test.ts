import { describe, expect, it } from "vitest";
import { editorTexts } from "../src/acp/agent.js";

describe("ACP : texte d'image non lue par raison (anglais par défaut sous vitest)", () => {
  const f = editorTexts().imageSkippedFor!;
  it("too_small et unreadable : table gelée ; no_vision et inconnue : « no vision »", () => {
    expect(f("too_small", 1)).toBe("I can't read this image: it is too small (under 32 pixels wide and high).");
    expect(f("unreadable", 3)).toBe("I can't read 3 images: the files are unreadable or damaged.");
    expect(f("no_vision", 1)).toBe("Image not read: the model has no vision.");
    expect(f("inconnue", 2)).toBe("Image not read: the model has no vision.");
  });
  it("tour mixte : une ligne par raison", () => {
    expect(new Set([f("too_small", 1), f("unreadable", 1), f("no_vision", 1)]).size).toBe(3);
  });
});
