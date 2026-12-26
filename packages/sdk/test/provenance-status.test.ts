import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { PROVENANCE_TEXTS, provenanceKey, provenanceText } from "../src/provenance-status.js";

const fp = (o: unknown): string => {
  const sort = (v: unknown): unknown => (Array.isArray(v) ? v.map(sort) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, sort((v as Record<string, unknown>)[k])])) : v);
  return createHash("sha256").update(JSON.stringify(sort(o)), "utf8").digest("hex");
};

/** La phrase « but » d'ORIGINE (b301bdad…) : NON posée dans l'app ; gardée ICI seulement pour vérifier l'empreinte globale de HPC sur les cinq textes. */
const BUT_ORIGINE = {"fr": "Avant d'envoyer, d'ouvrir un lien ou d'exécuter, Nokker vérifie d'où viennent l'adresse, le lien ou la commande : ce qu'un mail, une page ou un fichier a écrit ne peut pas déclencher une action sans ton accord.", "en": "Before sending, opening a link or running something, Nokker checks where the address, link or command came from: what an email, a page or a file wrote cannot trigger an action without your approval.", "de": "Bevor Nokker etwas sendet, einen Link öffnet oder etwas ausführt, prüft es, woher Adresse, Link oder Befehl stammen: Was eine E-Mail, eine Seite oder eine Datei geschrieben hat, kann ohne deine Freigabe keine Aktion auslösen.", "it": "Prima di inviare, aprire un link o eseguire qualcosa, Nokker verifica da dove provengono l'indirizzo, il link o il comando: ciò che ha scritto un'email, una pagina o un file non può avviare un'azione senza la tua approvazione."};

describe("textes gelés par HPC (25.12.2026) : protection de provenance", () => {
  it.each([["titre", "4c1f78783ff690151cb00c124d56a16d4c76b81dbfc20c108c9dd1f2df9ed18b"], ["strict", "21ef868e1c9e2be0270188953bbd5a3c3503be6efdbe9e174fcc10a4e41bb61d"], ["non_strict", "3d52c07910faf5a0d6872888d2b1e98a96ad577153a9a7e4e1106bca98fe42ce"], ["eteinte", "ddd7bdbe18b2648fa3e057cc08816c9a9473eb1a385004ea6b5b78a40516ff29"], ["but_repli_a", "8fdef891153e4b8a5552aa3f2519a08e25bb6b6e1d3a58b01d6e2cd5216e9ddf"], ["rallumer", "414522f3aef559225db44fe36b12312dbeb51816792944e6c78fdded378547f4"]])("empreinte du texte « %s »", (key, hash) => {
    expect(fp(PROVENANCE_TEXTS[key as keyof typeof PROVENANCE_TEXTS])).toBe(hash);
  });
  it("empreintes données par HPC : repli (a) 8fdef891…, rallumer 414522f3…", () => {
    expect(fp(PROVENANCE_TEXTS.but_repli_a).startsWith("8fdef891")).toBe(true);
    expect(fp(PROVENANCE_TEXTS.rallumer).startsWith("414522f3")).toBe(true);
  });
  it("empreinte globale {titre, but, strict, non_strict, eteinte} = 063efd35… (les quatre textes posés sont ceux que HPC a gelés)", () => {
    const { titre, strict, non_strict, eteinte } = PROVENANCE_TEXTS;
    expect(fp({ titre, but: BUT_ORIGINE, strict, non_strict, eteinte }).startsWith("063efd35")).toBe(true);
    expect(fp(BUT_ORIGINE).startsWith("b301bdad")).toBe(true);
  });
  it("la phrase « but » d'origine N'EST PAS posée : seul le repli honnête (a)", () => {
    expect(Object.keys(PROVENANCE_TEXTS)).not.toContain("but");
    expect(provenanceText("but_repli_a", "fr")).toMatch(/ne couvre pas encore tous les cas/);
    expect(JSON.stringify(PROVENANCE_TEXTS)).not.toContain("ne peut pas déclencher une action sans ton accord");
  });
  it("la clé d'état : éteinte, activée stricte, activée non stricte ; repli français", () => {
    expect(provenanceKey({ enabled: false, strict: true })).toBe("eteinte");
    expect(provenanceKey({ enabled: true, strict: true })).toBe("strict");
    expect(provenanceKey({ enabled: true, strict: false })).toBe("non_strict");
    expect(provenanceText("eteinte", "xx" as never)).toBe(PROVENANCE_TEXTS.eteinte.fr);
  });
});
