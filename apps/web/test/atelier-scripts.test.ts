import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { AtelierScriptView, NokkerClient } from "@nokker-apps/sdk";
import { ScriptsView } from "../src/atelier/ScriptsView.js";
import { allowedActions, atelierBadge, valueText } from "../src/atelier/model.js";
import { setShellLang } from "../src/i18n/index.js";

const view = (o: Partial<AtelierScriptView>): AtelierScriptView => ({
  id: "al_0000000000000001", name: "Veille", purpose: "p", state: "active", version: 2, code_sha: "a", next_run_at: null, last_value: null, last_ok_at: null, fails: 0,
  schedule: { cron: "0 8 * * *", tz: "Europe/Zurich" }, domains: ["a.ch"], notify: {}, journal: [], pending: null, ...o,
});

describe("pastille et actions", () => {
  it("la pastille compte les scripts vivants et réclame l'attention (panne ou réparation à approuver)", () => {
    expect(atelierBadge([view({}), view({ state: "removed" })])).toEqual({ count: 1, attention: false, needs: 0 });
    expect(atelierBadge([view({ state: "broken" })]).attention).toBe(true);
    expect(atelierBadge([view({ pending: { rights: ["domains"], draft_id: "ad_1", digest: "d" } })]).attention).toBe(true);
    expect(atelierBadge([])).toEqual({ count: 0, attention: false, needs: 0 });
    expect(atelierBadge([view({ state: "broken" }), view({ id: "al_2", pending: { rights: [], draft_id: "ad", digest: "d" } }), view({ id: "al_3" })]).needs).toBe(2);
  });
  it("actions permises par état (le noyau répond 409 sinon)", () => {
    expect(allowedActions(view({ state: "active", version: 1 }))).toEqual({ pause: true, resume: false, run: true, remove: true, rollback: false });
    expect(allowedActions(view({ state: "paused" })).resume).toBe(true);
    expect(allowedActions(view({ state: "paused" })).run).toBe(false);
    expect(allowedActions(view({ state: "removed" })).remove).toBe(false);
  });
  it("valeur lue : texte court, jamais interprétée", () => {
    expect(valueText({ a: 1 })).toBe('{"a":1}');
    expect(valueText("x".repeat(400)).length).toBe(301);
    expect(valueText(null)).toBe("");
  });
});

describe("liste des scripts : tout ce qui vient d'une page est du texte", () => {
  it("last_value, journal.text, noms de domaines bloqués : aucun élément créé", () => {
    setShellLang("fr");
    const html = renderToStaticMarkup(createElement(ScriptsView, {
      client: {} as NokkerClient, reload: () => undefined,
      scripts: [view({
        last_value: "<img src=x onerror=alert(1)>", name: "<script>alert(1)</script>",
        journal: [{ at: "2026-12-16T08:00:00Z", trigger: "schedule", status: "failed", text: "<b>gras</b> [x](javascript:alert(1))", network: { denied: ["<a href=//evil>x</a>"] } }],
      })],
    }));
    expect(html).not.toMatch(/<img/i);
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/<b>/i);
    expect(html).not.toMatch(/<a[ >]/i);
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(html).toContain("chaque jour à 08:00");
    expect(html).toContain("activé");
    setShellLang(null);
  });
  it("sans script : un message, pas une liste vide muette", () => {
    setShellLang("en");
    const html = renderToStaticMarkup(createElement(ScriptsView, { client: {} as NokkerClient, reload: () => undefined, scripts: [] }));
    expect(html).toContain("No scheduled script yet");
    setShellLang(null);
  });
});

describe("sonde de l'Atelier : la capacité du noyau remplace la route", () => {
  it("ne sonde jamais quand le noyau a dit « éteint » (clé absente d'une réponse lue = false) ; sonde une fois sans capacités ; jamais hors Lokkal", async () => {
    const { shouldProbeAtelier } = await import("../src/atelier/model.js");
    expect(shouldProbeAtelier(true, true)).toBe(true);
    expect(shouldProbeAtelier(true, false)).toBe(false);
    expect(shouldProbeAtelier(true, null)).toBe(true);
    expect(shouldProbeAtelier(false, true)).toBe(false);
  });
});

