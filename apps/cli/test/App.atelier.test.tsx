/** Rendu Ink de l'App contre le mock : /scripts (Atelier) et /steer (anglais par défaut). */
import React from "react";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { render } from "ink-testing-library";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockServer, type MockServerHandle } from "@nokker-apps/mock-server";
import { App } from "../src/ui/App.js";
import { helpText } from "../src/commands.js";
import { frameHas } from "./frame.js";

let dir: string;
let work: string;
let mock: MockServerHandle;
const keep = process.env.NOKKER_CONFIG_DIR_OVERRIDE;
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
async function type(r: ReturnType<typeof render>, text: string): Promise<void> {
  await wait(100);
  r.stdin.write(text);
  await wait(150);
  r.stdin.write("\r");
}

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "nokker-cli-atelier-"));
  work = await mkdtemp(join(tmpdir(), "nokker-cli-atelier-work-"));
  process.env.NOKKER_CONFIG_DIR_OVERRIDE = dir;
  mock = await startMockServer({ port: 0, seed: false, speed: 0.05 });
});
afterAll(async () => {
  await mock.close();
  if (keep === undefined) delete process.env.NOKKER_CONFIG_DIR_OVERRIDE;
  else process.env.NOKKER_CONFIG_DIR_OVERRIDE = keep;
  await rm(dir, { recursive: true, force: true });
  await rm(work, { recursive: true, force: true });
});

describe("/scripts et /steer", () => {
  it("Atelier éteint (404) dit une fois ; liste, pause, retrait avec confirmation (n garde, y retire) ; /steer sans tour renvoie vers un message normal", async () => {
    const root = join(work, "r");
    await mkdir(join(root, ".git"), { recursive: true });
    const r = render(<App baseUrl={mock.url} cwd={root} />);
    await frameHas(r, "/help for the commands.");
    await type(r, "/scripts");
    await frameHas(r, "The Atelier is off on this machine.");
    await fetch(`${mock.url}/v1/dev/atelier-scripts`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    await type(r, "/scripts");
    await frameHas(r, "Scheduled scripts:");
    expect(r.lastFrame()).toContain("Veille prix Pixel");
    expect(r.lastFrame()).toContain("Veille météo");
    expect(r.lastFrame()).toContain("to approve");
    await type(r, "/scripts pause pixel");
    await frameHas(r, "✓ Veille prix Pixel: paused.");
    await type(r, "/scripts remove pixel");
    await frameHas(r, "Remove this script? It will stop running.");
    await wait(700);
    r.stdin.write("n");
    await frameHas(r, "Kept: Veille prix Pixel.");
    await type(r, "/scripts remove pixel");
    await frameHas(r, "Remove this script? It will stop running.");
    await wait(700);
    r.stdin.write("y");
    await frameHas(r, "✓ Veille prix Pixel: removed.");
    await type(r, "/scripts veille");
    await frameHas(r, "Veille météo");
    await type(r, "/steer plus vite");
    await frameHas(r, "No turn is running: send a normal message instead.");
    r.unmount();
    expect(helpText()).toContain("/steer <instruction>");
    expect(helpText()).toContain("Give an instruction to the running task, taken at the next step");
    expect(helpText()).toContain("/scripts [pause|resume|run|rollback|remove <id|name>]");
  }, 60_000);
});
