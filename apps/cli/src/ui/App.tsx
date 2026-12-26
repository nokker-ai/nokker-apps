import React, { useEffect, useRef, useState } from "react";
import { basename } from "node:path";
import { Box, Text, useApp, useInput } from "ink";
import { closeOpenSession, setSessionCloser } from "../closesession.js";
import TextInput from "ink-text-input";
import { BRAND } from "@nokker-apps/brand";
import {
  NokkerApiError,
  NokkerClient,
  applyBubbleEvent,
  capClosedTasks,
  summarizeState,
  type Approval,
  type ChatAttachment,
  type ApprovalScope,
  type Bubble,
  type LocalSessionSummary,
  type NokkerEvent,
  type SessionModeState,
  type Thread,
  type TurnUsage,
  type CheckpointInfo,
  type CheckpointRestoreResult,
  type LocalToolName,
  type LocalToolResult,
  type SkillInfo,
  type TodoResult,
  type DelegateStatusResult,
  type ProjectMemoryList,
  type ProjectMemoryView,
  type LspDiagnosticsResult,
  parseToolJson,
  subagentParent,
  isQuotaError,
  skippedReasonText,
} from "@nokker-apps/sdk";
import { connect, login } from "../auth.js";
import { cliLog } from "../log.js";
import { CliSession } from "../session.js";
import {
  notLocalMessage,
  findMemoryEntry,
  formatMemory,
  formatMemoryStatus,
  formatMemoryView,
  formatSubagent,
  mergeSubagentViews,
  type ProjectSkillsState,
  parseCheckpointDiff,
  parseCheckpointList,
  applySubagentEvent,
  checkpointReason,
  formatCheckpoints,
  formatMode,
  modeStatus,
  reasonCodeOf,
  formatProjectSkills,
  subagentStatusLabel,
  formatPlan,
  formatRestore,
  formatSkills,
  formatSubagents,
  renderDiff,
  resolveCheckpoint,
  type DiffLine,
  type SubagentState,
} from "../localtools.js";
import { applyToolEvent, setWorkspaceView, type ToolLine } from "../toolview.js";
import { decisionSummary, resolveEffect } from "../approval-model.js";
import { ringBell } from "../bell.js";
import { helpText, parseSlashCommand } from "../commands.js";
import { initPromptFor } from "../init.js";
import { exportThread } from "../export.js";
import { completeAtRef, expandAtRefs } from "../atrefs.js";
import { costLang, requestLanguage, t } from "../i18n/index.js";
import { fileLastThreadStore } from "../lastthread.js";
import { unifiedThreads, type ThreadRow } from "../threadlist.js";
import { readLokkal } from "../lokkal.js";
import { localPathFor, serverCwdFor, type WslContext } from "../wslcwd.js";
import { hideGoalMarker, isControlTitle, loopThreadTitle, shownUserText } from "../controltext.js";
import { BTW_THREAD_TITLE, btwPrompt, goalCheckPrompt, goalContinuePrompt, loopPrompt, type CliControl } from "../prompts.js";
import { LOOP_MAX_RUNS, clampInterval, formatInterval, formatLoops, loopTickDecision, loopsStatusLine, parseInterval, type LoopEntry } from "../loop.js";
import { GOAL_MAX_AUTO_TURNS, formatGoal, goalStatusLine, newGoal, nextGoalStep, splitGoalText, type GoalState } from "../goal.js";
import { formatQueue, queueLine, clip, type QueuedPrompt, type TurnKind } from "../promptqueue.js";
import { applyDiagnostics, formatDiagnosticsResult, formatDiagnosticsState, stateFromResult, type DiagnosticsState } from "../diagnostics.js";
import { ConfirmCard, type ConfirmRequest } from "./ConfirmCard.js";
import { findScript, formatScripts, formatTaskBubble, oneLine } from "../atelier.js";
import { choiceTitle, formatModels, headerModel, modelChoices, noModelSet, pickModel } from "../models.js";
import { formatCostTotals, turnCostLine } from "../cost.js";
import { Markdown } from "./Markdown.js";
import { ToolCallView } from "./ToolCallView.js";
import { ApprovalCard } from "./ApprovalCard.js";
import { BubbleLine } from "./BubbleLine.js";
import { Header } from "./Header.js";
import { Footer } from "./Footer.js";

/** Étiquette `metadata.cli_control` d'un tour selon sa nature ; un tour tapé (ou `/init`) n'en a pas. */
const CONTROL_OF: Record<TurnKind, CliControl | undefined> = { user: undefined, init: undefined, loop: "loop", goalCheck: "goal_check", goalContinue: "goal_continue" };

type FeedItem =
  | { kind: "user"; id: string; text: string }
  | { kind: "assistant"; id: string; text: string }
  | { kind: "system"; id: string; text: string; costTurn?: string }
  | { kind: "diff"; id: string; lines: DiffLine[]; omitted: number }
  | { kind: "tool"; id: string; call: ToolLine }
  | { kind: "sub"; id: string; childId: string; text: string }
  | { kind: "btw"; id: string; question: string; text: string; state: "pending" | "done" | "error" };

let seq = 0;
const nextId = (): string => `f${seq++}`;

/** Dossier dans une autre distro WSL que celle de Lokkal : pas de session locale, le message dit quoi faire. */
class WslElsewhere extends Error {}

