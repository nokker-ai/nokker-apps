/**
 * Fichiers de la machine (FILE-LOCAL.md, `MOCK_LOCAL_FILES=1`, sinon 404 et capacité absente) :
 *  - noyau local : `/v1/local/files[/{id}[/link]]`, `/v1/local/uploads` : jamais de carte ;
 *  - passerelle : `/v1/link/machines/{m}/files…`, `/v1/link/machines/{m}/uploads` : 1er GET sans accord = 403 `approval_required` + `approval_id`,
 *    l'accord se pose par `POST /v1/dev/local-file-approve {file_id}` (le vrai : la voie habituelle des cartes) ;
 *  - route de test `POST /v1/dev/local-file-bubble {name,type,size?,scenario?,machine_id?,thread_id?|title?}` : pose le fichier ET la bulle `file`
 *    (`state.origin = "machine"`). Scénarios : ok | changed (410 `file_changed`) | expired (410) | offline (502) | gone (404).
 * Types (extension) : zip pdf png jpg md txt csv json ; dépôt ≤ 25 Mo (413 + `size`), type refusé 415, 20 fichiers vivants (409 `local_files_quota`).
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { createBubble } from "./bubbles.js";
import { hexId, type MockState } from "./state.js";

export const localFilesOn = (): boolean => process.env.MOCK_LOCAL_FILES === "1";

const TYPES: Record<string, string> = {
  zip: "application/zip",
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  md: "text/markdown",
  txt: "text/plain",
  csv: "text/csv",
  json: "application/json",
};
export const MAX_BYTES = 25 * 1024 * 1024;
export const MAX_LIVE = 20;
const MACHINE = "mc_0123456789abcdef";

type Scenario = "ok" | "changed" | "expired" | "offline" | "gone";
interface Stored {
  id: string;
  name: string;
  type: string;
  content: Buffer;
  expires_at: number;
  scenario: Scenario;
  /** Appareils (ici : un seul, le navigateur de test) dont la carte de sortie a reçu l'accord. */
  approved: boolean;
  approvalId: string;
}
interface Store {
  files: Map<string, Stored>;
  tokens: Map<string, { id: string; exp: number }>;
  uploads: Array<{ upload_id: string; name: string; size: number; type: string; thread_id: string | null; via: "local" | "link" }>;
}
const STORES = new WeakMap<MockState, Store>();
const store = (s: MockState): Store => {
  let f = STORES.get(s);
  if (!f) STORES.set(s, (f = { files: new Map(), tokens: new Map(), uploads: [] }));
  return f;
};

const safeName = (n: string): string => n.replace(/[\r\n\0\\/"]/g, "_").slice(0, 80);
const extOf = (n: string): string => (n.includes(".") ? n.split(".").pop()!.toLowerCase().replace("jpeg", "jpg") : "");
const lfId = (): string => `lf_${hexId("").slice(1).padEnd(16, "0").slice(0, 12)}${Math.floor(Math.random() * 0xffff).toString(16).padStart(4, "0")}`;
type Send = (status: number, obj: unknown) => void;

async function rawBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return Buffer.concat(chunks);
}

/** Multipart minimal : le premier fichier (nom, octets) et le champ `thread_id`. Suffit pour le banc ; le vrai noyau parse pour de bon. */
function parseMultipart(req: IncomingMessage, body: Buffer): { name: string; size: number; thread_id: string | null } | null {
  const ct = String(req.headers["content-type"] ?? "");
  const m = /boundary=(?:"([^"]+)"|([^;]+))/.exec(ct);
  if (!m) return null;
  const sep = Buffer.from(`--${m[1] ?? m[2]}`);
  let name = "";
  let size = 0;
  let tid: string | null = null;
  let at = body.indexOf(sep);
  while (at >= 0) {
    const next = body.indexOf(sep, at + sep.length);
    if (next < 0) break;
    const part = body.subarray(at + sep.length + 2, next - 2);
    const cut = part.indexOf("\r\n\r\n");
    const head = part.subarray(0, Math.max(cut, 0)).toString("utf-8");
    const data = part.subarray(cut + 4);
    const fn = /filename="([^"]*)"/.exec(head);
    if (fn) {
      name = fn[1]!;
      size = data.length;
    } else if (/name="thread_id"/.test(head)) tid = data.toString("utf-8");
    at = next;
  }
  return name ? { name, size, thread_id: tid } : null;
}

