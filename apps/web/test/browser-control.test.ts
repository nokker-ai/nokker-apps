import { describe, expect, it } from "vitest";
import { BUBBLE_KINDS, KNOWN_KINDS_HEADER, summarizeState, renderBubbleForContext, type Bubble } from "@nokker-apps/sdk";
import { linkExpired } from "../src/bubbles/BrowserControl.js";

const TOKEN = "tkSECRET1234";
const bubble = (state: Record<string, unknown>): Bubble =>
  ({ id: "bb_1", thread_id: "th_1", kind: "browser_control", title: "Prendre la main sur shop.example", status: "working", state, actions: [], created_by: "x", created_at: "", updated_at: "", closed_at: null, version: 1 }) as unknown as Bubble;

describe("Prendre la main (browser_control)", () => {
  it("le kind est annoncé dans X-Nokker-Kinds (kind négocié : sans lui, bulle notify de repli sans lien)", () => {
    expect(BUBBLE_KINDS).toContain("browser_control");
    expect(KNOWN_KINDS_HEADER.split(",")).toContain("browser_control");
  });
  it("le lien de l'écran est un identifiant : jamais dans le résumé de l'état ni dans le contexte rendu", () => {
    const b = bubble({ control_id: "ctl_1", state: "waiting", reason: "captcha", mode: "control", url_host: "shop.example", screen_url: `https://app.nokker.ai/browser/${TOKEN}`, expires_at: "2026-12-07T20:00:00Z" });
    expect(summarizeState(b)).toContain("shop.example");
    expect(summarizeState(b)).not.toContain(TOKEN);
    expect(renderBubbleForContext(b, "Général")).not.toContain(TOKEN);
  });
  it("lien expiré : passé expires_at seulement ; sans expires_at, jamais", () => {
    const now = Date.parse("2026-12-07T20:00:00Z");
    expect(linkExpired({ expires_at: "2026-12-07T19:59:59Z" }, now)).toBe(true);
    expect(linkExpired({ expires_at: "2026-12-07T20:15:00Z" }, now)).toBe(false);
    expect(linkExpired({}, now)).toBe(false);
  });
});

describe("Mémoire de session (episode)", () => {
  const ep = { id: "bu_1", thread_id: "th_1", kind: "episode", title: "Où j'en suis ?", status: "done", state: { episode_id: "ep_1", title: "Où j'en suis ?", summary: "Trois étapes restent.", turns: 3 }, actions: [{ id: "reload", label: "Recharger dans le contexte", primary: true }, { id: "archive", label: "Archiver" }], created_by: "nina", created_at: "", updated_at: "", closed_at: null, version: 1 } as unknown as Bubble;
  it("le kind est annoncé, étiqueté et résumé (plus de « type non géré »)", async () => {
    const { bubbleLabel, statusLabel } = await import("../src/bubbles/kinds.js");
    expect(BUBBLE_KINDS).toContain("episode");
    expect(KNOWN_KINDS_HEADER.split(",")).toContain("episode");
    expect(bubbleLabel("episode")).not.toBe(bubbleLabel("inconnu"));
    expect(statusLabel(ep, 0)).toContain("3");
    expect(summarizeState(ep)).toContain("Où j'en suis ?");
  });
});

describe("Flux de tâche (task)", () => {
  const tk = { id: "bu_2", thread_id: "th_1", kind: "task", title: "Ranger le bureau", status: "working", state: { task_id: "tk_1", source: "desktop", title: "Ranger le bureau", status: "running", steps: [{ id: "s1", label: "Lire la fenêtre", state: "done" }, { id: "s2", label: "Cliquer : Enregistrer", state: "running" }], folded: 0, revision: 2 }, actions: [], created_by: "nina", created_at: "", updated_at: "", closed_at: null, version: 2 } as unknown as Bubble;
  it("le kind est annoncé, étiqueté et résumé", async () => {
    const { bubbleLabel, statusLabel } = await import("../src/bubbles/kinds.js");
    expect(BUBBLE_KINDS).toContain("task");
    expect(KNOWN_KINDS_HEADER.split(",")).toContain("task");
    expect(bubbleLabel("task")).not.toBe(bubbleLabel("inconnu"));
    expect(statusLabel(tk, 0)).not.toBe("working");
    expect(summarizeState(tk)).toContain("Ranger le bureau");
    expect(summarizeState(tk)).toContain("2 étapes");
  });
  it("Arrête/Guide actifs seulement tant que la tâche tourne ou attend", async () => {
    const { taskLive } = await import("../src/bubbles/TaskBody.js");
    expect(["running", "waiting"].every((s) => taskLive(s as never))).toBe(true);
    expect(["done", "stopped", "failed"].some((s) => taskLive(s as never))).toBe(false);
  });
});
