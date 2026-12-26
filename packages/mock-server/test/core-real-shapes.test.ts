/**
 * Formes RÉELLES du noyau (extraites par un test du noyau, jamais écrites d'après le web) comparées aux ancres de contrat des événements
 * ajoutés ou changés par la rc : `turn.chunk`, `turn.thinking`, `nokker.thinking` (SSE), `attachment.skipped`, `ssh.session` et la fermeture ssh.
 *
 * Fichier : `NOKKER_CORE_SHAPES_FILE=<chemin>` (produit par le noyau ; sans lui, la comparaison est SAUTÉE et le dit : « formes réelles absentes »).
 * Format (celui de `tests/fixtures/client-contract-9.48.json` du noyau, régénéré par `python -m tests.unit.test_client_contract_fixture --write`) :
 *   { events: { "<type>": [{ variant, keys, example }] }, sse: { "nokker.thinking": { keys, nokker_keys, states, … } },
 *     routes: { "<MÉTHODE> <chemin>": [{ variant, status, keys }] } }.
 * Règle : dans les DEUX sens. Toute clé ancrée est dans les clés réelles ; toute clé réelle est ancrée ou fait partie de l'enveloppe commune
 * du type (`thread_id`, `turn_id`). Une clé en trop ou en moins = échec.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

interface Real {
  events?: Record<string, Array<{ variant?: string; keys: string[] }>>;
  sse?: Record<string, { keys: string[]; nokker_keys?: string[]; states?: string[] }>;
  routes?: Record<string, Array<{ variant?: string; status: number; keys: string[] }>>;
}
interface Contract {
  anchors: Record<string, Array<{ keys: string[] }>>;
}
const contract = JSON.parse(readFileSync(new URL("../contract/core-shapes.json", import.meta.url), "utf-8")) as Contract;

/** Clés d'un groupe d'ancres qui sont des clés de la forme (hors jetons de nom ou d'enveloppe listés dans `drop`). */
export function anchoredKeys(group: string | string[], drop: string[] = []): string[] {
  const keys = ([] as string[]).concat(group).flatMap((g) => (contract.anchors[g] ?? []).flatMap((a) => a.keys));
  return [...new Set(keys)].filter((k) => !drop.includes(k)).sort();
}

/** Compare, dans les deux sens, des clés ancrées et des clés réelles ; rend la liste des écarts. */
export function diffKeys(label: string, anchored: string[], real: string[], envelope: string[] = []): string[] {
  const a = new Set(anchored);
  const r = new Set(real);
  const missing = anchored.filter((k) => !r.has(k)).map((k) => `${label} : clé ancrée « ${k} » absente des formes réelles`);
  const extra = real.filter((k) => !a.has(k) && !envelope.includes(k)).map((k) => `${label} : clé réelle « ${k} » non ancrée`);
  return [...missing, ...extra];
}

/** Clés des réponses 200 d'une route (les 401 n'ont que `error`, vérifié à part). */
const ok200 = (v: Array<{ status: number; keys: string[] }> | undefined): string[] | undefined => v?.filter((e) => e.status === 200).flatMap((e) => e.keys);

const ENV = ["thread_id", "turn_id"];
/** Ce que chaque groupe d'ancres doit retrouver dans le fichier réel. `drop` : jetons d'ancre qui ne sont pas des clés de la forme. */
export const CHECKS: Array<{ label: string; group: string | string[]; drop?: string[]; real: (r: Real) => string[] | undefined; envelope?: string[] }> = [
  { label: "turn.chunk", group: "event_turn_chunk", envelope: ENV, real: (r) => r.events?.["turn.chunk"]?.flatMap((e) => e.keys) },
  { label: "turn.thinking", group: "event_turn_thinking", envelope: ENV, real: (r) => r.events?.["turn.thinking"]?.flatMap((e) => e.keys) },
  { label: "attachment.skipped", group: "event_attachment_skipped", drop: ["no_vision", "too_small", "unreadable"], real: (r) => r.events?.["attachment.skipped"]?.flatMap((e) => e.keys) },
  { label: "ssh.session", group: "event_ssh_session", drop: ["ssh.session"], real: (r) => r.events?.["ssh.session"]?.flatMap((e) => e.keys) },
  // `nokker.thinking` : l'ancre porte le conteneur `thinking` et ses clés ; le fichier réel ne liste que celles du conteneur.
  { label: "nokker.thinking (SSE)", group: "sse_nokker_thinking", drop: ["thinking"], real: (r) => r.sse?.["nokker.thinking"]?.keys },
  // Lecture : `open`, `thread_id` + la vue de l'événement (hosts, until, used, max) ; `open:false` n'a que `open`.
  { label: "GET /v1/threads/{id}/ssh-session", group: ["ssh_session_read", "event_ssh_session"], drop: ["ssh.session", "error", "message", "state"], real: (r) => ok200(r.routes?.["GET /v1/threads/{id}/ssh-session"]) },
  { label: "POST /v1/threads/{id}/ssh-session/close", group: "ssh_session_close", drop: ["error", "message"], real: (r) => ok200(r.routes?.["POST /v1/threads/{id}/ssh-session/close"]) },
];

