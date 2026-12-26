/**
 * « Prendre la main » (core docs/BROWSER-POOL.md, kind négocié `browser_control`) — routes de TEST du mock, comme `/v1/dev/file-bubble` :
 *   POST /v1/dev/browser-control            {title?|thread_id?, reason?, url_host?, shared?, expires_in_s?} → {bubble_id}
 *   POST /v1/dev/browser-control/{id}/state {state: "resumed"|"closed"}                                   → bubble.updated
 * Le noyau ne met `screen_url` et `expires_at` que pendant `waiting`, et PAS sur un fil partagé (`shared: true` : seul Telegram a le lien).
 * Le lien du mock est un faux jeton local : jamais une adresse réelle.
 */
import { closeBubble, createBubble, updateBubble } from "./bubbles.js";
import { publishTaskCode } from "./atelier.js";
import type { MockState } from "./state.js";

type Send = (status: number, payload: unknown) => void;
const REASONS = ["captcha", "challenge", "login", "2fa"];

export async function handleBrowserControl(state: MockState, method: string, path: string, readBody: () => Promise<Record<string, unknown>>, send: Send): Promise<boolean> {
  const m = /^\/v1\/dev\/browser-control(?:\/(bu_[A-Za-z0-9]+)\/state)?$/.exec(path);
  if (!m || method !== "POST") return false;
  const b = await readBody();
  if (m[1]) {
    const to = String(b.state ?? "");
    if (to !== "resumed" && to !== "closed") return send(400, { error: { code: "bad_state", message: "resumed | closed" } }), true;
    const cur = state.bubbles.get(m[1]);
    if (!cur) return send(404, { error: { code: "not_found", message: "bulle inconnue" } }), true;
    // Le noyau retire le lien à la reprise ou à la fermeture : on reconstruit l'état sans `screen_url` ni `expires_at`.
    const { screen_url: _u, expires_at: _e, ...rest } = cur.state as unknown as Record<string, unknown>;
    cur.state = rest as unknown as typeof cur.state;
    updateBubble(state, m[1], { state: { state: to }, status: "done" });
    return send(200, { ok: true }), true;
  }
  const reason = String(b.reason ?? "captcha");
  if (!REASONS.includes(reason)) return send(400, { error: { code: "bad_reason", message: REASONS.join(" | ") } }), true;
  const byTitle = b.title ? [...state.threads.values()].find((r) => r.thread.title === String(b.title))?.thread.id : undefined;
  const tid = String(b.thread_id ?? byTitle ?? [...state.threads.keys()][0] ?? "");
  const host = String(b.url_host ?? "shop.example");
  const expiresIn = Number(b.expires_in_s ?? 900);
  const token = `tk${Math.random().toString(36).slice(2, 12)}`;
  const st: Record<string, unknown> = { control_id: `ctl_${token}`, state: "waiting", reason, mode: "control", url_host: host };
  if (!b.shared) {
    st.screen_url = `https://app.nokker.ai/browser/${token}`;
    st.expires_at = new Date(Date.now() + expiresIn * 1000).toISOString();
  }
  const bubble = createBubble(state, tid || null, { kind: "browser_control", title: `Prendre la main sur ${host}`, status: "working", state: st as never });
  return send(201, { bubble_id: bubble.id }), true;
}

/**
 * Bulle `episode` (core docs/NEVER-CLEAR.md §3) — route de TEST : POST /v1/dev/episode {thread_id?, title?, summary?} → {bubble_id}.
 * Forme du noyau (`create_episode_bubble`) : status `done`, actions reload / archive.
 */
