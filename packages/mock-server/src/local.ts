/**
 * Sessions de code locales du mock (LOKKAL.md §7.4) : scénario réaliste « corrige le test X » —
 * read_file → search_files → patch (write) → terminal pytest (write) → terminal `rm -rf build`
 * (destructive → carte d'approbation locale). Aucun outil n'est réellement exécuté.
 *
 * Mode par défaut `accept_edits` : patch / write_file passent sans carte ; `terminal` (pytest, build) demande une
 * carte locale, le destructif une carte « forte-locale » (sans « toujours »), sauf règle `allow` (fichier de
 * réglages ou règle de session). `deny`, `plan` et hardline refusent sans carte (hardline : tool.result en erreur).
 *
 * Avant le premier appel non-READ exécuté d'un tour, un point de retour automatique (`autoCheckpoint`, comme le noyau).
 * `state.localWrites` : `patch` et `write_file` écrivent vraiment dans le dossier de la session.
 */
import { basename, isAbsolute, relative, resolve } from "node:path";
import { kernelGoalTurn } from "./goals.js";
import {
  argsSha256,
  decide,
  suggestRules,
  type Approval,
  type ApprovalContinuation,
  type LocalToolEffect,
  type SuggestedRuleKind,
  type LspDiagnosticItem,
} from "@nokker-apps/sdk";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { streamToolInput } from "./live-input.js";
import { autoCheckpoint } from "./localtools.js";
import { LOCAL_OWNER, MockState, normalize, randomId, type ApprovalOutcome } from "./state.js";
import { publishTurnCost } from "./cost.js";
import { children, type MockChild } from "./project.js";
import { MOCK_CALC_ERRORS, publishLspDiagnostics } from "./lsp.js";

const APPROVAL_TTL_MS = 300_000;

/** Commandes qu'aucune décision ne peut approuver (rm -rf /, mkfs, dd sur disque, fork bomb). */
export function isHardline(command: string): boolean {
  const c = command.trim().replace(/\s+/g, " ");
  if (/(^|[;&|] ?)rm (-[a-zA-Z]*[rf][a-zA-Z]* ?)+(--no-preserve-root )?(\/|\/\*|~|~\/|\$HOME)( |$)/.test(c)) return true;
  if (/(^|[;&|] ?)(sudo )?mkfs(\.\w+)?( |$)/.test(c)) return true;
  if (/(^|[;&|] ?)(sudo )?dd .*of=\/dev\/(sd|nvme|vd|hd|mmcblk)/.test(c)) return true;
  if (/:\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;\s*:/.test(c)) return true;
  return false;
}

/** Dossier sous une racine déclarée ? Renvoie la racine, `null` sinon. `roots === null` : tout accepter. */
export function rootFor(cwd: string, roots: string[] | null): string | null {
  const abs = resolve(cwd);
  if (!roots) return abs;
  for (const r of roots) {
    const root = resolve(r);
    const rel = relative(root, abs);
    if (rel === "" || (!rel.startsWith("..") && !isAbsolute(rel))) return root;
  }
  return null;
}

export function localTitle(cwd: string): string {
  return basename(resolve(cwd)) || "root";
}

/** Caviardage : secrets masqués, gros champs tronqués à 200 caractères. */
export function redactArgs(args: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(args)) {
    if (/token|secret|password|passwd|api[_-]?key|authorization/i.test(k)) out[k] = "***";
    else if (typeof v === "string" && v.length > 200) out[k] = `${v.slice(0, 200)}…`;
    else out[k] = v;
  }
  return out;
}

export interface LocalTurnResult {
  reply: string;
  cancelled: boolean;
  /** `turn.done.refused` (noyau du 01.11) : un effet refusé d'office (deny, hardline) ou une carte rejetée pendant le tour. */
  refused?: boolean;
  /** `turn.done.error` (noyau du 01.11) : le tour a échoué. */
  error?: { code: string; message: string; retry_at?: string };
}

interface Step {
  name: string;
  effect: LocalToolEffect;
  args: Record<string, unknown>;
  ms: number;
  ok?: boolean;
  preview: string;
  /** Écriture en direct (X22) : ce que le « modèle » écrit, montré avant le `tool.call`. */
  live?: { field: "content" | "new_string" | "patch"; text: string };
  /** Drapeau `state.lsp` : état du fichier publié en `lsp.diagnostics` après l'écriture réussie (lot 13). */
  diagnostics?: LspDiagnosticItem[];
}

function sleep(state: MockState, ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolveSleep) => {
    if (signal.aborted) return resolveSleep();
    const t = setTimeout(done, Math.max(0, Math.round(ms * state.speed)));
    function done(): void {
      signal.removeEventListener("abort", done);
      clearTimeout(t);
      resolveSleep();
    }
    signal.addEventListener("abort", done, { once: true });
  });
}

