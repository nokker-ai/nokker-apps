import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// Écart 4 (recette E) : en mode machine ou passerelle, pas d'appel /v1/account*, /v1/billing* ; le compte lié se lit sur
// /v1/local/link/status ; un 403 account_required n'affiche rien. Garde de source (les écrans sont couverts par l'e2e).
const read = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");

describe("mode machine / passerelle", () => {
  it("App ne lit pas /v1/account en passerelle ni en local", () => {
    expect(read("App.tsx")).toMatch(/authMode === "local" \|\| store\.authMode === "gateway"\) return;\n\s+let live = true;\n\s+store\.client\.getAccount\(\)/);
  });
  it("Mon compte reçoit noAccount pour local et passerelle", () => {
    expect(read("App.tsx")).toMatch(/noAccount=\{store\.authMode === "local" \|\| store\.authMode === "gateway"\}/);
    expect(read("components/AccountTab.tsx")).toMatch(/const remote = noAccount === true \|\| offCap\("account"\);/);
  });
  it("account_required ne montre pas d'erreur", () => {
    expect(read("components/AccountTab.tsx")).toContain('errorCode(e) === "account_required"');
  });
  it("le compte lié vient de /v1/local/link/status", () => {
    expect(read("account/RemoteAccountCard.tsx")).toContain("getLocalLinkStatus()");
  });
});
