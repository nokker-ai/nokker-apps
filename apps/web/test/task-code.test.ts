import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TASK_CODE_MAX, applyTaskCode, emptyTaskCode, mergeTaskCodeSnapshot } from "@nokker-apps/sdk";
import { TaskCodeView } from "../src/atelier/TaskCode.js";
import { setShellLang } from "../src/i18n/index.js";

const ev = (seq: number, text: string, o: { attempt?: number; done?: boolean } = {}) => ({ attempt: o.attempt ?? 1, draft_id: "ad_1", seq, text, ...(o.done ? { done: true } : {}) });

describe("code en direct (task.code)", () => {
  it("les morceaux s'ajoutent dans l'ordre ; un seq déjà vu est ignoré ; done clôt la tentative", () => {
    let s = applyTaskCode(emptyTaskCode(), ev(1, "# ── main.py ──\n"));
    s = applyTaskCode(s, ev(2, "print(1)\n", { done: true }));
    s = applyTaskCode(s, ev(2, "print(1)\n"));
    s = applyTaskCode(s, ev(1, "# ── main.py ──\n"));
    expect(s.seq).toBe(2);
    expect(s.attempts).toHaveLength(1);
    expect(s.attempts[0]!.text).toBe("# ── main.py ──\nprint(1)\n");
    expect(s.attempts[0]!.done).toBe(true);
  });
  it("plusieurs tentatives : une entrée par essai, dans l'ordre ; seq croît toutes tentatives confondues", () => {
    let s = applyTaskCode(emptyTaskCode(), ev(1, "a", { done: true }));
    s = applyTaskCode(s, ev(2, "b", { attempt: 2 }));
    expect(s.attempts.map((a) => [a.attempt, a.text, a.done])).toEqual([[1, "a", true], [2, "b", false]]);
  });
  it("le texte est borné à l'affichage", () => {
    const s = applyTaskCode(emptyTaskCode(), ev(1, "x".repeat(TASK_CODE_MAX + 500)));
    expect(s.attempts[0]!.text.length).toBe(TASK_CODE_MAX);
    expect(s.truncated).toBe(true);
  });
  it("le rattrapage remplace un état plus ancien, jamais un plus récent", () => {
    const live = applyTaskCode(emptyTaskCode(), ev(3, "live"));
    expect(mergeTaskCodeSnapshot(live, { task_id: "t", seq: 2, attempts: [{ attempt: 1, draft_id: "d", text: "old", done: true }] })).toBe(live);
    const s = mergeTaskCodeSnapshot(emptyTaskCode(), { task_id: "t", seq: 5, attempts: [{ attempt: 1, draft_id: "d", text: "all", done: true }] });
    expect(s.seq).toBe(5);
    expect(s.attempts[0]!.text).toBe("all");
  });
});

describe("fenêtre de code : texte seul, étiquette « pas encore contrôlé »", () => {
  it("du HTML et des liens dans le code s'affichent tels quels ; l'étiquette suit done", () => {
    setShellLang("fr");
    const evil = "<img src=x onerror=alert(1)>\n[x](javascript:alert(1))\n<script>alert(2)</script>";
    const writing = renderToStaticMarkup(createElement(TaskCodeView, { s: { seq: 1, truncated: false, attempts: [{ attempt: 1, draft_id: "d", text: evil, done: false }] } }));
    expect(writing).not.toMatch(/<img/i);
    expect(writing).not.toMatch(/<script/i);
    expect(writing).not.toMatch(/<a[ >]/i);
    expect(writing).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(writing).toContain("En cours d&#x27;écriture, pas encore contrôlé.");
    const done = renderToStaticMarkup(createElement(TaskCodeView, { s: { seq: 1, truncated: false, attempts: [{ attempt: 1, draft_id: "d", text: "ok", done: true }] } }));
    expect(done).not.toContain("data-task-code-writing");
    setShellLang(null);
  });
  it("plusieurs essais : un onglet par essai ; rien à montrer sans tentative", () => {
    setShellLang("en");
    const two = renderToStaticMarkup(createElement(TaskCodeView, { s: { seq: 2, truncated: false, attempts: [{ attempt: 1, draft_id: "d", text: "a", done: true }, { attempt: 2, draft_id: "d", text: "b", done: false }] } }));
    expect(two).toContain("Attempt 1");
    expect(two).toContain("Attempt 2");
    expect(renderToStaticMarkup(createElement(TaskCodeView, { s: { seq: 0, truncated: false, attempts: [] } }))).toBe("");
    setShellLang(null);
  });
});

describe("L5b : écriture en direct, note du noyau, statut final", () => {
  const live = (seq: number, text: string, note = "en cours d'écriture, pas encore contrôlé") => ({ attempt: 1, draft_id: "", seq, text, live: true, note });
  it("live → note affichée telle quelle ; l'événement final pose status et clôt (live faux, done vrai) ; draft_id arrive à la fin", () => {
    let s = applyTaskCode(emptyTaskCode(), live(1, "# ── main.py ──\n"));
    expect(s.attempts[0]!.live).toBe(true);
    expect(s.attempts[0]!.note).toBe("en cours d'écriture, pas encore contrôlé");
    s = applyTaskCode(s, { attempt: 1, draft_id: "ad_9", seq: 2, text: "", done: true, status: "accepted", note: "brouillon accepté par le contrôle, pas encore essayé" });
    const a = s.attempts[0]!;
    expect([a.done, a.live, a.status, a.draft_id]).toEqual([true, false, "accepted", "ad_9"]);
    expect(a.note).toBe("brouillon accepté par le contrôle, pas encore essayé");
    expect(a.text).toBe("# ── main.py ──\n");
  });
  it("un statut inconnu est ignoré ; le rattrapage garde la note déjà reçue", () => {
    let s = applyTaskCode(emptyTaskCode(), { attempt: 1, draft_id: "", seq: 1, text: "x", done: true, status: "verified" as never, note: "N" });
    expect(s.attempts[0]!.status).toBeUndefined();
    s = mergeTaskCodeSnapshot(s, { task_id: "t", seq: 1, saved: true, attempts: [{ attempt: 1, draft_id: "d", text: "x", done: true, status: "accepted" }] });
    expect(s.attempts[0]!.note).toBe("N");
    expect(s.attempts[0]!.status).toBe("accepted");
    expect(s.saved).toBe(true);
  });
  it("la vue montre la note du noyau telle quelle, un mot de statut neutre, jamais « vérifié » pour accepted ; sans note, l'étiquette fixe tant que ça s'écrit", () => {
    setShellLang("fr");
    const note = "brouillon accepté par le contrôle, pas encore essayé";
    const html = renderToStaticMarkup(createElement(TaskCodeView, { s: { seq: 2, truncated: false, attempts: [{ attempt: 1, draft_id: "ad", text: "x", done: true, status: "accepted", note }] } }));
    expect(html).toContain(note);
    expect(html).toContain('data-task-code-status="accepted"');
    expect(html).not.toMatch(/vérifié/i);
    expect(html).not.toContain("data-task-code-writing");
    const writing = renderToStaticMarkup(createElement(TaskCodeView, { s: { seq: 1, truncated: false, attempts: [{ attempt: 1, draft_id: "", text: "x", done: false, live: true }] } }));
    expect(writing).toContain("data-task-code-writing");
    expect(writing).not.toMatch(/vérifié/i);
    setShellLang(null);
  });
});