export async function handleEpisode(state: MockState, method: string, path: string, readBody: () => Promise<Record<string, unknown>>, send: Send): Promise<boolean> {
  if (path !== "/v1/dev/episode" || method !== "POST") return false;
  const b = await readBody();
  const tid = String(b.thread_id ?? [...state.threads.keys()][0] ?? "");
  const title = String(b.title ?? "Où j'en suis dans mes premiers pas ?");
  const st = {
    episode_id: "ep_mock0001", title, summary: String(b.summary ?? "Trois étapes restent : Telegram, boîte mail, agenda."), turns: 3,
    from_turn: 1, to_turn: 3, tokens_raw: 420, closed_reason: "idle", day: "2026-12-13", keywords: ["premiers pas", "telegram"],
  };
  const bubble = createBubble(state, tid || null, {
    kind: "episode", title, status: "done", state: st as never,
    actions: [{ id: "reload", label: "Recharger dans le contexte", primary: true }, { id: "archive", label: "Archiver" }],
  });
  return send(201, { bubble_id: bubble.id }), true;
}

/**
 * Bulle `task` (core p2/desktop-l2) — route de TEST : POST /v1/dev/task {thread_id?, status?, source?, steps?[{label,state}], revision?, bubble_id?}
 * → {bubble_id}. Sans `bubble_id` : crée la bulle (`actions: []`) ; avec : la met à jour (même id, `state` complet, `revision` croissant).
 */
export async function handleTask(state: MockState, method: string, path: string, readBody: () => Promise<Record<string, unknown>>, send: Send): Promise<boolean> {
  if (path !== "/v1/dev/task" || method !== "POST") return false;
  const b = await readBody();
  const tid = String(b.thread_id ?? [...state.threads.keys()][0] ?? "");
  const status = String(b.status ?? "running");
  const raw = Array.isArray(b.steps) ? (b.steps as Array<{ label?: string; label_en?: string; state?: string; op?: string; detail?: string }>) : [{ label: "Lire la fenêtre", state: "done" }, { label: "Cliquer : Enregistrer", state: "running" }, { label: "Vérifier le résultat", state: "planned" }];
  const st = {
    task_id: String(b.task_id ?? "tk_mock0001"), source: String(b.source ?? "desktop"), title: String(b.title ?? "Ranger le bureau"), status, app: String(b.app ?? "Bloc-notes"), notice: typeof b.notice === "string" ? b.notice : "", ...(typeof b.notice_en === "string" ? { notice_en: b.notice_en } : {}), ...(typeof b.title_en === "string" ? { title_en: b.title_en } : {}), ...(Array.isArray(b.guides_dropped) && b.guides_dropped.length ? { guides_dropped: b.guides_dropped } : {}),
    steps: raw.map((x, i) => ({ id: `s${i + 1}`, label: String(x.label ?? ""), state: String(x.state ?? "planned"), ...(x.label_en ? { label_en: String(x.label_en) } : {}), ...(x.op ? { op: String(x.op) } : {}), ...(x.detail ? { detail: String(x.detail) } : {}) })), folded: 0, revision: Number(b.revision ?? 1),
  };
  const live = status === "running" || status === "waiting";
  // Code en direct (source atelier) : chaque entrée {attempt?, text, done?} part en SSE `task.code`, puis rattrapable par GET.
  const sendCode = (): void => {
    if (!Array.isArray(b.code)) return;
    for (const c of b.code as Array<{ attempt?: number; text?: string; done?: boolean; live?: boolean; note?: string; note_en?: string; status?: string; draft_id?: string }>) publishTaskCode(state, st.task_id, tid, Number(c.attempt ?? 1), String(c.text ?? ""), c.done === true, { ...(c.live !== undefined ? { live: c.live } : {}), ...(c.note ? { note: c.note } : {}), ...(c.note_en ? { note_en: c.note_en } : {}), ...(c.status ? { status: c.status } : {}), ...(c.draft_id ? { draft_id: c.draft_id } : {}) });
  };
  if (b.bubble_id) {
    if (!state.bubbles.has(String(b.bubble_id))) return send(404, { error: { code: "not_found" } }), true;
    const cur = updateBubble(state, String(b.bubble_id), { state: st as never, status: live ? "working" : "done" });
    sendCode();
    if (!live) closeBubble(state, cur.id);
    return send(200, { bubble_id: cur.id }), true;
  }
  const bubble = createBubble(state, tid || null, { kind: "task", title: st.title, status: live ? "working" : "done", state: st as never, actions: [] });
  sendCode();
  return send(201, { bubble_id: bubble.id }), true;
}
