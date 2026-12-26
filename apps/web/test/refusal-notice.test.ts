import { describe, expect, it } from "vitest";
import { refusalLabel } from "../src/refusalNotice.js";

describe("ligne durable d'un refus d'office", () => {
  it("libellé du noyau tel quel, rogné ; jamais le code ni vide", () => {
    expect(refusalLabel({ status: "refused", reason: "command:too_long", reason_label: " Commande trop longue " })).toBe("Commande trop longue");
    expect(refusalLabel({ status: "refused", reason: "hardline", reason_label: "Refusé par une règle absolue" })).toBe("Refusé par une règle absolue");
  });
  it("rien : pas un refus, pas de libellé (noyau d'avant), libellé vide", () => {
    expect(refusalLabel({ status: "ok", reason_label: "x" })).toBeNull();
    expect(refusalLabel({ status: "refused", reason: "command:too_long" })).toBeNull();
    expect(refusalLabel({ status: "refused", reason_label: "   " })).toBeNull();
  });
  it("MODE PLAN : jamais de ligne (la barre de mode le dit déjà), même avec un libellé", () => {
    expect(refusalLabel({ status: "refused", reason: "plan_mode", reason_label: "Mode plan : rien n'est exécuté" })).toBeNull();
  });
});