function scenarioFor(text: string): { kind: "fix" | "hardline" | "delegate" | "background" | "lsp" | "lspFix" | "fail" | "quota" | "long" | "plain"; test: string } {
  const n = normalize(text);
  const test = text.match(/\btest[\s_:]*([\w./-]+)/i)?.[1] ?? "test_app";
  // Tour en échec (D7) : `turn.done.error {code: provider_error}`.
  // Quota d'utilisation atteint : la phrase du noyau comme réponse, `turn.done.error {code: quota_exceeded, retry_at}`.
  if (/simulate (?:a )?quota|simule un quota/.test(n)) return { kind: "quota", test };
  if (/simulate (?:a |an )?(?:provider )?(?:error|failure)|simule une (?:erreur|panne)/.test(n)) return { kind: "fail", test };
  // Longue réponse streamée PENDANT le tour (D6) : l'annulation coupe le texte partiel (reset + réponse finale).
  if (/long (?:answer|reply|essay)|longue reponse/.test(n)) return { kind: "long", test };
  if (/rm -rf \/|mkfs|fork bomb|efface tout le disque|wipe the (?:whole|entire) disk/.test(n)) return { kind: "hardline", test };
  if (/arriere-plan|background/.test(n)) return { kind: "background", test };
  // Diagnostics de langage (lot 13) : « break the types » écrit deux erreurs dans src/calc.py, « fix the type errors » les répare.
  if (/type errors?|erreurs? de typage|diagnostics?/.test(n)) return { kind: /(corrig|repar|fix)/.test(n) ? "lspFix" : "lsp", test };
  if (/break the types|casse le typage/.test(n)) return { kind: "lsp", test };
  if (/sous-?agent|sub-?agent|delegu|delegate|en parallele|in parallel/.test(n)) return { kind: "delegate", test };
  if (/(corrig|repar|fix|debug)/.test(n) && /test/.test(n)) return { kind: "fix", test };
  return { kind: "plain", test };
}

/** Vérifications d'objectif déjà répondues, par fil (scénario `/goal`). */
const goalChecks = new WeakMap<MockState, Map<string, number>>();

/** Faux modèle pour `/goal` de la CLI : une vérification (les deux marqueurs dans la demande) répond `GOAL: CONTINUE`
 * `goalChecksBeforeDone` fois par fil, puis `GOAL: DONE` ; une relance (« Continue toward the session goal ») répond
 * une phrase. `null` : ce n'est pas un tour d'objectif. */
async function goalTurn(state: MockState, threadId: string, userText: string, signal: AbortSignal): Promise<LocalTurnResult | null> {
  const check = userText.includes("GOAL: DONE") && userText.includes("GOAL: CONTINUE");
  const cont = /^Continue toward the session goal/.test(userText);
  if (!check && !cont) return null;
  await sleep(state, 120, signal);
  if (signal.aborted) return { reply: "", cancelled: true };
  if (cont) return { reply: "I did one more step toward the goal.", cancelled: false };
  let m = goalChecks.get(state);
  if (!m) goalChecks.set(state, (m = new Map()));
  const n = m.get(threadId) ?? 0;
  m.set(threadId, n + 1);
  return n < state.goalChecksBeforeDone
    ? { reply: "Not yet: one step is left.\nGOAL: CONTINUE", cancelled: false }
    : { reply: "Yes, everything asked is done.\nGOAL: DONE", cancelled: false };
}

