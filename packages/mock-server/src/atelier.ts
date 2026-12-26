/**
 * L'Atelier (core docs/ATELIER.md, p2/atelier) — mock : la carte d'installation `atelier_install` et « voir le code ».
 * Route de TEST : POST /v1/dev/atelier-install {thread_id?} → {approval_id, bubble_id}. Le code rendu contient VOLONTAIREMENT du HTML et
 * des liens markdown : le web doit les afficher comme texte.
 * Contrat noyau : GET /v1/local/atelier/drafts/{id}/code → 200 {draft_id, code_sha, digest, files} (jeton local, 401 sinon ;
 * 404 {error.code: "unknown_draft"} si inconnu ou déjà installé) ; GET .../scripts/{id}/code → {script_id, version, code_sha, files}.
 */
import { createHash } from "node:crypto";
import type { Approval, AtelierScriptView } from "@nokker-apps/sdk";
import { createBubble } from "./bubbles.js";
import { LOCAL_OWNER, randomId, type MockState } from "./state.js";

type Send = (status: number, obj: unknown) => void;

export const MOCK_DRAFT_ID = "ad_0000000000000001";
export const MOCK_CODE_FILES: Record<string, string> = {
  "main.py": "import json\n# <img src=x onerror=alert(1)>\nprint(json.dumps({'price': 749}))  # [x](javascript:alert(1))\n",
  "notes.md": "<script>alert(2)</script>\n[lien](https://evil.example)\n",
};

const CARD = {
  name: "Veille prix Pixel",
  purpose: "Surveille le prix du Pixel 10 et te prévient quand il baisse.",
  schedule: { cron: "0 8 * * *", tz: "Europe/Zurich" },
  domains: ["digitec.ch", "galaxus.ch"],
  folders: ["son dossier propre"],
  notify: { channel: "app", when: "change" },
  draft_id: MOCK_DRAFT_ID,
  notice_en: "If this script breaks, a repair that keeps the same rights may change its code without a new card; you will be told and you can go back to the previous version.",
  notice: "Si ce script tombe en panne, une réparation qui garde les mêmes droits pourra changer son code sans nouvelle carte ; tu en seras prévenu et tu pourras revenir à la version précédente.",
  budget: { runs_per_day: 4, seconds_per_run: 60, memory_mb: 256, bytes_out_mb: 5, model_calls_per_day: 2 },
};

/** Scripts installés du mock : l'Atelier est « éteint » (404 `disabled`) tant que `POST /v1/dev/atelier-scripts` ne les a pas posés. */
const SCRIPTS = new WeakMap<MockState, Map<string, AtelierScriptView>>();

/** L'Atelier est « allumé » une fois ses scripts posés : le noyau l'annonce alors dans `GET /v1/capabilities` (jamais quand il est éteint). */
export const atelierOn = (state: MockState): boolean => SCRIPTS.has(state);

function seedScripts(): Map<string, AtelierScriptView> {
  const now = new Date().toISOString();
  const base = { code_sha: "ab12", approved_digest: "cd34", next_run_at: now, last_ok_at: now, schedule: { cron: "0 8 * * *", tz: "Europe/Zurich" }, notify: { channel: "app", when: "change" }, pending: null };
  const a: AtelierScriptView = { ...base, id: "al_0000000000000001", name: "Veille prix Pixel", purpose: "Surveille le prix du Pixel 10.", state: "active", version: 2, last_value: { price: 749, note: "<img src=x onerror=alert(1)>" }, fails: 0, domains: ["digitec.ch"], journal: [{ at: now, trigger: "schedule", status: "ok", text: "749 CHF <b>gras</b>", changed: true, seconds: 3 }] };
  const b: AtelierScriptView = { ...base, id: "al_0000000000000002", name: "Veille météo", purpose: "Surveille la météo du week-end.", state: "broken", version: 1, last_value: "ensoleillé", fails: 2, domains: ["meteosuisse.ch"], journal: [{ at: now, trigger: "schedule", status: "failed", text: "page changée", network: { bytes_out: 10, denied: ["evil.example"] } }], pending: { rights: ["domains"], draft_id: MOCK_DRAFT_ID, digest: "ef56" } };
  return new Map([[a.id, a], [b.id, b]]);
}

/** `/v1/local/atelier/scripts*` (jeton local) : liste, vue, pause / reprise / retrait / retour arrière / passage manuel. */
export async function handleAtelierScripts(state: MockState, user: string | null, method: string, path: string, readBody: () => Promise<Record<string, unknown>>, send: Send): Promise<boolean> {
  if (path === "/v1/dev/atelier-scripts" && method === "POST") {
    const b = await readBody();
    SCRIPTS.set(state, b.off ? new Map() : seedScripts());
    if (b.off) SCRIPTS.delete(state);
    return send(200, { ok: true }), true;
  }
  const m = /^\/v1\/local\/atelier\/scripts(?:\/(al_[0-9a-f]{16}))?(?:\/(pause|resume|remove|rollback|run))?$/.exec(path);
  if (!m) return false;
  if (user !== LOCAL_OWNER) return send(401, { error: { code: "unauthorized", message: "jeton local requis" } }), true;
  const all = SCRIPTS.get(state);
  if (!all) return send(404, { error: { code: "disabled", message: "Atelier désactivé" } }), true;
  if (!m[1]) return method === "GET" ? (send(200, { scripts: [...all.values()] }), true) : false;
  const s = all.get(m[1]);
  if (!s) return send(404, { error: { code: "unknown_script" } }), true;
  if (!m[2]) return method === "GET" ? (send(200, s), true) : false;
  if (method !== "POST") return false;
  const ok = (cond: boolean): boolean => (cond ? true : (send(409, { error: { code: "bad_state", message: "état incompatible" } }), false));
  if (m[2] === "run") return ok(s.state === "active" || s.state === "broken") && (send(200, { run: { status: "ok" } }), true) || true;
  if (m[2] === "pause" && ok(s.state === "active" || s.state === "broken")) s.state = "paused";
  else if (m[2] === "resume" && ok(s.state === "paused" || s.state === "broken")) { s.state = "active"; s.fails = 0; }
  else if (m[2] === "remove" && ok(s.state !== "removed")) s.state = "removed";
  else if (m[2] === "rollback" && ok(s.version > 1)) s.version -= 1;
  else return true;
  return send(200, s), true;
}

