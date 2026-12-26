import { describe, expect, it } from "vitest";
import { NokkerClient } from "../src/index.js";

function client(calls: Array<{ url: string; method: string; body?: string }>): NokkerClient {
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method ?? "GET", ...(init?.body ? { body: String(init.body) } : {}) });
    return new Response(JSON.stringify([]), { status: 200, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  return new NokkerClient({ baseUrl: "http://core.test", token: "t", fetchImpl });
}

describe("fils masqués (thread_hidden)", () => {
  it("listThreads exclut les masqués par défaut et les rend avec ?hidden=1", async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    const c = client(calls);
    await c.listThreads();
    await c.listThreads({ hidden: true });
    expect(calls.map((x) => x.url)).toEqual(["http://core.test/v1/threads", "http://core.test/v1/threads?hidden=1"]);
  });
  it("setThreadHidden envoie PATCH {hidden} (réversible, jamais un DELETE)", async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    const c = client(calls);
    await c.setThreadHidden("th_x", true);
    await c.setThreadHidden("th_x", false);
    expect(calls.map((x) => [x.method, x.body])).toEqual([["PATCH", '{"hidden":true}'], ["PATCH", '{"hidden":false}']]);
  });
});
