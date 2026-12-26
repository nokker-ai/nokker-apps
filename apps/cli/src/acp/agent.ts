/**
 * `nokker acp` — pont Agent Client Protocol (v1, JSON-RPC sur stdio) vers l'API locale du noyau (LOKKAL.md §7.4).
 * Un éditeur ACP (Zed, JetBrains, Neovim…) lance ce processus ; chaque session ACP est une session de code locale
 * du dossier de l'éditeur. La logique de tour est celle de `EditorSession` (SDK), partagée avec l'extension VS Code.
 *
 * Correspondances :
 * - `session/new {cwd}` → `POST /v1/local/sessions {cwd}` (fil neuf) ; `session/load` reprend un fil local et rejoue
 *   son historique ; `session/list` → `GET /v1/local/sessions` ;
 * - `session/prompt` → `POST /v1/chat/completions` en flux ; texte → `agent_message_chunk`, `tool.call`/`tool.result`
 *   → `tool_call`/`tool_call_update` (effet en `kind`, diff des patchs en contenu `diff`) ;
 * - carte d'approbation → `session/request_permission` (une fois / pour la session / toujours / refuser), décidée par
 *   `POST /v1/local/approvals/{id}/decide` ; une carte FORTE n'est pas proposée : l'appel dit où elle attend (le
 *   téléphone si le noyau l'a déposée chez nokker.ai, sinon le terminal `nokker`) ;
 * - `session/cancel` → `POST /v1/threads/{id}/cancel`, réponse `stopReason: "cancelled"` ;
 * - `/cost`, `/diff`, `/plan`, `/checkpoints` : sans tour modèle (`GET /v1/local/cost`, `POST /v1/local/tools/call`).
 */
import {
  EditorSession,
  LocalEventHub,
  NokkerApiError,
  formatCostLine,
  hostPathOf,
  parseToolJson,
  type ChatAttachment,
  type CheckpointDiff,
  type CheckpointInfo,
  type EditorApprovalCard,
  type EditorDiff,
  type EditorFs,
  type EditorTexts,
  type EditorToolCall,
  type LocalChoice,
  type NokkerClient,
  type TodoResult,
  type TurnCostEvent,
  skippedReasonText,
} from "@nokker-apps/sdk";
import { choiceLabel, strongText } from "../approval-model.js";
import { costLang, t } from "../i18n/index.js";
import { checkpointReason, reasonCodeOf } from "../localtools.js";
import { localPathFor, serverCwdFor, type ServerCwd, type WslContext } from "../wslcwd.js";
import { RPC, RpcFailure, type JsonRpcId, type RpcPeer } from "./rpc.js";

/** Version du protocole ACP parlée ici (schéma v1 du SDK officiel `@agentclientprotocol/sdk`, entrée stable). */
export const ACP_PROTOCOL_VERSION = 1;

type ContentBlock =
  | { type: "text"; text: string }
  | { type: "image"; data: string; mimeType: string; uri?: string | null }
  | { type: "audio"; data: string; mimeType: string }
  | { type: "resource_link"; uri: string; name: string; mimeType?: string | null }
  | { type: "resource"; resource: { uri: string; text?: string; blob?: string; mimeType?: string | null } };

type PermissionOutcome = { outcome: { outcome: "cancelled" } | { outcome: "selected"; optionId: string } };

export interface AcpAgentDeps {
  peer: RpcPeer;
  /** Client authentifié (jeton local) : appelé à la première session, pour qu'`initialize` marche noyau éteint. */
  connect: () => Promise<NokkerClient>;
  fs: EditorFs;
  version: string;
  log?: (level: "info" | "warn" | "error", msg: string) => void;
  /** Ligne de coût sous chaque tour (défaut : oui). */
  costLine?: boolean;
  /** Windows + Lokkal dans WSL (lokkal.json `wsl_distro`) : l'éditeur parle en chemins Windows (UNC, C:\…), le noyau en
   * chemins Linux (wslcwd.ts). Absent : chemins tels quels. */
  wsl?: WslContext;
}