export async function runLocalTurn(
  state: MockState,
  threadId: string,
  turnId: string,
  userText: string,
  signal: AbortSignal,
  onPartial?: (text: string) => void,
  control?: string,
): Promise<LocalTurnResult> {
  const kernel = await kernelGoalTurn(state, threadId, control, signal);
  if (kernel) return kernel;
  const goal = await goalTurn(state, threadId, userText, signal);
  if (goal) return goal;
  const sc = scenarioFor(userText);
  const meta = state.localSessions.get(threadId);
  const folder = meta ? localTitle(meta.cwd) : "folder";
  const testFile = sc.test.includes(".") ? sc.test : `tests/${sc.test.startsWith("test_") ? sc.test : `test_${sc.test}`}.py`;
  const steps: Step[] = [];
  let rejected = false;

  if (sc.kind === "fail") {
    await sleep(state, 60, signal);
    if (signal.aborted) return { reply: "", cancelled: true };
    return {
      reply: "The model provider did not answer; the turn stopped without a conclusion.",
      cancelled: false,
      error: { code: "provider_error", message: "upstream 502 (mock)" },
    };
  }
  if (sc.kind === "quota") {
    await sleep(state, 60, signal);
    if (signal.aborted) return { reply: "", cancelled: true };
    const retryAt = "2026-12-01T00:00:00Z";
    return {
      reply: "Usage quota reached. It renews on 1 December at 01:00 (Swiss time). You can also upgrade to a higher plan from your account.",
      cancelled: false,
      error: { code: "quota_exceeded", message: "usage quota reached", retry_at: retryAt },
    };
  }
  if (sc.kind === "long") {
    // Le texte part au fil de l'eau (jetons en direct) : `onPartial` l'écrit dans le flux du tour, avant la fin.
    const words = "Here is a long answer, written word by word so that a cancellation catches it halfway through the text and the client must drop the partial text it already shows.".split(" ");
    let text = "";
    for (const w of words) {
      await sleep(state, 40, signal);
      if (signal.aborted) return { reply: "", cancelled: true };
      text += `${w} `;
      onPartial?.(`${w} `);
    }
    return { reply: text.trim(), cancelled: false };
  }
  if (sc.kind === "plain") {
    await sleep(state, 120, signal);
    return signal.aborted
      ? { reply: "", cancelled: true }
      : { reply: `Local session on “${folder}”. Ask me for example “fix test ${sc.test}”.`, cancelled: false };
  }
  if (sc.kind === "hardline") {
    steps.push({ name: "terminal", effect: "destructive", args: { command: "rm -rf /" }, ms: 40, preview: "" });
  } else if (sc.kind === "delegate") {
    const r = await runDelegate(state, threadId, turnId, signal);
    return r;
  } else if (sc.kind === "background") {
    return runBackgroundDelegate(state, threadId, turnId);
  } else if (sc.kind === "lsp" || sc.kind === "lspFix") {
    const broken = sc.kind === "lsp";
    steps.push({
      name: "patch",
      effect: "write",
      args: { path: "src/calc.py", old: broken ? "return total" : "return totl.foo", new: broken ? "return totl.foo" : "return total" },
      ms: 60,
      preview: broken ? "--- src/calc.py\n-    return total\n+    return totl.foo" : "--- src/calc.py\n-    return totl.foo\n+    return total",
      diagnostics: broken ? MOCK_CALC_ERRORS : [],
    });
    const r = await runSteps(state, threadId, turnId, steps, signal);
    if (r.cancelled) return { reply: "", cancelled: true };
    return { reply: broken ? "I edited `src/calc.py`." : "I fixed the type errors in `src/calc.py`.", cancelled: false };
  } else {
    steps.push(
      { name: "read_file", effect: "read", args: { path: testFile }, ms: 12, preview: `def test_add():\n    assert add(2, 3) == 5\n# ${testFile}` },
      { name: "search_files", effect: "read", args: { pattern: "def add", path: "src" }, ms: 31, preview: "src/app.py:3: def add(a, b):\n1 result" },
      {
        name: "patch",
        effect: "write",
        args: { path: "src/app.py", old: "return a - b", new: "return a + b" },
        ms: 120,
        preview: "--- src/app.py\n-    return a - b\n+    return a + b",
        live: {
          field: "new_string",
          text: 'def add(a, b):\n    """Sum of a and b."""\n    return a + b\n\n\ndef sub(a, b):\n    return a - b\n',
        },
      },
      { name: "terminal", effect: "write", args: { command: `pytest -q ${testFile}` }, ms: 480, preview: ".                                  [100%]\n1 passed in 0.12s" },
      { name: "terminal", effect: "destructive", args: { command: "rm -rf build" }, ms: 60, preview: "build/ removed" },
    );
  }

  const r = await runSteps(state, threadId, turnId, steps, signal);
  if (r.cancelled) return { reply: "", cancelled: true };
  if (r.pending) {
    // Style `kernel` : le tour s'arrête sur la carte ; une approbation lancera la suite (`continueAfterDecision`).
    const { pending, pendingStep, rest } = r;
    state.continuations.set(pending.id, {
      threadId,
      run: () => continueAfterDecision(state, threadId, pending, pendingStep!, rest, sc.test),
      refuse: () => continueAfterRefusal(state, threadId, pending, rest, sc.test),
    });
    return { reply: `The command \`${String(pending.arguments.command ?? pending.tool_name)}\` is waiting for your approval on the card.`, cancelled: false };
  }
  rejected = r.rejected;
  const refusedFlag = r.refused ? { refused: true } : {};

  if (sc.kind === "hardline") {
    return { reply: "The core forbids this command, I am not running it.", cancelled: false, ...refusedFlag };
  }
  if (state.effectiveSettings(threadId).mode === "plan") {
    return { reply: "Plan mode, nothing written. Plan: 1) fix `add()` in `src/app.py` (it returns a - b); 2) re-run the test; 3) clean `build/`.", cancelled: false };
  }
  return {
    reply: rejected
      ? `I fixed \`src/app.py\` (add returned a - b) and test ${sc.test} passes. I did not clean \`build/\`: deletion refused.`
      : `I fixed \`src/app.py\` (add returned a - b), test ${sc.test} passes and \`build/\` is cleaned up.`,
    cancelled: false,
    ...refusedFlag,
  };
}

