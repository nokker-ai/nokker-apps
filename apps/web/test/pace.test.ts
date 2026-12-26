import { describe, expect, it } from "vitest";
import { NokkerApiError } from "@nokker-apps/sdk";
import { SLOW_AFTER_MS, isSlow } from "../src/sessions/pace.js";
import { sendFailureText } from "../src/errors/userError.js";

describe("rythme d'un tour", () => {
  it("dit « plus lent » à partir de 8 s de silence, pas avant", () => {
    expect(SLOW_AFTER_MS).toBe(8000);
    expect(isSlow(7999)).toBe(false);
    expect(isSlow(8000)).toBe(true);
  });
});

describe("échec d'envoi", () => {
  it("un 503 ou une coupure réseau se dit « indisponible » et rend le message", () => {
    for (const e of [new NokkerApiError("x", 503, { error: { message: "x" } }), new TypeError("fetch failed")]) {
      const t = sendFailureText(e);
      expect(t).toMatch(/unavailable/);
      expect(t).toMatch(/back in the text box/);
    }
  });
  it("un refus garde son texte et rend le message", () => {
    const t = sendFailureText(new NokkerApiError("bad", 400, { error: { message: "Too long." } }));
    expect(t).toBe("Too long. Your message is back in the box.");
  });
});