export async function handleLocalFiles(
  state: MockState,
  user: string | null,
  method: string,
  path: string,
  search: URLSearchParams,
  req: IncomingMessage,
  readBody: () => Promise<Record<string, unknown>>,
  send: Send,
  res: ServerResponse,
  cors: Record<string, string>,
): Promise<boolean> {
  const dev = path === "/v1/dev/local-file-bubble" || path === "/v1/dev/local-file-approve" || path === "/v1/dev/local-uploads";
  const local = /^\/v1\/local\/(files|uploads)(\/|$)/.test(path);
  const link = /^\/v1\/link\/machines\/mc_[0-9a-f]{16}\/(files|uploads)(\/|$)/.test(path);
  if (!dev && !local && !link) return false;
  if (!localFilesOn()) return send(404, { error: { code: "not_found", message: "local_files off" } }), true;
  const st = store(state);

  if (method === "GET" && path === "/v1/dev/local-uploads") return send(200, { uploads: st.uploads }), true;
  if (method === "POST" && path === "/v1/dev/local-file-approve") {
    const b = await readBody();
    const f = st.files.get(String(b.file_id));
    if (!f) return send(404, { error: { code: "not_found", message: "fichier inconnu" } }), true;
    f.approved = true;
    return send(200, { approved: true }), true;
  }
  if (method === "POST" && path === "/v1/dev/local-file-bubble") {
    const b = await readBody();
    const name = safeName(String(b.name ?? "livrable.zip"));
    const type = String(b.type ?? extOf(name));
    if (!TYPES[type]) return send(400, { error: { code: "bad_type", message: "type hors liste" } }), true;
    if ([...st.files.values()].length >= MAX_LIVE) return send(409, { error: { code: "local_files_quota", message: "20 fichiers vivants" } }), true;
    const id = lfId();
    const f: Stored = {
      id,
      name,
      type,
      content: Buffer.alloc(Number(b.size ?? 2048), 0x41),
      expires_at: Date.now() / 1000 + Number(b.expires_in_s ?? 7 * 86400),
      scenario: (b.scenario as Scenario | undefined) ?? "ok",
      approved: false,
      approvalId: hexId("ap"),
    };
    st.files.set(id, f);
    const byTitle = b.title ? [...state.threads.values()].find((r) => r.thread.title === String(b.title))?.thread.id : undefined;
    const tid = String(b.thread_id ?? byTitle ?? [...state.threads.keys()][0] ?? "");
    const bubble = createBubble(state, tid || null, {
      kind: "file",
      title: name,
      status: "done",
      state: { file_id: id, name, size: f.content.length, type, expires_at: f.expires_at, origin: "machine", machine_id: String(b.machine_id ?? MACHINE) },
    });
    return send(201, { file_id: id, bubble_id: bubble.id, approval_id: f.approvalId }), true;
  }

  const parts = path.split("/").filter(Boolean);
  const off = local ? 3 : 5; // index de l'id : v1 local files <id> | v1 link machines mc files <id>
  const kind = parts[off - 1];
  if (!user) return send(401, { error: { message: "unauthorized" } }), true;

  if (kind === "uploads") {
    if (method !== "POST") return send(405, { error: { code: "method_not_allowed", message: "POST" } }), true;
    const body = await rawBody(req);
    const mp = parseMultipart(req, body);
    if (!mp) return send(400, { error: { code: "bad_request", message: "multipart attendu" } }), true;
    const type = extOf(mp.name);
    if (!TYPES[type]) return send(415, { error: { code: "unsupported_type", message: `type « ${type || "?"} » refusé` } }), true;
    if (mp.size > MAX_BYTES) return send(413, { error: { code: "too_large", message: "fichier trop gros", size: mp.size, max: MAX_BYTES } }), true;
    if (st.uploads.length >= MAX_LIVE) return send(409, { error: { code: "local_files_quota", message: "20 fichiers vivants" } }), true;
    const up = { upload_id: `lu_${Math.floor(Math.random() * 2 ** 48).toString(16).padStart(12, "0")}0000`, name: safeName(mp.name), size: mp.size, type, thread_id: mp.thread_id, via: (local ? "local" : "link") as "local" | "link" };
    st.uploads.push(up);
    return send(201, { upload_id: up.upload_id, name: up.name, size: up.size, type }), true;
  }

  const id = parts[off];
  if (!id) {
    if (method !== "GET") return send(405, { error: { code: "method_not_allowed", message: "GET" } }), true;
    return send(200, { files: [...st.files.values()].map((f) => ({ id: f.id, name: f.name, type: f.type, size: f.content.length, expires_at: f.expires_at })) }), true;
  }
  const f = st.files.get(id);
  const tokenOk = (): boolean => {
    const rec = search.get("t") ? st.tokens.get(search.get("t")!) : undefined;
    return !!rec && rec.id === id && rec.exp > Date.now();
  };
  if (!f) return send(404, { error: { code: "not_found", message: "fichier introuvable" } }), true;
  if (method === "DELETE" && parts.length === off + 1) return st.files.delete(id), send(200, { deleted: true }), true;
  if (f.scenario === "offline" && link) return send(502, { error: { code: "machine_offline", message: "machine hors ligne" } }), true;
  if (f.scenario === "gone") return send(404, { error: { code: "not_found", message: "fichier introuvable" } }), true;
  if (f.scenario === "changed") return send(410, { error: { code: "file_changed", message: "le fichier a changé depuis l'offre" } }), true;
  if (f.scenario === "expired" || f.expires_at * 1000 < Date.now()) return send(410, { error: { code: "expired", message: "fichier expiré" } }), true;
  // Carte de sortie : seulement par la passerelle (le client local, même origine que la machine, n'en a jamais).
  const needsCard = link && !f.approved && !(method === "GET" && tokenOk());
  if (needsCard) return send(403, { error: { code: "approval_required", message: "accord requis sur la machine", approval_id: f.approvalId } }), true;
  if (method === "POST" && parts[off + 1] === "link") {
    const t = hexId("tk");
    st.tokens.set(t, { id, exp: Date.now() + 120_000 });
    return send(200, { path: `${path.replace(/\/link$/, "")}?t=${t}`, expires_in: 120 }), true;
  }
  if (method === "GET" && parts.length === off + 1) {
    res.writeHead(200, {
      ...cors,
      "Content-Type": TYPES[f.type] ?? "application/octet-stream",
      "Content-Length": String(f.content.length),
      "Content-Disposition": `attachment; filename="${safeName(f.name)}"; filename*=UTF-8''${encodeURIComponent(f.name)}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'",
      "Cache-Control": "private, no-store",
    });
    res.end(f.content);
    return true;
  }
  return send(405, { error: { code: "method_not_allowed", message: method } }), true;
}