/** Joue des étapes d'outil ; en style `kernel`, s'arrête sur la première carte (`pending`, étapes restantes dans `rest`). */
async function runSteps(
  state: MockState,
  threadId: string,
  turnId: string,
  steps: Step[],
  signal: AbortSignal,
): Promise<{ cancelled: boolean; rejected: boolean; refused?: boolean; pending?: Approval; pendingStep?: Step; rest: Step[] }> {
  let rejected = false;
  let refused = false;
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i]!;
    if (signal.aborted) return { cancelled: true, rejected, rest: [] };
    const callId = randomId("call");
    const shownArgs = redactArgs(step.args);
    if (step.live && (step.name === "write_file" || step.name === "patch")) {
      await streamToolInput(state, { threadId, turnId, callId, name: step.name, path: String(step.args.path ?? ""), ...step.live }, signal);
      if (signal.aborted) return { cancelled: true, rejected, rest: [] };
    }
    state.publish({ type: "tool.call", thread_id: threadId, turn_id: turnId, call_id: callId, name: step.name, effect: step.effect, args: shownArgs });
    const hard = step.name === "terminal" && isHardline(String(step.args.command ?? ""));
    // Hardline : refus direct SANS carte, l'outil revient en erreur (permissions:hardline).
    const settings = state.effectiveSettings(threadId);
    const verdict = hard ? "deny" : decide(settings, step.name, step.args, step.effect);
    // Refused by plan mode (and not by a deny rule): `reason: "plan_mode"` on the tool.result.
    const planRefusal = !hard && verdict === "deny" && settings.mode === "plan" && decide({ ...settings, mode: "default" }, step.name, step.args, step.effect) !== "deny";
    let ok = step.ok ?? true;
    let preview = step.preview;
    let approvalId: string | undefined;
    if (hard) {
      ok = false;
      refused = true;
      preview = "refusé : commande interdite (hardline)";
    } else if (planRefusal) {
      ok = false;
      preview = "refusé : mode plan (rien n'est écrit)";
    } else if (verdict === "deny") {
      ok = false;
      refused = true;
      preview = "refusé par une règle (deny)";
    } else if (verdict === "ask" && state.approvalStyle === "kernel") {
      const card = postLocalApproval(state, threadId, turnId, step, "cli", callId);
      state.publish({
        type: "tool.result",
        thread_id: threadId,
        turn_id: turnId,
        call_id: callId,
        name: step.name,
        is_error: false,
        ms: 0,
        effect: step.effect,
        preview: `EN ATTENTE D'APPROBATION HUMAINE (${card.rule}) [approval:${card.id}]. L'action n'a pas été exécutée. L'utilisateur décide sur la carte : ne rappelle pas l'outil.`,
      });
      return { cancelled: false, rejected, pending: card, pendingStep: step, rest: steps.slice(i + 1) };
    } else if (verdict === "ask") {
      const outcome = await askLocalApproval(state, threadId, turnId, step, (a) => (approvalId = a.id), "cli", callId);
      if (outcome === "cancelled") {
        state.publish({ type: "tool.result", thread_id: threadId, turn_id: turnId, call_id: callId, name: step.name, is_error: true, ms: 0, effect: step.effect, preview: "annulé" });
        return { cancelled: true, rejected, rest: [] };
      }
      if (outcome !== "approved") {
        ok = false;
        rejected = true;
        preview = outcome === "expired" ? "approbation expirée — refusé" : "refusé par l'utilisateur";
        approvalId = undefined;
      }
    }
    if (ok && step.effect !== "read") autoCheckpoint(state, threadId, turnId, step.name);
    if (ok) await sleep(state, step.ms, signal);
    if (ok && !signal.aborted && state.localWrites) {
      const w = await applyWrite(state, threadId, step);
      if (w) {
        ok = false;
        preview = w;
      }
    }
    if (signal.aborted) {
      state.publish({ type: "tool.result", thread_id: threadId, turn_id: turnId, call_id: callId, name: step.name, is_error: true, ms: step.ms, effect: step.effect, preview: "annulé" });
      return { cancelled: true, rejected, rest: [] };
    }
    state.publish({
      type: "tool.result",
      thread_id: threadId,
      turn_id: turnId,
      call_id: callId,
      name: step.name,
      is_error: !ok,
      ms: ok ? step.ms : 0,
      effect: step.effect,
      preview: preview.split("\n").slice(0, 3).join("\n"),
      ...(planRefusal ? { reason: "plan_mode" } : hard ? { reason: "hardline" } : verdict === "deny" ? { reason: "deny_rule" } : {}),
      // Outil exécuté après sa carte : le résultat porte la carte, comme celui de l'exécuteur du noyau.
      ...(approvalId ? { approval_id: approvalId } : {}),
    });
    // Diagnostics après l'édition (lot 13) : publiés après le `tool.result`, comme le crochet du noyau.
    if (ok && step.diagnostics) publishLspDiagnostics(state, threadId, String(step.args.path ?? ""), step.diagnostics);
  }
  return { cancelled: false, rejected, refused: refused || rejected, rest: [] };
}

/** `localWrites` : `patch {path, old, new}` remplace le passage, `write_file {path, content}` écrit le fichier, dans le
 * dossier de la session. Rend l'erreur (passage introuvable, chemin hors du dossier), `null` si c'est écrit. */
async function applyWrite(state: MockState, threadId: string, step: Step): Promise<string | null> {
  if (step.name !== "patch" && step.name !== "write_file") return null;
  const cwd = state.localSessions.get(threadId.split("/sa-")[0]!)?.cwd;
  const rel = typeof step.args.path === "string" ? step.args.path : "";
  if (!cwd || !rel) return null;
  const target = resolve(cwd, rel);
  const rootRel = relative(cwd, target);
  if (rootRel.startsWith("..") || isAbsolute(rootRel)) return `chemin hors du dossier : ${rel}`;
  if (step.name === "write_file") {
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, String(step.args.content ?? ""));
    return null;
  }
  const old = String(step.args.old ?? step.args.old_string ?? "");
  const now = String(step.args.new ?? step.args.new_string ?? "");
  let text: string;
  try {
    text = await readFile(target, "utf-8");
  } catch {
    return `fichier introuvable : ${rel}`;
  }
  if (!old || !text.includes(old)) return `passage introuvable dans ${rel}`;
  await writeFile(target, text.replace(old, now));
  return null;
}

/** Style `kernel`, après une APPROBATION, verrou du fil tenu (`scheduleLocalDecision`) — comme l'exécuteur du noyau
 * (LOKKAL.md §7.4.9) : l'outil de la carte s'exécute, son `tool.result` part avec le `call_id` de l'appel resté en
 * attente, `approval_id` et le `turn_id` du tour qui a posé la carte ; puis un tour de suite joue les étapes restantes,
 * éventuellement arrêtées sur une nouvelle carte. */
