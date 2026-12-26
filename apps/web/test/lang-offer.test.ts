import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NATIVE_OFFER, detectOfferLang, shouldOffer } from "../src/account/LangOffer.js";

describe("proposition de langue pour les notifications", () => {
  it("langue détectée : fr, de, it seulement (jamais l'anglais, jamais une inconnue)", () => {
    expect(detectOfferLang("fr-CH")).toBe("fr");
    expect(detectOfferLang("de-DE")).toBe("de");
    expect(detectOfferLang("it")).toBe("it");
    expect(detectOfferLang("en-GB")).toBeNull();
    expect(detectOfferLang("es")).toBeNull();
    expect(detectOfferLang(undefined)).toBeNull();
  });
  it("seulement si le compte est resté sur sa langue par défaut, jamais répondu, langue différente", () => {
    expect(shouldOffer({ lang: "en", lang_is_default: true }, "fr", "")).toBe(true);
    expect(shouldOffer({ lang: "en", lang_is_default: false }, "fr", "")).toBe(false); // choisie par la personne
    expect(shouldOffer({ lang: "en", lang_is_default: true }, "fr", "no")).toBe(false); // déjà refusé : on ne redemande pas
    expect(shouldOffer({ lang: "en", lang_is_default: true }, "fr", "yes")).toBe(false);
    expect(shouldOffer({ lang: "fr", lang_is_default: true }, "fr", "")).toBe(false);
    expect(shouldOffer({ lang: "en", lang_is_default: true }, null, "")).toBe(false);
  });
  it("rien n'est posé d'office : setAccountLang n'est appelé que dans la réponse « Oui »", () => {
    const src = readFileSync(join(__dirname, "..", "src", "account", "LangOffer.tsx"), "utf8");
    const calls = [...src.matchAll(/setAccountLang\(/g)].length;
    expect(calls).toBe(1);
    expect(src.indexOf("if (yes) {")).toBeLessThan(src.indexOf("setAccountLang(offer)"));
    expect(src).toContain('writeJson(KEY, yes ? "yes" : "no")'); // le choix est mémorisé (oui comme non)
  });
  it("allemand et italien : la question est aussi posée dans leur langue ; la note du sélecteur dit la vérité de CHAQUE interface", () => {
    expect(NATIVE_OFFER).toEqual({ de: "Benachrichtigungen auf Deutsch?", it: "Notifiche in italiano?" });
    const i18n = readFileSync(join(__dirname, "..", "src", "onboarding", "i18n.ts"), "utf8");
    // normLang renvoie « fr » pour tout ce qui n'est pas « en » : une interface choisie en DE/IT s'affiche en FRANÇAIS.
    expect(i18n).toContain("L'interface reste en français ; les notifications suivent cette langue.");
    expect(i18n).toContain("The interface stays in English; notifications follow this language.");
  });
});
