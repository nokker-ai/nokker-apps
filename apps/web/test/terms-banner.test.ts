import { describe, expect, it } from "vitest";
import { setTermsPending, termsPending } from "../src/terms/pending.js";
import { FR } from "../src/i18n/fr.js";

describe("conditions : bandeau et voix", () => {
  it("le drapeau « conditions en attente » se pose et se lève", () => {
    setTermsPending(true);
    expect(termsPending()).toBe(true);
    setTermsPending(false);
    expect(termsPending()).toBe(false);
  });
  it("le texte du bouton Écouter verrouillé est traduit", () => {
    expect(FR["Accept the new terms to turn on the voice"]).toBe("Accepte les nouvelles conditions pour activer la voix");
  });
});

describe("voix et conditions : cache de la capacité", () => {
  it("terms_outdated n'est pas gardé en cache et le bouton s'affiche verrouillé ; forget relit", async () => {
    const { speechCapability, speechButtonShown, forgetSpeechCapability } = await import("../src/voice/speech.js");
    let calls = 0;
    let answer: { available: boolean; reason?: string; max_chars: number; format: string } | null = { available: false, reason: "terms_outdated", max_chars: 4000, format: "audio/mpeg" };
    const client = { getSpeechCapability: async () => (calls++, answer) };
    const a = await speechCapability(client);
    expect(speechButtonShown(a)).toBe(true);
    expect(a?.available).toBe(false);
    answer = { available: true, max_chars: 4000, format: "audio/mpeg" };
    const b = await speechCapability(client); // pas de cache de la réponse « conditions » : on redemande
    expect(calls).toBe(2);
    expect(b?.available).toBe(true);
    forgetSpeechCapability(client);
    await speechCapability(client);
    expect(calls).toBe(3);
  });
  it("une voix éteinte pour une autre raison ne montre pas le bouton", async () => {
    const { speechButtonShown } = await import("../src/voice/speech.js");
    expect(speechButtonShown(null)).toBe(false);
    expect(speechButtonShown({ available: false, max_chars: 1, format: "x" })).toBe(false);
  });
});