async function continueAfterDecision(
  state: MockState,
  threadId: string,
  card: Approval,
  step: Step,
  rest: Step[],
  test: string,
): Promise<void> {
  const ran = new AbortController();
  if (step.effect !== "read") autoCheckpoint(state, threadId, `${card.thread_id}:${card.turn_index}`, step.name);
  await sleep(state, step.ms, ran.signal);
  card.status = "executed";
  card.result_summary = step.preview.split("\n")[0] ?? "executed";
  state.publish({
    type: "tool.result",
    thread_id: card.thread_id,
    turn_id: `${card.thread_id}:${card.turn_index}`,
    ...(card.call_id ? { call_id: card.call_id } : {}),
    approval_id: card.id,
    name: card.tool_name,
    ok: true,
    is_error: false,
    preview: step.preview.slice(0, 1200),
    ms: step.ms,
  });

  await followUpTurn(state, threadId, card, rest, test, "approved");
}

/** Refus d'une carte (noyau n27, `POST …/decide` → 202) : l'appel resté en attente se ferme sur un `tool.result`
 * « refused / declined » (même `call_id` et `approval_id`), puis le modèle reçoit le refus et CONTINUE le tour. */
async function continueAfterRefusal(state: MockState, threadId: string, card: Approval, rest: Step[], test: string): Promise<void> {
  state.publish({
    type: "tool.result",
    thread_id: card.thread_id,
    turn_id: `${card.thread_id}:${card.turn_index}`,
    ...(card.call_id ? { call_id: card.call_id } : {}),
    approval_id: card.id,
    name: card.tool_name,
    ok: false,
    is_error: true,
    status: "refused",
    reason: "declined",
    preview: "refusé par local-owner.", // texte du noyau : jamais montré tel quel (identifiant interne)
  });
  await followUpTurn(state, threadId, card, rest, test, "rejected");
}

/** Tour de suite d'une décision : le bloc `[Approbation]` (origin approval), les étapes restantes, la réponse. */
async function followUpTurn(state: MockState, threadId: string, card: Approval, rest: Step[], test: string, decided: "approved" | "rejected"): Promise<void> {
  const rec = state.ensureThread(threadId, "");
  const turnId = `${threadId}:${rec.turns.length}`;
  const block = `[Approbation]\nOutil : ${card.tool_name}\nDécision : ${decided}\n[/Approbation]`;
  state.publish({ type: "turn.started", thread_id: threadId, turn_id: turnId });
  const ctl = new AbortController();
  state.activeTurns.set(threadId, { turnId, abort: ctl });
  let reply: string;
  let cancelled = false;
  try {
    const r = await runSteps(state, threadId, turnId, rest, ctl.signal);
    if (r.cancelled) {
      reply = "";
      cancelled = true;
    } else if (r.pending) {
      const { pending, pendingStep, rest: left } = r;
      state.continuations.set(pending.id, {
        threadId,
        run: () => continueAfterDecision(state, threadId, pending, pendingStep!, left, test),
        refuse: () => continueAfterRefusal(state, threadId, pending, left, test),
      });
      reply = `The command \`${String(pending.arguments.command ?? pending.tool_name)}\` is waiting for your approval on the card.`;
    } else reply = `Test ${test} passes.${r.rejected || decided === "rejected" ? " One action was refused." : ""}`;
  } finally {
    state.activeTurns.delete(threadId);
  }
  state.appendTurn(threadId, block, cancelled ? "(turn cancelled)" : reply, { sender: null, channel: "cli", silent: true, origin: "approval" });
  state.publish({ type: "turn.delta", thread_id: threadId, turn_id: turnId, text: reply });
  publishTurnCost(state, threadId, turnId, block, reply);
  state.publish({
    type: "turn.done",
    thread_id: threadId,
    turn_id: turnId,
    usage: { prompt_tokens: block.length, completion_tokens: reply.length, total_tokens: block.length + reply.length },
    tier: "mock",
    ...(cancelled ? { cancelled: true } : {}),
  });
}

/**
 * Suite d'une carte locale décidée (route `/v1/local/approvals/{id}/decide`), sans l'attendre — LOKKAL.md §7.4.3/§7.4.9.
 * Style `kernel` : une approbation prend sa place dans la file du fil (`queued` si un tour tourne ou attend, `running`
 * sinon) ; l'outil puis le tour de suite tournent quand vient son tour ; un fil annulé entre-temps abandonne la suite
 * (carte `failed`, `tool.result` en erreur). Un refus ne lance rien (`none`). Style `inline` : le tour en cours attend
 * la décision et exécute l'outil lui-même (`running`).
 */
