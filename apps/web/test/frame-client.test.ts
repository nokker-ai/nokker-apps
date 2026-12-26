import { describe, expect, it } from "vitest";
import { NokkerClient } from "@nokker-apps/sdk";
import { bubbleClientOf, frameClientOf } from "../src/sessions/frameClient.js";

/** Un client dont chaque appel est noté avec la base qu'il vise. */
function spy(base: string): { c: NokkerClient; calls: string[] } {
  const calls: string[] = [];
  const fetchImpl = (async (u: string, init?: { method?: string }) => {
    calls.push(`${init?.method ?? "GET"} ${u}`);
    const body = JSON.stringify({ url: "/frame?x", expires_at: "2099-01-01T00:00:00Z", version: 1 });
    return { ok: true, status: 200, headers: { get: () => "application/json" }, body: { [Symbol.asyncIterator]: async function* () { yield new TextEncoder().encode(body); } }, json: async () => JSON.parse(body), text: async () => body };
  }) as never;
  return { c: new NokkerClient({ baseUrl: base, token: "t", fetchImpl }), calls };
}

describe("quel client demande les cadres signés (cast, écran)", () => {
  it("fil de machine : POST …/frame-url part vers la PASSERELLE de la machine, jamais vers le cloud", async () => {
    const cloud = spy("https://app.nokker.test");
    const machine = spy("https://mc0123.nokker.test");
    const chosen = bubbleClientOf(cloud.c, { client: machine.c }, true);
    expect(chosen).toBe(machine.c);
    const fc = frameClientOf({ client: cloud.c, bubbleClient: chosen });
    await fc.castFrameUrl("ca_1");
    await fc.screenFrameUrl("sc_1");
    expect(machine.calls).toEqual(["POST https://mc0123.nokker.test/v1/cast/ca_1/frame-url", "POST https://mc0123.nokker.test/v1/screens/sc_1/frame-url"]);
    expect(cloud.calls).toEqual([]);
  });
  it("fil du cloud : vers le cloud", async () => {
    const cloud = spy("https://app.nokker.test");
    const machine = spy("https://mc0123.nokker.test");
    const chosen = bubbleClientOf(cloud.c, { client: machine.c }, false); // un client de machine resté en mémoire n'est pas utilisé
    const fc = frameClientOf({ client: cloud.c, bubbleClient: chosen });
    await fc.castFrameUrl("ca_2");
    await fc.screenFrameUrl("sc_2");
    expect(cloud.calls).toEqual(["POST https://app.nokker.test/v1/cast/ca_2/frame-url", "POST https://app.nokker.test/v1/screens/sc_2/frame-url"]);
    expect(machine.calls).toEqual([]);
  });
  it("sans bubbleClient (store d'avant) : le client du cloud ; fil de machine sans client enregistré : le cloud", () => {
    const cloud = spy("https://a.test").c;
    expect(frameClientOf({ client: cloud })).toBe(cloud);
    expect(bubbleClientOf(cloud, null, true)).toBe(cloud);
  });
});
