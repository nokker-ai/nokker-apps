/**
 * Réglage mock : `POST /v1/dev/long-card {tool?: "terminal"|"write_file", paths?, command?, content_lines?, dangerous?}` pose une carte LOCALE standard en attente dont le texte entier est long
 * (`full_text` du noyau) : un terminal (`paths` chemins inoffensifs puis une ligne dangereuse À LA FIN) ou un `write_file` de `content_lines` lignes dont la dernière est dangereuse.
 * Réponse `{approval_id, thread_id, chars}`. Session requise (le fil appartient à l'appelant).
 */
import type { MockState } from "./state.js";
import { postLocalApproval } from "./local.js";

type Send = (status: number, payload: unknown) => void;

export async function handleDevLongCard(state: MockState, user: string | null, method: string, path: string, readBody: () => Promise<Record<string, unknown>>, send: Send): Promise<boolean> {
  if (method !== "POST" || path !== "/v1/dev/long-card") return false;
  if (!user) return send(401, { error: { code: "unauthorized", message: "session requise" } }), true;
  const owner = user;
  const b = await readBody();
  const rec = state.createThread("Long card (demo)", { members: [owner] });
  rec.thread.owner = owner;
  const threadId = rec.thread.id;
  state.localSessions.set(threadId, { cwd: "/home/alice", root: "/home/alice", backend: "mock" });
  state.publishThread(threadId);
  const dangerous = typeof b.dangerous === "string" ? b.dangerous : "rm -rf ~";
  const tool = b.tool === "write_file" ? "write_file" : "terminal";
  const args: Record<string, unknown> =
    tool === "write_file"
      ? { path: "scripts/deploy.sh", content: [...Array.from({ length: Math.max(1, Number(b.content_lines ?? 60) - 1) }, (_, i) => `echo "step ${i + 1}"`), dangerous].join("\n") }
      : { command: typeof b.command === "string" ? b.command : `cd ~/projects/site && ls ${Array.from({ length: Math.max(1, Number(b.paths ?? 40)) }, (_, i) => `modules/pkg-${String(i + 1).padStart(2, "0")}/src/index.ts`).join(" ")} && ${dangerous}` };
  const a = postLocalApproval(state, threadId, `${threadId}:0`, { name: tool, effect: "write", args }, "web");
  return send(200, { approval_id: a.id, thread_id: threadId, chars: (a as { full_text_chars?: number }).full_text_chars ?? 0 }), true;
}