describe("accords du français (relecture HPC)", () => {
  it("tâche et étape au féminin ; boutons à l'infinitif ; pluriels ; contexte « ctx|texte » sans traduction : le texte seul", async () => {
    const { stepStateLabel, taskStatusLabel } = await import("../src/bubbles/TaskBody.js");
    const { setShellLang, tr } = await import("../src/i18n/index.js");
    setShellLang("fr");
    expect(["planned", "running", "done", "refused", "self", "failed", "stopped"].map((x) => stepStateLabel(x as never))).toEqual(["prévue", "en cours", "faite", "refusée", "faite par toi", "échouée", "arrêtée"]);
    expect(["running", "waiting", "done", "stopped", "failed"].map((x) => taskStatusLabel(x as never))).toEqual(["en cours", "attend ta réponse", "faite", "arrêtée", "échouée"]);
    expect(tr("task|Guide")).toBe("Guider");
    expect(tr("task|Stop")).toBe("Arrêter");
    expect(tr("run|skipped")).toBe("sauté");
    expect(tr("1 script, it needs you")).toBe("1 script, il a besoin de toi");
    expect(tr("{0} scripts, 1 of them needs you", 3)).toBe("3 scripts, dont 1 a besoin de toi");
    expect(tr("{0} scripts, {1} of them need you", 4, 2)).toBe("4 scripts, dont 2 ont besoin de toi");
    setShellLang("en");
    expect(tr("task|Stop")).toBe("Stop");
    expect(tr("task|done by you")).toBe("done by you");
    expect(tr("task|in progress")).toBe("in progress");
    setShellLang(null);
  });
});

describe("libellés anglais du noyau (label_en, title_en, notice_en, note_en)", () => {
  it("l'anglais prend la version anglaise quand elle existe, le français sinon ; un titre de script (sans title_en) reste tel quel", async () => {
    const { localized, applyTaskCode, emptyTaskCode } = await import("@nokker-apps/sdk");
    const { setShellLang } = await import("../src/i18n/index.js");
    const { stepLabel, taskTitle } = await import("../src/bubbles/TaskBody.js");
    const { displayTitle } = await import("../src/showme/model.js");
    expect(localized("fr", "Lire la fenêtre", "Read the window")).toBe("Lire la fenêtre");
    expect(localized("en", "Lire la fenêtre", "Read the window")).toBe("Read the window");
    expect(localized("en", "Lire la fenêtre")).toBe("Lire la fenêtre");
    expect(localized("en", "Lire", "")).toBe("Lire");
    setShellLang("en");
    expect(stepLabel({ id: "s1", label: "Lire la fenêtre", label_en: "Read the window", state: "done" })).toBe("Read the window");
    expect(stepLabel({ id: "s1", label: "Lire la fenêtre", state: "done" })).toBe("Lire la fenêtre");
    expect(taskTitle({ title: "Pilotage du bureau", title_en: "Controlling the desktop" })).toBe("Controlling the desktop");
    expect(taskTitle({ title: "Veille prix" })).toBe("Veille prix");
    const bubble = (title: string, state: Record<string, unknown>) => ({ kind: "task", title, state }) as never;
    expect(displayTitle(bubble("Atelier", { title_en: "Workshop" }))).toBe("Workshop");
    expect(displayTitle(bubble("Veille prix", {}))).toBe("Veille prix");
    setShellLang("fr");
    expect(displayTitle(bubble("Atelier", { title_en: "Workshop" }))).toBe("Atelier");
    const s = applyTaskCode(emptyTaskCode(), { attempt: 1, draft_id: "", seq: 1, text: "x", done: true, note: "brouillon accepté", note_en: "draft accepted" });
    expect([s.attempts[0]!.note, s.attempts[0]!.note_en]).toEqual(["brouillon accepté", "draft accepted"]);
    setShellLang(null);
  });
});