/** Couverture des variantes (raisons, états) et des réponses 401 : ce que le fichier réel doit AUSSI montrer. */
export function coverage(real: Real): string[] {
  const out: string[] = [];
  const variants = (t: string): string[] => (real.events?.[t] ?? []).map((e) => e.variant ?? "");
  for (const r of ["no_vision", "too_small", "unreadable"]) if (!variants("attachment.skipped").includes(r)) out.push(`attachment.skipped : variante « ${r} » absente du fichier réel`);
  for (const r of ["opened", "closed", "expired"]) if (!variants("ssh.session").includes(r)) out.push(`ssh.session : variante « ${r} » absente du fichier réel`);
  const st = real.sse?.["nokker.thinking"];
  if (st && !(st.states ?? []).includes("start")) out.push("nokker.thinking : état « start » absent");
  if (st && !(st.nokker_keys ?? []).includes("thinking")) out.push("nokker.thinking : le conteneur `nokker.thinking` n'est pas celui du fichier réel");
  for (const route of ["GET /v1/threads/{id}/ssh-session", "POST /v1/threads/{id}/ssh-session/close"]) {
    const u = (real.routes?.[route] ?? []).find((e) => e.status === 401);
    if (!u || !u.keys.includes("error")) out.push(`${route} : réponse 401 « jeton local requis » absente du fichier réel`);
  }
  return out;
}

export function compare(real: Real): string[] {
  return [...coverage(real), ...CHECKS.flatMap((c) => {
    const got = c.real(real);
    if (!got) return [`${c.label} : absent du fichier de formes réelles`];
    return diffKeys(c.label, anchoredKeys(c.group, c.drop), [...new Set(got)], c.envelope);
  })];
}

describe("comparateur (sans noyau) : détecte une clé en trop ou en moins", () => {
  const ok: Real = {
    events: {
      "turn.chunk": [{ variant: "text", keys: ["thread_id", "turn_id", "seq", "call_index", "text"] }, { variant: "reset", keys: ["thread_id", "turn_id", "seq", "call_index", "reset"] }],
      "turn.thinking": [{ variant: "start", keys: ["thread_id", "turn_id", "call_index", "state"] }],
      "attachment.skipped": ["no_vision", "too_small", "unreadable"].map((variant) => ({ variant, keys: ["thread_id", "turn_id", "count", "reason"] })),
      "ssh.session": ["opened", "closed", "expired"].map((variant) => ({ variant, keys: ["thread_id", "state", "hosts", "until", "used", "max"] })),
    },
    sse: { "nokker.thinking": { keys: ["state", "call_index"], nokker_keys: ["thinking"], states: ["start", "end"] } },
    routes: {
      "POST /v1/threads/{id}/ssh-session/close": [{ variant: "closed", status: 200, keys: ["closed", "used"] }, { variant: "no_token", status: 401, keys: ["error"] }],
      "GET /v1/threads/{id}/ssh-session": [{ variant: "open", status: 200, keys: ["open", "thread_id", "hosts", "until", "used", "max"] }, { variant: "closed", status: 200, keys: ["open"] }, { variant: "no_token", status: 401, keys: ["error"] }],
    },
  };
  it("les formes attendues passent", () => expect(compare(ok)).toEqual([]));
  it("une clé en trop dans le réel est signalée", () => {
    const bad = structuredClone(ok);
    bad.events!["turn.thinking"]![0]!.keys.push("content");
    expect(compare(bad).join("\n")).toMatch(/turn\.thinking : clé réelle « content » non ancrée/);
  });
  it("une clé ancrée absente du réel est signalée", () => {
    const bad = structuredClone(ok);
    bad.routes!["POST /v1/threads/{id}/ssh-session/close"]![0]!.keys = ["closed"];
    expect(compare(bad).join("\n")).toMatch(/clé ancrée « used » absente/);
  });
  it("une forme absente du fichier est signalée", () => {
    expect(compare({ events: {} }).filter((x) => /absent du fichier de formes réelles/.test(x)).length).toBe(CHECKS.length);
  });
});

// Le fichier réel : NOKKER_CORE_SHAPES_FILE, sinon (avec NOKKER_CORE_DIR) celui du noyau à NOKKER_CORE_REF (ou à la branche du contrat).
const FIXTURE = "tests/fixtures/client-contract-9.48.json";
function loadReal(): Real | null {
  const file = process.env.NOKKER_CORE_SHAPES_FILE;
  if (file) return JSON.parse(readFileSync(file, "utf-8")) as Real;
  const dir = process.env.NOKKER_CORE_DIR;
  if (!dir) return null;
  const ref = process.env.NOKKER_CORE_REF || (JSON.parse(readFileSync(new URL("../contract/core-shapes.json", import.meta.url), "utf-8")) as { core_branch: string }).core_branch;
  return JSON.parse(execFileSync("git", ["-C", dir, "show", `${ref}:${FIXTURE}`], { encoding: "utf-8", maxBuffer: 16 << 20 })) as Real;
}
const real = loadReal();
if (!real) console.warn("core-real-shapes : formes réelles absentes (NOKKER_CORE_SHAPES_FILE / NOKKER_CORE_DIR non posés) : comparaison sautée");
describe.skipIf(!real)("formes RÉELLES du noyau ↔ ancres", () => {
  it("les ancres des événements de la rc collent aux formes extraites du noyau", () => {
    expect(compare(real!)).toEqual([]);
  });
});
