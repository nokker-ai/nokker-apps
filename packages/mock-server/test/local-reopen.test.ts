import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NokkerClient } from "@nokker-apps/sdk";
import { startMockServer, type MockServerHandle } from "../src/index.js";

let mock: MockServerHandle;
let owner: NokkerClient;
let dir: string;
beforeAll(async () => {
  process.env.MOCK_REOPEN = "1";
  dir = await mkdtemp(join(tmpdir(), "nokker-mock-reopen-"));
  mock = await startMockServer({ port: 0, seed: false, speed: 0.01, configDir: dir });
  owner = new NokkerClient({ baseUrl: mock.url, token: mock.localToken! });
});
afterAll(async () => {
  delete process.env.MOCK_REOPEN;
  await mock.close();
  await rm(dir, { recursive: true, force: true });
});
const dev = (path: string, body: unknown = {}): Promise<Response> => fetch(`${mock.url}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

describe("sessions de code à rouvrir (mock)", () => {
  it("après un redémarrage la session est to_reopen ; la réouverture la remet open", async () => {
    const s = await owner.createLocalSession({ cwd: "/work/site" });
    expect((await owner.listLocalSessionsAndRoots()).sessions.find((x) => x.thread_id === s.thread_id)?.state).toBe("open");
    await dev("/v1/dev/local-restart");
    const after = await owner.listLocalSessionsAndRoots();
    expect(after.sessions.find((x) => x.thread_id === s.thread_id)?.state).toBe("to_reopen");
    expect(after.registry).toBe("ok");
    await owner.reopenLocalSession(s.thread_id, s.cwd);
    expect((await owner.listLocalSessionsAndRoots()).sessions.find((x) => x.thread_id === s.thread_id)?.state).toBe("open");
  });
  it("registre illisible", async () => {
    await dev("/v1/dev/local-registry", { unreadable: true });
    expect((await owner.listLocalSessionsAndRoots()).registry).toBe("unreadable");
    await dev("/v1/dev/local-registry", { unreadable: false });
    expect((await owner.listLocalSessionsAndRoots()).registry).toBe("ok");
  });
});
