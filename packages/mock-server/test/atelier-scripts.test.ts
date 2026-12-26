import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { NokkerApiError, NokkerClient } from "@nokker-apps/sdk";
import { startMockServer, type MockServerHandle } from "../src/index.js";

let mock: MockServerHandle | undefined;
afterEach(async () => {
  await mock?.close();
  mock = undefined;
});

describe("scripts planifiés de l'Atelier (mock)", () => {
  it("éteint : 404 ; posé : liste, pause, reprise, retour arrière, retrait ; 409 hors état ; code lisible (jeton local)", async () => {
    const m = await startMockServer({ port: 0, seed: false, speed: 0.01, configDir: await mkdtemp(join(tmpdir(), "nokker-mock-atelier-")) });
    mock = m;
    const owner = new NokkerClient({ baseUrl: m.url, token: m.localToken! });
    await expect(owner.listAtelierScripts()).rejects.toMatchObject({ status: 404 });
    await fetch(`${m.url}/v1/dev/atelier-scripts`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    const rows = await owner.listAtelierScripts();
    expect(rows.map((r) => r.state)).toEqual(["active", "broken"]);
    expect(rows[1]!.pending?.draft_id).toMatch(/^ad_/);
    const id = rows[0]!.id;
    expect((await owner.atelierScriptAction(id, "pause")).state).toBe("paused");
    await expect(owner.atelierScriptAction(id, "pause")).rejects.toMatchObject({ status: 409 });
    expect((await owner.atelierScriptAction(id, "resume")).state).toBe("active");
    expect((await owner.atelierScriptAction(id, "rollback")).version).toBe(1);
    await expect(owner.atelierScriptAction(id, "rollback")).rejects.toBeInstanceOf(NokkerApiError);
    expect((await owner.getAtelierScriptCode(id)).files["main.py"]).toContain("onerror");
    expect((await owner.atelierScriptAction(id, "remove")).state).toBe("removed");
  });
});

describe("capacité « atelier » (mock)", () => {
  it("absente tant que l'Atelier est éteint, annoncée une fois allumé (jamais « false »)", async () => {
    process.env.MOCK_CAPABILITIES = "1";
    try {
      const m = await startMockServer({ port: 0, seed: false, speed: 0.01, configDir: await mkdtemp(join(tmpdir(), "nokker-mock-atelier-")) });
      mock = m;
      const owner = new NokkerClient({ baseUrl: m.url, token: m.localToken! });
      const before = await owner.getCapabilities();
      expect("atelier" in before.features).toBe(false);
      await fetch(`${m.url}/v1/dev/atelier-scripts`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      expect((await owner.getCapabilities()).features["atelier"]).toBe(true);
    } finally {
      delete process.env.MOCK_CAPABILITIES;
    }
  });
});