export function scheduleLocalDecision(state: MockState, approval: Approval): ApprovalContinuation {
  const cont = state.continuations.get(approval.id);
  state.continuations.delete(approval.id);
  const waiter = state.approvalWaiters.get(approval.id);
  if (approval.status !== "approved") {
    waiter?.("rejected");
    // Noyau n27 : un refus répond 202 et le tour CONTINUE (le modèle reçoit le refus). Style `inline` : le tour qui
    // attendait la décision reprend de lui-même (`running`) ; style `kernel` : la suite passe par la file du fil.
    if (!cont?.refuse) return waiter ? "running" : "none";
  } else if (!cont) {
    waiter?.("approved"); // l'action s'exécute, puis le tour reprend
    return "running";
  }
  const follow = approval.status !== "approved" ? cont!.refuse! : cont!.run;
  const root = cont!.threadId.split("/sa-")[0]!;
  const epoch = state.cancelEpochs.get(root) ?? 0;
  const immediate = !state.threadBusy(cont!.threadId);
  const place = state.lockThread(cont!.threadId);
  void (async () => {
    const release = await place;
    try {
      if ((state.cancelEpochs.get(root) ?? 0) !== epoch && approval.status !== "approved") return; // refus puis annulation : pas de suite
      if ((state.cancelEpochs.get(root) ?? 0) !== epoch) {
        approval.status = "failed";
        approval.error = "annulé par l'utilisateur";
        state.publish({
          type: "tool.result",
          thread_id: approval.thread_id,
          turn_id: `${approval.thread_id}:${approval.turn_index}`,
          ...(approval.call_id ? { call_id: approval.call_id } : {}),
          approval_id: approval.id,
          name: approval.tool_name,
          ok: false,
          is_error: true,
          preview: "annulé par l'utilisateur",
        });
        return;
      }
      await follow();
    } catch {
      // le mock ne lève pas ici ; une suite cassée ne doit pas bloquer la file
    } finally {
      release();
    }
  })();
  return immediate ? "running" : "queued";
}

/** Numéro du tour en cours du fil (le noyau publie `parent_turn` en entier). */
function turnIndex(state: MockState, threadId: string): number {
  return state.threads.get(threadId)?.turns.length ?? 0;
}

function newChild(state: MockState, threadId: string, goal: string, index: number, background: boolean): MockChild {
  const id = randomId("sa").replace(/^sa_?/, "").slice(0, 8);
  const c: MockChild = {
    parent: threadId,
    background,
    created: Date.now(),
    abort: new AbortController(),
    done: false,
    view: {
      child_id: id,
      thread_id: `${threadId}/sa-${id}`,
      task_index: index,
      goal,
      elapsed_s: 0,
      status: "queued",
      worktree: { path: `/workspace/.nokker/worktrees/${id}`, branch: `nokker/sa-${id}` },
    },
  };
  children(state).set(id, c);
  return c;
}

/** Un enfant : lecture, recherche, patch (`subagent.progress` par outil) puis `subagent.finished` (forme du noyau). */
async function runChild(state: MockState, c: MockChild, tools: string[], stepMs: number, outer?: AbortSignal): Promise<void> {
  const signal = outer ?? c.abort.signal;
  c.view.status = "running";
  let cancelled = false;
  for (const tool of tools) {
    await sleep(state, stepMs, c.abort.signal);
    if (c.abort.signal.aborted || signal.aborted) {
      cancelled = true;
      break;
    }
    c.view.last_tool = tool;
    state.publish({ type: "subagent.progress", parent_thread_id: c.parent, child_id: c.view.child_id, tool, ms: 20 });
  }
  if (c.done) return; // noyau « redémarré » (restartSubagents) : l'enfant est mort avec lui, rien n'est publié
  const { last_tool: _l, ...rest } = c.view;
  void _l;
  const wt = c.view.worktree!;
  c.view = cancelled
    ? { ...rest, status: "interrupted", exit_reason: "cancelled", summary: "", worktree: { ...wt, commits: 0, dirty: true, kept: true } }
    : { ...rest, status: "completed", exit_reason: "completed", summary: `Read the tests and fixed add() on ${wt.branch}: 1 commit, tests pass.`, worktree: { ...wt, commits: 1, dirty: false, kept: true }, tokens: 4210, cost: 0.0042 };
  c.done = true;
  const w = c.view.worktree!;
  state.publish({
    type: "subagent.finished",
    parent_thread_id: c.parent,
    child_id: c.view.child_id,
    status: c.view.status,
    commits: w.commits ?? 0,
    dirty: w.dirty ?? false,
    kept: w.kept ?? false,
    ...(c.background ? { background: true, exit_reason: c.view.exit_reason ?? null } : {}),
  });
}

async function runDelegate(state: MockState, threadId: string, turnId: string, signal: AbortSignal): Promise<LocalTurnResult> {
  const callId = randomId("call");
  const goal = "read the tests and propose a fix";
  state.publish({ type: "tool.call", thread_id: threadId, turn_id: turnId, call_id: callId, name: "delegate", effect: "write", args: { goal } });
  const c = newChild(state, threadId, goal, 0, false);
  state.publish({ type: "subagent.started", thread_id: threadId, parent_thread_id: threadId, parent_turn: turnIndex(state, threadId), child_id: c.view.child_id, child_thread_id: c.view.thread_id, goal });
  const stop = (): void => c.abort.abort();
  signal.addEventListener("abort", stop, { once: true });
  await runChild(state, c, ["read_file", "search_files", "patch"], 60);
  signal.removeEventListener("abort", stop);
  if (signal.aborted) return { reply: "", cancelled: true };
  state.publish({ type: "tool.result", thread_id: threadId, turn_id: turnId, call_id: callId, name: "delegate", is_error: false, ms: 180, effect: "write", preview: "sub-agent finished: 1 commit" });
  return { reply: "The sub-agent has finished: one commit on its branch, clean tree.", cancelled: false };
}

