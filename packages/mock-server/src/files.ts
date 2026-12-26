/**
 * Fichiers proposés (core docs/FILE-OFFER.md) : `GET /v1/files`, `GET /v1/files/{id}` (jeton de session OU lien signé `?t=`),
 * `POST /v1/files/{id}/link`, `DELETE /v1/files/{id}`, et la route de test `POST /v1/dev/file-bubble` qui pose le fichier ET la bulle `file`.
 * Mêmes en-têtes de réponse que le noyau (pièce jointe, nosniff, CSP sandbox, no-store, type STOCKÉ de la liste fermée), même 404/410.
 */
import type { ServerResponse } from "node:http";
import { createBubble } from "./bubbles.js";
import { hexId, type MockState } from "./state.js";

const TYPES: Record<string, string> = { md: "text/markdown", txt: "text/plain", csv: "text/csv", json: "application/json" };

interface Stored {
  id: string;
  owner: string;
  name: string;
  type: string;
  content: Buffer;
  /** Secondes epoch (flottant), comme `FileRow` du noyau : `GET /v1/files` et l'état de la bulle les rendent tels quels. */
  created_at: number;
  expires_at: number;
}

interface FilesStore {
  files: Map<string, Stored>;
  tokens: Map<string, { id: string; exp: number }>;
  /** Dernier `X-Nokker-Kinds` vu sur /v1/events ou une lecture de fil/bulle (pour les tests de négociation). */
  kinds: string | null;
}

const STORES = new WeakMap<MockState, FilesStore>();
const store = (s: MockState): FilesStore => {
  let f = STORES.get(s);
  if (!f) STORES.set(s, (f = { files: new Map(), tokens: new Map(), kinds: null }));
  return f;
};

export function noteKinds(state: MockState, header: string | string[] | undefined, path: string): void {
  if (path === "/v1/events" || /^\/v1\/(threads\/[^/]+(\/bubbles)?|bubbles\/[^/]+)$/.test(path)) store(state).kinds = Array.isArray(header) ? header.join(",") : (header ?? null);
}

const safeName = (n: string): string => n.replace(/[\r\n\0\\/"]/g, "_").slice(0, 80);

type Send = (status: number, obj: unknown) => void;

export async function handleFiles(
  state: MockState,
  user: string | null,
  method: string,
  path: string,
  search: URLSearchParams,
  readBody: () => Promise<Record<string, unknown>>,
  send: Send,
  res: ServerResponse,
  cors: Record<string, string>,
): Promise<boolean> {
  const st = store(state);
  if (method === "GET" && path === "/v1/dev/last-kinds") return send(200, { kinds: st.kinds }), true;
  if (method === "POST" && path === "/v1/dev/file-bubble") {
    const b = await readBody();
    const type = String(b.type ?? "md");
    if (!TYPES[type]) return send(400, { error: { code: "bad_type", message: "type hors liste" } }), true;
    const id = `fl_${hexId("").replace(/^_?/, "").padEnd(16, "0").slice(0, 16)}`;
    const now = Date.now();
    const f: Stored = {
      id,
      owner: user ?? "user",
      name: safeName(String(b.name ?? `fichier.${type}`)),
      type,
      content: Buffer.from(String(b.content ?? "# Bonjour\n\nContenu de test.\n"), "utf-8"),
      created_at: now / 1000,
      expires_at: now / 1000 + Number(b.expires_in_s ?? 30 * 86400),
    };
    st.files.set(id, f);
    const byTitle = b.title ? [...state.threads.values()].find((r) => r.thread.title === String(b.title))?.thread.id : undefined;
    const tid = String(b.thread_id ?? byTitle ?? [...state.threads.keys()][0] ?? "");
    const bubble = createBubble(state, tid || null, { kind: "file", title: f.name, status: "done", state: { file_id: id, name: f.name, size: f.content.length, type, expires_at: f.expires_at } });
    return send(201, { file_id: id, bubble_id: bubble.id }), true;
  }
  if (path !== "/v1/files" && !path.startsWith("/v1/files/")) return false;

  const parts = path.split("/").filter(Boolean); // v1, files, {id}, link?
  const id = parts[2];
  const tokenOk = (): boolean => {
    const t = search.get("t");
    const rec = t ? st.tokens.get(t) : undefined;
    return !!rec && rec.id === id && rec.exp > Date.now();
  };
  if (!id) {
    if (method !== "GET") return send(405, { error: { code: "method_not_allowed", message: "GET" } }), true;
    if (!user) return send(401, { error: { message: "unauthorized" } }), true;
    // Forme de `FileRow.public()` (nokker/files/service.py) : `media_type` en plus de `type`, dates en secondes epoch.
    return send(200, { files: [...st.files.values()].filter((f) => f.owner === user).map((f) => ({ id: f.id, name: f.name, type: f.type, media_type: TYPES[f.type], size: f.content.length, created_at: f.created_at, expires_at: f.expires_at })) }), true;
  }
  const f = st.files.get(id);
  if (method === "GET" && parts.length === 3) {
    if (!user && !tokenOk()) return send(401, { error: { message: "unauthorized" } }), true;
    if (!f || (user && f.owner !== user)) return send(404, { error: { code: "not_found", message: "fichier introuvable" } }), true;
    if (f.expires_at * 1000 < Date.now()) return send(410, { error: { code: "expired", message: "fichier expiré" } }), true;
    res.writeHead(200, {
      ...cors,
      "Content-Type": `${TYPES[f.type] ?? "text/plain"}; charset=utf-8`, // comme `send_file` du noyau
      "Content-Length": String(f.content.length),
      "Content-Disposition": `attachment; filename="${safeName(f.name)}"; filename*=UTF-8''${encodeURIComponent(f.name)}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'",
      "Cache-Control": "private, no-store",
    });
    res.end(f.content);
    return true;
  }
  if (!user) return send(401, { error: { message: "unauthorized" } }), true;
  if (!f || f.owner !== user) return send(404, { error: { code: "not_found", message: "fichier introuvable" } }), true;
  if (method === "POST" && parts[3] === "link") {
    const t = hexId("tk");
    st.tokens.set(t, { id, exp: Date.now() + 120_000 });
    return send(200, { path: `/v1/files/${id}?t=${t}`, expires_in: 120 }), true; // forme du noyau (Files.link)
  }
  if (method === "DELETE" && parts.length === 3) {
    st.files.delete(id);
    return send(200, { deleted: true }), true;
  }
  return false;
}
