import { describe, expect, it } from "vitest";
import { PROBE_DELAYS_MS, PROBE_MAX_REQUESTS, probeCodeSessions } from "../src/code/probe.js";

const err = (status: number) => Object.assign(new Error(`HTTP ${status}`), { status });
const noSleep = (log: number[]) => async (ms: number) => void log.push(ms);

describe("sonde de la vue Code : reprise bornée, jamais une boucle", () => {
  it("la reprise est de 1,5 s puis 3 s : 3 requêtes au plus", () => {
    expect(PROBE_DELAYS_MS).toEqual([1500, 3000]);
    expect(PROBE_MAX_REQUESTS).toBe(3);
  });
  it("une première sonde avortée (erreur réseau) : la vue Code apparaît quand même à la reprise", async () => {
    let n = 0;
    const waits: number[] = [];
    const r = await probeCodeSessions(async () => { if (n++ === 0) throw new TypeError("Failed to fetch"); return { sessions: [] }; }, { sleep: noSleep(waits) });
    expect(r).toBe("present");
    expect(n).toBe(2);
    expect(waits).toEqual([1500]);
  });
  it("5xx puis 429 puis succès : délai croissant 1,5 s puis 3 s", async () => {
    const seq = [err(503), err(429)];
    let n = 0;
    const waits: number[] = [];
    const r = await probeCodeSessions(async () => { n++; const e = seq.shift(); if (e) throw e; return {}; }, { sleep: noSleep(waits) });
    expect(r).toBe("present");
    expect(waits).toEqual([1500, 3000]);
    expect(n).toBe(3);
  });
  it("sonde TOUJOURS en erreur : exactement 3 requêtes, puis arrêt « inconnu » (on ne conclut pas)", async () => {
    let n = 0;
    const waits: number[] = [];
    const r = await probeCodeSessions(async () => { n++; throw new TypeError("Failed to fetch"); }, { sleep: noSleep(waits) });
    expect(r).toBe("unknown");
    expect(n).toBe(PROBE_MAX_REQUESTS);
    expect(waits).toEqual([1500, 3000]);
  });
  it("« absent » SEULEMENT sur 403/404, sans reprise ; 401/500 ne concluent pas", async () => {
    for (const st of [403, 404]) {
      let n = 0;
      expect(await probeCodeSessions(async () => { n++; throw err(st); }, { sleep: noSleep([]) })).toBe("absent");
      expect(n).toBe(1);
    }
    for (const st of [401, 500]) expect(await probeCodeSessions(async () => { throw err(st); }, { sleep: noSleep([]) })).toBe("unknown");
  });
  it("page quittée (live=false) pendant l'attente : arrêt sans nouvelle requête", async () => {
    let n = 0;
    let alive = true;
    const r = await probeCodeSessions(async () => { n++; throw new TypeError("x"); }, { sleep: async () => void (alive = false), live: () => alive });
    expect(r).toBe("unknown");
    expect(n).toBe(1);
  });
});