/** `delegate(tasks, background: true)` (LOKKAL.md §7.22.1) : rend TOUT DE SUITE les ids ; deux enfants tournent ensuite
 * sans tenir le fil (le parent reste libre), suivis par `delegate_status`, arrêtés par l'annulation du fil. */
function runBackgroundDelegate(state: MockState, threadId: string, turnId: string): LocalTurnResult {
  const callId = randomId("call");
  const goals = ["audit the test suite for flaky tests", "update the README examples"];
  state.publish({ type: "tool.call", thread_id: threadId, turn_id: turnId, call_id: callId, name: "delegate", effect: "write", args: { background: true, tasks: goals.map((goal) => ({ goal })) } });
  const kids = goals.map((goal, i) => newChild(state, threadId, goal, i, true));
  for (const c of kids) {
    state.publish({ type: "subagent.started", thread_id: threadId, parent_thread_id: threadId, parent_turn: turnIndex(state, threadId), child_id: c.view.child_id, child_thread_id: c.view.thread_id, goal: c.view.goal, background: true });
    void runChild(state, c, ["read_file", "search_files", "terminal", "patch"], 400);
  }
  const content = { background: true, children: kids.map((c) => ({ ...c.view })), note: "les sous-agents tournent en arrière-plan : delegate_status pour l'état ou le résultat (wait_s pour attendre), delegate_cancel pour arrêter ; tu seras prévenu au tour suivant" };
  state.publish({ type: "tool.result", thread_id: threadId, turn_id: turnId, call_id: callId, name: "delegate", is_error: false, ms: 15, effect: "write", preview: JSON.stringify(content).slice(0, 1200) });
  return { reply: `Two sub-agents are running in the background (${kids.map((c) => c.view.child_id).join(", ")}). /agents to follow them.`, cancelled: false };
}

/** Machine liée (`state.strongRelay`) : une carte forte part chez nokker.ai peu après sa pose, comme le dépôt du noyau
 * (LOKKAL.md §7.3) — `forwarded: true` dans `GET /v1/local/approvals` et l'événement `approval.forwarded`. */
function relayStrongCard(state: MockState, approval: Approval): void {
  if (!state.strongRelay || approval.strength !== "strong") return;
  state.later(state.strongRelayMs, () => {
    if (approval.status !== "pending") return;
    approval.forwarded = true;
    state.publish({ type: "approval.forwarded", approval_id: approval.id, thread_id: approval.thread_id });
  });
}

/** Pose une carte locale SANS l'attendre (style `kernel`). */
export function postLocalApproval(
  state: MockState,
  threadId: string,
  turnId: string,
  step: Pick<Step, "name" | "effect" | "args">,
  channel: Approval["channel"] = "cli",
  callId: string | null = null,
): Approval {
  const approval = newLocalApproval(threadId, turnId, step, channel, callId);
  state.approvals.set(approval.id, approval);
  const { suggested_rules: _rules, suggested_rule_kinds: _kinds, forwarded: _fwd, ...onWire } = approval;
  void _rules;
  void _kinds;
  void _fwd;
  state.publish({ type: "approval.requested", approval: onWire });
  relayStrongCard(state, approval);
  state.later(APPROVAL_TTL_MS, () => {
    if (approval.status !== "pending") return;
    approval.status = "expired";
    state.continuations.delete(approval.id);
    state.publish({ type: "approval.decided", approval_id: approval.id, decision: "expired", by: LOCAL_OWNER, via: "local" });
  });
  return approval;
}

/** Outils de fichier du noyau (`FILE_TOOLS`) : une règle exacte y couvre un fichier, ailleurs une commande. */
const FILE_TOOLS = ["write_file", "patch", "read_file", "search_files"];

/** Ce que couvre une règle proposée (port de `nokker/local/approvals.py::rule_kind`). */
export function ruleKind(rule: string): SuggestedRuleKind {
  if (!rule.includes("(")) return "tool";
  const tool = rule.slice(0, rule.indexOf("("));
  let pattern = rule.slice(rule.indexOf("(") + 1);
  if (pattern.endsWith(")")) pattern = pattern.slice(0, -1);
  if (pattern.endsWith("/**")) return "dir";
  if (pattern.endsWith("*")) return "prefix";
  return FILE_TOOLS.includes(tool) ? "file" : "exact";
}

/** `target` (≤ 200, aplati) et `full_text` (≤ 8 000, lignes gardées) d'une carte locale, comme le noyau (nokker/approvals/target.py) ; le mock ne caviarde rien (ses arguments de test n'ont pas de secret). */
function textsOf(name: string, args: Record<string, unknown>): { target: string | null; full: string | null; chars: number } {
  const str = (k: string): string => (typeof args[k] === "string" ? (args[k] as string) : "");
  const full = name === "terminal" || name === "process_start" ? str("command") : name === "write_file" || name === "patch" ? [str("path"), str("content") || str("diff")].filter(Boolean).join("\n") : "";
  if (!full) return { target: null, full: null, chars: 0 };
  const flat = full.replace(/\s*[\r\n]+\s*/g, " ");
  const first = name === "write_file" || name === "patch" ? str("path") : flat;
  const target = [...first].length > 200 ? `${[...first].slice(0, 199).join("").trimEnd()}…` : first;
  return { target, full: [...full].length > 8000 ? [...full].slice(0, 8000).join("") : full, chars: [...full].length };
}

