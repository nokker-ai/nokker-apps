import { afterEach, describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { knockStore, knockUnsupported } from "../src/knock/controller.js";
import { knockStateText, unsupportedText } from "../src/knock/KnockCard.js";
import { setShellLang, tr } from "../src/i18n/index.js";

afterEach(() => setShellLang(null));
const pub = join(__dirname, "..", "public");
type W = Parameters<typeof knockUnsupported>[0];
const win = (o: Record<string, unknown>): W => ({ isSecureContext: true, navigator: { mediaDevices: { getUserMedia: () => undefined } }, AudioContext: function () {}, AudioWorkletNode: function () {}, ...o }) as unknown as W;

describe("after the knock: invite to type, no voice capture on the web", () => {
  it("toast and pill texts (en keys, fr translations)", () => {
    expect(tr("Type your message")).toBe("Type your message");
    expect(tr("Listening for knocks")).toBe("Listening for knocks");
    setShellLang("fr");
    expect(tr("Type your message")).toBe("Écris ton message");
    expect(tr("Listening for knocks")).toBe("À l'écoute des coups");
  });
  it("App.tsx toasts the invitation, not the bare knock", () => {
    const app = readFileSync(join(__dirname, "..", "src", "App.tsx"), "utf8");
    expect(app).toContain('toast(tr("Type your message"))');
    expect(app).not.toContain('toast(tr("Knock knock knock"))');
  });
});

describe("knock to call (KNOCK.md §7)", () => {
  it("off by default, nothing listening", () => {
    expect(knockStore.get()).toMatchObject({ enabled: false, state: "off", error: null });
  });

  it("says why the browser cannot listen (greyed setting)", () => {
    expect(knockUnsupported(win({}))).toBeNull();
    expect(knockUnsupported(win({ isSecureContext: false }))).toBe("insecure");
    expect(knockUnsupported(win({ navigator: {} }))).toBe("nomedia");
    expect(knockUnsupported(win({ AudioWorkletNode: undefined }))).toBe("noworklet");
    setShellLang("fr");
    expect(unsupportedText("noworklet")).toContain("iOS 14.5");
    expect(knockStateText("listening")).toBe("À l'écoute de trois coups");
  });

  it("the core's module is served as-is, with its weights and the dataset attribution", () => {
    for (const f of ["knock.js", "knock-worklet.js", "cnn.json", "triple.json", "cnn-ATTRIBUTION.csv", "triple-ATTRIBUTION.csv"]) expect(existsSync(join(pub, "knock", f))).toBe(true);
    for (const f of ["cnn-ATTRIBUTION.csv", "triple-ATTRIBUTION.csv"]) expect(readFileSync(join(pub, "knock", f), "utf8")).toMatch(/FSD50K/);
    expect(existsSync(join(pub, "sounds", "nokker-yes.wav"))).toBe(true);
    // The module sends nothing: its only network reads are its two weight files.
    const js = readFileSync(join(pub, "knock", "knock.js"), "utf8");
    expect(js.match(/fetch\(/g)).toHaveLength(2);
    expect(js).not.toMatch(/XMLHttpRequest|sendBeacon|WebSocket/);
  });

  it("coupé en mode nœud maison (pièce commune) : arrêt, aucun démarrage possible, pas de reprise à la sortie", async () => {
    const { startKnock } = await import("../src/knock/controller.js");
    const { applyHomeGuard } = await import("../src/platform/homeGuard.js");
    applyHomeGuard({ home: { on: true } as never });
    expect(knockStore.get()).toMatchObject({ blocked: "home", state: "off" });
    await startKnock(); // un clic sur « Écouter » ne fait rien
    expect(knockStore.get().state).toBe("off");
    applyHomeGuard({ home: { on: false } as never });
    expect(knockStore.get()).toMatchObject({ blocked: null, state: "off" }); // pas de reprise automatique
    applyHomeGuard(null);
    expect(knockStore.get().blocked).toBeNull();
  });
});

