import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { notifyFromOpenThread, notifySender } from "../src/notify/model.js";
import { mirrorOf } from "../src/sessions/origins.js";

const M = "mc_a07e09d834064eab";
const MIRROR = `tn_2c412ba88e35:lokkal-${M}-th_2e36e0529b5f4ddc`;

describe("notification « session terminée » d'une machine", () => {
  it("l'id composé tenant:lokkal-<machine>-<fil> se résout en machine + fil", () => {
    expect(mirrorOf(MIRROR)).toEqual({ machine: M, thread: "th_2e36e0529b5f4ddc" });
    expect(mirrorOf(`lokkal-${M}-th_2e36e0529b5f4ddc`)).toEqual({ machine: M, thread: "th_2e36e0529b5f4ddc" });
    expect(mirrorOf("tn_2c412ba88e35:th_cc627ed24e1d")).toBeNull();
  });
  it("masquée dans le fil ouvert (machine ou copie du miroir), affichée pour un autre fil", () => {
    expect(notifyFromOpenThread(MIRROR, "th_2e36e0529b5f4ddc", M)).toBe(true);
    expect(notifyFromOpenThread(MIRROR, `lokkal-${M}-th_2e36e0529b5f4ddc`, "cloud")).toBe(true);
    expect(notifyFromOpenThread(MIRROR, "th_autre", M)).toBe(false);
    expect(notifyFromOpenThread(MIRROR, "th_2e36e0529b5f4ddc", "cloud")).toBe(false);
    expect(notifyFromOpenThread(MIRROR, null, "cloud")).toBe(false);
    expect(notifyFromOpenThread("th_x", "th_x", "cloud")).toBe(true);
  });
  it("titre : l'émetteur, pas le texte de la notification collé au gabarit", () => {
    expect(notifySender("ma-machine", "MA-MACHINE: your session is done")).toBe("ma-machine");
    expect(notifySender("", "MA-MACHINE: your session is done")).toBe("MA-MACHINE");
    expect(notifySender(undefined, "Infra")).toBe("Infra");
  });
  it("« Aller à la session » ouvre le fil sur la machine, jamais selectThread d'un id composé", () => {
    const st = readFileSync(join(__dirname, "..", "src", "store.ts"), "utf8");
    expect(st).toMatch(/const mirror = mirrorOf\(b\.state\.from_thread\);\s+if \(mirror\) window\.dispatchEvent/);
    expect(readFileSync(join(__dirname, "..", "src", "App.tsx"), "utf8")).toContain("addEventListener(OPEN_REMOTE_EVENT");
  });
});
