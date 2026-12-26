import { describe, expect, it } from "vitest";
import { noticesOnConfirmOpen } from "../src/learning/model.js";

describe("onglet Mémoire : messages d'avant la confirmation", () => {
  it("ouvrir une confirmation efface « Noted » et l'erreur d'avant", () => {
    expect(noticesOnConfirmOpen({ info: "Noted", err: "1 note could not be deleted." })).toEqual({ info: null, err: null });
    expect(noticesOnConfirmOpen({ info: null, err: null })).toEqual({ info: null, err: null });
  });
});
