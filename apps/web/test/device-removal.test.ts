import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { MACHINES_PATH, deviceRemovalKey, splitAtLabel } from "../src/account/deviceRemoval.js";
import { t } from "../src/onboarding/i18n.js";

const sha = (en: string, fr: string): string => createHash("sha256").update(`{"en":${JSON.stringify(en)},"fr":${JSON.stringify(fr)}}`, "utf8").digest("hex");

describe("suppression d'un appareil : textes gelés par HPC, affichés seulement si le noyau coupe vraiment les sessions", () => {
  it("capacité absente, nulle ou fausse : AUCUN texte (l'écran reste muet, comme avant le correctif)", () => {
    for (const cap of [undefined, null, false]) {
      expect(deviceRemovalKey(cap, "before")).toBeNull();
      expect(deviceRemovalKey(cap, "after")).toBeNull();
    }
  });
  it("capacité vraie : futur avant la confirmation, présent après la suppression", () => {
    expect(deviceRemovalKey(true, "before")).toBe("accDevRemoveWill");
    expect(deviceRemovalKey(true, "after")).toBe("accDevRemoved");
  });
  it("empreintes {en, fr} identiques à celles de HPC", () => {
    expect(sha(t("en", "accDevRemoveWill"), t("fr", "accDevRemoveWill"))).toBe("86818719985726a035fa8ade36a60ebd7c389c0387d86db2b4bdbc23693240cb");
    expect(sha(t("en", "accDevRemoved"), t("fr", "accDevRemoved"))).toBe("c4b16930b2753a84a50073b559b6bf58784d1353e69f467c6332483314d62ce4");
  });
  it("« Mes machines » / « My machines » est dans les deux textes, avec le mot exact de l'écran (mcTitle), donc un vrai lien", () => {
    for (const lang of ["fr", "en"] as const) {
      for (const key of ["accDevRemoveWill", "accDevRemoved"] as const) {
        const parts = splitAtLabel(t(lang, key), t(lang, "mcTitle"));
        expect(parts, `${lang}/${key}`).not.toBeNull();
        expect(parts!.label).toBe(t(lang, "mcTitle"));
        expect(`${parts!.before}${parts!.label}${parts!.after}`).toBe(t(lang, key));
      }
    }
    expect(MACHINES_PATH).toBe("/machines");
  });
  it("sans le libellé dans le texte : pas de coupe (le texte s'affiche entier)", () => {
    expect(splitAtLabel("Texte sans lien", "Mes machines")).toBeNull();
  });
});

describe("« Délier » (Mes machines) : texte gelé par HPC, vrai aujourd'hui (fermeture sous la minute, exception nokker.ai indisponible)", () => {
  it("empreinte {en, fr} identique à celle de HPC", () => {
    expect(sha(t("en", "mcRevokeAsk", { machine: "{machine}" }), t("fr", "mcRevokeAsk", { machine: "{machine}" }))).toBe("2a1784f35d3cbcf9acaf873a13111083d880c9d11da7545549bedc687805000b");
  });
});
