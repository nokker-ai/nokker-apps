import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { isAtelierInstall, parseAtelierCard } from "@nokker-apps/sdk";
import { cronToText } from "../src/atelier/cron.js";
import { CodeFiles } from "../src/atelier/CodeView.js";
import { setShellLang } from "../src/i18n/index.js";

describe("horaire cron en clair", () => {
  it("formes courantes en FR et EN ; toute autre forme : null (le cron brut est montré, jamais une phrase devinée)", () => {
    setShellLang("fr");
    expect(cronToText("0 8 * * *")).toBe("chaque jour à 08:00");
    expect(cronToText("30 7 * * 1-5")).toBe("en semaine à 07:30");
    expect(cronToText("0 9 * * 1")).toBe("chaque lundi à 09:00");
    expect(cronToText("*/15 * * * *")).toBe("toutes les 15 minutes");
    expect(cronToText("0 */6 * * *")).toBe("toutes les 6 heures");
    setShellLang("en");
    expect(cronToText("0 8 * * *")).toBe("every day at 08:00");
    expect(cronToText("0 9 * * 1")).toBe("every Monday at 09:00");
    for (const odd of ["*/15 9-17 * * 1-5", "0 8 1 * *", "0 8 * * 1,3", "61 8 * * *", "x", "0 8 * *"]) expect(cronToText(odd)).toBeNull();
    setShellLang(null);
  });
});

describe("carte d'installation : arguments.card lu défensivement", () => {
  const args = { draft_id: "dr_1", digest: "ab", card: { name: "Veille prix", purpose: "Surveille le prix du Pixel.", schedule: { cron: "0 8 * * *", tz: "Europe/Zurich" }, domains: ["digitec.ch", "galaxus.ch"], folders: ["son dossier propre"], notify: { channel: "app", when: "change" }, budget: { runs_per_day: 4, seconds_per_run: 60, memory_mb: 256, bytes_out_mb: 5, model_calls_per_day: 2 } } };
  it("reconnaît l'outil et lit les champs", () => {
    expect(isAtelierInstall({ tool_name: "atelier_install" })).toBe(true);
    expect(isAtelierInstall({ tool_name: "write_file" })).toBe(false);
    const c = parseAtelierCard(args)!;
    expect(c.name).toBe("Veille prix");
    expect(c.domains).toEqual(["digitec.ch", "galaxus.ch"]);
    expect(c.budget.runs_per_day).toBe(4);
    const r = parseAtelierCard({ ...args, card: { ...args.card, notice: "N", notice_en: "N-en", repair_of: "al_1", draft_id: "ad_1" } })!;
    expect([r.notice, r.notice_en, r.repair_of, r.draft_id]).toEqual(["N", "N-en", "al_1", "ad_1"]);
  });
  it("sans card, ou avec des types faux : jamais d'exception, valeurs vides", () => {
    expect(parseAtelierCard({})).toBeNull();
    expect(parseAtelierCard({ card: "x" })).toBeNull();
    const c = parseAtelierCard({ card: { name: 5, domains: "a", schedule: [], budget: { runs_per_day: "4" } } })!;
    expect(c.name).toBe("");
    expect(c.domains).toEqual([]);
    expect(c.budget.runs_per_day).toBeUndefined();
  });
});

describe("« voir le code » : texte seulement (code écrit par le modèle)", () => {
  it("du HTML, des liens markdown et des balises s'affichent tels quels : aucun <img>, aucun handler, aucun lien", () => {
    const html = renderToStaticMarkup(createElement(CodeFiles, { files: { "main.py": "<img src=x onerror=alert(1)>\n[x](javascript:alert(1))\n<script>alert(2)</script>\n<a href=\"https://evil.example\">go</a>" } }));
    expect(html).not.toMatch(/<img/i);
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/<a[ >]/i);
    expect(html).not.toMatch(/<[^>]*onerror/i);
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(html).toContain("[x](javascript:alert(1))");
    expect(html).toContain("main.py");
  });
  it("un fichier énorme est borné à l'affichage", () => {
    const html = renderToStaticMarkup(createElement(CodeFiles, { files: { "big.txt": "a".repeat(300_000) } }));
    expect(html.length).toBeLessThan(260_000);
  });
});
