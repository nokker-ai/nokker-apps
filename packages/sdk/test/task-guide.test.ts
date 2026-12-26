import { describe, expect, it } from "vitest";
import { NokkerClient, type FetchLike } from "../src/index.js";

describe("sendTaskGuide", () => {
  it("POST /v1/threads/{id}/guide {text} borné à 500 caractères, une ligne", async () => {
    const calls: Array<{ url: string; init?: { method?: string; body?: unknown } }> = [];
    const fetchImpl = (async (url: string, init?: { method?: string; body?: unknown }) => {
      calls.push({ url, init });
      return new Response('{"accepted":true}', { status: 202, headers: { "content-type": "application/json" } });
    }) as unknown as FetchLike;
    const c = new NokkerClient({ baseUrl: "http://x", fetchImpl });
    const r = await c.sendTaskGuide("th 1", "  fais\nplus  vite " + "a".repeat(600));
    expect(r.accepted).toBe(true);
    expect(calls[0]!.url).toBe("http://x/v1/threads/th%201/guide");
    expect(calls[0]!.init?.method).toBe("POST");
    const text = JSON.parse(String(calls[0]!.init?.body)).text as string;
    expect(text.startsWith("fais plus vite ")).toBe(true);
    expect(text.length).toBe(500);
  });
});

describe("task fermée conservée (applyBubbleEvent)", () => {
  it("bubble.closed garde une `task` (closed_at posé, état intact) et retire toujours les autres kinds", async () => {
    const { applyBubbleEvent, isClosedTask } = await import("../src/bubbles.js");
    const mk = (id: string, kind: string): never => ({ id, thread_id: "th", kind, title: "t", status: "done", state: { status: "done", steps: [] }, actions: [], shared_with: { members: [], threads: [] }, created_by: "x", created_at: "", updated_at: "", closed_at: null, version: 1 }) as never;
    const list = [mk("a", "task"), mk("b", "notify"), mk("c", "episode")];
    const out = applyBubbleEvent(list, { type: "bubble.closed", bubble_id: "a", thread_id: "th" } as never, "th");
    expect(out.map((x: { id: string }) => x.id)).toEqual(["a", "b", "c"]);
    expect(isClosedTask(out[0] as never)).toBe(true);
    expect(isClosedTask(out[1] as never)).toBe(false);
    expect(applyBubbleEvent(out, { type: "bubble.closed", bubble_id: "b", thread_id: "th" } as never, "th").map((x: { id: string }) => x.id)).toEqual(["a", "c"]);
    expect(applyBubbleEvent(out, { type: "bubble.closed", bubble_id: "c", thread_id: "th" } as never, "th").map((x: { id: string }) => x.id)).toEqual(["a", "b"]);
  });
});