export async function handleAtelierDev(state: MockState, method: string, path: string, readBody: () => Promise<Record<string, unknown>>, send: Send): Promise<boolean> {
  if (path !== "/v1/dev/atelier-install" || method !== "POST") return false;
  const b = await readBody();
  const tid = String(b.thread_id ?? [...state.threads.keys()][0] ?? "");
  const args = { draft_id: MOCK_DRAFT_ID, digest: createHash("sha256").update(JSON.stringify(MOCK_CODE_FILES)).digest("hex"), card: CARD };
  const approval: Approval = {
    id: randomId("appr"), thread_id: tid, turn_index: 0, channel: "web", tool_name: "atelier_install", arguments: args,
    target: `${CARD.name} — ${CARD.purpose}`,
    args_sha256: createHash("sha256").update(JSON.stringify(args)).digest("hex"), effect: "write", rule: "effect:write",
    reason: "Installer ce script planifié.", advice: null, strength: "standard", status: "pending",
    created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 24 * 3600_000).toISOString(),
    decided_by: null, decided_via: null, decided_at: null, result_summary: null, error: null,
  };
  state.approvals.set(approval.id, approval);
  state.publish({ type: "approval.requested", approval });
  const bubble = createBubble(state, tid || null, { kind: "approval", title: "atelier_install", status: "working", state: { approval_id: approval.id, tool_name: "atelier_install", status: "pending" } });
  return send(201, { approval_id: approval.id, bubble_id: bubble.id }), true;
}

/** Code des tâches (mock) : par tâche, un `seq` croissant et les tentatives, comme `GET /v1/local/atelier/tasks/{id}/code`. */
const TASK_CODE = new WeakMap<MockState, Map<string, { seq: number; attempts: Array<{ attempt: number; draft_id: string; text: string; done: boolean; live?: boolean; status?: string }> }>>();

/** Publie un morceau `task.code` (SSE) et le retient pour le rattrapage. */
export function publishTaskCode(state: MockState, taskId: string, threadId: string, attempt: number, text: string, done: boolean, extra: { live?: boolean; note?: string; note_en?: string; status?: string; draft_id?: string } = {}): void {
  let m = TASK_CODE.get(state);
  if (!m) TASK_CODE.set(state, (m = new Map()));
  const t = m.get(taskId) ?? { seq: 0, attempts: [] };
  m.set(taskId, t);
  t.seq += 1;
  let a = t.attempts.find((x) => x.attempt === attempt);
  if (!a) t.attempts.push((a = { attempt, draft_id: MOCK_DRAFT_ID, text: "", done: false }));
  a.text += text;
  if (done) a.done = true;
  if (typeof extra.live === "boolean") a.live = extra.live;
  if (done) a.live = false;
  if (extra.status) a.status = extra.status;
  if (extra.draft_id) a.draft_id = extra.draft_id;
  // L5b : le noyau n'écrit `note` que dans l'événement (pas dans le rattrapage) ; `live` sur les morceaux d'écriture ; `status` sur le dernier.
  state.publish({ type: "task.code", task_id: taskId, thread_id: threadId, attempt, draft_id: extra.draft_id ?? "", seq: t.seq, text, ...(extra.live ? { live: true } : {}), ...(extra.note ? { note: extra.note } : {}), ...(extra.note_en ? { note_en: extra.note_en } : {}), ...(done ? { done: true } : {}), ...(extra.status ? { status: extra.status } : {}) } as never);
}

/** `/v1/local/atelier/*` : jeton local (401 sinon). */
export function handleAtelierLocal(state: MockState, user: string | null, method: string, path: string, send: Send): boolean {
  const tc = /^\/v1\/local\/atelier\/tasks\/([^/]+)\/code$/.exec(path);
  if (tc && method === "GET") {
    if (user !== LOCAL_OWNER) return send(401, { error: { code: "unauthorized", message: "jeton local requis" } }), true;
    const t = TASK_CODE.get(state)?.get(decodeURIComponent(tc[1]!));
    if (!t) return send(404, { error: { code: "unknown_task", message: "tâche inconnue" } }), true;
    return send(200, { task_id: decodeURIComponent(tc[1]!), seq: t.seq, attempts: t.attempts }), true;
  }
  const m = /^\/v1\/local\/atelier\/(drafts|scripts)\/([^/]+)\/code$/.exec(path);
  if (!m || method !== "GET") return false;
  if (user !== LOCAL_OWNER) return send(401, { error: { code: "unauthorized", message: "jeton local requis" } }), true;
  void state;
  const id = decodeURIComponent(m[2]!);
  const sha = createHash("sha256").update(JSON.stringify(MOCK_CODE_FILES)).digest("hex");
  if (m[1] === "drafts") {
    if (id !== MOCK_DRAFT_ID) return send(404, { error: { code: "unknown_draft", message: "brouillon inconnu ou déjà installé" } }), true;
    return send(200, { draft_id: id, code_sha: sha, digest: sha, files: MOCK_CODE_FILES }), true;
  }
  return send(200, { script_id: id, version: 1, code_sha: sha, files: MOCK_CODE_FILES }), true;
}
