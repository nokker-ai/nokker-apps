import { describe, expect, it } from "vitest";
import { kernelDate } from "../src/dates.js";
import { fmtDate } from "../src/household/HouseholdTab.js";
import { when } from "../src/learning/model.js";

describe("dates du noyau", () => {
  it("secondes epoch flottantes : la bonne année, pas 1970", () => {
    const d = kernelDate(1796500000.123)!;
    expect(d.getUTCFullYear()).toBe(2026);
    expect(d.getTime()).toBe(1796500000123);
  });

  it("chaîne numérique, millisecondes, ISO", () => {
    expect(kernelDate("1796500000.5")!.getTime()).toBe(1796500000500);
    expect(kernelDate(1796500000123)!.getTime()).toBe(1796500000123);
    expect(kernelDate("2026-12-06T10:00:00Z")!.toISOString()).toBe("2026-12-06T10:00:00.000Z");
  });

  it("vide ou illisible : null", () => {
    expect(kernelDate(null)).toBeNull();
    expect(kernelDate("")).toBeNull();
    expect(kernelDate("pas une date")).toBeNull();
  });

  it("when() n'affiche jamais 1970 pour des secondes", () => {
    expect(when(1796500000.123, "fr")).not.toMatch(/1970|janv\. 21|21 janv/);
    expect(when("2026-12-06T10:00:00Z", "en")).toMatch(/Dec/);
    expect(when("illisible", "fr")).toBe("illisible");
  });

  it("Foyer > Mémoire du foyer : la date d'une note en secondes n'est pas le 21 janvier 1970", () => {
    expect(fmtDate("fr", 1796500000.123)).toMatch(/2026/);
    expect(fmtDate("en", "2026-12-06T10:00:00Z")).toMatch(/2026/);
    expect(fmtDate("fr", "illisible")).toBe("illisible");
  });
});
