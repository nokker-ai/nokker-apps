import { describe, expect, it } from "vitest";
import { NokkerClient } from "../src/index.js";
import { isCrossOrigin } from "../src/client.js";

/** `X-Nokker-Surface` part sur TOUTES les requêtes (lecture, écriture, chat, voix) : sans lui le noyau traite l'appelant comme un script. */
function recorder(baseUrl = "http://x"): { client: (surface?: "web" | "pwa") => NokkerClient; seen: Array<{ url: string; method: string; surface: string | undefined }> } {
  const seen: Array<{ url: string; method: string; surface: string | undefined }> = [];
  const fetchImpl = (async (url: string, init: { method?: string; headers?: Record<string, string> } = {}) => {
    seen.push({ url, method: init.method ?? "GET", surface: init.headers?.["X-Nokker-Surface"] });
    return new Response(JSON.stringify({ lang: "fr", lang_is_default: false, email: "a@b.c" }), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as unknown as typeof fetch;
  return { seen, client: (surface) => new NokkerClient({ baseUrl, token: "t", fetchImpl, ...(surface ? { surface } : {}) }) };
}

describe("X-Nokker-Surface sur toutes les requêtes", () => {
  it("lectures, écritures et voix portent la surface (web ou pwa)", async () => {
    for (const surface of ["web", "pwa"] as const) {
      const r = recorder();
      const c = r.client(surface);
      await c.getAccount();
      await c.setAccountLang("de");
      await c.getFirstSteps().catch(() => undefined);
      await c.listFiles().catch(() => undefined);
      await c.speechStream("th_1", 0, {}).catch(() => undefined);
      expect(r.seen.length).toBeGreaterThanOrEqual(4);
      for (const q of r.seen) expect(q.surface, `${q.method} ${q.url}`).toBe(surface);
    }
  });
  it("sans surface déclarée : aucun en-tête inventé", async () => {
    const r = recorder();
    await r.client().getAccount();
    expect(r.seen[0]!.surface).toBeUndefined();
  });
  it("la langue du compte accepte fr, en, de, it", async () => {
    const r = recorder();
    for (const l of ["fr", "en", "de", "it"] as const) await r.client("web").setAccountLang(l);
    expect(r.seen.map((q) => q.method)).toEqual(["PATCH", "PATCH", "PATCH", "PATCH"]);
  });
});

describe("autre origine (passerelle d'une machine liée) : pas de pré-vol CORS de plus", () => {
  const g = globalThis as { location?: { origin: string } };
  it("isCrossOrigin : seulement une adresse absolue d'une autre origine que la page", () => {
    expect(isCrossOrigin("https://abc.nokker.app", "https://app.nokker.ai")).toBe(true);
    expect(isCrossOrigin("https://app.nokker.ai", "https://app.nokker.ai")).toBe(false);
    expect(isCrossOrigin("", "https://app.nokker.ai")).toBe(false);
    expect(isCrossOrigin("/api", "https://app.nokker.ai")).toBe(false);
    expect(isCrossOrigin("https://abc.nokker.app", undefined)).toBe(false); // hors navigateur (CLI, éditeur) : pas de CORS
  });
  it("même origine : toutes les requêtes ; autre origine : le chat seulement", async () => {
    g.location = { origin: "https://app.nokker.ai" };
    try {
      const same = recorder("https://app.nokker.ai");
      await same.client("web").getAccount();
      await same.client("web").listFiles().catch(() => undefined);
      for (const q of same.seen) expect(q.surface).toBe("web");

      const cross = recorder("https://abc.nokker.app");
      const c = cross.client("web");
      await c.getAccount();
      await c.listFiles().catch(() => undefined);
      await c.streamChatCompletion("th_1", [{ role: "user", content: "salut" }], () => undefined).catch(() => undefined);
      const bySurface = cross.seen.map((q) => [q.url.replace("https://abc.nokker.app", ""), q.surface]);
      for (const [url, surface] of bySurface) expect(surface, String(url)).toBe(url === "/v1/chat/completions" ? "web" : undefined);
      expect(bySurface.some(([u]) => u === "/v1/chat/completions")).toBe(true);
    } finally {
      delete g.location;
    }
  });
});
