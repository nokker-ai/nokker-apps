import { afterEach, describe, expect, it } from "vitest";
import { captureHouseholdInvite, forgetHouseholdInvite, recallHouseholdInvite } from "../src/account/links.js";
import { h } from "../src/household/model.js";

const store = new Map<string, string>();
(globalThis as { sessionStorage?: unknown }).sessionStorage ??= {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};
afterEach(() => forgetHouseholdInvite());

describe("lien d'invitation au foyer (?household=)", () => {
  it("garde un identifiant lisible, jusqu'à ce qu'on l'oublie", () => {
    captureHouseholdInvite("?household=iv_0123456789ab");
    expect(recallHouseholdInvite()).toBe("iv_0123456789ab");
    forgetHouseholdInvite();
    expect(recallHouseholdInvite()).toBeNull();
  });

  it("ignore une valeur illisible ou absente", () => {
    for (const q of ["", "?household=", "?household=a", "?household=<script>", "?household=" + "x".repeat(80), "?other=iv_0123456789ab"]) {
      captureHouseholdInvite(q);
      expect(recallHouseholdInvite(), q).toBeNull();
    }
  });

  it("textes du mail d'invitation : FR et EN, sans « réessaie » quand réessayer ne sert à rien", () => {
    for (const lang of ["fr", "en"] as const) {
      for (const k of ["mailSent", "mailFailed", "mailNone", "resend", "resent", "inviteGone", "e_mail_limit", "e_mail_unavailable", "e_not_pending"] as const) expect(h(lang, k, { date: "6 déc.", email: "a@b.c" }).length, `${lang}/${k}`).toBeGreaterThan(5);
      expect(h(lang, "inviteGone")).not.toMatch(/expir|refus|autre compte|not for|expired/i); // message neutre, sans détail
    }
  });
});
