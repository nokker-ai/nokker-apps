import { describe, expect, it } from "vitest";
import { NokkerClient, type FetchLike } from "../src/index.js";

function capture(opts: Record<string, unknown>) {
  const seen: Array<Record<string, string>> = [];
  const fetchImpl = (async (_u: string, init?: { headers?: Record<string, string> }) => {
    seen.push({ ...(init?.headers ?? {}) });
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({}), text: async () => "{}" };
  }) as unknown as FetchLike;
  return { seen, client: new NokkerClient({ baseUrl: "http://x", fetchImpl, ...opts }) };
}

describe("X-Nokker-Lang (langue affichée par l'UI)", () => {
  it("posée sur toutes les requêtes, 2 lettres minuscules, relue à chaque appel", async () => {
    let lang = "en-US";
    const { seen, client } = capture({ uiLang: () => lang });
    await client.getFirstSteps();
    await client.getBubble("bu_1");
    lang = "FR";
    await client.getFirstSteps();
    expect(seen.map((h) => h["X-Nokker-Lang"])).toEqual(["en", "en", "fr"]);
  });
  it("absente sans uiLang, ou si la valeur n'est pas une langue", async () => {
    const a = capture({});
    await a.client.getFirstSteps();
    const b = capture({ uiLang: () => "?!" });
    await b.client.getFirstSteps();
    expect(a.seen[0]["X-Nokker-Lang"]).toBeUndefined();
    expect(b.seen[0]["X-Nokker-Lang"]).toBeUndefined();
  });
});
