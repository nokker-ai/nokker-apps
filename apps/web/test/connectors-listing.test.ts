import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NokkerApiError, type NokkerClient } from "@nokker-apps/sdk";
import { CONNECTORS_TTL_MS, forgetConnectors, listConnectorsCached, listConnectorsMultiCached } from "../src/connectors/listing.js";

/** Faux client : compte les lectures de GET /v1/connectors. */
function fake(): { client: NokkerClient; reads: () => number; failWith: (e: unknown) => void } {
  let n = 0;
  let err: unknown = null;
  const read = async () => {
    n++;
    if (err) throw err;
    return { connectors: [], presets: {} };
  };
  const client = { listConnectors: read, listConnectorsMulti: read } as unknown as NokkerClient;
  return { client, reads: () => n, failWith: (e) => (err = e) };
}

describe("lecture gardée de GET /v1/connectors", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("une lecture, même si l'effet se relance 200 fois", async () => {
    const f = fake();
    for (let i = 0; i < 200; i++) await listConnectorsCached(f.client);
    expect(f.reads()).toBe(1);
  });

  it("au plus une lecture toutes les 30 s", async () => {
    const f = fake();
    await listConnectorsMultiCached(f.client);
    vi.advanceTimersByTime(CONNECTORS_TTL_MS - 1);
    await listConnectorsMultiCached(f.client);
    expect(f.reads()).toBe(1);
    vi.advanceTimersByTime(2);
    await listConnectorsMultiCached(f.client);
    expect(f.reads()).toBe(2);
  });

  it("une action de la personne force la lecture", async () => {
    const f = fake();
    await listConnectorsCached(f.client);
    await listConnectorsCached(f.client, true);
    expect(f.reads()).toBe(2);
  });

  it("deux appels en même temps partagent une seule lecture", async () => {
    const f = fake();
    await Promise.all([listConnectorsCached(f.client), listConnectorsCached(f.client), listConnectorsCached(f.client)]);
    expect(f.reads()).toBe(1);
  });

  it("un échec est gardé aussi : un noyau qui refuse n'est pas martelé", async () => {
    const f = fake();
    f.failWith(new NokkerApiError("/v1/connectors → 403", 403, { error: { message: "forbidden" } }));
    for (let i = 0; i < 20; i++) await expect(listConnectorsCached(f.client)).rejects.toBeInstanceOf(NokkerApiError);
    expect(f.reads()).toBe(1);
  });

  it("forgetConnectors et deux clients : rien n'est partagé à tort", async () => {
    const a = fake();
    const b = fake();
    await listConnectorsCached(a.client);
    await listConnectorsCached(b.client);
    expect([a.reads(), b.reads()]).toEqual([1, 1]);
    forgetConnectors(a.client);
    await listConnectorsCached(a.client);
    expect(a.reads()).toBe(2);
  });
});
