import { describe, expect, it } from "vitest";
import { NokkerClient } from "../src/index.js";

function seen(opts: { clientLabel?: string; baseUrl?: string }): { headers: Record<string, string>[] } {
  const headers: Record<string, string>[] = [];
  const fetchImpl = (async (_u: string, init?: { headers?: Record<string, string> }) => {
    headers.push(init?.headers ?? {});
    const body = "{}";
    return { ok: true, status: 200, headers: { get: () => "application/json" }, body: { [Symbol.asyncIterator]: async function* () { yield new TextEncoder().encode(body); } }, json: async () => ({}), text: async () => body };
  }) as never;
  const c = new NokkerClient({ baseUrl: opts.baseUrl ?? "http://x", token: "t", surface: "cli", fetchImpl, ...(opts.clientLabel ? { clientLabel: opts.clientLabel } : {}) });
  void c.healthz().catch(() => undefined);
  return { headers };
}

describe("X-Nokker-Client (clients non humains)", () => {
  it("le client non interactif pose X-Nokker-Client: cli-run", async () => {
    const r = seen({ clientLabel: "cli-run" });
    await new Promise((x) => setTimeout(x, 10));
    expect(r.headers.some((h) => h["X-Nokker-Client"] === "cli-run")).toBe(true);
  });
  it("sans étiquette (CLI interactive, web) : aucun X-Nokker-Client", async () => {
    const r = seen({});
    await new Promise((x) => setTimeout(x, 10));
    expect(r.headers.length).toBeGreaterThan(0);
    expect(r.headers.some((h) => "X-Nokker-Client" in h)).toBe(false);
  });
});
