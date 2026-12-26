import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NokkerClient } from "@nokker-apps/sdk";
import { startMockServer, type MockServerHandle } from "../src/index.js";

/** Les champs de la carte LOCALE de la 9.48.2 que le mock rend sont ceux du noyau (ancres `card_local_9_48_2`, vérifiées contre la source par `contract:core`). */
const contract = JSON.parse(readFileSync(new URL("../contract/core-shapes.json", import.meta.url), "utf8")) as { anchors: Record<string, Array<{ keys: string[] }>> };
const kernelKeys = new Set(contract.anchors.card_local_9_48_2!.flatMap((a) => a.keys));

let mock: MockServerHandle;
let token = "";
beforeAll(async () => {
  mock = await startMockServer({ speed: 0.01 });
  const c = new NokkerClient({ baseUrl: mock.url });
  await c.demoSessionMockExtension();
  token = (c as unknown as { token: string }).token;
});
afterAll(async () => {
  await mock.close();
});
const make = async (body: Record<string, unknown>): Promise<string> =>
  ((await (await fetch(`${mock.url}/v1/dev/long-card`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) })).json()) as { approval_id: string }).approval_id;

describe("carte locale 9.48.2 : champs du noyau", () => {
  it("full_text, target_chars, target_truncated : présents, clés connues du noyau, texte entier gardé et lignes conservées", async () => {
    const id = await make({ tool: "write_file", content_lines: 60, dangerous: "rm -rf ~ # fin" });
    const a = (await new NokkerClient({ baseUrl: mock.url, token }).getApproval(id)) as unknown as Record<string, unknown>;
    for (const k of ["full_text", "full_text_chars", "target_chars", "target_truncated"]) expect(kernelKeys.has(k), `clé « ${k} » absente des ancres`).toBe(true);
    expect(typeof a.full_text).toBe("string");
    expect(String(a.full_text).split("\n").length).toBeGreaterThanOrEqual(60);
    expect(String(a.full_text).endsWith("rm -rf ~ # fin")).toBe(true);
  });
  it("runs_file : une commande qui lance un fichier porte {path, content:'unknown', label}", async () => {
    const id = await make({ tool: "terminal", command: "bash scripts/deploy.sh && echo ok" });
    const a = (await new NokkerClient({ baseUrl: mock.url, token }).getApproval(id)) as unknown as { runs_file?: Array<Record<string, string>> };
    expect(a.runs_file).toHaveLength(1);
    expect(Object.keys(a.runs_file![0]!).sort()).toEqual(["content", "label", "path"]);
    expect(a.runs_file![0]!.content).toBe("unknown");
    expect(a.runs_file![0]!.label).toContain("scripts/deploy.sh");
    const plain = (await new NokkerClient({ baseUrl: mock.url, token }).getApproval(await make({ tool: "terminal", command: "ls -la" }))) as unknown as Record<string, unknown>;
    expect("runs_file" in plain).toBe(false);
  });
});
