import { describe, expect, it } from "vitest";
import { NokkerApiError } from "@nokker-apps/sdk";
import { errorCode, errorKey } from "../src/onboarding/errors.js";
import { t } from "../src/onboarding/i18n.js";

describe("erreur d'un serveur tiers (boîte, agenda) qui échoue", () => {
  const e424 = (body: unknown) => new NokkerApiError("/v1/connectors → 424", 424, body);

  it("protocol_error : une phrase claire, qui ne dit pas de réessayer", () => {
    expect(errorCode(e424({ error: "protocol_error" }))).toBe("protocol_error");
    expect(errorKey(e424({ error: "protocol_error" }))).toBe("errProtocol");
    for (const lang of ["fr", "en"] as const) {
      const s = t(lang, "errProtocol");
      expect(s).not.toMatch(/réessaie dans|try again in/i);
      expect(s).toMatch(lang === "fr" ? /adresse et son port/ : /address and port/);
    }
  });

  it("424 sans code lisible : même phrase, jamais le message générique « réessaie »", () => {
    expect(errorKey(e424(undefined))).toBe("errProtocol");
  });

  it("injoignable et TLS gardent leurs phrases propres", () => {
    expect(errorKey(e424({ error: "unreachable" }))).toBe("errUnreachable");
    expect(errorKey(e424({ error: "tls_failed" }))).toBe("errTlsFailed");
  });

  it("422 auth_failed : mot de passe d'application refusé, à copier sans espaces", () => {
    const e = new NokkerApiError("/v1/connectors → 422", 422, { error: "auth_failed" });
    expect(errorKey(e)).toBe("errAuthFailed");
    expect(t("fr", "errAuthFailed")).toMatch(/mot de passe d'application, copié sans espaces/);
    expect(t("en", "errAuthFailed")).toMatch(/app password, copied without spaces/);
  });

  it("account_reconnect : dit quoi faire, avec le nom du bouton", () => {
    const e = new NokkerApiError("/v1/connectors → 409", 409, { error: "account_reconnect" });
    expect(errorKey(e)).toBe("errAccountReconnect");
    expect(t("fr", "errAccountReconnect")).toContain(t("fr", "cmReconnect"));
    expect(t("en", "errAccountReconnect")).toContain(t("en", "cmReconnect"));
  });
});