/** Commandes annoncées à l'éditeur (calculées à l'annonce : la langue peut être choisie après le chargement du module). */
function commands(): Array<{ name: string; description: string }> {
  return [
    { name: "cost", description: t("Cost of the session and of the day (no model call)") },
    { name: "diff", description: t("Diff since the last checkpoint (no model call)") },
    { name: "plan", description: t("Plan of the thread (no model call)") },
    { name: "checkpoints", description: t("Checkpoints of the thread (no model call)") },
  ];
}

/** Textes que la session du SDK produit elle-même (notices), dans la langue du client. */
export function editorTexts(): EditorTexts {
  return {
    subagentStarted: (goal) => t("Sub-agent started: {0}", goal),
    subagentFinished: (status, commits) => (commits ? t("Sub-agent finished ({0}): {1} commit(s)", status, commits) : t("Sub-agent finished ({0})", status)),
    imageSkipped: t("Image not read: the model has no vision."),
    imageSkippedFor: (reason, count) => skippedReasonText(reason, count, costLang()) ?? t("Image not read: the model has no vision."),
    approvedExecuted: t("Approved: run by the kernel."),
    executionFailed: t("Run failed."),
    cardExpired: t("Card expired: not run."),
    rejected: t("Rejected: not run."),
  };
}

const MAX_IMAGES = 4;

export function toolKind(name: string, effect: string | null): string {
  if (name === "read_file" || name === "skill_view" || name === "checkpoint_list") return "read";
  if (name === "search_files") return "search";
  if (name === "write_file" || name === "patch" || name === "checkpoint_restore") return "edit";
  if (name === "terminal" || name.startsWith("process_")) return "execute";
  if (name === "web_fetch" || name === "web_search") return "fetch";
  if (name === "delegate" || name === "todo") return "think";
  if (effect === "read") return "read";
  if (effect === "write") return "edit";
  return "other";
}

export function toolTitle(name: string, args: Record<string, unknown>, cwd: string, serverCwd?: string): string {
  if (name === "terminal" && typeof args.command === "string") return t("terminal: {0}", args.command);
  for (const key of ["path", "pattern", "query", "url", "goal"]) {
    const v = args[key];
    if (typeof v === "string" && v) {
      const host = key === "path" ? hostPathOf(v, cwd, serverCwd) : null;
      const shown = host ? host.slice(cwd.replace(/[\\/]+$/, "").length + 1) || v : v;
      return `${name} ${shown.length > 120 ? `${shown.slice(0, 120)}…` : shown}`;
    }
  }
  return name;
}

/** Contenu ACP → texte du tour + pièces jointes (LOKKAL.md §7.6). Les fichiers cités restent des chemins : le noyau les lit
 * dans le dossier de la session. */
export function promptToRequest(blocks: ContentBlock[], cwd: string): { text: string; attachments: ChatAttachment[] } {
  const parts: string[] = [];
  const attachments: ChatAttachment[] = [];
  let images = 0;
  for (const b of blocks) {
    if (b.type === "text") parts.push(b.text);
    else if (b.type === "image") {
      images += 1;
      attachments.push({ data: b.data, media_type: b.mimeType, name: `image-${images}.${(b.mimeType.split("/")[1] ?? "png").replace("jpeg", "jpg")}` });
    } else if (b.type === "resource_link") {
      const rel = relFromUri(b.uri, cwd);
      if (rel && /^image\//.test(b.mimeType ?? "")) {
        images += 1;
        attachments.push({ path: rel });
      } else parts.push(rel ? `@${rel}` : b.uri);
    } else if (b.type === "resource") {
      const r = b.resource;
      const label = relFromUri(r.uri, cwd) ?? r.uri;
      if (typeof r.text === "string") parts.push(t("\n{0}:\n```\n{1}\n```\n", label, r.text));
      else if (typeof r.blob === "string" && /^image\//.test(r.mimeType ?? "")) {
        images += 1;
        attachments.push({ data: r.blob, media_type: r.mimeType ?? undefined, name: label.split(/[\\/]/).pop() ?? "image" });
      } else parts.push(label);
    }
  }
  if (images > MAX_IMAGES) throw new RpcFailure(RPC.invalidParams, t("At most {0} images per message", MAX_IMAGES));
  return { text: parts.join(" ").replace(/ \n/g, "\n").trim(), attachments };
}

