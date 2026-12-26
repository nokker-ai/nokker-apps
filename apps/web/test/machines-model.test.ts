import { describe, expect, it } from "vitest";
import { isOnline, renameErrorKey, validGatewayName } from "../src/machines/model.js";
import { NokkerApiError } from "@nokker-apps/sdk";
import { t } from "../src/onboarding/i18n.js";

describe("Ma machine — nom de la passerelle", () => {
  it("la forme du relais : 3 à 30, minuscules, chiffres, tirets (ni au bord ni doublés)", () => {
    for (const ok of ["abc", "prenom-7f2a", "atelier-nord", "a1b", "x".repeat(30), "ATELIER"]) expect(validGatewayName(ok), ok).toBe(true);
    for (const bad of ["ab", "-abc", "abc-", "a--b", "a b", "é-nom", "x".repeat(31), ""]) expect(validGatewayName(bad), bad).toBe(false);
  });

  it("en ligne : la réponse du noyau prime, sinon la fenêtre sur le dernier contact", () => {
    const now = 1_800_000_000;
    expect(isOnline({ online: true, last_seen_at: null }, now)).toBe(true);
    expect(isOnline({ online: false, last_seen_at: now - 5 }, now)).toBe(false);
    expect(isOnline({ last_seen_at: now - 60 }, now)).toBe(true);
    expect(isOnline({ last_seen_at: now - 4000 }, now)).toBe(false);
    expect(isOnline({ last_seen_at: null }, now)).toBe(false);
  });

  it("chaque refus du renommage a sa phrase", () => {
    const e = (status: number, code: string) => new NokkerApiError("x", status, { error: { code } });
    expect(renameErrorKey(e(400, "name_invalid"))).toBe("mcErrNameInvalid");
    expect(renameErrorKey(e(400, "name_reserved"))).toBe("mcErrNameReserved");
    expect(renameErrorKey(e(409, "name_taken"))).toBe("mcErrNameTaken");
    expect(renameErrorKey(e(429, "rate"))).toBe("mcErrRenameRate");
    expect(renameErrorKey(e(500, "boom"))).toBe("mcErrRename");
    expect(t("fr", "mcErrNameTaken")).not.toBe(t("en", "mcErrNameTaken"));
  });
});

import { nameStartsWithFirstName, seenLabel as seenLabel2, seenText } from "../src/machines/model.js";

describe("étiquette et nom par défaut (recette E)", () => {
  const now = 1_000_000;
  it("hors ligne mais vue à l'instant : jamais « en ligne »", () => {
    expect(seenText(seenLabel2(now - 5, now), false).key).toBe("mcSeenNow");
    expect(seenText(seenLabel2(now - 5, now), true).key).toBe("mcOnline");
    expect(seenText(seenLabel2(now - 600, now), false)).toEqual({ key: "mcSeenMin", vars: { n: "10" } });
  });
  it("« commence par ton prénom » seulement si le nom commence par le prénom du compte", () => {
    expect(nameStartsWithFirstName("nicolas-4f2a", "Nicolas")).toBe(true);
    expect(nameStartsWithFirstName("zoé-1", "Zoé")).toBe(false); // le nom de passerelle est ASCII : zoe
    expect(nameStartsWithFirstName("zoe-1a2b", "Zoé")).toBe(true);
    expect(nameStartsWithFirstName("machine-8b6f", null)).toBe(false);
    expect(nameStartsWithFirstName("machine-8b6f", "")).toBe(false);
    expect(nameStartsWithFirstName("machine-8b6f", "Nicolas")).toBe(false);
  });
});
