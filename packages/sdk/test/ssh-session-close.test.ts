import { describe, expect, it } from "vitest";
import { NOKKER_EVENT_TYPES, NokkerApiError, NokkerClient } from "../src/index.js";

function client(reply: (url: string, init?: { method?: string; body?: unknown }) => { status: number; body?: unknown }) {
  const calls: Array<{ url: string; method: string; body: unknown }> = [];
  const fetchImpl = (async (u: string, init?: { method?: string; body?: unknown }) => {
    calls.push({ url: u.replace("http://x", ""), method: init?.method ?? "GET", body: init?.body });
    const r = reply(u, init);
    const text = r.body === undefined ? "" : JSON.stringify(r.body);
    return { ok: r.status < 300, status: r.status, headers: { get: () => "application/json" }, body: { [Symbol.asyncIterator]: async function* () { if (text) yield new TextEncoder().encode(text); } }, json: async () => r.body, text: async () => text };
  }) as never;
  return { c: new NokkerClient({ baseUrl: "http://x", token: "t", fetchImpl }), calls };
}

describe("fenêtre de diagnostic ssh (SDK)", () => {
  it("closeSshSession : POST sur la route du fil, rend {closed, used}", async () => {
    const { c, calls } = client(() => ({ status: 200, body: { closed: true, used: 7 } }));
    expect(await c.closeSshSession("th_1")).toEqual({ closed: true, used: 7 });
    expect(calls).toEqual([{ url: "/v1/threads/th_1/ssh-session/close", method: "POST", body: "{}" }]);
  });
  it("le fil est encodé dans l'adresse ; plus de fenêtre : closed false", async () => {
    const { c, calls } = client(() => ({ status: 200, body: { closed: false, used: 0 } }));
    expect((await c.closeSshSession("a/b")).closed).toBe(false);
    expect(calls[0]!.url).toBe("/v1/threads/a%2Fb/ssh-session/close");
  });
  it("non-propriétaire : 401 → NokkerApiError (le web dit « seul le propriétaire »)", async () => {
    const { c } = client(() => ({ status: 401, body: { error: { message: "jeton local requis" } } }));
    const e = await c.closeSshSession("th_1").catch((x) => x);
    expect(e).toBeInstanceOf(NokkerApiError);
    expect((e as NokkerApiError).status).toBe(401);
  });
  it("getSshSession : open true/false rendus tels quels ; 404 (fonction éteinte) et 401 (pas propriétaire) : null, sans erreur ; le reste est levé", async () => {
    const open = { open: true, thread_id: "th_1", hosts: ["prod-1"], until: "2026-12-24T10:30:00Z", used: 2, max: 100 };
    const a = client(() => ({ status: 200, body: open }));
    expect(await a.c.getSshSession("th_1")).toEqual(open);
    expect(a.calls[0]).toMatchObject({ url: "/v1/threads/th_1/ssh-session", method: "GET" });
    expect(await client(() => ({ status: 200, body: { open: false } })).c.getSshSession("th_1")).toEqual({ open: false });
    expect(await client(() => ({ status: 404, body: { error: { message: "not found" } } })).c.getSshSession("th_1")).toBeNull();
    expect(await client(() => ({ status: 401, body: { error: { message: "jeton local requis" } } })).c.getSshSession("th_1")).toBeNull();
    await expect(client(() => ({ status: 500, body: { error: { message: "boom" } } })).c.getSshSession("th_1")).rejects.toBeInstanceOf(NokkerApiError);
  });
  it("l'événement ssh.session est un type connu", () => {
    expect(NOKKER_EVENT_TYPES).toContain("ssh.session");
  });
});
