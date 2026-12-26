import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NOKKER_USER_AGENT } from "@nokker-apps/brand";
import { NokkerClient, SDK_VERSION } from "@nokker-apps/sdk";

describe("User-Agent du SDK : nokker-sdk/<version>", () => {
  it("la version du SDK est celle de package.json et celle de la marque", () => {
    const pkg = JSON.parse(readFileSync(new URL("../../../packages/sdk/package.json", import.meta.url), "utf8")) as { version: string };
    expect(SDK_VERSION).toBe(pkg.version);
    expect(NOKKER_USER_AGENT).toBe(`nokker-sdk/${SDK_VERSION}`);
  });
  it("un client sans userAgent en envoie un avec la version ; un userAgent fourni l'emporte", async () => {
    const seen: string[] = [];
    const fetchImpl = (async (_u: string, init?: { headers?: Record<string, string> }) => {
      seen.push(init?.headers?.["User-Agent"] ?? "");
      return { ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => ({}), text: async () => "{}" };
    }) as never;
    await new NokkerClient({ baseUrl: "http://x", fetchImpl }).getAccount().catch(() => {});
    await new NokkerClient({ baseUrl: "http://x", fetchImpl, userAgent: "nokker-vscode/9" }).getAccount().catch(() => {});
    expect(seen).toEqual([`nokker-sdk/${SDK_VERSION}`, "nokker-vscode/9"]);
  });
});
