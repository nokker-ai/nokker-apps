import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MACHINE_ID, relayedNotFoundText, relayedPath } from "../src/approvals/RelayedCard.js";
import { setShellLang } from "../src/i18n/index.js";

afterEach(() => setShellLang(null));
const src = (f: string): string => readFileSync(join(__dirname, "..", "src", f), "utf8");

describe("carte d'une machine liée (RELAYED-CARDS-FRONT.md)", () => {
  it("n'accepte que machine_id = mc_ + 16 hex minuscules", () => {
    expect(MACHINE_ID.test("mc_0123456789abcdef")).toBe(true);
    for (const bad of ["mc_0123456789ABCDEF", "mc_0123", "x_0123456789abcdef", "mc_0123456789abcdef/../x"]) expect(MACHINE_ID.test(bad)).toBe(false);
  });
  it("mène à la page de décision de la machine, ids encodés", () => {
    expect(relayedPath("mc_0123456789abcdef", "a b")).toBe("/approve/mc_0123456789abcdef/a%20b");
  });
  it("404 : texte du contrat, en français", () => {
    setShellLang("fr");
    expect(relayedNotFoundText()).toBe("Carte introuvable : ouvre-la depuis la page de décision de ta machine.");
  });
  it("la bulle lit par la route des machines quand machine_id est là, jamais /v1/approvals", () => {
    const k = src("bubbles/kinds.tsx");
    expect(k).toMatch(/MACHINE_ID\.test\(m\)\) return <RelayedApprovalCard/);
    const r = src("approvals/RelayedCard.tsx");
    expect(r).toContain("getMachineApproval(machineId, approvalId)");
    expect(r).not.toContain("getApproval(");
  });
});

describe("nouvelle session : lieu choisi explicitement", () => {
  it("le formulaire a un choix de lieu et crée sur la machine choisie", () => {
    const d = src("components/Drawer.tsx");
    expect(d).toContain("data-new-target");
    expect(d).toMatch(/target !== CLOUD && unified\?\.onCreateOn\) void unified\.onCreateOn\(target, t\)/);
    expect(src("App.tsx")).toContain("onCreateOn: createOn");
  });
  it("l'en-tête dit où tourne la session, le cloud compris", () => {
    expect(src("App.tsx")).toContain('data-current-origin="cloud"');
  });
});
