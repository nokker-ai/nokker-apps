import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NokkerClient } from "@nokker-apps/sdk";
import { startMockServer, type MockServerHandle } from "../src/index.js";

/** Le `tool.result` de refus d'office que le mock publie porte les champs du noyau (ancres `event_tool_result_refused`, vérifiées contre la source par `contract:core`). */
const contract = JSON.parse(readFileSync(new URL("../contract/core-shapes.json", import.meta.url), "utf8")) as { anchors: Record<string, Array<{ keys: string[] }>> };
const kernelKeys = new Set(contract.anchors.event_tool_result_refused!.flatMap((a) => a.keys));

let mock: MockServerHandle;
let token = "";
const published: Array<Record<string, unknown>> = [];
beforeAll(async () => {
  mock = await startMockServer({ speed: 0.01 });
  const c = new NokkerClient({ baseUrl: mock.url });
  await c.demoSessionMockExtension();
  token = (c as unknown as { token: string }).token;
  const pub = mock.state.publish.bind(mock.state) as (e: Record<string, unknown>) => void;
  (mock.state as unknown as { publish: (e: Record<string, unknown>) => void }).publish = (e) => {
    published.push(e);
    pub(e);
  };
});
afterAll(async () => {
  await mock.close();
});

describe("tool.result de refus d'office : forme du noyau", () => {
  it("status « refused », reason (code), reason_label (libellé) ; clés connues des ancres ; sans label : champ absent (jamais vide)", async () => {
    const t = (await new NokkerClient({ baseUrl: mock.url, token }).createThread("refus")).id;
    const post = (b: Record<string, unknown>) => fetch(`${mock.url}/v1/dev/refused-call`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "Accept-Language": "fr" }, body: JSON.stringify({ thread_id: t, ...b }) });
    await post({});
    const ev = published.filter((e) => e.type === "tool.result" && e.status === "refused").at(-1)!;
    expect(ev).toMatchObject({ status: "refused", reason: "command:too_long" });
    expect(typeof ev.reason_label).toBe("string");
    expect((ev.reason_label as string).trim()).not.toBe("");
    for (const k of ["status", "reason", "reason_label"]) expect(kernelKeys.has(k), `clé « ${k} » absente des ancres`).toBe(true);
    await post({ no_label: true });
    const old = published.filter((e) => e.type === "tool.result" && e.status === "refused").at(-1)!;
    expect("reason_label" in old).toBe(false);
  });
});
