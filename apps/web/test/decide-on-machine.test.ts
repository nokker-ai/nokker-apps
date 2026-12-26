import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { decideOnMachineText } from "../src/approvals/DecideOnMachine.js";
import { setShellLang } from "../src/i18n/index.js";

afterEach(() => setShellLang(null));

describe("carte sans machine_id dans un fil de machine", () => {
  it("dit où décider, avec le nom de la machine si connu", () => {
    expect(decideOnMachineText(null)).toBe("Decide this from the machine");
    expect(decideOnMachineText("ma-machine")).toBe("Decide this from the machine ma-machine");
    setShellLang("fr");
    expect(decideOnMachineText(null)).toBe("À décider sur la machine");
    expect(decideOnMachineText("ma-machine")).toBe("À décider sur la machine ma-machine");
  });
  it("la bulle ne lit rien (ni erreur ni bouton) ; les cartes du cloud gardent ApprovalCard", () => {
    const k = readFileSync(join(__dirname, "..", "src", "bubbles", "kinds.tsx"), "utf8");
    expect(k).toMatch(/!m && store\.currentOrigin !== "cloud"\) return <DecideOnMachine/);
    expect(k).toContain("return <ApprovalCard approvalId={b.state.approval_id}");
  });
});
