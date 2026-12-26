import { afterEach, describe, expect, it } from "vitest";
import { NokkerApiError, NokkerClient } from "@nokker-apps/sdk";
import { startMockServer, type MockServerHandle } from "../src/index.js";

let mock: MockServerHandle | undefined;
afterEach(async () => {
  await mock?.close();
  mock = undefined;
});

async function dev(m: MockServerHandle, body: Record<string, unknown>): Promise<{ bubble_id: string }> {
  const r = await fetch(`${m.url}/v1/dev/task`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return (await r.json()) as { bubble_id: string };
}

describe("bulle task + Guide (mock)", () => {
  it("créée sans bouton, mise à jour en place (même id, état complet), fermée à la fin ; Guide 202 puis 409 no_task", async () => {
    const m = await startMockServer({ speed: 0.01 });
    mock = m;
    const client = new NokkerClient({ baseUrl: m.url });
    await client.demoSessionMockExtension();
    const th = (await client.createThread("task")).id;
    await expect(client.sendTaskGuide(th, "vas-y")).rejects.toMatchObject({ status: 409 });
    const { bubble_id } = await dev(m, { thread_id: th });
    const b = await client.getBubble(bubble_id);
    expect(b.kind).toBe("task");
    expect(b.actions).toEqual([]);
    expect(b.status).toBe("working");
    expect((await client.sendTaskGuide(th, "plus vite")).accepted).toBe(true);
    await expect(client.sendTaskGuide(th, "  ")).rejects.toBeInstanceOf(NokkerApiError);
    await client.sendTaskGuide(th, "deux");
    await client.sendTaskGuide(th, "trois");
    await expect(client.sendTaskGuide(th, "quatre")).rejects.toMatchObject({ status: 429 });
    await dev(m, { bubble_id, status: "done", revision: 2, steps: [{ label: "Lire la fenêtre", state: "done" }] });
    const e = await client.getBubble(bubble_id);
    expect(e.id).toBe(bubble_id);
    expect(e.status).toBe("done");
    expect(e.closed_at).toBeTruthy();
    expect((e.state as { revision: number }).revision).toBe(2);
    await expect(client.sendTaskGuide(th, "encore")).rejects.toMatchObject({ status: 409 });
  });
});
