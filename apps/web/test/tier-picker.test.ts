import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { setShellLang } from "../src/i18n/index.js";
import { NokkerApiError } from "@nokker-apps/sdk";
import { tierChoice, tierErrorText, tierLabel, tierOptions, tierOutsideSwitzerland, tierPillText, tierReason, tierReasonText } from "../src/tier/model.js";

afterEach(() => setShellLang(null));
const src = (f: string): string => readFileSync(join(__dirname, "..", "src", f), "utf8");

describe("palier par fil (MODEL-PICKER §3)", () => {
  it("la valeur du noyau « astral » s'affiche « Astral » (jamais la valeur « astra », nom servi par l'éditeur)", () => {
    expect(tierLabel("astral")).toBe("Astral");
    expect(["auto", "ship", "deep", "astral"].map((x) => tierLabel(x as never))).toEqual(["Auto", "Ship", "Deep", "Astral"]);
    expect(src("tier/TierPicker.tsx")).not.toMatch(/"Astra"/);
  });
  it("Auto toujours, les autres seulement s'ils sont servis ET autorisés", () => {
    expect(tierOptions({})).toEqual(["auto"]);
    expect(tierOptions({ tier_available: ["ship", "deep"] })).toEqual(["auto", "ship", "deep"]);
    expect(tierOptions({ tier_available: ["astral", "ship"] })).toEqual(["auto", "ship", "astral"]);
  });
  it("pastille : Auto · palier servi, « (forcé) », Astral hors Suisse en permanence", () => {
    expect(tierPillText({})).toBe("Auto");
    expect(tierPillText({ tier_effective: "ship" })).toBe("Auto · Ship");
    expect(tierPillText({ tier_choice: "deep" })).toBe("Deep (forced)");
    expect(tierOutsideSwitzerland({ tier_choice: "astral" })).toBe(true);
    expect(tierOutsideSwitzerland({ tier_choice: "deep" })).toBe(false);
    setShellLang("fr");
    expect(tierPillText({ tier_choice: "astral" })).toBe("Astral (forcé)");
  });
  it("la raison vient du noyau (tier_unavailable_reason), jamais déduite ; nulle en Auto", () => {
    expect(tierReason({ tier_choice: "deep", tier_unavailable_reason: "deep_cap" })).toBe("deep_cap");
    expect(tierReason({ tier_choice: "auto", tier_unavailable_reason: "down" })).toBeNull();
    expect(tierReason({ tier_choice: "deep", tier_effective: "ship" } as never)).toBeNull();
    expect(tierReasonText("deep_cap", "deep")).toMatch(/Deep is out of reach today/);
    expect(tierReasonText("down", "ship")).toBe("Ship is not answering right now.");
    expect(tierReasonText("unavailable", "deep")).toBe("Deep is not available here.");
    expect(tierReasonText("refused_class", "astral")).toBe("This conversation cannot be sent to Astral.");
    expect(tierChoice(null)).toBe("auto");
  });
  it("échec du PUT : décidé sur le statut ; 409 = choix conservé + liste", () => {
    const err = (status: number, body: unknown) => new NokkerApiError("x", status, body);
    expect(tierErrorText(err(409, { error: { code: "tier_unavailable", message: "m", available: ["ship"] } }), "deep")).toBe("Deep is not available here. Your choice is unchanged. Available: Auto, Ship.");
    expect(tierErrorText(err(403, { error: { message: "m" } }), "deep")).toBe("Only the owner of the session can change its tier.");
    expect(tierErrorText(err(404, { error: { message: "m" } }), "deep")).toBe("Session not found.");
    expect(tierErrorText(err(400, { error: { message: "m" } }), "astral")).toBe("This tier cannot be chosen for this session.");
  });
  it("derrière la capacité thread_tier, fils du cloud seulement, PUT /v1/threads/{id}/tier", () => {
    const c = src("tier/TierPicker.tsx");
    expect(c).toContain('capability("thread_tier") !== true');
    expect(c).toContain('store.currentOrigin !== "cloud"');
    expect(readFileSync(join(__dirname, "..", "..", "..", "packages/sdk/src/client.ts"), "utf8")).toContain("/tier`, { method: \"PUT\"");
  });
});
