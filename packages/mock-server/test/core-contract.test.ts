/**
 * Contrat noyau ↔ mock (contract/core-shapes.json), né du 06.12 : le mock rendait `{url, expires_in}` pour
 * `POST /v1/files/{id}/link` quand le noyau rend `{path, expires_in}` ; les tests du web passaient contre un contrat
 * inventé et le téléchargement sur iPhone était cassé.
 *
 * 1. Toujours : chaque route du contrat a une sonde ici, la sonde interroge le mock, la réponse a EXACTEMENT les clés du
 *    noyau (ni en moins, ni en plus) et leurs types évidents ; chaque clé de premier niveau est attestée par une ancre.
 * 2. Avec `NOKKER_CORE_DIR=<clone du noyau>` (et `NOKKER_CORE_REF`, défaut : la branche du contrat) : chaque ancre est
 *    toujours dans la source du noyau et nomme ses clés — un noyau qui change une réponse fait échouer ce test, il faut
 *    relire et mettre le contrat (puis le mock) à jour. `pnpm --filter @nokker-apps/mock-server contract:core`.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { afterAll, describe, expect, it } from "vitest";
import { NokkerClient } from "@nokker-apps/sdk";
import { startMockServer, type MockServerHandle } from "../src/index.js";
import { checkAnchor, checkShape, pick, topKeys, type Contract } from "./contract-shape.js";

const contract = JSON.parse(readFileSync(new URL("../contract/core-shapes.json", import.meta.url), "utf-8")) as Contract;

type Boot = { tts?: boolean; household?: "payer" };
type Ctx = { mock: MockServerHandle; client: NokkerClient; call: (method: string, path: string, body?: unknown) => Promise<{ status: number; body: unknown }> };

const booted: MockServerHandle[] = [];
afterAll(async () => {
  await Promise.all(booted.map((m) => m.close()));
});

async function boot(opts: Boot = {}): Promise<Ctx> {
  const mock = await startMockServer({ speed: 0.01, seed: false, tts: opts.tts ?? false, ...(opts.household ? { household: opts.household } : {}) });
  booted.push(mock);
  const client = new NokkerClient({ baseUrl: mock.url });
  await client.demoSessionMockExtension();
  const token = (client as unknown as { token: string }).token;
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await fetch(`${mock.url}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : undefined };
  };
  return { mock, client, call };
}

const json = <T>(r: { body: unknown }): T => r.body as T;

/** Un fil avec un tour qui porte une image ET une pièce texte, plus une bulle `file`. */
async function richThread(x: Ctx): Promise<{ thread: string; fileId: string; bubbleId: string; attId: string }> {
  const thread = (await x.client.createThread("Contrat")).id;
  const png = "iVBORw0KGgo=";
  await x.client.streamChatCompletion(thread, [{ role: "user", content: [{ type: "text", text: "regarde" }, { type: "image_url", image_url: { url: `data:image/png;base64,${png}` } }] }], () => undefined, "nokker", {
    attachments: [{ kind: "text", source: "device_ocr", name: "releve.png", text: "Bonjour", lang: "fr" }],
  });
  const fb = json<{ file_id: string; bubble_id: string }>(await x.call("POST", "/v1/dev/file-bubble", { thread_id: thread, name: "notes.md", content: "# x\n" }));
  const view = json<{ messages: { attachments?: { id: string }[] }[] }>(await x.call("GET", `/v1/threads/${thread}`));
  const attId = view.messages.flatMap((m) => m.attachments ?? [])[0]!.id;
  return { thread, fileId: fb.file_id, bubbleId: fb.bubble_id, attId };
}


const plain = (() => {
  let p: Promise<Ctx> | undefined;
  return () => (p ??= boot());
})();
const withTts = (() => {
  let p: Promise<Ctx> | undefined;
  return () => (p ??= boot({ tts: true }));
})();
const withHousehold = (() => {
  let p: Promise<Ctx> | undefined;
  return () => (p ??= boot({ household: "payer" }));
})();

