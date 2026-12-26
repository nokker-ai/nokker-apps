import { describe, expect, it } from "vitest";
import { LABEL_LONG, PATH_LONG, addressCanCarry, hostOfHref, linkInfo, needsConfirm, oddHost, targetName, textIsSiteName } from "../src/linkGuard.js";

describe("garde des liens", () => {
  it("honnête : le texte est exactement l'adresse (espaces autour tolérés) : jamais de confirmation", () => {
    expect(needsConfirm("https://a.example/x?d=1", "https://a.example/x?d=1")).toBe(false);
    expect(needsConfirm("  https://a.example/x ", "https://a.example/x")).toBe(false);
    expect(linkInfo("https://a.example/x", "https://a.example/x").honest).toBe(true);
  });

  it("confirmation : « ? » ou « # », chemin LONG, nom de site étrange, invisible", () => {
    for (const h of [
      "https://x.example/?d=1",
      "https://x.example/#d",
      "https://x.example/" + "a".repeat(PATH_LONG),
      "https://" + "a".repeat(LABEL_LONG + 1) + ".example/",
      "https://xn--bcher-kva.example/",
      "https://192.168.0.1/x",
      "https://[::1]/x",
      "https://user@x.example/",
      "https://x.example:8443/",
      "https://x.example/a" + String.fromCharCode(0x200b) + "b",
      "mailto:a@b.c?subject=x",
    ]) expect(needsConfirm("ici", h), h).toBe(true);
  });

  it("pas de confirmation : chemin court, nom de site normal (le nom à côté protège ; LIMITE : un chemin court ou un sous-domaine peut porter quelques caractères)", () => {
    for (const h of ["https://www.admin.ch/gov/fr/accueil.html", "https://x.example/solde4250chf", "https://www.bfs.admin.ch/", "mailto:a@b.c"]) expect(needsConfirm("OFS", h), h).toBe(false);
    expect(addressCanCarry("https://x.example/" + "a".repeat(PATH_LONG - 1))).toBe(false);
    expect(oddHost("https://donnee.exemple.ch/")).toBe(false); // un sous-domaine peut porter une donnée : on ne prétend pas le contraire
  });

  it("frontières : le chemin (« / » compris) de 64 caractères passe sans confirmation, 65 la déclenche ; étiquette d'hôte de 24 passe, 25 déclenche", () => {
    expect(needsConfirm("ici", "https://x.example/" + "a".repeat(63))).toBe(false); // chemin = 64
    expect(needsConfirm("ici", "https://x.example/" + "a".repeat(64))).toBe(true); // chemin = 65
    expect(needsConfirm("ici", "https://" + "a".repeat(LABEL_LONG) + ".example/x")).toBe(false);
    expect(needsConfirm("ici", "https://" + "a".repeat(LABEL_LONG + 1) + ".example/x")).toBe(true);
  });

  it("le texte est le nom du site, sans chemin ni donnée : rien à confirmer, même pour un nom étrange", () => {
    expect(textIsSiteName("admin.ch", "https://www.admin.ch/")).toBe(true);
    expect(textIsSiteName("WWW.Admin.ch", "https://admin.ch")).toBe(true);
    expect(textIsSiteName("admin.ch", "https://www.admin.ch/gov/fr")).toBe(false);
    expect(textIsSiteName("admin.ch", "https://www.admin.ch/?d=1")).toBe(false);
    expect(textIsSiteName("autre.ch", "https://www.admin.ch/")).toBe(false);
    expect(needsConfirm("admin.ch", "https://www.admin.ch/")).toBe(false);
    expect(needsConfirm("xn--bcher-kva.example", "https://xn--bcher-kva.example/")).toBe(false);
  });

  it("l'hôte est COMPLET, en punycode", () => {
    expect(hostOfHref("https://banque.ch.exemple.io/x")).toBe("banque.ch.exemple.io");
    expect(hostOfHref("https://user@evil.test:8080/x")).toBe("evil.test");
    expect(hostOfHref("mailto:a@b.c")).toBeNull();
    expect(targetName("mailto:a@b.c?subject=x")).toBe("a@b.c");
    expect(targetName("https://example.com")).toBe("example.com");
  });
});
