import { describe, expect, it } from "vitest";
import { approvalTelegramUrl, decideAbility, isLoginOnly, telegramApproveUrl } from "../src/approvals/canDecide.js";

describe("ce navigateur peut-il décider la carte ?", () => {
  it("un appareil de connexion (code e-mail, Google, SSO) ne décide jamais, même une carte ordinaire", () => {
    for (const via of ["email", "email-code", "google", "sso:sc_1", "SSO:x"]) expect(isLoginOnly(via), via).toBe(true);
    for (const via of ["invitation", "telegram:123", "totp", "cli", "device:dev_1", "recovery:r1", null, undefined]) expect(isLoginOnly(via as string), String(via)).toBe(false);
    expect(decideAbility({ strong: false, authMode: "device-key", passkeyApproved: false, device: { approved_via: "email" } })).toBe("no_device");
    expect(decideAbility({ strong: true, authMode: "device-key", passkeyApproved: false, device: { approved_via: "email-code" } })).toBe("no_device");
    expect(decideAbility({ strong: false, authMode: "device-key", passkeyApproved: false, device: { approved_via: "invitation", can_decide: false } })).toBe("no_device");
  });

  it("une carte forte demande une passkey : la clé de connexion ne suffit pas", () => {
    expect(decideAbility({ strong: true, authMode: "device-key", passkeyApproved: false, device: { approved_via: "invitation" } })).toBe("need_passkey");
    expect(decideAbility({ strong: true, authMode: "device-key", passkeyApproved: false })).toBe("need_passkey"); // appareil inconnu : on dit quand même ce qu'il faut
    expect(decideAbility({ strong: true, authMode: "passkey", passkeyApproved: false })).toBe("yes");
  });

  it("une carte ordinaire se décide avec une clé d'appareil de confiance ; une passkey approuvée décide tout", () => {
    expect(decideAbility({ strong: false, authMode: "device-key", passkeyApproved: false, device: { approved_via: "invitation" } })).toBe("yes");
    expect(decideAbility({ strong: false, authMode: "device-key", passkeyApproved: false })).toBe("yes"); // liste illisible : on ne bloque pas
    expect(decideAbility({ strong: true, authMode: "device-key", passkeyApproved: true, device: { approved_via: "email" } })).toBe("yes");
  });

  it("lien Mini App : seule une adresse t.me est reprise, l'id est encodé", () => {
    expect(telegramApproveUrl("ap_123", "https://t.me/nokker_bot/approve")).toBe("https://t.me/nokker_bot/approve?startapp=ap_123");
    expect(telegramApproveUrl("a b/c", "https://t.me/nokker_bot")).toBe("https://t.me/nokker_bot?startapp=a%20b%2Fc");
    for (const bad of [undefined, null, "", "http://t.me/x_bot/app", "https://evil.example/t.me/x_bot", "javascript:alert(1)", "https://t.me/"]) expect(telegramApproveUrl("ap_1", bad as string), String(bad)).toBeNull();
  });

  it("le telegram_url du noyau est pris tel quel ; sinon la Mini App de la configuration ; jamais une adresse étrangère", () => {
    const full = "https://t.me/nokker_bot?startapp=ap_123";
    expect(approvalTelegramUrl({ id: "ap_123", telegram_url: full })).toBe(full);
    expect(approvalTelegramUrl({ id: "ap_123" }, "https://t.me/nokker_bot/approve")).toBe("https://t.me/nokker_bot/approve?startapp=ap_123");
    expect(approvalTelegramUrl({ id: "ap_123", telegram_url: "https://evil.example/t.me/x?startapp=ap_123" })).toBeNull();
    expect(approvalTelegramUrl({ id: "ap_123", telegram_url: "javascript:alert(1)" })).toBeNull();
    expect(approvalTelegramUrl({ id: "ap_123" })).toBeNull();
  });
});
