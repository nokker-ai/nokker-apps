import { describe, expect, it } from "vitest";
import { NokkerClient } from "../src/index.js";

function rec(reply: unknown): { client: NokkerClient; calls: Array<{ url: string; method: string; body?: string }> } {
  const calls: Array<{ url: string; method: string; body?: string }> = [];
  const fetchImpl = (async (url: string, init: { method?: string; body?: string } = {}) => {
    calls.push({ url, method: init.method ?? "GET", ...(init.body ? { body: init.body } : {}) });
    return new Response(JSON.stringify(reply), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as unknown as typeof fetch;
  return { calls, client: new NokkerClient({ baseUrl: "http://x", token: "t", fetchImpl }) };
}

describe("sessions de code à rouvrir (SDK)", () => {
  it("la liste rend state par session et le registre ; un tableau nu reste accepté", async () => {
    const a = rec({ sessions: [{ thread_id: "th_1", cwd: "/w", state: "to_reopen" }], roots: ["/w"], registry: "unreadable" });
    const r = await a.client.listLocalSessionsAndRoots();
    expect(r.sessions[0]?.state).toBe("to_reopen");
    expect(r.registry).toBe("unreadable");
    const b = rec([{ thread_id: "th_1", cwd: "/w" }]);
    expect(await b.client.listLocalSessionsAndRoots()).toEqual({ sessions: [{ thread_id: "th_1", cwd: "/w" }], roots: [] });
  });
  it("la réouverture fait POST /v1/local/sessions {cwd, thread_id} et rien d'autre (les options non envoyées sont effacées)", async () => {
    const a = rec({ thread_id: "th_1", cwd: "/w" });
    await a.client.reopenLocalSession("th_1", "/w");
    expect(a.calls).toHaveLength(1);
    expect(a.calls[0]?.method).toBe("POST");
    expect(a.calls[0]?.url).toBe("http://x/v1/local/sessions");
    expect(JSON.parse(a.calls[0]!.body!)).toEqual({ cwd: "/w", thread_id: "th_1" });
  });
});