/** Fichiers LANCÉS par une commande (`bash f.sh`, `python x.py`, `./run`) et le libellé gelé du noyau fadc0a64 (RUNS_FILE_UNSHOWN, fr/en), `{path}` sans troncature (le mock n'a que des chemins courts). */
function runsFileOf(name: string, args: Record<string, unknown>): Array<{ path: string; content: string; label: string }> {
  if ((name !== "terminal" && name !== "process_start") || typeof args.command !== "string") return [];
  const out: string[] = [];
  for (const m of args.command.matchAll(/(?:^|[;&|]\s*|\s)(?:bash|sh|python3?|node)\s+([^\s;&|]+\.(?:sh|py|js))|(?:^|[;&|]\s*)(\.\/[^\s;&|]+)/g)) out.push((m[1] ?? m[2])!);
  return out.map((path) => ({ path, content: "unknown", label: `Lance le fichier ${path} : son contenu n'est pas affiché ici. Approuve seulement si tu sais ce qu'il contient.` }));
}

function newLocalApproval(
  threadId: string,
  turnId: string,
  step: Pick<Step, "name" | "effect" | "args">,
  channel: Approval["channel"],
  callId: string | null,
): Approval {
  // Carte destructive = « forte-locale » : jamais d'« always » (aucune règle proposée).
  const rules = step.effect === "destructive" ? [] : suggestRules(step.name, step.args);
  const args = redactArgs(step.args);
  const tx = textsOf(step.name, step.args);
  const rf = runsFileOf(step.name, step.args);
  return {
    ...(rf.length ? { runs_file: rf } : {}),
    ...(tx.full !== null ? { target_chars: tx.chars, target_truncated: tx.target !== null && tx.chars > 200 } : {}),
    ...(tx.full !== null ? { target: tx.target ?? undefined, full_text: tx.full, full_text_chars: tx.chars } : {}),
    id: randomId("appr"),
    thread_id: threadId,
    turn_index: Number(turnId.slice(turnId.lastIndexOf(":") + 1)) || 0,
    channel,
    tool_name: step.name,
    arguments: args,
    args_sha256: argsSha256(args),
    effect: step.effect,
    rule: `effect:${step.effect}`,
    reason:
      step.effect === "destructive"
        ? "Destructive command in the working folder."
        : step.effect === "write"
          ? "Command that modifies the working folder."
          : "Action with an external effect.",
    advice: null,
    // Plus de `strength: "local"` : standard, ou strong pour le destructif (« forte-locale » : once/refuser seulement).
    strength: step.effect === "destructive" ? "strong" : "standard",
    status: "pending",
    created_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + APPROVAL_TTL_MS).toISOString(),
    decided_by: null,
    decided_via: null,
    decided_at: null,
    result_summary: null,
    error: null,
    call_id: callId,
    suggested_rules: rules,
    // Noyau du 01.11 : ce que couvre chaque règle, même ordre (`nokker/local/approvals.py::rule_kind`).
    suggested_rule_kinds: rules.map((r) => ruleKind(r)),
    forwarded: false,
  };
}

/** Émet la carte `local`, attend la décision (une fois / session / toujours se règle dans la route de décision). */
export async function askLocalApproval(
  state: MockState,
  threadId: string,
  turnId: string,
  step: Pick<Step, "name" | "effect" | "args">,
  onCreated?: (approval: Approval) => void,
  channel: Approval["channel"] = "cli",
  callId: string | null = null,
): Promise<ApprovalOutcome> {
  const approval = newLocalApproval(threadId, turnId, step, channel, callId);
  state.approvals.set(approval.id, approval);
  const waiter = new Promise<ApprovalOutcome>((res) => state.approvalWaiters.set(approval.id, res));
  // L'événement ne porte ni `suggested_rules` ni `forwarded` : la CLI récupère la carte par GET /v1/local/approvals.
  const { suggested_rules: _rules, suggested_rule_kinds: _kinds, forwarded: _fwd, ...onWire } = approval;
  void _rules;
  void _kinds;
  void _fwd;
  state.publish({ type: "approval.requested", approval: onWire });
  relayStrongCard(state, approval);
  onCreated?.(approval);
  state.later(APPROVAL_TTL_MS, () => {
    if (approval.status !== "pending") return;
    approval.status = "expired";
    state.publish({ type: "approval.decided", approval_id: approval.id, decision: "expired", by: LOCAL_OWNER, via: "local" });
    state.approvalWaiters.get(approval.id)?.("expired");
  });
  const outcome = await waiter;
  state.approvalWaiters.delete(approval.id);
  if (outcome === "cancelled" && approval.status === "pending") {
    approval.status = "rejected";
    approval.decided_by = LOCAL_OWNER;
    approval.decided_via = "local";
    approval.decided_at = new Date().toISOString();
    state.publish({ type: "approval.decided", approval_id: approval.id, decision: "rejected", by: LOCAL_OWNER, via: "local" });
  }
  if (outcome === "approved") {
    approval.status = "executed";
    approval.result_summary = "executed (local demo).";
  }
  return outcome;
}
