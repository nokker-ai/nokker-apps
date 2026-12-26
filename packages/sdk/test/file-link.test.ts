import { describe, expect, it } from "vitest";
import { NokkerClient } from "../src/client.js";
import type { FetchLike, ResponseLike } from "../src/events.js";

function jsonResponse(status: number, obj: unknown): ResponseLike {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  return { ok: status < 400, status, body: { async *[Symbol.asyncIterator]() { yield bytes; } } };
}

describe("fileLink (contrat du noyau : Files.link rend {path, expires_in})", () => {
  it("reconstruit l'URL absolue depuis `path`", async () => {
    const fetchImpl: FetchLike = async () => jsonResponse(200, { path: "/v1/files/fl_0123456789abcdef?t=1.YQ.sig", expires_in: 120 });
    const c = new NokkerClient({ baseUrl: "https://api.example", token: "t", fetchImpl });
    await expect(c.fileLink("fl_0123456789abcdef")).resolves.toEqual({ url: "https://api.example/v1/files/fl_0123456789abcdef?t=1.YQ.sig", expires_in: 120 });
  });

  it("réponse sans chemin : erreur, jamais une URL « undefined »", async () => {
    const fetchImpl: FetchLike = async () => jsonResponse(200, { expires_in: 120 });
    const c = new NokkerClient({ baseUrl: "https://api.example", token: "t", fetchImpl });
    await expect(c.fileLink("fl_0123456789abcdef")).rejects.toThrow();
  });
});
