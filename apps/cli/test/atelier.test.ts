import { afterEach, describe, expect, it } from "vitest";
import type { AtelierScriptView } from "@nokker-apps/sdk";
import { findScript, formatScripts, formatTaskBubble, oneLine, stepsLine } from "../src/atelier.js";
import { parseSlashCommand } from "../src/commands.js";
import { setLang } from "../src/i18n/index.js";

afterEach(() => setLang("en"));

const view = (o: Partial<AtelierScriptView>): AtelierScriptView => ({
  id: "al_0000000000000001", name: "Veille prix", purpose: "p", state: "active", version: 2, code_sha: "a", next_run_at: null, last_value: null, last_ok_at: null, fails: 0,
  schedule: {}, domains: [], notify: {}, journal: [], pending: null, ...o,
});

describe("commandes /scripts et /steer", () => {
  it("analyse : liste, actions, consigne ; /steer garde le texte entier", () => {
    expect(parseSlashCommand("/scripts")).toEqual({ kind: "scripts", action: "list", target: null });
    expect(parseSlashCommand("/scripts pause veille prix")).toEqual({ kind: "scripts", action: "pause", target: "veille prix" });
    expect(parseSlashCommand("/scripts remove al_1")).toEqual({ kind: "scripts", action: "remove", target: "al_1" });
    expect(parseSlashCommand("/scripts bidule")).toEqual({ kind: "scripts", action: "list", target: null });
    expect(parseSlashCommand("/steer va plus vite sur la page 2")).toEqual({ kind: "steer", text: "va plus vite sur la page 2" });
    expect(parseSlashCommand("/steer")).toEqual({ kind: "steer", text: "" });
  });
});

describe("texte non fiable : une ligne sûre pour le terminal", () => {
  it("retire les séquences d'échappement et les retours à la ligne, tronque", () => {
    expect(oneLine("a\u001b[31mrouge\u001b[0m\nb\tc")).toBe("a [31mrouge [0m b c");
    expect(oneLine("x".repeat(200), 10)).toBe("xxxxxxxxx…");
    expect(oneLine({ a: 1 })).toBe('{"a":1}');
    expect(oneLine(null)).toBe("");
    expect(oneLine("\u0007\u009b2J")).not.toMatch(/[\u0000-\u001f\u007f-\u009f]/);
  });
  it("/scripts : une ligne par script, valeurs de pages en texte, retirés absents", () => {
    const out = formatScripts([view({ last_value: "<b>749</b>\u001b[2J", pending: { rights: [], draft_id: "ad_1", digest: "d" } }), view({ id: "al_0000000000000002", state: "removed" })]);
    expect(out).toContain("al_0000000000000001");
    expect(out).toContain("enabled");
    expect(out).toContain("to approve");
    expect(out).not.toContain("al_0000000000000002");
    expect(out).not.toMatch(/\u001b/);
    expect(formatScripts([])).toContain("No scheduled script yet");
    setLang("fr");
    expect(formatScripts([view({})])).toContain("activé");
  });
  it("désigne un script par id, préfixe ou nom ; ambigu et introuvable sont dits", () => {
    const l = [view({}), view({ id: "al_0000000000000002", name: "Veille météo" })];
    expect((findScript(l, "al_0000000000000002") as AtelierScriptView).name).toBe("Veille météo");
    expect((findScript(l, "météo") as AtelierScriptView).id).toBe("al_0000000000000002");
    expect(findScript(l, "veille")).toBe("ambiguous");
    expect(findScript(l, "zzz")).toBeNull();
    expect(findScript(l, "  ")).toBeNull();
  });
});

describe("bulle task en CLI", () => {
  const st = { task_id: "t", source: "desktop" as const, title: "Ranger", status: "running" as const, revision: 2, steps: [{ id: "s1", label: "Lire la fenêtre", state: "done" as const, op: "desktop.snapshot" }, { id: "s2", label: "Cliquer : Enregistrer", state: "running" as const }, { id: "s3", label: "Vérifier", state: "planned" as const }] };
  it("ligne d'étapes : l'étape en cours et le compte des étapes faites ; libellé par op sinon label", () => {
    expect(stepsLine(st)).toBe("Cliquer : Enregistrer · 1/3");
    expect(stepsLine({ steps: [] })).toBe("");
    // Le libellé du noyau, jamais réécrit ni traduit côté client (même avec un `op` connu).
    expect(stepsLine({ steps: [{ id: "a", label: "Lire la fenêtre", state: "running", op: "desktop.snapshot" }] })).toBe("Lire la fenêtre · 0/1");
  });
  it("/bubble : étapes une par ligne ; guides_dropped en texte brut avec la phrase du noyau, sans rejeu", () => {
    const out = formatTaskBubble({ id: "bu_1", title: "Ranger", state: { ...st, notice: "Domaine ajouté par Nokker : x.ch", guides_dropped: ["relance <b>plus tard</b>\u001b[2J"] } });
    expect(out).toContain("✓ Lire la fenêtre");
    expect(out).toContain("◐ Cliquer : Enregistrer");
    expect(out).toContain("Domaine ajouté par Nokker");
    expect(out).toContain("Instruction not taken into account: the task was already over. relance <b>plus tard</b>");
    expect(out).not.toMatch(/\u001b/);
  });
});

describe("libellés anglais du noyau en CLI", () => {
  const st = { task_id: "t", source: "desktop" as const, title: "Pilotage du bureau", title_en: "Controlling the desktop", status: "running" as const, revision: 1, notice: "Domaine ajouté par Nokker : x.ch", notice_en: "Domain added by Nokker: x.ch", steps: [{ id: "s1", label: "Lire la fenêtre", label_en: "Read the window", state: "running" as const }] };
  it("la langue du terminal choisit label/label_en, title/title_en, notice/notice_en ; repli français", () => {
    setLang("en");
    expect(stepsLine(st)).toBe("Read the window · 0/1");
    const en = formatTaskBubble({ id: "bu", title: st.title, state: st });
    expect(en).toContain("Controlling the desktop");
    expect(en).toContain("Domain added by Nokker: x.ch");
    expect(en).toContain("Read the window");
    setLang("fr");
    const fr = formatTaskBubble({ id: "bu", title: st.title, state: st });
    expect(fr).toContain("Pilotage du bureau");
    expect(fr).toContain("Lire la fenêtre");
    setLang("en");
    expect(stepsLine({ steps: [{ id: "s", label: "Cliquer", state: "running" }] })).toBe("Cliquer · 0/1");
  });
});
