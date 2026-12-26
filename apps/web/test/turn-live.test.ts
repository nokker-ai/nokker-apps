import { describe, expect, it } from "vitest";
import { applyLiveEvent, ownThinking, shouldIgnoreLive, type LiveEvent, type LiveTurn } from "../src/live/turnLive.js";

const run = (events: LiveEvent[], from: LiveTurn | null = null): LiveTurn | null => events.reduce<LiveTurn | null>((cur, e) => applyLiveEvent(cur, e), from);
const chunk = (seq: number, text: string, extra: Partial<Extract<LiveEvent, { type: "turn.chunk" }>> = {}): LiveEvent => ({ type: "turn.chunk", turn_id: "t:1", seq, text, ...extra });

describe("tour lancé ailleurs : morceaux, réflexion, réponse qui fait foi", () => {
  it("les morceaux s'ajoutent dans l'ordre des seq", () => {
    expect(run([chunk(1, "Bon"), chunk(2, "jour "), chunk(3, "toi")])?.text).toBe("Bonjour toi");
  });
  it("un seq déjà vu (rejeu Last-Event-ID) est ignoré, aucune duplication", () => {
    const t = run([chunk(1, "A"), chunk(2, "B"), chunk(1, "A"), chunk(2, "B"), chunk(3, "C")]);
    expect(t?.text).toBe("ABC");
    expect(t?.lastSeq).toBe(3);
  });
  it("reset vide le texte (l'appel a fini en outil), les morceaux suivants repartent de zéro", () => {
    const t = run([chunk(1, "brouillon"), chunk(2, "", { reset: true }), chunk(3, "vraie réponse")]);
    expect(t?.text).toBe("vraie réponse");
  });
  it("turn.thinking start allume, end éteint, sans jamais porter de texte", () => {
    const on = run([{ type: "turn.thinking", turn_id: "t:1", state: "start" }]);
    expect(on?.thinking).toBe(true);
    expect(on?.text).toBe("");
    expect(run([{ type: "turn.thinking", turn_id: "t:1", state: "end" }], on)?.thinking).toBe(false);
  });
  it("turn.delta REMPLACE tout ce qui a été recollé et éteint « réfléchit », même si des morceaux sont rejoués après", () => {
    const t = run([{ type: "turn.thinking", turn_id: "t:1", state: "start" }, chunk(1, "mor"), chunk(2, "ceaux"), { type: "turn.delta", turn_id: "t:1", text: "Réponse complète." }, chunk(2, "ceaux"), chunk(3, "!")]);
    expect(t?.text).toBe("Réponse complète.");
    expect(t?.thinking).toBe(false);
  });
  it("un autre turn_id remplace le tour courant", () => {
    const t = run([chunk(1, "ancien")], null);
    const n = applyLiveEvent(t, { type: "turn.chunk", turn_id: "t:2", seq: 1, text: "nouveau" });
    expect(n.turn_id).toBe("t:2");
    expect(n.text).toBe("nouveau");
  });
  it("ignoré quand ce web envoie lui-même sur ce fil (son SSE fait foi)", () => {
    const sending = new Set(["th_1"]);
    expect(shouldIgnoreLive(sending, "th_1")).toBe(true);
    expect(shouldIgnoreLive(sending, "th_2")).toBe(false);
  });
});

describe("« réfléchit… » d'un tour lancé par ce web", () => {
  it("avec le signal du noyau : start allume (même si du texte est déjà là), end éteint, rien n'est attendu pour afficher le texte", () => {
    expect(ownThinking(true, "", "start")).toBe(true);
    expect(ownThinking(true, "déjà du texte", "start")).toBe(true);
    expect(ownThinking(true, "", "end")).toBe(false);
    expect(ownThinking(true, "texte", "end")).toBe(false);
  });
  it("sans signal (noyau plus ancien) : le comportement d'avant : allumé tant qu'aucun jeton n'est arrivé", () => {
    expect(ownThinking(true, "", null)).toBe(true);
    expect(ownThinking(true, null, null)).toBe(true);
    expect(ownThinking(true, "Bon", null)).toBe(false);
  });
  it("pas d'envoi en cours : jamais allumé", () => {
    expect(ownThinking(false, "", "start")).toBe(false);
    expect(ownThinking(false, "", null)).toBe(false);
  });
});