export function App({
  baseUrl,
  sound = false,
  cwd,
  loopTimeScale = 1,
}: {
  baseUrl: string;
  sound?: boolean;
  cwd: string;
  /** Tests seulement : échelle des minuteurs de `/loop` (0.01 : 30 s deviennent 300 ms). */
  loopTimeScale?: number;
}): React.ReactElement {
  const { exit } = useApp();
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [input, setInput] = useState("");
  /** Change à chaque complétion par Tab : remonte le champ pour poser le curseur en fin de saisie. */
  const [inputEpoch, setInputEpoch] = useState(0);
  const [status, setStatus] = useState(() => t("connecting…"));
  const [sending, setSending] = useState(false);
  /** Envoi en cours (lu de façon synchrone : l'état React arrive trop tard pour décider d'un envoi). */
  const sendingRef = useRef(false);
  /** Un tour tourne sur le fil sans être le nôtre (suite d'une carte, autre client) : entre `turn.started` et `turn.done`. */
  const remoteTurnRef = useRef(false);
  /** Tours lancés par NOS requêtes (turn_id du `turn.started` qui suit un envoi) : leur texte arrive par le flux direct de
   * /v1/chat/completions. Tout autre tour du fil (suite d'une carte décidée, autre client) ne s'affiche que par `turn.delta`,
   * même quand il démarre PENDANT notre requête (décision prise avant la fin de la réponse HTTP). */
  const ownTurnsRef = useRef<Set<string>>(new Set());
  /** Entre l'envoi et le `turn.started` de notre tour : on ne sait pas encore quel turn_id est le nôtre. */
  const expectOwnRef = useRef(false);
  /** Dernières réponses déjà rendues par le flux direct (dédoublonnage d'un `turn.delta` tardif du même texte). */
  const streamedTextsRef = useRef<string[]>([]);
  /** Ligne du fil affichée pour le `turn.delta` d'un tour (par turn_id) : un delta cumulatif la remplace. */
  const deltaFeedIdsRef = useRef<Map<string, string>>(new Map());
  /** File de prompts côté client : envoyés un par un, à la fin du tour en cours. */
  const promptQueueRef = useRef<QueuedPrompt[]>([]);
  const [queueView, setQueueView] = useState<QueuedPrompt[]>([]);
  /** Échap ou /cancel pendant le tour courant. */
  const stopRequestedRef = useRef(false);
  /** `reason_codes` de la dernière réponse de `checkpoint_list` (noyau du 01.11) : raisons traduites d'après le code. */
  const cpCodesRef = useRef<Record<string, string> | undefined>(undefined);
  /** `/goal` : objectif de session et tour automatique dû (envoyé quand le fil est libre et la file vide). */
  const goalRef = useRef<GoalState | null>(null);
  const [goalView, setGoalView] = useState<GoalState | null>(null);
  const goalDueRef = useRef<"check" | "continue" | null>(null);
  /** `/loop` : boucles de la session et leurs minuteurs (arrêtés au départ). */
  const loopsRef = useRef<LoopEntry[]>([]);
  /** Titre lisible du fil ouvert par le dernier /loop (controltext.ts) ; fils déjà retitrés (un seul PATCH par fil). */
  const controlTitleRef = useRef<string | null>(null);
  const retitledRef = useRef<Set<string>>(new Set());
  const [loopsView, setLoopsView] = useState<LoopEntry[]>([]);
  const loopTimersRef = useRef<Map<number, ReturnType<typeof setInterval>>>(new Map());
  const loopSeqRef = useRef(0);
  useEffect(() => {
    const timers = loopTimersRef.current;
    return () => {
      for (const tm of timers.values()) clearInterval(tm);
      timers.clear();
    };
  }, []);
  const [pendingApproval, setPendingApproval] = useState<Approval | null>(null);
  const [approvalBusy, setApprovalBusy] = useState(false);
  const [approvalMessage, setApprovalMessage] = useState<string | null>(null);
  const [toolsExpanded, setToolsExpanded] = useState(false);
  const [mode, setMode] = useState<"chat" | "threads" | "sessions" | "approvals" | "bubbles">("chat");
  const [folder, setFolder] = useState<string | null>(null);
  /** Mode de permission de la session locale (noyau du 01.11) ; `null` : fil ordinaire ou noyau sans la route. */
  const [permMode, setPermMode] = useState<SessionModeState | null>(null);
  /** Modèle par défaut de la machine (`GET /v1/local/setup`, session locale) pour l'en-tête ; `null` : inconnu. */
  const [machineModel, setMachineModel] = useState<string | null>(null);
  const [noModel, setNoModel] = useState(false);
  const noModelTold = useRef(false);
  const [localSessions, setLocalSessions] = useState<LocalSessionSummary[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [threads, setThreads] = useState<ThreadRow[]>([]);
  const [approvalsList, setApprovalsList] = useState<Approval[]>([]);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  // Une carte tranchée reste dans l'historique (sa ligne « ✓ Approuvé ») : sa bulle ne suit pas le bas de l'écran.
  const liveBubbles = capClosedTasks(bubbles.filter((b) => !(b.kind === "approval" && b.status !== "working")));
  const [spinnerFrame, setSpinnerFrame] = useState(0);
  const [threadLabel, setThreadLabelState] = useState("…");
  /** Titre du fil courant, lu hors rendu (`/btw`). */
  const threadLabelRef = useRef("…");
  const setThreadLabel = (label: string): void => {
    threadLabelRef.current = label;
    setThreadLabelState(label);
  };
  const [lastUsage, setLastUsage] = useState<TurnUsage | null>(null);
  const [lastCost, setLastCost] = useState<number | null>(null);
  /** Carte de confirmation (oubli d'une note, confiance aux skills du dépôt). */
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmMessage, setConfirmMessage] = useState<string | null>(null);
  const confirmRef = useRef<ConfirmRequest | null>(null);

  const clientRef = useRef<NokkerClient | undefined>(undefined);
  const sessionRef = useRef<CliSession | undefined>(undefined);
  const pendingRef = useRef<Approval | null>(null);
  /** La carte affichée est-elle celle d'une session locale (routes locales) ? */
  const pendingLocalRef = useRef(false);
  const [pendingLocal, setPendingLocal] = useState(false);
  /** Le flux d'événements est coupé : une seule ligne affichée, pas une par tentative. */
  const eventsDownRef = useRef(false);
  /** Session prête (connectée, ouverte, abonnée) ; avant, la saisie est mise en attente et envoyée ensuite, une seule fois. */
  const readyRef = useRef(false);
  const queuedRef = useRef<string[]>([]);
  const submitRef = useRef<(v: string) => Promise<void>>(async () => {});
  const toolLinesRef = useRef<ToolLine[]>([]);
  /** Sous-agents du fil connus par les événements `subagent.*`. */
  const subagentsRef = useRef<Map<string, SubagentState>>(new Map());
  /** Diagnostics de langage du fil : dernier état par fichier (`lsp.diagnostics`, `/diagnostics <chemin>`). */
  const diagRef = useRef<DiagnosticsState>(new Map());
  /** Appels directs (`/rollback`, `/memory forget`) arrêtés sur une carte : approval_id -> suite, appelée avec le
   * `tool.result` qui porte cet approval_id (dans un sens ou l'autre de l'arrivée). */
  const directWaitRef = useRef<Map<string, (content: string, isError: boolean) => void>>(new Map());
  const directDoneRef = useRef<Map<string, { content: string; is_error: boolean }>>(new Map());
  /** Skills du dépôt : état connu (ouverture, `skill.untrusted`) et empreintes déjà proposées (une carte par version). */
  const skillsRef = useRef<ProjectSkillsState>("off");
  const skillsAskedRef = useRef<Set<string>>(new Set());
  /** Cartes dont NOUS avons déjà écrit le résumé (évite le doublon avec `approval.decided`). */
  const summarizedRef = useRef<Set<string>>(new Set());
  const pendingDeviceRef = useRef<{ id: string; user: string } | null>(null);
  const inputRef = useRef("");
  const prevInputRef = useRef("");
  const swallowRef = useRef(false);
  const lastToolRef = useRef<string | null>(null);
  /** `turn_id` du dernier `turn.cost` reçu pour ce fil (le `turn.done` qui suit ne réaffiche pas les jetons au pied). */
  const costTurnRef = useRef<string | null>(null);
  /** Texte de réponse « en attente de ton approbation… » : les réponses du fil créées après l'arrivée d'une carte et avant
   * sa décision (le tour s'arrête sur la carte) disparaissent une fois la carte tranchée. `assistSeq` numérote leur création. */
  const assistSeqRef = useRef(0);
  const assistSeqOfRef = useRef<Map<string, number>>(new Map());
  const cardSeqRef = useRef<Map<string, number>>(new Map());
  const turnStartSeqRef = useRef(0);
  /** La ligne de jetons ferme le tour : une réponse qui naît après elle (fil ordinaire : le texte n'arrive qu'à la fin,
   * après `turn.cost`) se range AVANT. Sans `turnId` (notre propre requête), la ligne de l'un de NOS tours posée depuis
   * le dernier message tapé. */
  function placeBeforeCost(f: FeedItem[], item: FeedItem, turnId?: string): FeedItem[] {
    let from = 0;
    if (!turnId) for (let i = f.length - 1; i >= 0; i--) if (f[i]!.kind === "user") { from = i; break; }
    const at = f.findIndex((it, i) => i >= from && it.kind === "system" && it.costTurn !== undefined && (turnId ? it.costTurn === turnId : ownTurnsRef.current.has(it.costTurn)));
    return at < 0 ? [...f, item] : [...f.slice(0, at), item, ...f.slice(at)];
  }
  function noteAssistant(id: string): void {
    assistSeqOfRef.current.set(id, ++assistSeqRef.current);
  }
  /** Ids des réponses nées depuis l'arrivée de la carte `approvalId` (à retirer quand elle est tranchée). */
  function waitingTextIds(approvalId: string): string[] {
    const from = cardSeqRef.current.get(approvalId);
    if (from === undefined) return [];
    return [...assistSeqOfRef.current].filter(([, n]) => n > from).map(([id]) => id);
  }
  function dropWaitingText(approvalId: string, ids = waitingTextIds(approvalId)): void {
    cardSeqRef.current.delete(approvalId);
    if (!ids.length) return;
    const gone = new Set(ids);
    for (const id of ids) assistSeqOfRef.current.delete(id);
    setFeed((f) => f.filter((it) => !(it.kind === "assistant" && gone.has(it.id))));
  }
  /** Résolu à la première connexion `/v1/events` : un tour ne part pas avant (sinon ses premiers événements sont perdus). */
  const connectedRef = useRef<() => void>(() => {});
  // Créée UNE fois : l'argument de useRef est réévalué à chaque rendu, et chaque nouvelle promesse remplaçait le
  // résolveur, si bien que celle gardée ne se résolvait jamais (chaque tour attendait les 3 s du repli).
  const connectedPromise = useRef<Promise<void> | null>(null);
  if (connectedPromise.current === null) connectedPromise.current = new Promise<void>((r) => (connectedRef.current = r));

  function pushSystem(text: string): void {
    setFeed((f) => [...f, { kind: "system", id: nextId(), text }]);
  }

  // Spinner des bulles `working` (BUBBLES.md §7, glow simulé) — un seul minuteur partagé, actif
  // seulement s'il y a quelque chose à animer (pas de minuteur qui tourne pour rien en arrière-plan).
  useEffect(() => {
    if (!bubbles.some((b) => b.status === "working")) return;
    const t = setInterval(() => setSpinnerFrame((f) => f + 1), 120);
    return () => clearInterval(t);
  }, [bubbles]);

  const keyboardCardRef = useRef(false);

  /** Sortie : ferme d'abord la session de code (≤ 1,5 s, erreurs ignorées), puis quitte — jamais bloquée. */
  function quit(): void {
    void closeOpenSession().finally(() => exit());
  }
  useEffect(() => {
    setSessionCloser(async () => {
      const session = sessionRef.current;
      const client = clientRef.current;
      if (!session || !client) return;
      // Toutes les sessions de code ouvertes par ce processus, pas seulement celle du fil actif.
      await Promise.allSettled([...session.openedCode].map((id) => client.closeLocalSession(id)));
    });
    return () => setSessionCloser(null);
  }, []);

  const localCardOpen = (pendingApproval !== null && pendingLocal) || confirm !== null;
  // Une carte qui se décide au clavier (locale, ou standard : p / r / t / x) prend le clavier : le composeur ne reçoit
  // plus rien, et rien de ce qui est tapé pour lui n'atteint la carte (anti-rebond de la carte, ApprovalCard.tsx).
  const keyboardCard = localCardOpen || (pendingApproval !== null && pendingApproval.strength !== "strong");

  keyboardCardRef.current = keyboardCard;
  useInput((_input, key) => {
    if (key.ctrl && _input === "c") {
      const a = pendingRef.current;
      if (a && pendingLocalRef.current) {
        // Ctrl+C sur une carte = refus + annulation du tour.
        void (async () => {
          await decideLocal("reject", "once"); // d'abord le refus (sinon l'annulation le devance et il échoue en 409)
          await cancelCurrent(true);
        })();
        return;
      }
      quit();
      return;
    }
    // Ctrl+D sur une saisie vide (fin de fichier) : sortie, comme /quit.
    // (Le champ de saisie a déjà inséré le « d » de Ctrl+D : saisie vide = vide avant cette touche.)
    if (key.ctrl && _input === "d" && (inputRef.current === "" || (inputRef.current === "d" && prevInputRef.current === "")) && !keyboardCardRef.current) {
      quit();
      return;
    }
    // Tab : complète le dernier `@chemin` de la saisie (dossier de la session de code).
    if (key.tab && !key.shift && !localCardOpen) {
      const cwd = sessionRef.current?.cwd;
      if (cwd) void completeAtInput(localDir(cwd));
      return;
    }
    // Échap ne décide jamais une carte ; hors carte, il annule le tour (côté noyau, pas seulement l'affichage) et vide la file.
    if (key.escape && (sendingRef.current || promptQueueRef.current.length > 0) && !localCardOpen) {
      void stopAll();
      return;
    }
    // `o` sur un champ vide : déplie l'aperçu du dernier appel d'outil (le caractère est avalé).
    if (_input === "o" && !key.ctrl && !key.meta && inputRef.current === "" && !localCardOpen && lastToolRef.current) {
      swallowRef.current = true;
      setTimeout(() => (swallowRef.current = false), 0);
      setInput("");
      toggleExpanded(lastToolRef.current);
    }
  });

  async function completeAtInput(cwd: string): Promise<void> {
    const r = await completeAtRef(inputRef.current, cwd).catch(() => null);
    if (!r) return;
    if (r.value !== inputRef.current) {
      inputRef.current = r.value;
      setInput(r.value);
      setInputEpoch((n) => n + 1);
    }
    if (r.candidates.length > 1) pushSystem(r.candidates.slice(0, 12).join("  ") + (r.candidates.length > 12 ? "  …" : ""));
  }

  function toggleExpanded(id: string): void {
    setExpanded((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  /** Échap, /cancel : vide la file (avant tout : rien ne doit partir à la fin du tour annulé), puis annule le tour. */
  async function stopAll(): Promise<void> {
    stopGoal(t("Esc or /cancel"));
    const dropped = clearQueue();
    if (dropped > 0) pushSystem(t("Queue cleared: {0} message(s) not sent.", dropped));
    if (sendingRef.current || remoteTurnRef.current) await cancelCurrent();
    else if (dropped === 0) await cancelCurrent();
  }

  function setGoal(g: GoalState | null): void {
    goalRef.current = g;
    setGoalView(g);
  }

  /** Arrête l'objectif actif (rien à faire s'il ne l'est pas). */
  function stopGoal(reason: string): void {
    goalDueRef.current = null;
    const g = goalRef.current;
    if (!g || g.status !== "active") return;
    setGoal({ ...g, status: "stopped", reason });
    pushSystem(t("Goal stopped: {0}.", reason));
    if (g.kernel) stopKernelGoal();
  }

  /** Arrête l'objectif chez le noyau (`POST …/goal/stop`) ; 409 (déjà arrêté) et erreurs ignorés. */
  function stopKernelGoal(): void {
    const session = sessionRef.current;
    const client = clientRef.current;
    if (!session || !client) return;
    void client.stopThreadGoal(session.threadId).catch(() => undefined);
  }

  function clearQueue(): number {
    const n = promptQueueRef.current.length;
    promptQueueRef.current = [];
    setQueueView([]);
    return n;
  }

  function enqueue(item: QueuedPrompt): void {
    promptQueueRef.current = [...promptQueueRef.current, item];
    setQueueView(promptQueueRef.current);
    pushSystem(t("queued ({0}): “{1}” — sent when the turn in progress ends.", promptQueueRef.current.length, clip(item.shown)));
  }

  /** Un tour occupe le fil : le nôtre (requête ouverte) ou un autre (suite d'une carte). */
  function busy(): boolean {
    return sendingRef.current || remoteTurnRef.current;
  }

  /** Envoie le prochain prompt en file si le fil est libre (fin de notre requête, `turn.done`, reconnexion). */
  function drain(): void {
    // Une carte attend : rien ne part avant sa décision (la suite d'une approbation passe d'abord, un refus libère).
    if (busy() || pendingRef.current) return;
    if (promptQueueRef.current.length === 0) {
      sendGoalTurn();
      return;
    }
    const [next, ...rest] = promptQueueRef.current;
    promptQueueRef.current = rest;
    setQueueView(rest);
    void runTurn(next!);
  }

  /** Tour automatique de `/goal` dû : seulement fil libre, file vide, aucune carte en attente, objectif actif. */
  function sendGoalTurn(): void {
    const due = goalDueRef.current;
    const g = goalRef.current;
    if (!due || !g || g.status !== "active" || pendingRef.current || busy() || promptQueueRef.current.length > 0) return;
    goalDueRef.current = null;
    const next = { ...g, autoTurns: g.autoTurns + 1 };
    setGoal(next);
    void runTurn(
      due === "check"
        ? { kind: "goalCheck", text: goalCheckPrompt(g.text), shown: t("(goal) is the goal reached? ({0}/{1})", next.autoTurns, GOAL_MAX_AUTO_TURNS) }
        : { kind: "goalContinue", text: goalContinuePrompt(g.text), shown: t("(goal) continue toward the goal ({0}/{1})", next.autoTurns, GOAL_MAX_AUTO_TURNS) },
    );
  }

  /** Fin d'un de nos tours : décision de `/goal` (le tour automatique part ensuite par `drain`). */
  function afterTurn(item: QueuedPrompt, reply: string, failed: boolean, cancelled: boolean): void {
    const g = goalRef.current;
    if (!g || g.status !== "active") return;
    const outcome = { kind: item.kind, reply, failed, cancelled, cardPending: pendingRef.current !== null };
    const apply = (step: ReturnType<typeof nextGoalStep>): void => {
      if (goalRef.current !== g) return; // objectif changé ou effacé pendant la relecture
      if (step.goal !== g) setGoal(step.goal);
      if (step.message) pushSystem(step.message);
      goalDueRef.current = step.send;
      // Arrêt décidé côté CLI (plafond, annulation, carte, erreur) : l'objectif s'arrête aussi chez le noyau (409 ignoré).
      if (g.kernel && step.goal.status === "stopped") stopKernelGoal();
    };
    const session = sessionRef.current;
    const client = clientRef.current;
    if (g.kernel && item.kind === "goalCheck" && !failed && !cancelled && session && client) {
      // Objectif noyau : la réponse du tour n'est pas lue ; l'état relu chez le noyau décide, puis la file repart.
      goalDueRef.current = null;
      void client
        .getThreadGoal(session.threadId)
        .catch(() => null)
        .then((k) => {
          apply(nextGoalStep(g, outcome, k));
          drain();
        });
      return;
    }
    apply(nextGoalStep(g, outcome));
  }

  async function cancelCurrent(quiet = false): Promise<void> {
    const session = sessionRef.current;
    if (!session) return;
    stopRequestedRef.current = true;
    try {
      const done = await session.cancel();
      if (done || !quiet) pushSystem(done ? t("⏹ cancellation requested…") : t("No turn in progress."));
    } catch (err) {
      pushSystem(t("Cannot cancel: {0}", String(err)));
    }
  }

  // Windows + Lokkal dans WSL : la session porte un chemin Linux, les lectures locales (@refs, complétion, /export) le
  // retraduisent en chemin Windows (wslcwd.ts). Ailleurs : identité.
  const wslCtxRef = useRef<WslContext>({ platform: process.platform, wslDistro: null });
  const localDir = (p: string): string => localPathFor(p, wslCtxRef.current);
  // Réécriture d'affichage des chemins du bac à sable (toolview.ts) : propre à cette App, retirée à la sortie.
  useEffect(() => () => setWorkspaceView(null), []);

  useEffect(() => {
    let sub: { close(): void } | undefined;
    (async () => {
      const client = new NokkerClient({ baseUrl, userAgent: BRAND.userAgent, surface: "cli", language: () => requestLanguage() });
      clientRef.current = client;
      setStatus(t("connecting…"));

      let conn;
      try {
        conn = await connect(client, baseUrl, `cli-${process.platform}`, {
          onPending: (d) => {
            pendingDeviceRef.current = { id: d.id, user: d.user };
            pushSystem(t("Device waiting for confirmation — code {0}. Confirm it on the host or type /confirm <TOTP code>.", d.code || t("(see the host)")));
            setStatus(t("device pending"));
          },
        });
      } catch (err) {
        setStatus(t("connection failed"));
        cliLog("error", `connection failed: ${String(err)}`);
        pushSystem(t("Cannot connect to {0}: {1} — `nokker doctor` tells what answers.", baseUrl, String(err)));
        return;
      }
      setStatus(conn.mode === "local" ? t("connected (local token)") : t("connected ({0})", conn.user));

      const session = new CliSession(client, conn.identity, undefined, conn.user);
      sessionRef.current = session;

      // Abonné AVANT d'ouvrir la session et d'accepter une saisie : un événement émis tôt (outil, carte) ne doit
      // jamais être manqué. Les événements sont filtrés sur `session.threadId`, posé juste après.
      sub = session.subscribeEvents({
        onConnected: () => connectedRef.current(),
        onEvent: (event: NokkerEvent) => handleEvent(event, session),
        onError: (err) => {
          // Une seule ligne par coupure : les tentatives suivantes (backoff) restent silencieuses.
          if (eventsDownRef.current) return;
          eventsDownRef.current = true;
          cliLog("warn", `event stream down: ${String(err)}`);
          pushSystem(t("(events) down: {0} — reconnecting automatically…", String(err).replace(/^Error: /, "")));
        },
        onReconnected: () => {
          eventsDownRef.current = false;
          // Un `turn.done` a pu se perdre pendant la coupure : la file ne doit pas rester bloquée.
          remoteTurnRef.current = false;
          drain();
          pushSystem(t("(events) reconnected — run /approvals or /bubbles again if the state moved."));
        },
      });

      if (conn.mode === "local") {
        const lk = readLokkal();
        wslCtxRef.current = { platform: process.platform, wslDistro: lk.status === "ok" ? (lk.config.wsl_distro ?? null) : null };
      }
      const target = serverCwdFor(cwd, wslCtxRef.current);
      try {
        if (target.kind === "other-distro") {
          const distro = wslCtxRef.current.wslDistro ?? "";
          throw new WslElsewhere(t("Folder {0} is in the WSL distribution {1}, but Lokkal runs in {2}: open the project in {2} (\\\\wsl.localhost\\{2}\\…). Plain thread opened instead.", cwd, target.distro, distro));
        }
        const opened = await session.openLocal(target.cwd, fileLastThreadStore(baseUrl));
        setFolder(basename(target.cwd) || target.cwd);
        setWorkspaceView(cwd, session.workspace); // montage du bac à sable (/workspace/… par défaut) affiché comme chemin du dossier local
        setThreadLabel(session.threadId);
        if (opened.messages.length) setFeed(feedFromMessages(opened.messages));
        const shown = target.kind === "same" ? cwd : `${target.cwd} (WSL ${wslCtxRef.current.wslDistro})`;
        pushSystem(opened.resumed ? t("Code session on {0} (resumed). /help for the commands.", shown) : t("Code session on {0} (new). /help for the commands.", shown));
        skillsRef.current = opened.skills;
        void refreshMode(session);
        void refreshModel();
        void adoptPendingCard(session);
        if (typeof opened.skills === "object" && opened.skills.project === "untrusted") askTrust(opened.skills);
        else if (typeof opened.skills === "object" && opened.skills.project === "invalid" && opened.skills.notice) pushSystem(opened.skills.notice);
      } catch (err) {
        if (err instanceof WslElsewhere) {
          pushSystem(err.message);
        } else if (err instanceof NokkerApiError && err.status === 403 && target.kind === "drive") {
          const distro = wslCtxRef.current.wslDistro ?? "";
          pushSystem(t("Folder {0} is on the Windows drive {1} ({2} in WSL), outside the roots declared by the server. Open the project inside WSL instead: \\\\wsl.localhost\\{3}\\home\\<you>\\<project>, or run: wsl -d {3} --cd <folder> -- ~/.nokker/bin/nokker. Plain thread opened instead.", cwd, target.drive, target.cwd, distro));
        } else if (err instanceof NokkerApiError && err.status === 403) {
          pushSystem(t("Folder outside the roots declared by the server: {0}. Plain thread opened instead.", target.cwd));
        } else if (err instanceof NokkerApiError && (err.status === 404 || err.status === 405)) {
          pushSystem(t("This server offers no local code session — plain thread."));
        } else if (err instanceof NokkerApiError && (err.status === 503 || err.code === "sandbox_unavailable")) {
          // Bac à sable refusé par le noyau (docker injoignable, plafond mémoire/CPU non appliqué) : son message est écrit
          // pour la personne ({"error":{"code":"sandbox_unavailable","message"}}) ; sans corps, le statut seul.
          const body = (err.body as { error?: { message?: unknown } } | undefined)?.error?.message;
          const why = typeof body === "string" && body.trim() ? body.trim() : t("the sandbox is not available (HTTP {0})", String(err.status));
          pushSystem(t("Code session refused: {0}", why));
          pushSystem(t("This CLI stays in a plain thread: no code is run here."));
        } else {
          pushSystem(t("Local session impossible: {0} — plain thread.", String(err)));
        }
        setThreadLabel(session.threadId);
      }

      try {
        const initial = await session.reconcileBubbles(await session.listBubbles());
        setBubbles(initial.filter((b) => b.closed_at === null));
      } catch {
        // Fil tout neuf, pas encore connu du serveur — pas de bulle, ce n'est pas une erreur.
      }

      // Session prête : on envoie ce qui a été tapé pendant la connexion (une fois chacun, dans l'ordre).
      readyRef.current = true;
      const queued = queuedRef.current;
      queuedRef.current = [];
      for (const line of queued) await submitRef.current(line);
    })();

    return () => sub?.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Lignes d'outil (X22 compris) : applique l'événement au modèle pur, puis recopie dans le fil — ligne mise à jour en
   * place, ajoutée si nouvelle, retirée si le modèle l'a retirée (proposition abandonnée, jamais appelée). */
  function applyToolFeed(event: NokkerEvent): void {
    const before = toolLinesRef.current;
    const after = applyToolEvent(before, event);
    if (after === before) return;
    toolLinesRef.current = after;
    const fidOf = (l: ToolLine): string => `tool:${l.callId}`;
    const was = new Set(before.map(fidOf));
    const now = new Map(after.map((l) => [fidOf(l), l]));
    for (const l of after) if (!was.has(fidOf(l))) lastToolRef.current = fidOf(l);
    setFeed((f) => {
      const shown = new Set<string>();
      const next = f.flatMap<FeedItem>((it) => {
        if (it.kind !== "tool") return [it];
        shown.add(it.id);
        const l = now.get(it.id);
        if (l) return [{ ...it, call: l }];
        return was.has(it.id) ? [] : [it];
      });
      for (const [fid, l] of now) if (!shown.has(fid) && !was.has(fid)) next.push({ kind: "tool", id: fid, call: l });
      return next;
    });
  }

  function handleEvent(event: NokkerEvent, session: CliSession): void {
    switch (event.type) {
      case "approval.requested":
        // Pris tout de suite : la réponse du tour peut naître pendant la relecture de la carte (async) qui suit.
        if (!cardSeqRef.current.has(event.approval.id)) cardSeqRef.current.set(event.approval.id, assistSeqRef.current);
        void onApprovalRequested(event.approval, session);
        return;
      case "approval.decided":
        if (pendingRef.current?.id === event.approval_id) {
          pendingRef.current = null;
          pendingLocalRef.current = false;
          setPendingApproval(null);
          setTimeout(drain, 0);
        }
        if (!summarizedRef.current.has(event.approval_id)) {
          pushSystem(t("Approval {0}: {1} by {2} ({3}).", event.approval_id, event.decision, event.by, event.via));
        }
        dropWaitingText(event.approval_id);
        applyToolFeed(event); // l'appel qui attendait la carte : « exécution… », ou fermé s'il est refusé
        return;
      case "tool.input.delta":
      case "tool.call":
      case "tool.result": {
        if (event.thread_id !== session.threadId) return;
        if (event.type === "tool.result") {
          if (!event.call_id) {
            // Appel direct : apparié par approval_id, pas de ligne d'outil.
            if (event.approval_id) {
              directDoneRef.current.set(event.approval_id, { content: event.content ?? event.preview ?? "", is_error: event.is_error === true });
              settleDirect(event.approval_id);
            }
            return;
          }
          if (event.approval_id) {
            // Sortie de l'exécuteur après la carte (LOKKAL.md §7.4.9) : la vraie sortie de l'outil approuvé, dépliée.
            const fid = `tool:${event.call_id}`;
            lastToolRef.current = fid;
            setExpanded((cur) => (cur.has(fid) ? cur : new Set(cur).add(fid)));
          }
        }
        applyToolFeed(event);
        return;
      }
      case "subagent.started":
      case "subagent.progress":
      case "subagent.finished":
        // Sous-agents de CE fil (premier plan et fond) : `parent_thread_id` (le seul champ commun aux trois).
        if (subagentParent(event) !== session.threadId) return;
        onSubagentEvent(event);
        return;
      case "attachment.skipped":
        // Une ligne PAR raison (un tour mixte en émet deux) : too_small / unreadable = textes gelés (SDK) ; no_vision et le reste : texte d'ACP.
        if (event.thread_id !== session.threadId) return;
        pushSystem(skippedReasonText(event.reason, event.count, costLang()) ?? t("Image not read: the model has no vision."));
        return;
      case "skill.untrusted":
        if (event.thread_id !== session.threadId) return;
        skillsRef.current = { enabled: true, project: "untrusted", root: event.root, sha256: event.sha256, count: event.count, notice: event.notice };
        askTrust(skillsRef.current);
        return;
      case "memory.noted":
        if (event.thread_id !== session.threadId) return;
        pushSystem(t("Noted in the project memory: {0} [{1}] — /memory to review or forget it.", event.title, event.kind));
        return;
      case "lsp.diagnostics": {
        // Fil de la session ou un de ses sous-agents (`<fil>/sa-…`) : une ligne discrète sous l'appel d'outil.
        if (event.thread_id !== session.threadId && !event.thread_id.startsWith(`${session.threadId}/sa-`)) return;
        const r = applyDiagnostics(diagRef.current, event);
        diagRef.current = r.state;
        if (r.line) pushSystem(r.line);
        return;
      }
      case "memory.forgotten":
        if (event.thread_id !== session.threadId) return;
        pushSystem(t("Forgotten from the project memory: {0}.", event.name));
        return;
      case "turn.delta":
        // Le texte de NOTRE propre fil arrive déjà via le flux direct de /v1/chat/completions —
        // on ignore ici pour ne pas le doubler ; un autre fil/canal reste visible (multi-canal).
        // turn.delta est UNIQUE par tour côté noyau (réponse complète) : on l'affiche d'un bloc.
        // Le fil de /btw a son propre affichage (l'encadré) : pas de doublon.
        if (event.thread_id === session.threadId) {
          // Tour du NOYAU sur notre fil (suite d'une carte approuvée, LOKKAL.md §7.4.9 : la décision locale répond 202
          // `continuation`, l'outil et le tour de suite passent par la file du fil) : aucune requête de notre part ne
          // porte ce texte ; sans cet affichage, le modèle « ne reprenait pas » (répétition du 07.11). Distingué par
          // turn_id, pas par `sendingRef` : la décision peut partir pendant notre requête, et la suite démarre alors avant
          // la fin de la réponse HTTP (course vue sur une machine réelle).
          const own = ownTurnsRef.current.has(event.turn_id) || (sendingRef.current && expectOwnRef.current);
          if (!own && event.text && !streamedTextsRef.current.includes(event.text)) {
            // Un `turn.delta` porte le texte CUMULÉ du tour (hub.py : un seul à la fin, réponse entière) : un 2e delta du
            // même turn_id REMPLACE la ligne déjà affichée, il ne s'y ajoute pas.
            const known = deltaFeedIdsRef.current.get(event.turn_id);
            const text = hideGoalMarker(event.text);
            if (known !== undefined) setFeed((f) => f.map((it) => (it.id === known && it.kind === "assistant" ? { ...it, text } : it)));
            else {
              const id = nextId();
              deltaFeedIdsRef.current.set(event.turn_id, id);
              noteAssistant(id);
              // La ligne de jetons ferme le tour : une réponse qui arrive après elle se range AVANT.
              setFeed((f) => placeBeforeCost(f, { kind: "assistant", id, text }, event.turn_id));
            }
          }
          return;
        }
        if (event.thread_id !== session.threadId && event.thread_id !== session.btwThreadId) pushSystem(t("[other thread {0}] {1}", event.thread_id, event.text));
        return;
      case "turn.cost":
        // Publié juste avant `turn.done` (LOKKAL.md §7.6) : une ligne discrète sous le tour, au lieu du pied.
        if (event.thread_id === session.threadId) {
          costTurnRef.current = event.turn_id;
          const line = turnCostLine(event);
          if (line) setFeed((f) => [...f, { kind: "system", id: nextId(), text: line, costTurn: event.turn_id }]);
        }
        return;
      case "turn.started":
        if (event.thread_id !== session.threadId) return;
        if (sendingRef.current && expectOwnRef.current) {
          // Premier `turn.started` après notre envoi : c'est le nôtre.
          expectOwnRef.current = false;
          ownTurnsRef.current.add(event.turn_id);
          if (ownTurnsRef.current.size > 40) ownTurnsRef.current.delete(ownTurnsRef.current.values().next().value as string);
        } else if (!ownTurnsRef.current.has(event.turn_id)) remoteTurnRef.current = true;
        return;
      case "session.mode":
        // Changé ici ou par un autre client (VS Code, autre terminal) : la barre d'état suit.
        if (event.thread_id === session.threadId) setPermMode((cur) => ({ modes: cur?.modes ?? [], mode: event.mode, effective: event.effective ?? event.mode }));
        return;
      case "turn.done":
        if (event.thread_id === session.threadId) {
          if (!ownTurnsRef.current.has(event.turn_id)) remoteTurnRef.current = false; // la fin du nôtre ne ferme pas un tour de suite
          setTimeout(drain, 0); // fin d'un tour qui n'était pas le nôtre ; pour le nôtre, la fin de la requête draine
          applyToolFeed(event); // replie les blocs d'écriture encore ouverts de ce tour
          // Noyau sans `turn.cost` : le pied de tour reste le seul affichage des jetons.
          const hasCostLine = costTurnRef.current === event.turn_id;
          setLastUsage(hasCostLine ? null : event.usage);
          setLastCost(hasCostLine ? null : (event.cost_chf ?? null));
          if (event.cancelled) pushSystem(t("⏹ turn cancelled."));
          else {
            // Ligne d'état du noyau (repli sur le mode allégé…) : déjà dans la langue du tour, telle quelle, jamais une erreur.
            if (typeof event.notice === "string" && event.notice.trim()) pushSystem(event.notice.trim());
            if (isQuotaError(event.error)) pushSystem(t("Usage quota reached. Open your nokker.ai account to see your plan and your options: https://app.nokker.ai/account"));
            else void adoptPendingCard(session);
          }
        }
        return;
      case "thread.updated":
        if (event.thread.id === session.threadId) {
          // Fil ouvert par /loop : le noyau l'a titré d'après le texte de contrôle (« [Exécution planifiée 1/50… »). On
          // affiche et on pose (une fois) le titre tapé par l'utilisateur ; sinon l'identifiant du fil.
          if (isControlTitle(event.thread.title)) {
            const clean = controlTitleRef.current;
            setThreadLabel(clean ?? session.threadId);
            if (clean && !retitledRef.current.has(event.thread.id)) {
              retitledRef.current.add(event.thread.id);
              void session.renameThread(event.thread.id, clean).catch(() => undefined);
            }
          } else setThreadLabel(event.thread.title || session.threadId);
        }
        return;
      case "bubble.created":
        setBubbles((b) => applyBubbleEvent(b, event, session.threadId));
        ringBell(sound);
        if (event.bubble.kind === "notify") {
          pushSystem(t("(bubble) notify from “{0}” — {1} — /goto {2}", event.bubble.state.from_title, event.bubble.state.text, event.bubble.state.from_thread));
        }
        return;
      case "bubble.updated":
      case "bubble.closed":
        setBubbles((b) => applyBubbleEvent(b, event, session.threadId));
        return;
      case "bubble.transferred":
        pushSystem(event.mode === "copy" ? t("Bubble copied ({0} → {1}).", event.from_thread, event.to_thread) : t("Bubble moved ({0} → {1}).", event.from_thread, event.to_thread));
        return;
      case "session.message":
        // Déjà couvert par la bulle `notify` associée (bubble.created ci-dessus) — pas de doublon.
        return;
      case "agent.created":
        pushSystem(t("New agent created: {0} (Crew tab).", event.agent.name));
        return;
      default:
        return;
    }
  }

  /** Une carte arrive : si son fil est celui de la session locale (ou d'un `<fil>/sa-…`), elle passe par les routes locales
   * et on la relit par GET /v1/local/approvals (`suggested_rules` calculées par le noyau, absentes de l'événement). */
  async function onApprovalRequested(approval: Approval, session: CliSession): Promise<void> {
    const mine = session.isLocalThread(approval.thread_id);
    // Fil ordinaire (/thread, sans dossier) : la carte est quand même la NÔTRE ; si le noyau la liste parmi les cartes
    // locales, elle se décide comme dans une session de code (une fois / toujours / refuser), sans appareil enrôlé.
    const ours = approval.thread_id === session.threadId || approval.thread_id.startsWith(`${session.threadId}/sa-`);
    let card = approval;
    let local = mine;
    if (session.cwd || ours) {
      try {
        const hit = (await session.listLocalApprovals()).find((a) => a.id === approval.id);
        if (hit) {
          card = hit;
          local = true;
        }
      } catch {
        // noyau sans routes locales : on s'en tient au fil
      }
    }
    if (local && !mine && !ours) return; // carte locale d'un autre dossier : pas la nôtre
    const effect = resolveEffect(card, toolLinesRef.current);
    if (effect !== card.effect) card = { ...card, effect };
    pendingRef.current = card;
    pendingLocalRef.current = local;
    // Carte reprise après la fin du tour (pas d'événement) : le texte du tour qui vient de finir est « en attente ».
    if (!cardSeqRef.current.has(card.id)) cardSeqRef.current.set(card.id, turnStartSeqRef.current);
    stopGoal(t("an approval card is waiting"));
    setPendingLocal(local);
    setPendingApproval(card);
    setApprovalMessage(null);
    ringBell(sound);
    if (!local) pushSystem(t("Approval card received for thread {0} (level {1}).", card.thread_id, card.strength));
  }

  /** Reprend une carte locale déjà en attente sur ce fil (ou sur un de ses sous-agents `<fil>/sa-…`, §7.22.7) et que l'événement `approval.requested` n'a pas apportée (session
   * reprise, flux d'événements branché après le dépôt de la carte) : sans cela le tour reste bloqué « en attente
   * d'approbation » et aucune touche ne la décide. */
  async function adoptPendingCard(session: CliSession): Promise<void> {
    if (pendingRef.current) return;
    try {
      const hit = (await session.listLocalApprovals()).find((a) => a.status === "pending" && (a.thread_id === session.threadId || a.thread_id.startsWith(`${session.threadId}/sa-`)));
      if (hit && !pendingRef.current) await onApprovalRequested(hit, session);
    } catch {
      // noyau sans routes locales : rien à reprendre
    }
  }

  async function resolveThreadId(token: string): Promise<{ id: string; title: string } | null> {
    const client = clientRef.current;
    if (!client || !token) return null;
    if (/^th_/.test(token)) {
      try {
        const view = await client.getThread(token);
        return { id: view.thread.id, title: view.thread.title };
      } catch {
        return null;
      }
    }
    const locals = await client.listLocalSessions().catch(() => [] as LocalSessionSummary[]);
    const n0 = token.toLowerCase();
    const loc = locals.find((l) => (l.title ?? basename(l.cwd)).toLowerCase() === n0 || l.cwd.toLowerCase().endsWith(n0)) ?? locals.find((l) => l.cwd.toLowerCase().includes(n0));
    if (loc) return { id: loc.thread_id, title: loc.title ?? basename(loc.cwd) };
    const list = await client.listThreads();
    const n = token.toLowerCase();
    const found = list.find((t) => t.title.toLowerCase() === n) ?? list.find((t) => t.title.toLowerCase().includes(n));
    return found ? { id: found.id, title: found.title } : null;
  }

  function resolveBubbleLocal(token: string): Bubble | undefined {
    if (!token) return undefined;
    const direct = bubbles.find((b) => b.id === token);
    if (direct) return direct;
    const n = token.toLowerCase();
    return bubbles.find((b) => b.title.toLowerCase().includes(n));
  }

  function feedFromMessages(messages: { role: "user" | "assistant"; content: string; origin?: string | null }[]): FeedItem[] {
    return messages.map((m) => ({ kind: m.role, id: nextId(), text: m.role === "assistant" ? hideGoalMarker(m.content) : shownUserText(m.content, m.origin) }));
  }

  async function onSubmit(value: string): Promise<void> {
    const text = value.trim();
    setInput("");
    inputRef.current = "";
    if (!text) return;

    // Pendant la connexion, /confirm (appareil en attente), /quit et /help marchent tout de suite.
    if (!readyRef.current && /^\/(confirm|quit|exit|help)\b/.test(text)) {
      await runCommand(text);
      return;
    }

    if (!readyRef.current) {
      // Connexion en cours : pas de perte, la ligne part dès que la session est ouverte.
      queuedRef.current.push(text);
      pushSystem(t("connecting — “{0}” will be sent as soon as the session is ready.", text.length > 40 ? `${text.slice(0, 39)}…` : text));
      return;
    }

    if (text.startsWith("/")) {
      await runCommand(text);
      return;
    }
    // Références `@chemin` : développées avant l'envoi, l'écran garde la ligne tapée (pas les fichiers inlinés).
    let expanded: Awaited<ReturnType<typeof expandAtRefs>> | null = null;
    try {
      expanded = await expandAtRefs(text, sessionRef.current?.cwd ? localDir(sessionRef.current.cwd) : null);
    } catch (err) {
      cliLog("warn", `@ references: ${String(err)}`);
    }
    if (expanded) {
      for (const w of expanded.warnings) pushSystem(w);
      if (expanded.added.length) pushSystem(t("@ references added: {0}", expanded.added.join(", ")));
    }
    await sendTurn(expanded?.text ?? text, text, expanded?.attachments);
  }

  /** Un tour : envoyé tout de suite si le fil est libre, sinon mis en file (jamais deux requêtes en même temps). */
  async function sendTurn(text: string, shown?: string, attachments?: ChatAttachment[], kind: TurnKind = "user"): Promise<void> {
    if (!sessionRef.current) {
      pushSystem(t("Not connected yet."));
      return;
    }
    const item: QueuedPrompt = { text, shown: shown ?? text, kind, ...(attachments?.length ? { attachments } : {}) };
    if (busy() || promptQueueRef.current.length > 0) {
      enqueue(item);
      drain();
      return;
    }
    await runTurn(item);
  }

  async function runTurn(item: QueuedPrompt): Promise<void> {
    const session = sessionRef.current;
    if (!session) return;
    const { text, attachments } = item;
    if (item.kind === "loop") {
      const l = loopsRef.current.find((x) => x.id === item.loopId);
      if (l) controlTitleRef.current = loopThreadTitle(l.prompt);
    }
    // Vérification /goal : le marqueur GOAL: DONE|CONTINUE est pour goal.ts, pas pour l'écran.
    const shownText = item.kind === "goalCheck" ? (s: string) => hideGoalMarker(s, true) : (s: string) => s;
    sendingRef.current = true;
    expectOwnRef.current = true;
    stopRequestedRef.current = false;
    setFeed((f) => [...f, { kind: "user", id: nextId(), text: item.shown }]);
    setSending(true);
    let reply = "";
    let failed = false;
    await Promise.race([connectedPromise.current!, new Promise((r) => setTimeout(r, 3000))]);
    turnStartSeqRef.current = assistSeqRef.current;
    const assistantId = nextId();
    let created = false;
    try {
      reply = await session.sendMessage(
        text,
        (_chunk, full) => {
        // L'élément « réponse » naît au premier texte : les appels d'outils s'affichent AVANT la réponse.
        if (!created) {
          if (!full) return;
          created = true;
          noteAssistant(assistantId);
          setFeed((f) => placeBeforeCost(f, { kind: "assistant", id: assistantId, text: shownText(full) }));
          return;
        }
        // `reset` sans texte (appel fini en outils, tour annulé : le noyau vide le texte partiel avant la réponse finale) :
        // l'élément disparaît, plutôt que de laisser une réponse vide ou un reste du texte partiel.
        if (!full) {
          created = false;
          setFeed((f) => f.filter((it) => it.id !== assistantId));
          return;
        }
        setFeed((f) => f.map((it) => (it.id === assistantId && it.kind === "assistant" ? { ...it, text: shownText(full) } : it)));
        },
        { attachments, control: CONTROL_OF[item.kind] },
      );
    } catch (err) {
      failed = true;
      pushSystem(t("Send error: {0}", String(err)));
    } finally {
      sendingRef.current = false;
      expectOwnRef.current = false;
      if (reply) streamedTextsRef.current = [...streamedTextsRef.current.slice(-19), reply];
      remoteTurnRef.current = false; // notre requête est close : le tour est fini, même si son `turn.done` s'est perdu
      setSending(false);
    }
    afterTurn(item, reply, failed, stopRequestedRef.current);
    drain();
  }

  async function runCommand(cmdLine: string): Promise<void> {
    const session = sessionRef.current;
    const cmd = parseSlashCommand(cmdLine);
    switch (cmd.kind) {
      case "empty":
        return;

      case "quit":
        quit();
        return;

      case "help":
        pushSystem(helpText());
        return;

      case "renamedNew":
        pushSystem(t("/new no longer exists here (the core's /new marks an episode boundary) — use /thread [title] for a new thread."));
        return;

      case "thread": {
        if (!session) return;
        const title = cmd.title ?? t("Untitled");
        try {
          const thread = await session.createNamedThread(title);
          setFeed([]);
          setBubbles([]);
          diagRef.current = new Map();
          setFolder(null);
          setWorkspaceView(null);
          setPermMode(null);
          setThreadLabel(thread.title);
          setLastUsage(null);
          pushSystem(t("New thread “{0}” ({1}).", thread.title, thread.id));
        } catch (err) {
          pushSystem(t("Error {0}: {1}", "/thread", String(err)));
        }
        setMode("chat");
        return;
      }

      case "diff": {
        if (!session || !localOnly(session)) return;
        const hash = await resolveCheckpointArg(session, cmd.hash);
        if (hash === undefined) return;
        const r = await callTool(session, "checkpoint_diff", hash ? { hash } : {});
        if (!r) return;
        const parsed = parseCheckpointDiff(r.content);
        if (!parsed.diff.trim()) {
          pushSystem(parsed.message ?? t("No difference since this checkpoint."));
          return;
        }
        if (parsed.stat) pushSystem(parsed.stat);
        const d = renderDiff(parsed.diff);
        setFeed((f) => [...f, { kind: "diff", id: nextId(), lines: d.lines, omitted: d.omitted }]);
        return;
      }

      case "checkpoints": {
        if (!session || !localOnly(session)) return;
        const list = await listCheckpoints(session);
        if (list) pushSystem(formatCheckpoints(list, cpCodesRef.current));
        return;
      }

      case "rollback": {
        if (!session || !localOnly(session)) return;
        const list = await listCheckpoints(session);
        if (!list) return;
        const cp = resolveCheckpoint(list, cmd.target);
        if (!cp) {
          pushSystem(list.length ? t("Checkpoint not found: {0} (/checkpoints)", cmd.target ?? "") : t("No checkpoints."));
          return;
        }
        const label = `${cp.short_hash} (${checkpointReason(reasonCodeOf(cpCodesRef.current, cp), cp.reason)})`;
        try {
          const r = await session.callTool("checkpoint_restore", { hash: cp.hash, safe: true });
          if ("approval_id" in r) {
            // La carte arrive par approval.requested ; le résumé, par le tool.result portant cet approval_id.
            waitDirect(r.approval_id, (content, isError) => showRestore(content, isError, label));
          } else {
            showRestore(r.content, r.is_error, label);
          }
        } catch (err) {
          pushSystem(toolCallError("/rollback", err));
        }
        return;
      }

      case "skills": {
        if (!session || !localOnly(session)) return;
        if (cmd.name) {
          const r = await callTool(session, "skill_view", { name: cmd.name });
          if (r) setFeed((f) => [...f, { kind: "assistant", id: nextId(), text: r.content }]);
          return;
        }
        const r = await callTool(session, "skill_list");
        const skills = r ? parseToolJson<{ skills: SkillInfo[] }>(r.content)?.skills : undefined;
        if (skills) pushSystem(formatSkills(skills, skillsRef.current));
        return;
      }

      case "skillsTrust": {
        if (!session || !localOnly(session)) return;
        const st = skillsRef.current;
        if (typeof st === "object" && st.project === "untrusted") {
          skillsAskedRef.current.delete(st.sha256 ?? "");
          askTrust(st);
        } else pushSystem(formatProjectSkills(st));
        return;
      }

      case "memory": {
        if (!session || !localOnly(session)) return;
        await runMemory(session, cmd.action, cmd.name);
        return;
      }

      case "plan": {
        if (!session || !localOnly(session)) return;
        const r = await callTool(session, "todo");
        const todos = r ? parseToolJson<TodoResult>(r.content)?.todos : undefined;
        if (todos) pushSystem(formatPlan(todos));
        return;
      }

      case "agents": {
        if (!session || !localOnly(session)) return;
        await runAgents(session, cmd.action, cmd.id);
        return;
      }

      case "cost": {
        if (!session) return;
        try {
          pushSystem(formatCostTotals(await session.getCost()));
        } catch (err) {
          if (err instanceof NokkerApiError && [404, 405].includes(err.status)) pushSystem(t("/cost: not available on this server (local core only)"));
          else pushSystem(toolCallError("/cost", err));
        }
        return;
      }

      case "scripts": {
        if (!session) return;
        await runScripts(session, cmd.action, cmd.target);
        return;
      }

      case "steer": {
        if (!session) return;
        await runSteer(session, cmd.text);
        return;
      }

      case "mode": {
        if (!session || !localOnly(session)) return;
        try {
          if (!cmd.name) {
            const m = await session.getMode();
            setPermMode(m);
            pushSystem(m ? formatMode(m) : t("/mode: not available on this core (session modes need a newer core)."));
            return;
          }
          const m = await session.setMode(cmd.name);
          setPermMode(m);
          pushSystem(m.effective !== m.mode ? t("Mode of this session: {0} (in effect: {1}).", m.mode, m.effective) : t("Mode of this session: {0}.", m.mode));
        } catch (err) {
          pushSystem(modeError(err, cmd.name ?? "", permMode?.modes ?? []));
        }
        return;
      }

      case "model": {
        if (!session || !localOnly(session)) return;
        await runModel(cmd.name);
        return;
      }

      case "diagnostics": {
        if (!session || !localOnly(session)) return;
        if (!cmd.path) {
          pushSystem(formatDiagnosticsState(diagRef.current));
          return;
        }
        await runDiagnostics(session, cmd.path);
        return;
      }

      case "cancel":
        await stopAll();
        return;

      case "queue": {
        if (cmd.clear) {
          const n = clearQueue();
          pushSystem(n ? t("Queue cleared: {0} message(s) not sent.", n) : t("The queue is empty."));
        } else pushSystem(formatQueue(promptQueueRef.current));
        return;
      }

      case "export": {
        const client = clientRef.current;
        if (!session || !client) {
          pushSystem(t("Not connected yet."));
          return;
        }
        try {
          const r = await exportThread(client, session.threadId, { format: cmd.format, file: cmd.file, base: session.cwd ? localDir(session.cwd) : process.cwd(), cwd: session.cwd });
          pushSystem(t("Exported {0} turn(s) to {1}", r.turns, r.path));
        } catch (err) {
          pushSystem(toolCallError("/export", err));
        }
        return;
      }

      case "init": {
        if (!session || !localOnly(session)) return;
        await sendTurn(initPromptFor(session.cwd!), "/init");
        return;
      }

      case "out": {
        if (lastToolRef.current) toggleExpanded(lastToolRef.current);
        else pushSystem(t("No tool call to expand."));
        return;
      }

      case "confirm": {
        const client = clientRef.current;
        const dev = pendingDeviceRef.current;
        if (!client || !dev) {
          pushSystem(t("No device waiting for confirmation."));
          return;
        }
        if (!cmd.totp) {
          pushSystem(t("Usage: {0}", "/confirm <TOTP>"));
          return;
        }
        try {
          await client.confirmDevice(dev.id, { totp: cmd.totp, user: dev.user });
          pushSystem(t("Device confirmed."));
        } catch (err) {
          pushSystem(t("Confirmation refused: {0}", String(err)));
        }
        return;
      }

      case "threads": {
        if (!session) return;
        // Fils du compte et sessions de code de la machine réunis (threadlist.ts) ; un serveur sans routes locales : [].
        const [list, locals] = await Promise.all([session.listThreads(), session.listLocalSessions().catch(() => [] as LocalSessionSummary[])]);
        setThreads(unifiedThreads(list, locals, new Date().toISOString()));
        setMode("threads");
        return;
      }

      case "sessions": {
        if (!session) return;
        if (cmd.query) {
          await gotoThread(session, cmd.query);
          return;
        }
        try {
          setLocalSessions(await session.listLocalSessions());
          setMode("sessions");
        } catch (err) {
          pushSystem(t("Error {0}: {1}", "/sessions", String(err)));
        }
        return;
      }

      case "loop": {
        if (!session) return;
        if (cmd.action === "list") pushSystem(formatLoops(loopsRef.current, Date.now()));
        else if (cmd.action === "stop") stopLoops(cmd.id);
        else startLoop(cmd.interval, cmd.prompt);
        return;
      }

      case "goal": {
        if (cmd.action === "show") {
          pushSystem(formatGoal(goalRef.current));
          return;
        }
        if (cmd.action === "clear") {
          goalDueRef.current = null;
          if (goalRef.current?.kernel && goalRef.current.status === "active") stopKernelGoal();
          if (goalRef.current) pushSystem(t("Goal cleared."));
          else pushSystem(t("No goal set."));
          setGoal(null);
          return;
        }
        goalDueRef.current = null;
        const client = clientRef.current;
        if (!session || !client) return;
        // Noyau à objectifs (GET …/goal répond) : l'objectif est posé et noté chez lui ; 404 : ancien contrat.
        const kernel = await client.getThreadGoal(session.threadId).then(
          () => true,
          (err: unknown) => (err instanceof NokkerApiError && (err.status === 404 || err.status === 405) ? false : err),
        );
        if (kernel !== true && kernel !== false) {
          pushSystem(t("/goal: could not set the goal on the core: {0}", apiErrorText(kernel)));
          return;
        }
        if (kernel) {
          const { text, criteria } = splitGoalText(cmd.text);
          try {
            await client.setThreadGoal(session.threadId, { text, driver: "client", ...(criteria.length ? { criteria } : {}) });
          } catch (err) {
            pushSystem(err instanceof NokkerApiError && err.status === 400 ? t("/goal: the core refused the goal: {0}", apiErrorText(err)) : t("/goal: could not set the goal on the core: {0}", apiErrorText(err)));
            return;
          }
          setGoal(newGoal(text, true));
          pushSystem(t("Goal set on the core: {0} — graded by the core after each turn ({1} automatic turns at most).", text, GOAL_MAX_AUTO_TURNS));
          return;
        }
        setGoal(newGoal(cmd.text));
        pushSystem(t("Goal set: {0} — checked at the end of each turn ({1} automatic turns at most).", cmd.text, GOAL_MAX_AUTO_TURNS));
        return;
      }

      case "goto": {
        if (!session) return;
        await gotoThread(session, cmd.query);
        return;
      }

      case "bubbles": {
        if (!session) return;
        try {
          const list = await session.reconcileBubbles(await session.listBubbles());
          setBubbles(list.filter((b) => b.closed_at === null));
        } catch (err) {
          pushSystem(t("Error {0}: {1}", "/bubbles", String(err)));
        }
        setMode("bubbles");
        return;
      }

      case "bubble": {
        if (!session) return;
        if (!cmd.id) {
          pushSystem(t("Usage: {0}", "/bubble <id|title>"));
          return;
        }
        const local = resolveBubbleLocal(cmd.id);
        try {
          const b = local ?? (await session.getBubble(cmd.id));
          pushSystem(b.kind === "task" ? formatTaskBubble(b) : `◇ ${b.title} [${b.kind}/${b.status}] (${b.id}) — ${summarizeState(b)}`);
        } catch {
          pushSystem(t("Bubble not found: {0}", cmd.id));
        }
        return;
      }

      case "send": {
        if (!session) return;
        if (!cmd.bubble || !cmd.session) {
          pushSystem(t("Usage: {0}", "/send <bubble> <session> [--copy]"));
          return;
        }
        const bubble = resolveBubbleLocal(cmd.bubble);
        if (!bubble) {
          pushSystem(t("Bubble not found here: {0} (try /bubbles for the list).", cmd.bubble));
          return;
        }
        const target = await resolveThreadId(cmd.session);
        if (!target) {
          pushSystem(t("Session not found: {0}", cmd.session));
          return;
        }
        try {
          const transferMode = cmd.copy ? "copy" : "move";
          await session.transferBubble(bubble.id, target.id, transferMode);
          pushSystem(cmd.copy ? t("Bubble “{0}” copied to “{1}”.", bubble.title, target.title) : t("Bubble “{0}” moved to “{1}”.", bubble.title, target.title));
        } catch (err) {
          pushSystem(t("Error {0}: {1}", "/send", String(err)));
        }
        return;
      }

      case "ask": {
        if (!session) return;
        if (!cmd.session || !cmd.text) {
          pushSystem(t("Usage: {0}", "/ask <session> <text>"));
          return;
        }
        const target = await resolveThreadId(cmd.session);
        if (!target) {
          pushSystem(t("Session not found: {0}", cmd.session));
          return;
        }
        try {
          await session.sendAsk(target.id, cmd.text);
          pushSystem(t("Question sent to “{0}” — its answer will arrive here as a notification.", target.title));
        } catch (err) {
          pushSystem(t("Error {0}: {1}", "/ask", String(err)));
        }
        return;
      }

      case "btw": {
        if (!session) return;
        if (!cmd.question) {
          pushSystem(t("Usage: {0}", "/btw <question>"));
          return;
        }
        await askBtw(session, cmd.question);
        return;
      }

      case "approvals": {
        if (!session) return;
        const list = await session.listApprovals();
        setApprovalsList(list);
        setMode("approvals");
        return;
      }

      case "login": {
        const client = clientRef.current;
        if (!client) return;
        pushSystem(t("Signing in again…"));
        const token = await login(client, `cli-${process.platform}`, {
          onPending: (d) => {
            pendingDeviceRef.current = { id: d.id, user: d.user };
            pushSystem(t("Device pending — code {0}. /confirm <TOTP code> or confirm on the host.", d.code));
          },
        });
        session?.setUser(token.user);
        setStatus(t("connected ({0})", token.user));
        pushSystem(t("Connected."));
        return;
      }

      case "tools":
        setToolsExpanded((v) => !v);
        return;

      case "unknown":
        pushSystem(t("Unknown command: /{0} — /help for the list.", cmd.name));
        return;
    }
  }

  /** Les commandes d'outils du noyau n'existent que dans une session de code (dossier). */
  function localOnly(session: CliSession): boolean {
    if (session.cwd) return true;
    pushSystem(notLocalMessage());
    return false;
  }

  async function callTool(session: CliSession, name: LocalToolName, args: Record<string, unknown> = {}): Promise<LocalToolResult | null> {
    try {
      const r = await session.callTool(name, args);
      if ("approval_id" in r) {
        pushSystem(t("{0}: waiting for approval ({1}).", name, r.approval_id));
        return null;
      }
      if (r.is_error) {
        pushSystem(`✗ ${name} : ${r.content}`);
        return null;
      }
      return r;
    } catch (err) {
      pushSystem(toolCallError(name, err));
      return null;
    }
  }

  /** Modèle par défaut de la machine pour l'en-tête ; silencieux en cas d'erreur (l'en-tête garde « routage auto »). */
  async function refreshModel(): Promise<void> {
    const client = clientRef.current;
    if (!client) return;
    const setup = await client.getLocalSetup().catch(() => null);
    if (setup) {
      setMachineModel(headerModel(setup));
      const none = noModelSet(setup);
      setNoModel(none);
      // Premier lancement : le dire dès l'ouverture, avec où le régler (une seule fois par processus).
      if (none && !noModelTold.current) {
        noModelTold.current = true;
        const lk = readLokkal();
        pushSystem(lk.status === "ok" ? t("Set a model: open {0}", `${lk.config.web_url.replace(/\/+$/, "")}/setup`) : t("Set a model in the web app (Settings → Models)."));
      }
    }
  }

  /** `/model` : liste les modèles de la machine ; `/model <nom>` : carte de confirmation, puis défaut de la MACHINE.
   * Le noyau n'offre aucun choix par session ni par fil (models.ts). Seul `{default}` est envoyé, jamais `byok`, qui
   * remplacerait la liste des entrées. */
  async function runModel(name: string | null): Promise<void> {
    const client = clientRef.current;
    if (!client) return;
    let setup;
    try {
      setup = await client.getLocalSetup();
    } catch (err) {
      if (err instanceof NokkerApiError && [401, 403, 404, 405].includes(err.status)) pushSystem(t("/model: not available on this server (local core only)."));
      else pushSystem(toolCallError("/model", err));
      return;
    }
    setMachineModel(headerModel(setup));
    setNoModel(noModelSet(setup));
    if (!name) {
      pushSystem(formatModels(setup));
      return;
    }
    const pick = pickModel(setup, name);
    if (pick.kind === "none") return pushSystem(t("/model: no model named {0} — /model lists them.", pick.query));
    if (pick.kind === "ambiguous") return pushSystem(t("/model: {0} matches several models ({1}) — type the full name.", pick.query, pick.ids.join(", ")));
    if (pick.kind === "unusable") return pushSystem(t("/model: {0} cannot be used ({1}).", pick.choice.id, pick.choice.why ?? ""));
    if (pick.choice.isDefault) return pushSystem(t("{0} is already the default model of this machine.", choiceTitle(pick.choice)));
    const cur = modelChoices(setup).find((c) => c.isDefault);
    openConfirm({ kind: "model", id: pick.choice.id, title: choiceTitle(pick.choice), current: cur ? choiceTitle(cur) : setup.default });
  }

  /** Lit le mode de la session locale (barre d'état) ; silencieux si le noyau ne le donne pas ou en cas d'erreur. */
  async function refreshMode(session: CliSession): Promise<void> {
    const m = await session.getMode().catch(() => null);
    if (sessionRef.current === session) setPermMode(m);
  }

  function modeError(err: unknown, name: string, modes: readonly string[]): string {
    if (err instanceof NokkerApiError && err.status === 400 && err.code === "bad_mode") {
      return modes.length ? t("Unknown mode: {0} (modes: {1}).", name, modes.join(", ")) : t("Unknown mode: {0} (/mode lists the modes).", name);
    }
    if (err instanceof NokkerApiError && err.status === 400 && err.code === "mode_above_project") {
      return t("Mode {0} refused: the repository or a team imposes a stricter mode on this session.", name);
    }
    if (err instanceof NokkerApiError && (err.status === 404 || err.status === 405)) return t("/mode: not available on this core (session modes need a newer core).");
    return toolCallError("/mode", err);
  }

  function apiErrorText(err: unknown): string {
    return err instanceof NokkerApiError ? err.serverMessage : err instanceof Error ? err.message : String(err);
  }

  function toolCallError(label: string, err: unknown): string {
    if (err instanceof NokkerApiError && err.status === 409) return t("a turn is in progress, try again afterwards");
    return t("Error {0}: {1}", label, err instanceof NokkerApiError ? err.serverMessage : String(err));
  }

  async function listCheckpoints(session: CliSession): Promise<CheckpointInfo[] | null> {
    const r = await callTool(session, "checkpoint_list");
    cpCodesRef.current = r?.reason_codes;
    const list = r ? parseCheckpointList(r.content) : undefined;
    if (r && !list) pushSystem(t("Unreadable checkpoint_list answer."));
    return list ?? null;
  }

  /** `/diff [hash|n]` : `undefined` = erreur déjà affichée, `""` = dernier point. */
  async function resolveCheckpointArg(session: CliSession, arg: string | null): Promise<string | undefined> {
    if (arg === null) return "";
    const list = await listCheckpoints(session);
    if (!list) return undefined;
    const cp = resolveCheckpoint(list, arg);
    if (!cp) {
      pushSystem(t("Checkpoint not found: {0} (/checkpoints)", arg));
      return undefined;
    }
    return cp.hash;
  }

  function showRestore(content: string, isError: boolean, label: string): void {
    const r = parseToolJson<CheckpointRestoreResult>(content);
    if (isError || !r) pushSystem(t("✗ Rollback to {0}: {1}", label, isError ? content : t("unreadable answer")));
    else pushSystem(formatRestore(r, label));
  }

  /** Suite d'un appel direct arrêté sur une carte, jouée au `tool.result` qui porte son approval_id. */
  function waitDirect(approvalId: string, then: (content: string, isError: boolean) => void): void {
    directWaitRef.current.set(approvalId, then);
    settleDirect(approvalId);
  }

  function settleDirect(approvalId: string): void {
    const then = directWaitRef.current.get(approvalId);
    const done = directDoneRef.current.get(approvalId);
    if (then === undefined || !done) return;
    directWaitRef.current.delete(approvalId);
    directDoneRef.current.delete(approvalId);
    then(done.content, done.is_error);
  }

  // -- Sous-agents (/agents, LOKKAL.md §7.22) ------------------------------------------------------------

  function onSubagentEvent(event: Extract<NokkerEvent, { type: "subagent.started" | "subagent.progress" | "subagent.finished" }>): void {
    subagentsRef.current = applySubagentEvent(subagentsRef.current, event);
    const a = subagentsRef.current.get(event.child_id);
    const bg = a?.background ? ` ${t("(background)")}` : "";
    if (event.type === "subagent.started") {
      setFeed((f) => [...f, { kind: "sub", id: `sub:${event.child_id}`, childId: event.child_id, text: t("↳ sub-agent {0}{1}: {2}", event.child_id, bg, event.goal) }]);
      return;
    }
    const text =
      event.type === "subagent.progress"
        ? t("↳ sub-agent {0}{1}: {2} ({3} ms)", event.child_id, bg, event.tool, event.ms)
        : t("↳ sub-agent {0}{1} {2} — {3} commit(s), tree {4}", event.child_id, bg, subagentStatusLabel(a?.status ?? event.status), event.commits, event.dirty ? t("modified") : t("clean"));
    setFeed((f) => {
      const has = f.some((it) => it.kind === "sub" && it.childId === event.child_id);
      return has ? f.map((it) => (it.kind === "sub" && it.childId === event.child_id ? { ...it, text } : it)) : [...f, { kind: "sub", id: `sub:${event.child_id}`, childId: event.child_id, text }];
    });
    if (event.type === "subagent.finished" && a?.background) pushSystem(t("Background sub-agent {0} finished ({1}) — /agents {0} for its result.", event.child_id, subagentStatusLabel(a.status)));
  }

  /** Relit `delegate_status` (enfants de fond) ; rend une note quand l'état ne vient que des événements. */
  async function refreshSubagents(session: CliSession): Promise<string | null> {
    try {
      const r = await session.callTool("delegate_status");
      if ("approval_id" in r) return null;
      const st = r.is_error ? null : parseToolJson<DelegateStatusResult>(r.content);
      if (st) subagentsRef.current = mergeSubagentViews(subagentsRef.current, st.children);
      return null;
    } catch (err) {
      if (err instanceof NokkerApiError && err.status === 409) return t("(a turn is in progress: state taken from the live events)");
      if (err instanceof NokkerApiError && [403, 404].includes(err.status)) return t("(this core has no background sub-agents: state taken from the live events)");
      return t("(delegate_status unavailable: {0})", err instanceof NokkerApiError ? err.serverMessage : String(err));
    }
  }

  function findSubagent(id: string): SubagentState | null {
    const all = [...subagentsRef.current.values()];
    return all.find((a) => a.childId === id) ?? (all.filter((a) => a.childId.startsWith(id)).length === 1 ? all.find((a) => a.childId.startsWith(id))! : null);
  }

  async function runAgents(session: CliSession, action: "list" | "view" | "cancel", id: string | null): Promise<void> {
    if (action === "cancel") {
      if (!id) {
        pushSystem(t("Usage: {0}", "/agents cancel <id|all>"));
        return;
      }
      if (id === "all") {
        try {
          const r = await session.cancelAllSubagents();
          pushSystem(t("Stopped {0} sub-agent(s) (their worktrees are kept); the turn in progress, if any, is cancelled too.", r.subagents_cancelled ?? 0));
        } catch (err) {
          pushSystem(toolCallError("/agents cancel", err));
        }
        return;
      }
      await refreshSubagents(session);
      const a = findSubagent(id);
      if (!a) {
        pushSystem(t("Sub-agent not found: {0} (/agents)", id));
        return;
      }
      try {
        const r = await session.cancelSubagent(a.childId);
        const out = "approval_id" in r ? null : parseToolJson<{ cancelled: string[]; unknown?: string[] }>(r.content);
        if ("approval_id" in r || r.is_error || !out) pushSystem(t("Error {0}: {1}", "/agents cancel", "approval_id" in r ? r.approval_id : r.content));
        else if (out.cancelled.includes(a.childId)) pushSystem(t("Sub-agent {0}: stop requested (its worktree is kept).", a.childId));
        else pushSystem(t("Sub-agent {0} was not running.", a.childId));
      } catch (err) {
        if (err instanceof NokkerApiError && err.status === 403) {
          pushSystem(t("This core cannot stop a single sub-agent from the terminal yet. /agents cancel all stops every sub-agent of this thread (and the turn in progress)."));
        } else pushSystem(toolCallError("/agents cancel", err));
      }
      return;
    }
    const note = await refreshSubagents(session);
    if (action === "view" && id) {
      const a = findSubagent(id);
      pushSystem(a ? formatSubagent(a) : t("Sub-agent not found: {0} (/agents)", id));
      return;
    }
    pushSystem(formatSubagents(subagentsRef.current, Date.now(), note));
  }

  // -- /loop : relance périodique ----------------------------------------------------------------------------

  function setLoops(list: LoopEntry[]): void {
    loopsRef.current = list;
    setLoopsView(list);
  }

  function startLoop(interval: string, prompt: string): void {
    const asked = parseInterval(interval);
    if (asked === null || !prompt) {
      pushSystem(t("Usage: {0}", "/loop <interval: 30s, 5m, 1m30s> <prompt>"));
      return;
    }
    const { ms, raised } = clampInterval(asked);
    const id = ++loopSeqRef.current;
    const every = formatInterval(ms);
    const delay = Math.max(10, Math.round(ms * loopTimeScale));
    setLoops([...loopsRef.current, { id, everyMs: ms, every, prompt, runs: 0, nextAt: Date.now() + delay }]);
    if (raised) pushSystem(t("Interval raised to the 30s floor."));
    pushSystem(t("Loop #{0}: every {1}, {2} runs at most, never during a turn. /loop stop {0} stops it.", id, every, LOOP_MAX_RUNS));
    loopTimersRef.current.set(id, setInterval(() => loopTick(id), delay));
    loopTick(id); // première relance tout de suite
  }

  /** Une relance : jamais pendant un tour (la file la garde) ; pas de doublon si la précédente attend encore. */
  function loopTick(id: number): void {
    const l = loopsRef.current.find((x) => x.id === id);
    if (!l) return;
    const delay = Math.max(10, Math.round(l.everyMs * loopTimeScale));
    const d = loopTickDecision(l, promptQueueRef.current.some((q) => q.loopId === id));
    if (d.skip) {
      setLoops(loopsRef.current.map((x) => (x.id === id ? { ...x, nextAt: Date.now() + delay } : x)));
      return;
    }
    const { run, last } = d;
    setLoops(last ? loopsRef.current.filter((x) => x.id !== id) : loopsRef.current.map((x) => (x.id === id ? { ...x, runs: run, nextAt: Date.now() + delay } : x)));
    if (last) {
      clearInterval(loopTimersRef.current.get(id));
      loopTimersRef.current.delete(id);
    }
    const item: QueuedPrompt = { kind: "loop", loopId: id, text: loopPrompt(l.prompt, run, LOOP_MAX_RUNS, l.everyMs), shown: t("(loop #{0}, {1}/{2}) {3}", id, run, LOOP_MAX_RUNS, l.prompt) };
    if (busy() || pendingRef.current || promptQueueRef.current.length > 0) enqueue(item);
    else void runTurn(item);
    if (last) pushSystem(t("Loop #{0} finished: {1} runs.", id, LOOP_MAX_RUNS));
  }

  function stopLoops(id: number | null): void {
    const stopped = loopsRef.current.filter((l) => id === null || l.id === id);
    if (stopped.length === 0) {
      pushSystem(id === null ? t("No loop running.") : t("No loop #{0}.", id));
      return;
    }
    for (const l of stopped) {
      clearInterval(loopTimersRef.current.get(l.id));
      loopTimersRef.current.delete(l.id);
    }
    setLoops(loopsRef.current.filter((l) => !stopped.includes(l)));
    // Une relance déjà en file pour ces boucles ne part plus (sinon elle s'envoie après le « Stopped »).
    const ids = new Set(stopped.map((l) => l.id));
    const kept = promptQueueRef.current.filter((q) => !(q.kind === "loop" && q.loopId !== undefined && ids.has(q.loopId)));
    if (kept.length !== promptQueueRef.current.length) {
      promptQueueRef.current = kept;
      setQueueView(kept);
    }
    pushSystem(t("Stopped: {0}.", stopped.map((l) => `#${l.id}`).join(", ")));
  }

  // -- /btw : question latérale, fil séparé ------------------------------------------------------------------

  /** Passe même pendant un tour (autre fil, autre requête). Rien n'est écrit dans le fil courant côté noyau. */
  async function askBtw(session: CliSession, question: string): Promise<void> {
    const id = nextId();
    const title = threadLabelRef.current && threadLabelRef.current !== session.threadId ? threadLabelRef.current : null;
    setFeed((f) => [...f, { kind: "btw", id, question, text: "", state: "pending" }]);
    const update = (patch: Partial<Extract<FeedItem, { kind: "btw" }>>): void =>
      setFeed((f) => f.map((it) => (it.id === id && it.kind === "btw" ? { ...it, ...patch } : it)));
    try {
      const full = await session.sendAside(btwPrompt({ cwd: session.cwd, threadTitle: title }, question), BTW_THREAD_TITLE, (text) => update({ text }));
      update({ text: full, state: "done" });
    } catch (err) {
      update({ text: t("Error {0}: {1}", "/btw", err instanceof NokkerApiError ? err.serverMessage : String(err)), state: "error" });
    }
  }

  // -- Diagnostics de langage (/diagnostics <chemin>, lot 13, LOKKAL-LSP.md) ----------------------------------

  async function runDiagnostics(session: CliSession, path: string): Promise<void> {
    try {
      const r = await session.callTool("lsp_diagnostics", { paths: [path] });
      if ("approval_id" in r) {
        pushSystem(t("{0}: waiting for approval ({1}).", "lsp_diagnostics", r.approval_id));
        return;
      }
      const out = r.is_error ? null : parseToolJson<LspDiagnosticsResult>(r.content);
      if (!out || !Array.isArray(out.files)) {
        pushSystem(r.is_error ? `✗ lsp_diagnostics: ${r.content}` : t("Unreadable lsp_diagnostics answer."));
        return;
      }
      diagRef.current = stateFromResult(diagRef.current, out);
      pushSystem(formatDiagnosticsResult(out));
    } catch (err) {
      if (err instanceof NokkerApiError && err.status === 403) pushSystem(t("Language diagnostics are not available on this core (local.lsp.enabled is off, or the core predates them)."));
      else pushSystem(toolCallError("/diagnostics", err));
    }
  }

  // -- Mémoire de projet (/memory, LOKKAL.md §7.11.7) ------------------------------------------------------

  async function memoryCall(session: CliSession, args: Record<string, unknown>): Promise<LocalToolResult | null> {
    try {
      const r = await session.callTool("memory", args);
      if ("approval_id" in r) {
        pushSystem(t("{0}: waiting for approval ({1}).", "memory", r.approval_id));
        return null;
      }
      return r;
    } catch (err) {
      if (err instanceof NokkerApiError && err.status === 403) pushSystem(t("Project memory is not available on this core (local.project_memory is off)."));
      else pushSystem(toolCallError("/memory", err));
      return null;
    }
  }

  async function memoryList(session: CliSession): Promise<ProjectMemoryList | null> {
    const r = await memoryCall(session, { action: "list" });
    if (!r) return null;
    const list = r.is_error ? null : parseToolJson<ProjectMemoryList>(r.content);
    if (!list) pushSystem(r.is_error ? `✗ memory: ${r.content}` : t("Unreadable memory answer."));
    return list;
  }

  /** `/scripts` (Atelier, jeton local) : liste, ou une action sur un script ; retrait et retour arrière demandent d'abord (y/n). */
  async function runScripts(session: CliSession, action: "list" | "pause" | "resume" | "run" | "remove" | "rollback", target: string | null): Promise<void> {
    const client = clientRef.current;
    if (!client) return;
    void session;
    let list;
    try {
      list = await client.listAtelierScripts();
    } catch (err) {
      pushSystem(err instanceof NokkerApiError && err.status === 404 ? t("The Atelier is off on this machine.") : toolCallError("/scripts", err));
      return;
    }
    if (action === "list") {
      pushSystem(formatScripts(list));
      return;
    }
    if (!target) {
      pushSystem(t("Usage: {0}", "/scripts pause|resume|run|rollback|remove <id|name>"));
      return;
    }
    const hit = findScript(list, target);
    if (hit === "ambiguous") return void pushSystem(t("Several scripts match {0}: use the id (/scripts).", oneLine(target, 40)));
    if (!hit) return void pushSystem(t("Script not found: {0} (/scripts for the list)", oneLine(target, 40)));
    if (action === "remove" || action === "rollback") {
      openConfirm({ kind: "script", id: hit.id, name: oneLine(hit.name, 60), action });
      return;
    }
    await doScriptAction(hit.id, oneLine(hit.name, 60), action);
  }

  async function doScriptAction(id: string, name: string, action: "pause" | "resume" | "run" | "remove" | "rollback"): Promise<void> {
    const client = clientRef.current;
    if (!client) return;
    try {
      if (action === "run") await client.atelierScriptAction(id, "run");
      else await client.atelierScriptAction(id, action);
      pushSystem(t("✓ {0}: {1}.", name, action === "run" ? t("run requested") : action === "pause" ? t("paused") : action === "resume" ? t("resumed") : action === "remove" ? t("removed") : t("back to the previous version")));
    } catch (err) {
      pushSystem(err instanceof NokkerApiError && err.status === 409 ? t("Not possible in this state.") : toolCallError("/scripts", err));
    }
  }

  /** `/steer <consigne>` : la consigne est prise au PROCHAIN pas de la tâche en cours, seulement si un tour tourne ; sinon un message normal. */
  async function runSteer(session: CliSession, text: string): Promise<void> {
    const client = clientRef.current;
    if (!client) return;
    if (!text.trim()) return void pushSystem(t("Usage: {0}", "/steer <instruction>"));
    if (!sendingRef.current && !remoteTurnRef.current) return void pushSystem(t("No turn is running: send a normal message instead."));
    try {
      await client.sendTaskGuide(session.threadId, text);
      pushSystem(t("Instruction sent: it is taken into account at the next step."));
    } catch (err) {
      const code = err instanceof NokkerApiError ? (err.body as { error?: { code?: string } } | undefined)?.error?.code : undefined;
      if (code === "no_task") pushSystem(t("No turn is running: send a normal message instead."));
      else if (code === "too_many_guides") pushSystem(t("Three instructions are already waiting: wait for the next step."));
      else if (err instanceof NokkerApiError && err.status === 404) pushSystem(t("The desktop is switched off."));
      else pushSystem(toolCallError("/steer", err));
    }
  }

  async function runMemory(session: CliSession, action: "list" | "view" | "forget", name: string | null): Promise<void> {
    if (action === "list") {
      // Le compte indexé se lit APRÈS la liste (l'appel d'outil recale l'index du noyau) : pas en parallèle.
      const list = await memoryList(session);
      const status = await session.memoryStatus();
      if (list) pushSystem(formatMemory(list, status));
      return;
    }
    if (!name) {
      pushSystem(t("Usage: {0}", "/memory forget <note>"));
      return;
    }
    const list = await memoryList(session);
    if (!list) return;
    const hit = findMemoryEntry(list, name);
    if (!hit) {
      pushSystem(t("Note not found: {0} (/memory for the list)", name));
      return;
    }
    if (action === "view") {
      const r = await memoryCall(session, { action: "view", name: hit.name });
      const v = r && !r.is_error ? parseToolJson<ProjectMemoryView>(r.content) : null;
      if (v) pushSystem(formatMemoryView(v));
      else if (r) pushSystem(`✗ memory: ${r.content}`);
      return;
    }
    if (!hit.learned) {
      pushSystem(t("{0} comes from an instruction file: edit the file, the memory follows.", hit.name));
      return;
    }
    openConfirm({ kind: "forget", name: hit.name, title: hit.title });
  }

  function forgetDone(content: string, isError: boolean, title: string): void {
    const out = isError ? null : parseToolJson<{ forgotten: string }>(content);
    if (out?.forgotten) {
      pushSystem(t("✓ Forgotten: {0} ({1}).", title, out.forgotten));
      // L'état de la mémoire longue se relit APRÈS l'oubli (aucune valeur gardée d'avant).
      const session = sessionRef.current;
      if (session) void session.memoryStatus().then((st) => { const l = formatMemoryStatus(st); if (l) pushSystem(l); });
    } else pushSystem(t("✗ Not forgotten: {0}", content));
  }

  // -- Cartes de confirmation (oubli, confiance aux skills du dépôt) ---------------------------------------

  function openConfirm(req: ConfirmRequest): void {
    confirmRef.current = req;
    setConfirmMessage(null);
    setConfirm(req);
  }

  function closeConfirm(): void {
    confirmRef.current = null;
    setConfirm(null);
    setConfirmMessage(null);
  }

  /** Carte « faire confiance aux skills de ce dépôt » : une fois par empreinte (un arbre changé redemande). */
  function askTrust(st: ProjectSkillsState): void {
    if (typeof st !== "object" || st.project !== "untrusted" || !st.sha256) return;
    if (skillsAskedRef.current.has(st.sha256)) return;
    skillsAskedRef.current.add(st.sha256);
    openConfirm({ kind: "trust", skills: st });
  }

  async function answerConfirm(yes: boolean): Promise<void> {
    const req = confirmRef.current;
    const session = sessionRef.current;
    if (!req || !session) return;
    if (!yes) {
      closeConfirm();
      pushSystem(
        req.kind === "script"
          ? t("Kept: {0}.", req.name)
          : req.kind === "forget"
          ? t("Kept: {0}.", req.title)
          : req.kind === "model"
            ? t("Default model kept: {0}.", req.current ?? t("nothing"))
            : t("Repository skills left untrusted (ignored). /skills trust to decide later."),
      );
      return;
    }
    setConfirmBusy(true);
    try {
      if (req.kind === "model") {
        const client = clientRef.current;
        if (!client) return;
        // `default` SEUL : `byok` remplacerait la liste stockée (une entrée absente disparaît avec sa clé).
        const setup = await client.putLocalModels({ default: req.id });
        closeConfirm();
        setMachineModel(headerModel(setup));
        pushSystem(t("✓ Default model of this machine: {0}.", req.title));
      } else if (req.kind === "script") {
        closeConfirm();
        await doScriptAction(req.id, req.name, req.action);
      } else if (req.kind === "forget") {
        const r = await session.callTool("memory", { action: "forget", name: req.name });
        closeConfirm();
        // Mode `default` : l'oubli (WRITE) passe par une carte ; son résultat arrive par le tool.result de la carte.
        if ("approval_id" in r) waitDirect(r.approval_id, (content, isError) => forgetDone(content, isError, req.title));
        else forgetDone(r.content, r.is_error, req.title);
      } else {
        const r = await session.trustSkills(req.skills.sha256 ?? "");
        closeConfirm();
        skillsRef.current = { ...req.skills, project: "trusted", notice: null };
        pushSystem(t("✓ Repository skills trusted ({0}, fingerprint {1}…). /skills to list them.", r.root, r.sha256.slice(0, 12)));
      }
    } catch (err) {
      if (err instanceof NokkerApiError && err.status === 409 && req.kind === "trust") {
        // Empreinte périmée : l'arbre a changé ; le noyau publie un nouveau `skill.untrusted` (nouvelle carte).
        closeConfirm();
        pushSystem(t("The skills changed since they were read: review them again (/skills trust)."));
      } else setConfirmMessage(t("Failed: {0}", err instanceof NokkerApiError ? err.serverMessage : String(err)));
    } finally {
      setConfirmBusy(false);
    }
  }

  async function gotoThread(session: CliSession, query: string): Promise<void> {
    const target = await resolveThreadId(query);
    if (!target) {
      pushSystem(t("Session not found: {0}", query));
      return;
    }
    try {
      const view = await session.switchThread(target.id);
      diagRef.current = new Map();
      setFeed(feedFromMessages(view.messages));
      setBubbles((await session.reconcileBubbles(view.bubbles)).filter((b) => b.closed_at === null));
      const ls = (await session.listLocalSessions().catch(() => [] as LocalSessionSummary[])).find((l) => l.thread_id === view.thread.id);
      session.cwd = ls?.cwd ?? null;
      session.workspace = ls?.workspace;
      setFolder(ls ? basename(ls.cwd) : null);
      setWorkspaceView(ls ? localDir(ls.cwd) : null, ls?.workspace);
      setPermMode(null);
      if (ls) void refreshMode(session);
      setThreadLabel(view.thread.title || view.thread.id);
      setLastUsage(null);
      setLastCost(null);
      pushSystem(t("Switched to “{0}” ({1}).", view.thread.title, view.thread.id));
      setMode("chat");
    } catch (err) {
      pushSystem(t("Switch error: {0}", String(err)));
    }
  }

  const session = sessionRef.current;
  submitRef.current = onSubmit;

  return (
    <Box flexDirection="column">
      <Header threadLabel={threadLabel} folder={folder} status={status} goal={goalView ? goalStatusLine(goalView) : null} loops={loopsStatusLine(loopsView)} permMode={modeStatus(permMode)} model={machineModel} noModel={noModel} />

      {mode === "threads" ? (
        <Box flexDirection="column" borderStyle="single" paddingX={1}>
          <Text bold>{t("Threads:")}</Text>
          {threads.length === 0 ? <Text dimColor>{t("(no threads)")}</Text> : null}
          {threads.map((th) => (
            <Text key={th.id}>
              {th.working ? "● " : "○ "}
              {th.id === sessionRef.current?.threadId ? "› " : ""}
              {th.id} — {th.title}
              {th.folder ? ` · ${t("code: {0}", th.folder)}` : ""} ({t("{0} bubble(s)", th.bubbles)})
              {th.pendingApprovals ? ` · ${t("{0} card(s) pending", th.pendingApprovals)}` : ""}
            </Text>
          ))}
          <Text dimColor>{t("/sessions <query> or /goto <query> to switch · /thread [title] to start over")}</Text>
        </Box>
      ) : null}

      {mode === "sessions" ? (
        <Box flexDirection="column" borderStyle="single" paddingX={1}>
          <Text bold>{t("Code sessions:")}</Text>
          {localSessions.length === 0 ? <Text dimColor>{t("(none)")}</Text> : null}
          {localSessions.map((l) => (
            <Text key={l.thread_id}>
              {l.thread_id === sessionRef.current?.threadId ? "● " : "○ "}
              {l.title ?? basename(l.cwd)} — {l.cwd} ({l.thread_id}){l.last_turn_at ? ` · ${t("last turn {0}", l.last_turn_at)}` : ""}
              {l.working ? ` · ${t("working")}` : ""}
              {l.pending_approvals ? ` · ${t("{0} card(s) pending", l.pending_approvals)}` : ""}
            </Text>
          ))}
          <Text dimColor>{t("/sessions <folder> to switch · /threads for all threads")}</Text>
        </Box>
      ) : null}

      {mode === "approvals" ? (
        <Box flexDirection="column" borderStyle="single" paddingX={1}>
          <Text bold>{t("Approvals:")}</Text>
          {approvalsList.length === 0 ? <Text dimColor>{t("(none)")}</Text> : null}
          {approvalsList.map((a) => (
            <Text key={a.id}>
              {a.id} — {a.tool_name} [{a.effect}/{a.strength}] {a.status}
            </Text>
          ))}
        </Box>
      ) : null}

      {mode === "bubbles" ? (
        <Box flexDirection="column" borderStyle="single" paddingX={1}>
          <Text bold>{t("Bubbles of this thread:")}</Text>
          {bubbles.length === 0 ? <Text dimColor>{t("(none)")}</Text> : null}
          {capClosedTasks(bubbles).map((b) => (
            <BubbleLine key={b.id} bubble={b} spinnerFrame={spinnerFrame} />
          ))}
          <Text dimColor>{t("/bubble <id|title> for details · /send <bubble> <session> [--copy]")}</Text>
        </Box>
      ) : null}

      {mode === "chat" ? (
        <Box flexDirection="column">
          {feed.map((item) => {
            if (item.kind === "user") return <Text key={item.id}>› {item.text}</Text>;
            if (item.kind === "system") return <Text key={item.id} dimColor>· {item.text}</Text>;
            if (item.kind === "diff")
              return (
                <Box key={item.id} flexDirection="column">
                  {item.lines.map((l, i) => (
                    <Text key={i} color={l.kind === "add" ? "green" : l.kind === "del" ? "red" : l.kind === "hunk" ? "cyan" : undefined} dimColor={l.kind === "meta"} bold={l.kind === "meta"}>
                      {l.text}
                    </Text>
                  ))}
                  {item.omitted > 0 ? <Text dimColor>{t("… {0} more line(s) not shown (first 300 lines)", item.omitted)}</Text> : null}
                </Box>
              );
            if (item.kind === "tool") return <ToolCallView key={item.id} call={item.call} expanded={toolsExpanded || expanded.has(item.id)} />;
            if (item.kind === "sub") return <Text key={item.id} dimColor>{"      "}{item.text}</Text>;
            if (item.kind === "btw")
              return (
                <Box key={item.id} flexDirection="column" borderStyle="round" borderColor="magenta" paddingX={1}>
                  <Text color="magenta" bold>
                    {t("by the way")}
                  </Text>
                  <Text dimColor>› {item.question}</Text>
                  {item.state === "pending" && !item.text ? <Text dimColor>{t("… thinking")}</Text> : item.state === "error" ? <Text color="red">{item.text}</Text> : <Markdown text={item.text} />}
                </Box>
              );
            return (
              <Box key={item.id} flexDirection="column">
                <Markdown text={item.text} />
              </Box>
            );
          })}
        </Box>
      ) : null}

      {mode === "chat" && liveBubbles.length > 0 ? (
        <Box flexDirection="column" marginTop={1}>
          {liveBubbles.map((b) => (
            <BubbleLine key={b.id} bubble={b} spinnerFrame={spinnerFrame} />
          ))}
        </Box>
      ) : null}

      {pendingApproval ? (
        <ApprovalCard
          approval={pendingApproval}
          local={pendingLocal}
          busy={approvalBusy}
          message={approvalMessage}
          onApproveByPhone={() => void decide("approve", "phone")}
          onRejectByPhone={() => void decide("reject", "phone")}
          onApproveTotp={(code) => void decide("approve", "totp", code)}
          onRejectTotp={(code) => void decide("reject", "totp", code)}
          onLocalDecision={(decision, scope, rule) => void decideLocal(decision, scope, rule)}
          onExpired={() => void expireLocal()}
        />
      ) : null}

      {confirm && !pendingApproval ? <ConfirmCard request={confirm} busy={confirmBusy} message={confirmMessage} onAnswer={(yes) => void answerConfirm(yes)} /> : null}

      {sending && !pendingApproval ? <Text dimColor>{t("… turn in progress (Esc to cancel)")}</Text> : null}

      {queueView.length > 0 ? <Text color="yellow">{queueLine(queueView)}</Text> : null}

      {mode === "chat" ? <Footer usage={lastUsage} costChf={lastCost} /> : null}

      <Box>
        <Text color="green">{"> "}</Text>
        <TextInput
          key={inputEpoch}
          value={input}
          focus={!keyboardCard}
          onChange={(v) => {
            if (swallowRef.current && v === "o") return;
            // Un terminal (ou un pilote de pty) peut livrer « /sessions\r » d'un seul bloc : Ink le traite alors comme du
            // texte collé et le retour chariot n'est plus une touche Entrée. On le reconnaît ici.
            const nl = v.search(/[\r\n]/);
            if (nl >= 0) {
              const rest = v.slice(nl + 1).replace(/[\r\n]+/g, "");
              inputRef.current = rest;
              setInput(rest);
              void onSubmit(v.slice(0, nl));
              return;
            }
            prevInputRef.current = inputRef.current;
            inputRef.current = v;
            setInput(v);
          }}
          onSubmit={onSubmit}
        />
      </Box>
    </Box>
  );

  async function decideLocal(decision: "approve" | "reject", scope: ApprovalScope, rule?: string): Promise<void> {
    const a = pendingRef.current;
    const session = sessionRef.current;
    if (!a || !session) return;
    summarizedRef.current.add(a.id);
    setApprovalBusy(true);
    setApprovalMessage(null);
    const waiting = waitingTextIds(a.id); // vus AVANT la décision : la suite du tour arrive après
    try {
      const r = await session.decideLocal(a.id, decision, scope, rule);
      dropWaitingText(a.id, waiting);
      const queued = r.continuation === "queued" ? t(" — queued, after the turn in progress") : "";
      pushSystem(`${decisionSummary(a, decision === "approve" ? "approved" : "rejected", scope, rule)}${queued}`);
      pendingRef.current = null;
      pendingLocalRef.current = false;
      setPendingApproval(null);
      setTimeout(drain, 0);
    } catch (err) {
      summarizedRef.current.delete(a.id);
      setApprovalMessage(t("Failed: {0}", err instanceof NokkerApiError ? err.serverMessage : String(err)));
    } finally {
      setApprovalBusy(false);
    }
  }

  /** Compte à rebours écoulé : refus affiché « expirée » (non compté comme une décision de l'utilisateur). */
  async function expireLocal(): Promise<void> {
    const a = pendingRef.current;
    const session = sessionRef.current;
    if (!a || !session) return;
    summarizedRef.current.add(a.id);
    dropWaitingText(a.id);
    pushSystem(decisionSummary(a, "expired"));
    pendingRef.current = null;
    pendingLocalRef.current = false;
    setPendingApproval(null);
    setTimeout(drain, 0);
    try {
      await session.decideLocal(a.id, "reject", "once");
    } catch {
      // déjà expirée côté serveur : sans importance
    }
  }

  async function decide(decision: "approve" | "reject", via: "phone" | "totp", totp?: string): Promise<void> {
    if (!session || !pendingApproval) return;
    setApprovalBusy(true);
    setApprovalMessage(null);
    try {
      if (via === "phone") {
        await session.decideByDevice(pendingApproval, decision);
      } else {
        await session.decideByTotp(pendingApproval, decision, totp ?? "");
      }
      // La carte se ferme via l'événement `approval.decided` reçu en retour (voir handleEvent).
    } catch (err) {
      setApprovalMessage(t("Failed: {0}", String(err)));
    } finally {
      setApprovalBusy(false);
    }
  }
}
