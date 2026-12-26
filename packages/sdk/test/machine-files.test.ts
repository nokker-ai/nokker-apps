import { describe, expect, it } from "vitest";
import { NokkerApiError, NokkerClient } from "../src/index.js";

const MC = "mc_0123456789abcdef";
function client(reply: (url: string, init?: { method?: string; body?: unknown }) => { status: number; body?: unknown; blob?: string }) {
  const calls: Array<{ url: string; method: string; body: unknown }> = [];
  const fetchImpl = (async (u: string, init?: { method?: string; body?: unknown }) => {
    calls.push({ url: u.replace("http://x", ""), method: init?.method ?? "GET", body: init?.body });
    const r = reply(u.replace("http://x", ""), init);
    const text = r.body === undefined ? "" : JSON.stringify(r.body);
    const bytes = new TextEncoder().encode(text);
    return { ok: r.status < 300, status: r.status, headers: { get: () => "application/json" }, body: { [Symbol.asyncIterator]: async function* () { if (bytes.length) yield bytes; } }, json: async () => r.body, text: async () => text, blob: async () => new Blob([r.blob ?? ""]) };
  }) as never;
  return { c: new NokkerClient({ baseUrl: "http://x", token: "t", fetchImpl }), calls };
}

describe("fichiers de la machine (SDK, FILE-LOCAL.md)", () => {
  it("machineId null : routes du noyau local ; sinon la passerelle de la machine", async () => {
    const { c, calls } = client(() => ({ status: 200, body: { files: [] }, blob: "x" }));
    await c.listMachineFiles(null);
    await c.getMachineFile(null, "lf_1");
    await c.listMachineFiles(MC);
    await c.getMachineFile(MC, "lf_1");
    await c.deleteMachineFile(MC, "lf_1");
    expect(calls.map((x) => `${x.method} ${x.url}`)).toEqual([
      "GET /v1/local/files",
      "GET /v1/local/files/lf_1",
      `GET /v1/link/machines/${MC}/files`,
      `GET /v1/link/machines/${MC}/files/lf_1`,
      `DELETE /v1/link/machines/${MC}/files/lf_1`,
    ]);
  });
  it("le lien signé est rendu en URL absolue", async () => {
    const { c, calls } = client(() => ({ status: 200, body: { path: `/v1/link/machines/${MC}/files/lf_1?t=abc`, expires_in: 120 } }));
    const r = await c.machineFileLink(MC, "lf_1");
    expect(calls[0]).toMatchObject({ method: "POST", url: `/v1/link/machines/${MC}/files/lf_1/link` });
    expect(r.url).toContain("?t=abc");
    expect(r.expires_in).toBe(120);
  });
  it("403 approval_required : l'erreur porte le corps et l'identifiant de la carte ; 410 file_changed garde son code", async () => {
    const { c } = client(() => ({ status: 403, body: { error: { code: "approval_required", approval_id: "ap_7" } } }));
    const e = (await c.getMachineFile(MC, "lf_1").catch((x) => x)) as NokkerApiError;
    expect(e).toBeInstanceOf(NokkerApiError);
    expect([e.status, e.code, e.approvalId]).toEqual([403, "approval_required", "ap_7"]);
    const { c: c2 } = client(() => ({ status: 410, body: { error: { code: "file_changed" } } }));
    expect(((await c2.getMachineFile(null, "lf_1").catch((x) => x)) as NokkerApiError).code).toBe("file_changed");
  });
  it("dépôt multipart sur la bonne route, avec le fil ; 413 garde la taille", async () => {
    const { c, calls } = client(() => ({ status: 201, body: { upload_id: "lu_1", name: "a.zip", size: 3, type: "zip" } }));
    const r = await c.uploadMachineFile(null, new Blob(["abc"]), "a.zip", "th_1");
    expect(r.upload_id).toBe("lu_1");
    expect(calls[0]).toMatchObject({ method: "POST", url: "/v1/local/uploads" });
    expect(calls[0]!.body).toBeInstanceOf(FormData);
    const f = calls[0]!.body as FormData;
    expect(f.get("thread_id")).toBe("th_1");
    expect((f.get("file") as File).name).toBe("a.zip");
    const { c: big } = client(() => ({ status: 413, body: { error: { code: "too_large", size: 31_000_000 } } }));
    const e = (await big.uploadMachineFile(MC, new Blob(["x"]), "gros.zip").catch((x) => x)) as NokkerApiError;
    expect([e.status, (e.body as { error: { size: number } }).error.size]).toEqual([413, 31_000_000]);
  });
});