const GMAIL = { settings: { preset: "gmail", address: "anne@example.org" }, secret: "abcd efgh ijkl mnop" };

const PROBES: Record<string, { ctx?: () => Promise<Ctx>; run: (x: Ctx) => Promise<{ status: number; body: unknown }> }> = {
  "files.list": { run: async (x) => (await richThread(x), x.call("GET", "/v1/files")) },
  "files.link": { run: async (x) => x.call("POST", `/v1/files/${(await richThread(x)).fileId}/link`) },
  "files.delete": { run: async (x) => x.call("DELETE", `/v1/files/${(await richThread(x)).fileId}`) },
  "bubble.file.state": { run: async (x) => x.call("GET", `/v1/bubbles/${(await richThread(x)).bubbleId}`) },

  "bubble.browser_control.state": {
    run: async (x) => {
      const made = json<{ bubble_id: string }>(await x.call("POST", "/v1/dev/browser-control", { reason: "captcha", url_host: "shop.example" }));
      return x.call("GET", `/v1/bubbles/${made.bubble_id}`);
    },
  },
  "bubble.episode.state": {
    run: async (x) => {
      const made = json<{ bubble_id: string }>(await x.call("POST", "/v1/dev/episode", {}));
      return x.call("GET", `/v1/bubbles/${made.bubble_id}`);
    },
  },
  "bubble.task.state": {
    run: async (x) => {
      const made = json<{ bubble_id: string }>(await x.call("POST", "/v1/dev/task", {}));
      return x.call("GET", `/v1/bubbles/${made.bubble_id}`);
    },
  },
  "atelier.card": {
    run: async (x) => {
      const made = json<{ approval_id: string }>(await x.call("POST", "/v1/dev/atelier-install", {}));
      return x.call("GET", `/v1/approvals/${made.approval_id}`);
    },
  },
  "atelier.scripts.list": {
    run: async (x) => {
      await x.call("POST", "/v1/dev/atelier-scripts", {});
      const res = await fetch(`${x.mock.url}/v1/local/atelier/scripts`, { headers: { Authorization: "Bearer local-dev-token" } });
      return { status: res.status, body: await res.json() };
    },
  },
  "task.guide.no_task": {
    run: async (x) => {
      const th = json<{ id: string }>(await x.call("POST", "/v1/threads", { title: "Sans tâche" }));
      return x.call("POST", `/v1/threads/${th.id}/guide`, { text: "plus vite" });
    },
  },
  "atelier.task.code": {
    run: async (x) => {
      await x.call("POST", "/v1/dev/task", { task_id: "tk_contract01", source: "atelier", code: [{ attempt: 1, text: "# ── main.py ──\nprint(1)\n", done: true }] });
      const res = await fetch(`${x.mock.url}/v1/local/atelier/tasks/tk_contract01/code`, { headers: { Authorization: "Bearer local-dev-token" } });
      return { status: res.status, body: await res.json() };
    },
  },
  "capabilities": { run: (x) => x.call("GET", "/v1/capabilities") },
  "threads.list": { run: async (x) => (await richThread(x), x.call("GET", "/v1/threads")) },
  "threads.create": { run: (x) => x.call("POST", "/v1/threads", { title: "Nouveau" }) },
  "threads.get": { run: async (x) => x.call("GET", `/v1/threads/${(await richThread(x)).thread}`) },
  "threads.patch": { run: async (x) => x.call("PATCH", `/v1/threads/${(await richThread(x)).thread}`, { title: "Renommé" }) },
  "threads.delete": { run: async (x) => x.call("DELETE", `/v1/threads/${(await richThread(x)).thread}`) },
  "threads.messages.post": {
    run: async (x) => {
      const a = (await x.client.createThread("A")).id;
      const b = (await x.client.createThread("B")).id;
      return x.call("POST", `/v1/threads/${b}/messages`, { from_thread: a, text: "coucou" });
    },
  },
  "threads.bubbles.list": { run: async (x) => x.call("GET", `/v1/threads/${(await richThread(x)).thread}/bubbles`) },
  "bubbles.get": { run: async (x) => x.call("GET", `/v1/bubbles/${(await richThread(x)).bubbleId}`) },
  "threads.attachment": {
    run: async (x) => {
      const t = await richThread(x);
      return x.call("GET", `/v1/threads/${t.thread}/attachments/${t.attId}`);
    },
  },

  "first_steps.get": { run: (x) => x.call("GET", "/v1/first-steps") },
  "first_steps.confirm": { run: (x) => x.call("POST", "/v1/first-steps/install_app/confirm") },
  "first_steps.skip": { run: (x) => x.call("POST", "/v1/first-steps/mail/skip") },
  "first_steps.confirm.verifiable": { run: (x) => x.call("POST", "/v1/first-steps/mail/confirm") },
  "threads.delete.pinned": {
    run: async (x) => {
      const v = json<{ thread_id: string }>(await x.call("GET", "/v1/first-steps"));
      return x.call("DELETE", `/v1/threads/${v.thread_id}`);
    },
  },

  "account.get": { run: (x) => x.call("GET", "/v1/account") },
  "account.patch.first_name": { run: (x) => x.call("PATCH", "/v1/account", { first_name: "Anne" }) },
  "account.patch.lang": { run: (x) => x.call("PATCH", "/v1/account", { lang: "en" }) },
  "account.patch.lang.bad": { run: (x) => x.call("PATCH", "/v1/account", { lang: "xx" }) },
  "account.usage": { ctx: withHousehold, run: (x) => x.call("GET", "/v1/account/usage") },
  "terms.get": { run: (x) => x.call("GET", "/v1/terms?lang=fr") },
  "account.terms.accept": {
    run: async (x) => x.call("POST", "/v1/account/terms", { version: json<{ version: string }>(await x.call("GET", "/v1/terms?lang=fr")).version }),
  },
  "account.consent": { run: (x) => x.call("PUT", "/v1/account/consent", { scope: "training", granted: true }) },

  "speech.capability": { ctx: withTts, run: (x) => x.call("GET", "/v1/speech") },
  "speech.capability.off": { run: (x) => x.call("GET", "/v1/speech") },
  "speech.timed": {
    ctx: withTts,
    run: async (x) => {
      const t = (await x.client.createThread("Voix")).id;
      x.mock.state.appendTurn(t, "bonjour", "Bonjour, je suis Nina.", { silent: true });
      return x.call("POST", `/v1/threads/${t}/messages/0/speech/timed`, {});
    },
  },

  "connectors.list": { run: async (x) => (await x.call("PUT", "/v1/connectors/mail", GMAIL), x.call("GET", "/v1/connectors")) },
  "connectors.put": { run: (x) => x.call("PUT", "/v1/connectors/mail", GMAIL) },
  "connectors.test": { run: async (x) => (await x.call("PUT", "/v1/connectors/mail", GMAIL), x.call("POST", "/v1/connectors/mail/test")) },
  "connectors.delete": { run: async (x) => (await x.call("PUT", "/v1/connectors/mail", GMAIL), x.call("DELETE", "/v1/connectors/mail")) },
  "connectors.multi.list": { run: async (x) => (await x.call("POST", "/v1/connectors", { kind: "mail", ...GMAIL }), x.call("GET", "/v1/connectors")) },
  "connectors.multi.add": { run: (x) => x.call("POST", "/v1/connectors", { kind: "mail", ...GMAIL }) },
  "connectors.multi.patch": {
    run: async (x) => x.call("PATCH", `/v1/connectors/${json<{ id: string }>(await x.call("POST", "/v1/connectors", { kind: "mail", ...GMAIL })).id}`, { label: "boîte pro" }),
  },
  "connectors.multi.grant": {
    run: async (x) => {
      const id = json<{ id: string }>(await x.call("POST", "/v1/connectors", { kind: "mail", ...GMAIL })).id;
      const member = json<{ members: { account_id: string }[] }>(await x.call("GET", "/v1/connectors")).members[0]!.account_id;
      return x.call("POST", `/v1/connectors/${id}/grants`, { account_id: member, level: "read" });
    },
  },
};

