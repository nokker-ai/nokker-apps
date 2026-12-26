import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NokkerClient } from "@nokker-apps/sdk";
import { startMockServer, type MockServerHandle } from "../src/index.js";

let mock: MockServerHandle | undefined;
const MC = "mc_0123456789abcdef";
beforeEach(() => {
  process.env.MOCK_LOCAL_FILES = "1";
  process.env.MOCK_CAPABILITIES = "1";
});
afterEach(async () => {
  delete process.env.MOCK_LOCAL_FILES;
  delete process.env.MOCK_CAPABILITIES;
  await mock?.close();
  mock = undefined;
});

async function dev(url: string, path: string, body: unknown): Promise<Record<string, unknown>> {
  const r = await fetch(`${url}${path}`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer x" }, body: JSON.stringify(body) });
  return (await r.json()) as Record<string, unknown>;
}

describe("mock : fichiers de la machine (MOCK_LOCAL_FILES=1)", () => {
  it("éteint : 404 et capacité fausse", async () => {
    delete process.env.MOCK_LOCAL_FILES;
    mock = await startMockServer({ speed: 0.01, seed: false });
    const c = new NokkerClient({ baseUrl: mock.url });
    await c.demoSessionMockExtension();
    await expect(c.listMachineFiles(null)).rejects.toMatchObject({ status: 404 });
    expect((await c.getCapabilities()).features.local_files).toBe(false);
  });

  it("noyau local : jamais de carte ; passerelle : 403 approval_required puis octets après l'accord", async () => {
    mock = await startMockServer({ speed: 0.01, seed: false });
    const c = new NokkerClient({ baseUrl: mock.url });
    await c.demoSessionMockExtension();
    expect((await c.getCapabilities()).features.local_files).toBe(true);
    const t = await c.createThread("t");
    const made = await dev(mock.url, "/v1/dev/local-file-bubble", { name: "livrable.zip", size: 100, thread_id: t.id });
    const id = String(made.file_id);
    expect(id).toMatch(/^lf_[0-9a-f]{16}$/);
    expect((await c.getMachineFile(null, id)).size).toBe(100);
    const refused = await c.getMachineFile(MC, id).catch((e) => e);
    expect([refused.status, refused.code, refused.approvalId]).toEqual([403, "approval_required", made.approval_id]);
    await dev(mock.url, "/v1/dev/local-file-approve", { file_id: id });
    expect((await c.getMachineFile(MC, id)).size).toBe(100);
    const link = await c.machineFileLink(MC, id);
    expect(link.expires_in).toBe(120);
    const list = await c.listMachineFiles(null);
    expect(list.map((f) => f.id)).toContain(id);
  });

  it("scénarios : file_changed, expiré, machine hors ligne", async () => {
    mock = await startMockServer({ speed: 0.01, seed: false });
    const c = new NokkerClient({ baseUrl: mock.url });
    await c.demoSessionMockExtension();
    for (const [scenario, status, code] of [["changed", 410, "file_changed"], ["expired", 410, "expired"], ["offline", 502, "machine_offline"]] as const) {
      const made = await dev(mock.url, "/v1/dev/local-file-bubble", { name: "a.pdf", scenario });
      const e = await c.getMachineFile(MC, String(made.file_id)).catch((x) => x);
      expect([e.status, e.code]).toEqual([status, code]);
    }
  });

  it("dépôt : accepté, type refusé (415), trop gros (413 avec la taille)", async () => {
    mock = await startMockServer({ speed: 0.01, seed: false });
    const c = new NokkerClient({ baseUrl: mock.url });
    await c.demoSessionMockExtension();
    expect((await c.uploadMachineFile(null, new Blob(["abc"]), "a.zip", "th")).upload_id).toMatch(/^lu_/);
    expect(await c.uploadMachineFile(null, new Blob(["abc"]), "a.exe").catch((e) => e.status)).toBe(415);
    const big = await c.uploadMachineFile(MC, new Blob([new Uint8Array(26 * 1024 * 1024)]), "gros.zip").catch((e) => e);
    expect([big.status, big.body.error.size]).toEqual([413, 26 * 1024 * 1024]);
  });
});
