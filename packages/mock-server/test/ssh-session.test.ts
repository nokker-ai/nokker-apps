import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startMockServer, type MockServerHandle } from "../src/index.js";

let mock: MockServerHandle;
const keep = process.env.MOCK_SSH_SESSION;
beforeAll(async () => {
  process.env.MOCK_SSH_SESSION = "1";
  mock = await startMockServer({ port: 0, seed: false });
});
afterAll(async () => {
  await mock.close();
  if (keep === undefined) delete process.env.MOCK_SSH_SESSION;
  else process.env.MOCK_SSH_SESSION = keep;
});

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${mock.url}${path}`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer x", ...headers }, body: JSON.stringify(body) });

const get = (path: string, headers: Record<string, string> = {}) => fetch(`${mock.url}${path}`, { headers: { Authorization: "Bearer x", ...headers } });

describe("mock : fenêtre de diagnostic ssh", () => {
  it("relecture : {open:false} sans fenêtre, {open:true, hosts, until, used, max} avec ; 401 pour un non-propriétaire", async () => {
    expect(await (await get("/v1/threads/th_r/ssh-session")).json()).toEqual({ open: false });
    await post("/v1/dev/ssh-session", { thread_id: "th_r", hosts: ["db-1"], used: 2, max: 50 });
    const v = (await (await get("/v1/threads/th_r/ssh-session")).json()) as Record<string, unknown>;
    expect(v).toMatchObject({ open: true, thread_id: "th_r", hosts: ["db-1"], used: 2, max: 50 });
    expect(Date.parse(String(v.until))).toBeGreaterThan(Date.now());
    expect((await get("/v1/threads/th_r/ssh-session", { "x-mock-not-owner": "1" })).status).toBe(401);
    await post("/v1/threads/th_r/ssh-session/close", {});
    expect(await (await get("/v1/threads/th_r/ssh-session")).json()).toEqual({ open: false });
  });
  it("la route de test ouvre, « Fermer » ferme (200 {closed, used}) ; une 2e fois : closed false", async () => {
    expect((await post("/v1/dev/ssh-session", { thread_id: "th_x", used: 4 })).status).toBe(200);
    const r = await post("/v1/threads/th_x/ssh-session/close", {});
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ closed: true, used: 4 });
    expect(await (await post("/v1/threads/th_x/ssh-session/close", {})).json()).toEqual({ closed: false, used: 0 });
  });
  it("non-propriétaire : 401 « jeton local requis », la fenêtre reste ouverte", async () => {
    await post("/v1/dev/ssh-session", { thread_id: "th_y" });
    const r = await post("/v1/threads/th_y/ssh-session/close", {}, { "x-mock-not-owner": "1" });
    expect(r.status).toBe(401);
    expect(((await r.json()) as { error: { message: string } }).error.message).toBe("jeton local requis");
    expect(await (await post("/v1/threads/th_y/ssh-session/close", {})).json()).toMatchObject({ closed: true });
  });
});