describe("contrat noyau ↔ mock : le fichier lui-même", () => {
  it("chaque route a une sonde, et chaque sonde une route (pas de route oubliée en silence)", () => {
    expect(Object.keys(PROBES).sort()).toEqual(contract.routes.map((r) => r.id).sort());
  });

  it("chaque clé de premier niveau est attestée par une ancre dans la source du noyau", () => {
    const missing: string[] = [];
    for (const r of contract.routes) {
      const { keys, via } = topKeys(r.response, contract.definitions);
      const attested = new Set([...r.core, ...via.flatMap((d) => contract.anchors[d] ?? [])].flatMap((a) => a.keys));
      for (const k of keys) if (!attested.has(k)) missing.push(`${r.id}.${k}`);
    }
    expect(missing).toEqual([]);
  });
});

describe("contrat noyau ↔ mock : le mock rend les formes du noyau", () => {
  for (const r of contract.routes) {
    it(`${r.method} ${r.path} (${r.id}${r.sdk ? `, sdk.${r.sdk}` : ""})`, async () => {
      const probe = PROBES[r.id]!;
      const saved: Record<string, string | undefined> = {};
      for (const [k, v] of Object.entries(r.env ?? {})) (saved[k] = process.env[k]), (process.env[k] = v);
      try {
        const x = r.env ? await boot() : await (probe.ctx ?? plain)();
        const res = await probe.run(x);
        expect(res.status, JSON.stringify(res.body)).toBe(r.status ?? 200);
        const body = r.at ? pick(res.body, r.at) : res.body;
        expect(checkShape(body, r.response, contract.definitions)).toEqual([]);
        for (const [p, v] of Object.entries(r.values ?? {})) expect(pick(res.body, p)).toEqual(v);
      } finally {
        for (const [k, v] of Object.entries(saved)) {
          if (v === undefined) delete process.env[k];
          else process.env[k] = v;
        }
      }
    });
  }
});

