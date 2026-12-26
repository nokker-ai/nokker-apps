import { describe, expect, it } from "vitest";
import { KNOWN_KINDS_HEADER, NokkerClient } from "@nokker-apps/sdk";
import { bubbleLabel } from "@nokker-apps/brand";
import { isIos } from "../src/bubbles/FileOffer.js";

describe("bulle fichier : négociation des kinds et détection d'iOS", () => {
  it("le client annonce « file » (une seule source : BUBBLE_KINDS) sur les lectures de fil et de bulles", async () => {
    expect(KNOWN_KINDS_HEADER.split(",")).toContain("file");
    const seen: Record<string, string | undefined> = {};
    const fetchImpl = (async (u: string, init?: { headers?: Record<string, string> }) => {
      seen[u.replace("http://x", "")] = init?.headers?.["X-Nokker-Kinds"];
      return { ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => ([]), text: async () => "[]" };
    }) as never;
    const c = new NokkerClient({ baseUrl: "http://x", token: "t", fetchImpl });
    await c.getThread("th_1").catch(() => {});
    await c.listBubbles("th_1").catch(() => {});
    await c.getBubble("bu_1").catch(() => {});
    await c.listFiles().catch(() => {});
    expect(seen["/v1/threads/th_1"]).toBe(KNOWN_KINDS_HEADER);
    expect(seen["/v1/threads/th_1/bubbles"]).toBe(KNOWN_KINDS_HEADER);
    expect(seen["/v1/bubbles/bu_1"]).toBe(KNOWN_KINDS_HEADER);
    expect(seen["/v1/files"]).toBeUndefined(); // pas d'en-tête superflu (CORS) hors lectures de bulles
  });
  it("un client qui ne sait pas tout afficher peut restreindre la liste", async () => {
    let h: string | undefined;
    const fetchImpl = (async (_u: string, init?: { headers?: Record<string, string> }) => {
      h = init?.headers?.["X-Nokker-Kinds"];
      return { ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => ([]), text: async () => "[]" };
    }) as never;
    await new NokkerClient({ baseUrl: "http://x", token: "t", fetchImpl, kinds: ["monitor", "search"] }).listBubbles("th").catch(() => {});
    expect(h).toBe("monitor,search");
  });
  it("iOS : iPhone, iPad, et iPadOS qui se présente en Mac tactile ; pas un Mac ni Android", () => {
    expect(isIos({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)" })).toBe(true);
    expect(isIos({ userAgent: "Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X)" })).toBe(true);
    expect(isIos({ userAgent: "Mozilla/5.0 (Macintosh)", platform: "MacIntel", maxTouchPoints: 5 })).toBe(true);
    expect(isIos({ userAgent: "Mozilla/5.0 (Macintosh)", platform: "MacIntel", maxTouchPoints: 0 })).toBe(false);
    expect(isIos({ userAgent: "Mozilla/5.0 (Linux; Android 14)" })).toBe(false);
  });
  it("libellé de marque", () => {
    expect(bubbleLabel("file")).toBe("File");
    expect(bubbleLabel("file", "fr")).toBe("Fichier");
  });
});