/** `file:///…/src/a.py#L10:20` → `src/a.py#L10:20` s'il est sous `cwd`, sinon `null`. */
export function relFromUri(uri: string, cwd: string): string | null {
  if (!uri.startsWith("file://")) return null;
  let path: string;
  let frag = "";
  try {
    const u = new URL(uri);
    path = decodeURIComponent(u.pathname);
    if (/^\/[A-Za-z]:\//.test(path)) path = path.slice(1);
    frag = u.hash;
  } catch {
    return null;
  }
  const host = hostPathOf(path, cwd);
  if (!host) return null;
  return host.slice(cwd.replace(/[\\/]+$/, "").length + 1) + frag;
}

function diffContent(d: EditorDiff): Record<string, unknown> {
  return { type: "diff", path: d.path, oldText: d.oldText, newText: d.newText };
}

function textContent(text: string): Record<string, unknown> {
  return { type: "content", content: { type: "text", text } };
}

function apiFailure(err: unknown, cwd?: string): RpcFailure {
  if (err instanceof RpcFailure) return err;
  if (err instanceof NokkerApiError) {
    let msg = err.serverMessage;
    if (typeof err.body === "string") {
      try {
        const m = (JSON.parse(err.body) as { error?: { message?: string } }).error?.message;
        if (m) msg = m;
      } catch {
        // corps non JSON
      }
    }
    if (err.status === 401) return new RpcFailure(RPC.authRequired, t("local token rejected by the kernel (nokker doctor)"));
    if (err.status === 403 && cwd) return new RpcFailure(RPC.invalidParams, t("folder outside the roots declared in Lokkal: {0} ({1})", cwd, msg));
    if (err.status === 404) return new RpcFailure(RPC.resourceNotFound, msg);
    if (err.status === 400) return new RpcFailure(RPC.invalidParams, msg);
    return new RpcFailure(RPC.internalError, msg);
  }
  const m = err instanceof Error ? err.message : String(err);
  if (/fetch failed|ECONNREFUSED|ENOTFOUND/.test(m)) return new RpcFailure(RPC.internalError, t("kernel unreachable (is Lokkal running? nokker doctor)"));
  return new RpcFailure(RPC.internalError, m);
}

interface AcpSession {
  core: EditorSession;
  /** Requêtes `session/request_permission` en cours, par carte. */
  permissionRequests: Map<string, JsonRpcId>;
  /** Appels d'outil synthétiques (carte sans appel connu). */
  announced: Set<string>;
  /** Cartes fortes montrées, par carte : l'appel qui porte le texte « où elle attend ». */
  strongCalls: Map<string, string>;
  cancelling: boolean;
}

export class AcpAgent {
  private client: NokkerClient | null = null;
  private hub: LocalEventHub | null = null;
  private sessions = new Map<string, AcpSession>();

  constructor(private readonly deps: AcpAgentDeps) {
    const p = deps.peer;
    p.onRequest("initialize", (params) => this.initialize(params));
    p.onRequest("authenticate", async () => ({}));
    p.onRequest("session/new", (params) => this.newSession(params));
    p.onRequest("session/load", (params) => this.loadSession(params));
    p.onRequest("session/list", (params) => this.listSessions(params));
    p.onRequest("session/prompt", (params) => this.prompt(params));
    p.onNotification("session/cancel", (params) => this.cancel(params));
  }

  dispose(): void {
    for (const s of this.sessions.values()) s.core.dispose();
    this.hub?.close();
  }

  private log(level: "info" | "warn" | "error", msg: string): void {
    this.deps.log?.(level, `acp: ${msg}`);
  }

  private async initialize(params: unknown): Promise<unknown> {
    const asked = (params as { protocolVersion?: unknown })?.protocolVersion;
    this.log("info", `initialize (client v${String(asked)})`);
    return {
      // L'agent répond par la version la plus récente qu'il parle ; le client se déconnecte s'il ne la parle pas.
      protocolVersion: ACP_PROTOCOL_VERSION,
      agentCapabilities: {
        loadSession: true,
        promptCapabilities: { image: true, audio: false, embeddedContext: true },
        mcpCapabilities: { http: false, sse: false },
        sessionCapabilities: { list: {} },
      },
      authMethods: [],
      agentInfo: { name: "nokker", title: "Nokker", version: this.deps.version },
    };
  }

  private async ensureClient(): Promise<{ client: NokkerClient; hub: LocalEventHub }> {
    if (!this.client) {
      try {
        this.client = await this.deps.connect();
      } catch (err) {
        throw err instanceof RpcFailure ? err : new RpcFailure(RPC.authRequired, err instanceof Error ? err.message : String(err));
      }
      this.hub = new LocalEventHub(this.client, (err) => this.log("warn", `events: ${String(err)}`));
    }
    return { client: this.client, hub: this.hub! };
  }

  private session(sessionId: unknown): AcpSession {
    const s = typeof sessionId === "string" ? this.sessions.get(sessionId) : undefined;
    if (!s) throw new RpcFailure(RPC.resourceNotFound, t("unknown session: {0}", String(sessionId)));
    return s;
  }

  private register(core: EditorSession): AcpSession {
    const s: AcpSession = { core, permissionRequests: new Map(), announced: new Set(), strongCalls: new Map(), cancelling: false };
    this.sessions.set(core.threadId, s);
    // Les commandes s'annoncent juste après la réponse à session/new|load.
    setTimeout(() => this.update(core.threadId, { sessionUpdate: "available_commands_update", availableCommands: commands() }), 0);
    return s;
  }

  private wslCtx(): WslContext {
    return this.deps.wsl ?? { platform: process.platform, wslDistro: null };
  }

  /** Dossier de l'éditeur → dossier du noyau ; une autre distro WSL que celle de Lokkal est refusée avec la marche à suivre. */
  private target(cwd: string): ServerCwd {
    const target = serverCwdFor(cwd, this.wslCtx());
    if (target.kind === "other-distro") {
      throw new RpcFailure(RPC.invalidParams, t("folder {0} is in the WSL distribution {1}, but Lokkal runs in {2}: open the project in {2}", cwd, target.distro, this.wslCtx().wslDistro ?? ""));
    }
    return target;
  }

  /** 403 sur un dossier d'un disque Windows (essayé en /mnt/<lettre>) : dire quoi faire plutôt que « hors des racines ». */
  private failure(err: unknown, cwd: string, target: ServerCwd): RpcFailure {
    if (target.kind === "drive" && err instanceof NokkerApiError && err.status === 403) {
      return new RpcFailure(RPC.invalidParams, t("folder {0} is on the Windows drive {1} ({2} in WSL), outside the roots declared in Lokkal: open the project inside WSL (\\\\wsl.localhost\\{3}\\home\\<you>\\<project>)", cwd, target.drive, target.cwd, this.wslCtx().wslDistro ?? ""));
    }
    return apiFailure(err, target.kind === "same" ? cwd : target.cwd);
  }

  private async newSession(params: unknown): Promise<unknown> {
    const { cwd, mcpServers } = (params ?? {}) as { cwd?: unknown; mcpServers?: unknown[] };
    if (typeof cwd !== "string" || !cwd) throw new RpcFailure(RPC.invalidParams, t("cwd missing"));
    if (Array.isArray(mcpServers) && mcpServers.length) this.log("info", `${mcpServers.length} MCP server(s) from the editor ignored (connectors live in the kernel)`);
    const target = this.target(cwd);
    const { client, hub } = await this.ensureClient();
    try {
      const core = await EditorSession.open(client, hub, cwd, this.deps.fs, { texts: editorTexts(), serverCwd: target.cwd });
      this.register(core);
      this.log("info", `session ${core.threadId} sur ${cwd}${target.kind === "same" ? "" : ` (${target.cwd})`}`);
      return { sessionId: core.threadId };
    } catch (err) {
      throw this.failure(err, cwd, target);
    }
  }

  private async loadSession(params: unknown): Promise<unknown> {
    const { sessionId, cwd } = (params ?? {}) as { sessionId?: unknown; cwd?: unknown };
    if (typeof sessionId !== "string" || typeof cwd !== "string") throw new RpcFailure(RPC.invalidParams, t("sessionId and cwd required"));
    const { client, hub } = await this.ensureClient();
    let known;
    try {
      known = (await client.listLocalSessions()).find((s) => s.thread_id === sessionId);
    } catch (err) {
      throw apiFailure(err);
    }
    if (!known) throw new RpcFailure(RPC.resourceNotFound, t("unknown local session: {0}", sessionId));
    this.sessions.get(sessionId)?.core.dispose();
    // Dossier côté éditeur : celui qu'il annonce s'il désigne le dossier du noyau, sinon le dossier du noyau vu de l'hôte.
    const hostCwd = serverCwdFor(cwd, this.wslCtx()).cwd === known.cwd ? cwd : localPathFor(known.cwd, this.wslCtx());
    const core = await EditorSession.open(client, hub, hostCwd, this.deps.fs, { threadId: sessionId, texts: editorTexts(), serverCwd: known.cwd });
    // L'historique est rejoué AVANT la réponse (ACP : session/load).
    for (const m of await core.history().catch(() => [])) {
      this.update(sessionId, {
        sessionUpdate: m.role === "user" ? "user_message_chunk" : "agent_message_chunk",
        content: { type: "text", text: m.content },
      });
    }
    this.register(core);
    return {};
  }

  private async listSessions(params: unknown): Promise<unknown> {
    const { cwd } = (params ?? {}) as { cwd?: unknown };
    const { client } = await this.ensureClient();
    // Filtre sur le dossier du noyau ; chaque session est rendue avec le dossier vu de l'éditeur.
    const wanted = typeof cwd === "string" && cwd ? serverCwdFor(cwd, this.wslCtx()).cwd : null;
    try {
      const all = await client.listLocalSessions();
      return {
        sessions: all
          .filter((s) => wanted === null || s.cwd === wanted)
          .map((s) => ({ sessionId: s.thread_id, cwd: wanted !== null ? cwd : localPathFor(s.cwd, this.wslCtx()), ...(s.title ? { title: s.title } : {}), ...(s.last_turn_at ? { updatedAt: s.last_turn_at } : {}) })),
      };
    } catch (err) {
      throw apiFailure(err);
    }
  }

  private update(sessionId: string, update: Record<string, unknown>): void {
    this.deps.peer.notify("session/update", { sessionId, update });
  }

  private async prompt(params: unknown): Promise<unknown> {
    const { sessionId, prompt } = (params ?? {}) as { sessionId?: unknown; prompt?: unknown };
    const s = this.session(sessionId);
    const sid = s.core.threadId;
    if (!Array.isArray(prompt)) throw new RpcFailure(RPC.invalidParams, t("prompt missing"));
    const { text, attachments } = promptToRequest(prompt as ContentBlock[], s.core.cwd);
    const command = text.match(/^\/(cost|diff|plan|checkpoints)\b\s*(.*)$/s);
    if (command && attachments.length === 0) {
      await this.runCommand(s, command[1]!, command[2]!.trim());
      return { stopReason: "end_turn" };
    }
    if (!text && attachments.length === 0) return { stopReason: "end_turn" };
    s.cancelling = false;
    let cost: TurnCostEvent | null = null;
    try {
      const out = await s.core.prompt(
        text,
        {
          onText: (t) => this.update(sid, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: t } }),
          onToolStart: (t) => this.toolStart(sid, t),
          onToolEnd: (t) => this.toolEnd(sid, t),
          onApproval: (card) => void this.askPermission(s, card),
          onApprovalUpdate: (card) => this.strongUpdated(s, card),
          onApprovalClosed: (id) => this.permissionClosed(s, id),
          // Une ligne sous chaque tour : celui de la demande, puis chaque tour de suite (après une décision).
          onCost: (c) => {
            if (this.deps.costLine !== false && !s.cancelling) {
              this.update(sid, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: `\n\n_${formatCostLine(c, costLang())}_\n\n` } });
            }
          },
          onNotice: (n) => this.update(sid, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: `\n\n> ${n}\n\n` } }),
        },
        { attachments },
      );
      cost = out.cost;
      const { type: _t, ...costMeta } = (cost ?? { type: "" }) as TurnCostEvent;
      void _t;
      return { stopReason: out.stopReason, ...(cost ? { _meta: { nokker: { cost: costMeta } } } : {}) };
    } catch (err) {
      if (s.cancelling) return { stopReason: "cancelled" };
      throw apiFailure(err, s.core.cwd);
    }
  }

  private toolStart(sid: string, t: EditorToolCall): void {
    this.update(sid, {
      sessionUpdate: "tool_call",
      toolCallId: t.callId,
      title: `${t.depth ? "↳ " : ""}${toolTitle(t.name, t.args, this.sessions.get(sid)?.core.cwd ?? "", this.sessions.get(sid)?.core.serverCwd)}`,
      kind: toolKind(t.name, t.effect),
      status: "in_progress",
      rawInput: t.args,
      ...(t.locations.length ? { locations: t.locations.map((path) => ({ path })) } : {}),
    });
  }

  private toolEnd(sid: string, t: EditorToolCall): void {
    const content: Record<string, unknown>[] = t.diffs.map(diffContent);
    if (t.preview && (t.diffs.length === 0 || t.status === "failed")) content.push(textContent(t.preview));
    this.update(sid, {
      sessionUpdate: "tool_call_update",
      toolCallId: t.callId,
      status: t.status,
      ...(content.length ? { content } : {}),
      rawOutput: { preview: t.preview, ms: t.ms, effect: t.effect },
    });
  }

  private async askPermission(s: AcpSession, card: EditorApprovalCard): Promise<void> {
    const sid = s.core.threadId;
    const a = card.approval;
    let toolCallId = card.callId;
    if (!toolCallId) {
      toolCallId = `appr:${a.id}`;
      if (!s.announced.has(toolCallId)) {
        s.announced.add(toolCallId);
        this.update(sid, {
          sessionUpdate: "tool_call",
          toolCallId,
          title: toolTitle(a.tool_name, a.arguments, s.core.cwd, s.core.serverCwd),
          kind: toolKind(a.tool_name, a.effect),
          status: "pending",
          rawInput: a.arguments,
        });
      }
    }
    if (!card.choices) {
      // Carte forte : jamais décidée depuis l'éditeur ; le texte dit où elle attend.
      s.strongCalls.set(a.id, toolCallId);
      this.strongWhere(sid, toolCallId, card);
      return;
    }
    const options = card.choices.map((c, i) => ({
      optionId: `${c.id}:${i}`,
      name: c.rule ? t("{0}: {1}", choiceLabel(c, a.tool_name), c.rule) : choiceLabel(c, a.tool_name),
      kind: c.id === "reject" ? "reject_once" : c.id === "once" ? "allow_once" : "allow_always",
    }));
    const { id, promise } = this.deps.peer.request<PermissionOutcome>("session/request_permission", {
      sessionId: sid,
      toolCall: {
        toolCallId,
        title: toolTitle(a.tool_name, a.arguments, s.core.cwd, s.core.serverCwd),
        kind: toolKind(a.tool_name, a.effect),
        status: "pending",
        rawInput: a.arguments,
        content: [textContent(a.reason)],
      },
      options,
    });
    s.permissionRequests.set(a.id, id);
    let picked: LocalChoice | undefined;
    try {
      const res = await promise;
      if (res?.outcome?.outcome === "selected") {
        const optionId = res.outcome.optionId;
        picked = card.choices[Number(optionId.slice(optionId.lastIndexOf(":") + 1))];
        if (!picked || !optionId.startsWith(`${picked.id}:`)) picked = undefined;
      }
    } catch (err) {
      this.log("warn", `request_permission ${a.id}: ${String(err)}`);
    } finally {
      s.permissionRequests.delete(a.id);
    }
    if (s.cancelling) return; // le tour s'arrête : le noyau retire ses cartes
    // Pas de choix (annulé par l'éditeur, option inconnue) : refus, une seule fois.
    const choice = picked ?? card.choices.find((c) => c.id === "reject");
    if (!choice) return;
    try {
      await s.core.decide(a.id, choice);
    } catch (err) {
      this.log("warn", `decision ${a.id}: ${String(err)}`);
    }
  }

  private strongWhere(sid: string, toolCallId: string, card: EditorApprovalCard): void {
    this.update(sid, { sessionUpdate: "tool_call_update", toolCallId, status: "pending", content: [textContent(`${strongText(card)}\n${card.approval.reason}`)] });
  }

  /** Carte forte déposée chez nokker.ai après avoir été montrée : « au terminal » devient « attend ton téléphone ». */
  private strongUpdated(s: AcpSession, card: EditorApprovalCard): void {
    const toolCallId = s.strongCalls.get(card.approval.id);
    if (toolCallId && !card.choices) this.strongWhere(s.core.threadId, toolCallId, card);
  }

  private permissionClosed(s: AcpSession, approvalId: string): void {
    s.strongCalls.delete(approvalId);
    const reqId = s.permissionRequests.get(approvalId);
    if (reqId === undefined) return;
    s.permissionRequests.delete(approvalId);
    // Décidée ailleurs (terminal, téléphone) ou expirée : l'éditeur retire sa demande.
    this.deps.peer.notify("$/cancel_request", { requestId: reqId });
  }

  private async cancel(params: unknown): Promise<void> {
    const { sessionId } = (params ?? {}) as { sessionId?: unknown };
    const s = typeof sessionId === "string" ? this.sessions.get(sessionId) : undefined;
    if (!s) return;
    s.cancelling = true;
    await s.core.cancel();
  }

  private async runCommand(s: AcpSession, name: string, arg: string): Promise<void> {
    const sid = s.core.threadId;
    const say = (text: string): void => this.update(sid, { sessionUpdate: "agent_message_chunk", content: { type: "text", text } });
    const { client } = await this.ensureClient();
    try {
      if (name === "cost") {
        const c = await client.getLocalCost(sid);
        const mine = c.session ? t("{0} ({1} turn(s))", formatCostLine(c.session, costLang()), c.session.turns) : t("no turns");
        say(t("Session: {0}\nDay (UTC {1}): {2} ({3} turn(s))", mine, c.day.date, formatCostLine(c.day, costLang()), c.day.turns));
        return;
      }
      const tool = name === "diff" ? "checkpoint_diff" : name === "plan" ? "todo" : "checkpoint_list";
      const args = name === "diff" && arg ? { hash: arg } : {};
      const r = await client.callLocalTool(sid, tool, args);
      if (!r || !("content" in r)) {
        say(t("Action to approve in the thread."));
        return;
      }
      if (r.is_error) {
        say(r.content);
        return;
      }
      if (name === "diff") {
        const d = parseToolJson<CheckpointDiff>(r.content);
        const body = d?.diff ?? r.content;
        say(d?.message && !d.diff ? d.message : `${d?.stat ? `${d.stat}\n\n` : ""}\`\`\`diff\n${body}\n\`\`\``);
      } else if (name === "plan") {
        const plan = parseToolJson<TodoResult>(r.content);
        const todos = (plan?.todos ?? []).filter((x) => x.status !== "cancelled");
        if (!todos.length) {
          say(t("No plan on this thread."));
          return;
        }
        this.update(sid, {
          sessionUpdate: "plan",
          entries: todos.map((x) => ({ content: x.content, priority: "medium", status: x.status === "cancelled" ? "completed" : x.status })),
        });
      } else {
        const raw = parseToolJson<CheckpointInfo[] | { checkpoints?: CheckpointInfo[] }>(r.content);
        const list = Array.isArray(raw) ? raw : (raw?.checkpoints ?? []);
        say(
          list.length
            ? list.map((c, i) => t("{0}. `{1}` {2} — {3} ({4} file(s))", i + 1, c.short_hash, c.timestamp, checkpointReason(reasonCodeOf(r.reason_codes, c), c.reason), c.files_changed)).join("\n")
            : t("No checkpoints on this thread."),
        );
      }
    } catch (err) {
      if (err instanceof NokkerApiError && err.status === 409) say(t("A turn is in progress, try again afterwards."));
      else if (err instanceof NokkerApiError && err.status === 404) say(t("Not available on this server."));
      else say(t("Error: {0}", apiFailure(err).message));
    }
  }
}

export type { ContentBlock };
