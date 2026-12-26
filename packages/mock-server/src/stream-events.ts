/**
 * `MOCK_STREAM_EVENTS=1` : le noyau du 23.12.2026 (CLIENT-API.md « Morceaux en direct et réfléchit… ») :
 *  - SSE de /v1/chat/completions (en-tête `X-Nokker-Stream-Tokens: 1`) : chunk SANS delta `nokker.thinking {state, call_index}` ;
 *  - /v1/events : `turn.thinking start|end` puis `turn.chunk {seq, call_index, text}` (mots recollés), avant `turn.delta` (la réponse qui fait foi).
 * Sans la variable, rien n'est émis : le flux est celui d'avant, octet pour octet.
 */
import type { MockState } from "./state.js";

export const streamEventsOn = (): boolean => process.env.MOCK_STREAM_EVENTS === "1";

/** Événements du bus d'un tour : « réfléchit » (start, end), morceaux numérotés (seq 1, 2, …). */
export function publishLiveStream(state: MockState, threadId: string, turnId: string, reply: string): void {
  if (!streamEventsOn() || !reply) return;
  state.publish({ type: "turn.thinking", thread_id: threadId, turn_id: turnId, call_index: 0, state: "start" });
  state.publish({ type: "turn.thinking", thread_id: threadId, turn_id: turnId, call_index: 0, state: "end" });
  let seq = 0;
  for (const w of reply.split(/(?<= )/)) state.publish({ type: "turn.chunk", thread_id: threadId, turn_id: turnId, seq: ++seq, call_index: 0, text: w });
}

/** Chunk SSE de réflexion : aucun `delta`, aucun texte. */
export function thinkingSseLine(id: string, created: number, model: string, state: "start" | "end"): string {
  return `data: ${JSON.stringify({ id, object: "chat.completion.chunk", created, model, nokker: { thinking: { state, call_index: 0 } } })}\n\n`;
}
