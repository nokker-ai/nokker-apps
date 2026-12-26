import { afterEach, describe, expect, it } from "vitest";
import { NokkerApiError, NokkerClient } from "@nokker-apps/sdk";
import { startMockServer, type MockServerHandle } from "../src/index.js";

let mock: MockServerHandle;
afterEach(async () => {
  await mock.close();
});

describe("dernier appareil qui peut approuver", () => {
  it("le retirer sans confirmation : 409 last_deciding_device ; avec confirm : retiré ; un appareil remplaçable part sans question", async () => {
    mock = await startMockServer({ speed: 0.01 });
    const c = new NokkerClient({ baseUrl: mock.url });
    await c.demoSessionMockExtension();
    const post = (path: string, body: unknown) => fetch(`${mock.url}${path}`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${(c as unknown as { token: string }).token}` }, body: JSON.stringify(body) });
    // deux appareils en attente (session : « pending »), confirmés par le TOTP du mock = deux appareils qui décident
    const a = await c.enrollDevice({ name: "a", public_key_spki: "AAAA" });
    const b = await c.enrollDevice({ name: "b", public_key_spki: "BBBB" });
    expect([a.status, b.status]).toEqual(["pending", "pending"]);
    for (const d of [a, b]) expect((await post(`/v1/devices/${d.id}/confirm`, { totp: "000000", user: "alice" })).status).toBe(200);
    await c.deleteDevice(b.id); // a décide encore : pas de question
    const err = await c.deleteDevice(a.id).then(() => null, (e) => e as NokkerApiError);
    expect(err?.status).toBe(409);
    expect((err?.body as { error?: { code?: string } }).error?.code).toBe("last_deciding_device");
    await c.deleteDevice(a.id, { confirm: true });
    expect((await c.listDevices()).some((d) => d.id === a.id)).toBe(false);
  });
});