const coreDir = process.env.NOKKER_CORE_DIR;
// `contract:core` exige le noyau : sans clone, l'étape échoue au lieu de passer en silence.
it.runIf(!!process.env.NOKKER_CONTRACT_REQUIRE_CORE && !coreDir)("NOKKER_CORE_DIR est requis par contract:core", () => {
  expect(coreDir, "NOKKER_CORE_DIR=<clone du noyau nokker> (NOKKER_CORE_REF facultatif)").toBeTruthy();
});
describe.skipIf(!coreDir)("contrat noyau ↔ mock : le contrat colle toujours à la source du noyau", () => {
  const ref = process.env.NOKKER_CORE_REF || contract.core_branch;
  const cache = new Map<string, string>();
  const source = (file: string): string => {
    if (!cache.has(file)) cache.set(file, execFileSync("git", ["-C", coreDir!, "show", `${ref}:${file}`], { encoding: "utf-8", maxBuffer: 64 << 20 }));
    return cache.get(file)!;
  };
  const all = [...Object.entries(contract.anchors).flatMap(([d, as]) => as.map((a) => [`#${d}`, a] as const)), ...contract.routes.flatMap((r) => r.core.map((a) => [r.id, a] as const))];
  it(`${all.length} ancres retrouvées dans ${ref}`, () => {
    const faults = all.flatMap(([who, a]) => checkAnchor(source(a.file), a).map((f) => `${who} — ${f}`));
    expect(faults).toEqual([]);
  });
});

