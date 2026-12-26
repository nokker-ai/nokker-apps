import { describe, expect, it } from "vitest";
import { applyChatChunk, type ChatCompletionChunk } from "../src/index.js";

const base = { id: "c1", object: "chat.completion.chunk" as const, created: 1, model: "nokker" };
const content = (c: string): ChatCompletionChunk => ({ ...base, choices: [{ index: 0, delta: { content: c }, finish_reason: null }] });
const thinking = (state: "start" | "end"): ChatCompletionChunk => ({ ...base, nokker: { thinking: { state, call_index: 0 } } });

describe("SSE : nokker.thinking (chunk sans delta)", () => {
  it("ne change jamais le texte courant, qu'il soit vide ou déjà rempli, avec ou sans `choices`", () => {
    expect(applyChatChunk("", thinking("start"))).toBe("");
    expect(applyChatChunk("Bon", thinking("end"))).toBe("Bon");
    expect(applyChatChunk("Bon", { ...thinking("end"), choices: [{ index: 0, delta: {}, finish_reason: null }] })).toBe("Bon");
  });
  it("le texte reste recollé pendant et après le signal", () => {
    let t = "";
    for (const c of [thinking("start"), thinking("end"), content("Bon"), content("jour"), thinking("start"), content("!")]) t = applyChatChunk(t, c);
    expect(t).toBe("Bonjour!");
  });
});
