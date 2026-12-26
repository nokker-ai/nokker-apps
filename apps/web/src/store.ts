/**
 * État applicatif du client web, branché sur le SDK (BUBBLES.md) : fils, messages du fil courant, bulles
 * visibles (fil courant + notify sans fil + bulles partagées), agents (Crew), flux d'événements §6.
 */
import { OPEN_REMOTE_EVENT } from "./notify/model.js";
import { mirrorOf } from "./sessions/origins.js";
import { taskCodeFeed } from "./atelier/taskCode.js";
import { deletionGranted } from "./account/lifecycle.js";
import { messageContent } from "./composer/images.js";
import { sendFailureText, userErrorText } from "./errors/userError.js";
import { visibleBubbles } from "./bubbles/visible.js";
import { agentEventText, refusalText } from "./payments/model.js";
import { applyLiveInputEvent, formatCostLine, isSessionThread, type LiveInputs } from "@nokker-apps/sdk";
import { chfOnly } from "./account/cost.js";
import { capability, loadCapabilities, off as offCap } from "./capabilities.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  NokkerApiError,
  applyBubbleEvent,
  isClosedTask,
  type Agent,
  type AgentRun,
  type Approval,
  type Bubble,
  type NokkerClient,
  type NokkerEvent,
  type ShareRequest,
  type Thread,
  type ThreadMessage,
  type TransferMode,
} from "@nokker-apps/sdk";
import type { SignaturePrefs } from "@nokker-apps/brand";
import { SERVER_URL, createClient } from "./api.js";
import { t } from "./onboarding/i18n.js";
import { uiLang } from "./components/ConnectorsTab.js";
import { forgetLocalToken } from "./onboarding/localToken.js";
import { localKeyRefused, onUnauthorized } from "./lokkal/keyWatch.js";
import { DeviceNotApprovedError, forgetDevice, isMockServer, lokkalWithoutKey, restoreLogin, type AuthResult } from "./auth.js";
import { knock, loadSignaturePrefs, saveSignaturePrefs } from "./sound.js";
import { readJson, writeJson } from "./viewState.js";
import { shellLang, tr } from "./i18n/index.js";
import { refusalLabel } from "./refusalNotice.js";
import { loadAgents, loadMembers, loadOpenNotifications, type Member } from "./extensions.js";
import { applyChatChunk, isQuotaError, parseTurnId, type TextAttachment, type RedactionMeta, type LocalSessionSummary, type FileAttachment } from "@nokker-apps/sdk";
import { cwdByThread, mergeLocalSessions } from "./lokkal/sessions.js";
import { bubbleClientOf } from "./sessions/frameClient.js";
import { skippedText } from "./attachments/skipped.js";
import { applyLiveEvent, shouldIgnoreLive, type LiveTurn } from "./live/turnLive.js";
import { applySshEvent, applySshRead, readSshSession, sshCloseErrorText, type SshWindows } from "./ssh/window.js";
import { registryAlert, reopenErrorText, toReopenIds } from "./lokkal/reopen.js";
import { threadUrl } from "./nav/history.js";
import { isNetworkError, loadThread as cachedThread, loadThreads as cachedThreads, saveThread as keepThread, saveThreads as keepThreads } from "./offline/cache.js";

export interface Toast {
  id: number;
  text: string;
  tone?: "ok" | "error";
  /** Same key: the new toast replaces the old one (one line per payment, never a stale request). */
  key?: string;
}

/** `booting` : reprise de session ; `signed-out` : aucun appareil reconnu (écran de connexion) ; `error` : serveur
 * injoignable (réessayer) ; `device-refused` : appareil rangé mais refusé par le noyau (en attente, retiré : voir
 * `deviceStatus`) ; `ready` : connecté. */
/** `lokkal-no-key`: a Lokkal (loopback, real core) opened without its local key — never the nokker.ai sign-in. */
export type Access = "booting" | "signed-out" | "lokkal-no-key" | "error" | "device-refused" | "ready";

export interface NokkerStore {
  client: NokkerClient;
  /** Client qui sert le fil OUVERT : celui de la passerelle de la machine pour un fil de machine, sinon `client`. Les cadres signés d'aperçu (cast, écran) se demandent à LUI (le cloud n'a pas ces routes : 404). */
  bubbleClient?: NokkerClient;
  status: string;
  ready: boolean;
  /** Hors ligne : on montre la copie gardée dans l'appareil, prise à cette date (ms) ; `null` en ligne (W6). */
  offlineAt: number | null;
  access: Access;
  /** Relance la reprise de session (après une connexion par code, ou pour réessayer après une erreur). */
  retryAccess(): void;
  /** `device-refused` : statut de l'appareil donné par le noyau (`pending`, `revoked`…). */
  deviceStatus: string | null;
  /** Oublie l'appareil rangé (refusé) et repart de l'écran de connexion. */
  forgetDeviceAndRetry(): void;
  mock: boolean;
  authMode: AuthResult["mode"] | null;
  /** Lokkal local (jeton local) : décision d'une carte d'une session locale (`/v1/local/approvals/{id}/decide`). */
  decideLocal(approval: Approval, decision: "approve" | "reject", scope?: "once" | "session"): Promise<void>;
  /** Signe un défi avec l'appareil de ce navigateur (approbations à distance, page `/approve/…`). */
  signDecision: AuthResult["signDecision"] | null;
  /** Vrai dès que la carte de suppression du compte est accordée depuis ce navigateur : le compte est suspendu (toute
   * requête suivante répond 403), l'app affiche l'écran fixe « suppression en cours ». */
  accountGone: boolean;
  /** Bascule l'app entière sur l'écran fixe (carte accordée vue depuis Mon compte, ou un 403 pendant l'attente). */
  markAccountGone(): void;
  threads: Thread[];
  current: Thread | null;
  /** Origine du fil ouvert : `cloud`, ou la machine (`mc_…`) dont le client sert ce fil (LOKKAL-PHONE §1.2). */
  currentOrigin: string;
  /** Ouvre le fil d'une machine dans la page : lecture, envoi et événements par le client de SA passerelle. */
  selectRemote(origin: string, thread: Thread, remote: NokkerClient): void;
  messages: ThreadMessage[];
  streaming: string | null;
  /** Réponse d'un tour lancé ailleurs (ask, action de bulle → 202), reçue par `turn.delta` sur /v1/events et
   * affichée tant que `GET /v1/threads/{id}` ne la porte pas encore. */
  live: { turn_id: string; text: string } | null;
  /** Compteur des reconnexions du bus (re-sonde de la vue Code). */
  busEpoch: number;
  /** « Réfléchit… » d'un tour lancé ailleurs (`turn.thinking` de /v1/events) sur le fil ouvert ; jamais le contenu de la réflexion. */
  liveThinking: boolean;
  /** Signal `nokker.thinking` du SSE du tour que CE web envoie (`null` : le noyau n'en envoie pas, comportement d'avant). */
  ownThinking: "start" | "end" | null;
  /** Message envoyé depuis un AUTRE client, reçu par `turn.started` : affiché dès le début du tour, remplacé par l'historique à la fin. */
  startedMessage: { turn_id: string; text: string; truncated: boolean } | null;
  /** Fils qui ont répondu pendant qu'on était ailleurs (compteur client : `unread` vaut 0 côté noyau P1). */
  unseen: Record<string, number>;
  members: Member[];
  /** Un tour part de ce client dans le fil courant. */
  sending: boolean;
  bubbles: Bubble[];
  agents: Agent[];
  /** Dernier passage reçu par événement, par agent (`agent.run`, §9.5) : le popout le fusionne à sa liste. */
  agentRuns: Record<string, AgentRun>;
  /** X2 : ligne de coût par tour (`turn_id` → « 12,4 k jetons · 0,03 € »), reçue par `turn.cost` (LOKKAL §7.8). */
  turnCosts: Record<string, string>;
  /** Tours finis par un quota atteint (`turn_id`) : sous leur phrase, le lien « Mon compte ». Perdu au rechargement. */
  quotaTurns: Record<string, true>;
  /** Ligne d'état d'un tour (`turn.done.notice`, ex. repli sur le mode allégé), par `turn_id` : sous la réponse, telle quelle. Perdue au rechargement (le noyau ne la garde pas dans l'historique). */
  turnNotices: Record<string, string>;
  /** X22 : ce que le modèle est en train d'écrire, par `call_id` (BUBBLES §6) ; clos au `tool.result` ou au `turn.done`. */
  liveInputs: LiveInputs;
  /** X3 : hooks du dépôt pas encore de confiance, par fil (`hook.untrusted`). */
  hookNotices: Record<string, { sha256: string; count: number; notice: string }>;
  /** Libellé du dernier refus d'office d'un appel d'outil (`tool.result` refusé portant `reason_label`), par fil : ligne durable jusqu'au tour suivant. */
  refusalNotices: Record<string, string>;
  /** Cartes fortes déposées chez nokker.ai (`approval.forwarded`) : elles attendent le téléphone, pas le terminal. */
  forwardedApprovals: ReadonlySet<string>;
  /** Fenêtres de diagnostic ssh ouvertes par fil (événement `ssh.session`) ; vide sans le drapeau du noyau. */
  sshWindows: SshWindows;
  /** « Fermer » : `POST …/ssh-session/close` ; rend `true` si la fenêtre est fermée (ou n'existait plus), sinon montre l'erreur. */
  closeSshWindow(threadId: string): Promise<boolean>;
  /** X18 : change à chaque `incident.updated` / `plan.*` — les onglets Incidents et Plan relisent. */
  opsTick: number;
  trustHooks(threadId: string): Promise<void>;
  /** X2 : totaux de la session courante et du jour (GET /v1/local/cost), `null` si la route n'est pas disponible. */
  costTotals: { session: string | null; day: string } | null;
  crewPulse: number;
  focusBubble: string | null;
  toasts: Toast[];
  /** Bumped on every `payment.agent` event: payment blocks reload their state. */
  payAgentRev: number;
  signature: SignaturePrefs;
  /** Bulles d'agent en train de « voler » vers l'onglet Crew (animation de sortie dédiée). */
  flying: Set<string>;
  setSignature(p: SignaturePrefs): void;
  selectThread(id: string): void;
  /** Relit la liste des fils (un fil né ailleurs, par exemple celui d'une session de code §7.28). */
  refreshThreads(): Promise<void>;
  /** Événements des sessions de code (§7.28 : `subagent.*`, `skill.untrusted`) pour l'onglet Code ; rend le désabonnement. */
  onCodeEvent(fn: (e: NokkerEvent) => void): () => void;
  /** Crée le fil, le sélectionne et le rend (`null` : échec, dit par un toast). */
  createThread(title: string): Promise<Thread | null>;
  /** Web servi par Lokkal (auth `local` ou `gateway`) : `thread_id` → dossier des sessions de code ; `{}` ailleurs. */
  codeSessions: Record<string, string>;
  /** Racines où une session de code peut s'ouvrir ; `null` hors Lokkal (pas de « + session de code »). */
  localRoots: string[] | null;
  /** Sessions de code à rouvrir après un redémarrage du noyau (capacité `local_sessions_restore`) ; `{}` sans elle. */
  toReopen: Record<string, true>;
  /** Le registre des sessions est illisible : les fils non rouverts n'ont plus d'outils. */
  registryUnreadable: boolean;
  /** Rouvre la session de code `threadId` (POST avec le dossier reçu) puis relit l'état ; toast d'erreur sinon. */
  reopenCodeSession(threadId: string): Promise<void>;
  /** Ouvre une session de code sur `cwd` puis bascule sur son fil ; lève l'erreur du noyau (403 : hors racine). */
  createCodeSession(cwd: string): Promise<void>;
  /** Fil demandé par l'URL (`#/t/<id>`) et introuvable : rien n'est envoyé ailleurs, l'écran le dit. */
  missingThread: string | null;
  deleteThread(id: string): Promise<void>;
  /** `images` : `data:` des images jointes (X7) ; le message part alors en parties texte + image. */
  /** `false` when the message could not be sent (the composer puts it back). */
  /** `texts` : pièces texte reconnues sur l'appareil (P9 : OCR, transcription, dictée). */
  send(text: string, images?: string[], texts?: TextAttachment[], opts?: { redaction?: RedactionMeta; files?: FileAttachment[] }): Promise<boolean>;
  closeBubble(b: Bubble): Promise<void>;
  transfer(b: Bubble, toThread: string, mode: TransferMode): Promise<void>;
  share(b: Bubble, req: ShareRequest): Promise<void>;
  runAction(b: Bubble, actionId: string): Promise<void>;
  gotoFromNotify(b: Bubble): void;
  getApproval(id: string): Promise<Approval>;
  /** Identité vérifiée de la session (réponse de `POST /v1/sessions`). */
  user: string | null;
  /** Avec `totp` : `totp_user` = l'identité de la session (APPROVALS.md §3.5). */
  decide(approval: Approval, decision: "approve" | "reject", totp?: string): Promise<void>;
  toast(text: string, tone?: Toast["tone"]): void;
}

const errText = userErrorText;

function sortThreads(list: Thread[]): Thread[] {
  return [...list].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

function parseHash(): { thread?: string; bubble?: string } {
  // `#/t/<mc_…>/<fil>` : fil d'une machine (liste unique) — ouvert par App quand la machine est connue, pas ici.
  if (/^#\/t\/mc_[^/]+\/(?!b\/)[^/]+/.test(window.location.hash)) return {};
  const m = window.location.hash.match(/^#\/t\/([^/]+)(?:\/b\/([^/]+))?/);
  return m ? { thread: m[1], bubble: m[2] } : {};
}

async function confirmWithBank(client: NokkerClient, hashedValue: string, toast: (t: string, tone?: Toast["tone"]) => void): Promise<void> {
  try {
    const { publishable_key } = await client.getPayMethod();
    if (!publishable_key) throw new Error("publishable key");
    const { stripeFor } = await import("./payments/stripe.js");
    const res = await (await stripeFor(publishable_key)).handleNextAction({ hashedValue });
    toast(res?.error ? tr("Bank confirmation not completed: the payment token stays on hold.") : tr("Bank confirmation done."), res?.error ? "error" : "ok");
  } catch {
    toast(tr("Bank confirmation could not open: try again from the payment card."), "error");
  }
}

export function useNokker(): NokkerStore {
  const client = useMemo(() => createClient(), []);
  const [status, setStatus] = useState(() => tr("connecting…"));
  const [ready, setReady] = useState(false);
  const [access, setAccess] = useState<Access>("booting");
  const [offlineAt, setOfflineAt] = useState<number | null>(null);
  // Fil d'une machine ouvert dans la page : son client (passerelle) et sa fiche (titre) — le reste reste au cloud.
  const remoteOriginRef = useRef<{ origin: string; id: string; client: NokkerClient; sub: { close(): void } | null } | null>(null);
  const [remoteThread, setRemoteThread] = useState<Thread | null>(null);
  /** Client qui sert CE fil : celui de sa machine si c'est le fil distant ouvert, sinon le cloud. */
  const clientOf = useCallback((id: string): NokkerClient => (remoteOriginRef.current?.id === id ? remoteOriginRef.current.client : client), [client]);
  const [deviceStatus, setDeviceStatus] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [mock, setMock] = useState(false);
  const [auth, setAuth] = useState<AuthResult | null>(null);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [codeSessions, setCodeSessions] = useState<Record<string, string>>({});
  const [localRoots, setLocalRoots] = useState<string[] | null>(null);
  const [toReopen, setToReopen] = useState<Record<string, true>>({});
  const [registryUnreadable, setRegistryUnreadable] = useState(false);
  const [missingThread, setMissingThread] = useState<string | null>(null);
  const codeSessionsRef = useRef<Record<string, string>>({});
  /** Sessions de code créées ici et sans tour : le hub ne les connaît pas, on ne demande pas leur fil (pas de 404 au chargement). */
  const freshCodeRef = useRef<Set<string>>(new Set());
  codeSessionsRef.current = codeSessions;
  /** Auth `local` ou `gateway` : le web parle à une machine Lokkal (sessions de code possibles). */
  const lokkalRef = useRef<{ user: string } | null>(null);
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [streaming, setStreaming] = useState<string | null>(null);
  /** Fils dont un tour part de ce client : l'envoi n'est bloqué que dans CE fil, jamais dans les autres. */
  const [sendingIds, setSendingIds] = useState<ReadonlySet<string>>(() => new Set());
  const [rawBubbles, setBubbles] = useState<Bubble[]>([]);
  // Les bulles de la maison connectée ne s'affichent pas (bubbles/visible.ts) : tout l'écran lit la liste filtrée.
  const bubbles = useMemo(() => visibleBubbles(rawBubbles), [rawBubbles]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [agentRuns, setAgentRuns] = useState<Record<string, AgentRun>>({});
  const [turnCosts, setTurnCosts] = useState<Record<string, string>>({});
  const [quotaTurns, setQuotaTurns] = useState<Record<string, true>>({});
  const [turnNotices, setTurnNotices] = useState<Record<string, string>>({});
  const [liveInputs, setLiveInputs] = useState<LiveInputs>(() => new Map());
  const [hookNotices, setHookNotices] = useState<Record<string, { sha256: string; count: number; notice: string }>>({});
  const [refusalNotices, setRefusalNotices] = useState<Record<string, string>>({});
  const [forwardedApprovals, setForwardedApprovals] = useState<ReadonlySet<string>>(() => new Set());
  const [sshWindows, setSshWindows] = useState<SshWindows>({});
  const [opsTick, setOpsTick] = useState(0);
  const [costTotals, setCostTotals] = useState<{ session: string | null; day: string } | null>(null);
  // X2 : totaux relus sur la route du noyau (aucun montant recalculé ici) ; absente (hébergé, mock ancien) = pas d'encart.
  const refreshCost = useCallback(
    async (threadId: string | null) => {
      // Route Lokkal seulement (`/v1/local/*` n'existe pas sur nokker.ai) : en cloud, pas d'appel (ni de 404).
      if (!lokkalRef.current || offCap("local_cost")) return setCostTotals(null);
      try {
        const t = await client.getLocalCost(threadId ?? undefined);
        setCostTotals({ session: t.session ? formatCostLine(chfOnly(t.session), shellLang()) : null, day: formatCostLine(chfOnly(t.day), shellLang()) });
      } catch {
        setCostTotals(null);
      }
    },
    [client],
  );
  useEffect(() => {
    if (ready) void refreshCost(currentId);
  }, [ready, currentId, refreshCost]);
  const [members, setMembers] = useState<Member[]>([]);
  const [live, setLiveState] = useState<{ turn_id: string; text: string } | null>(null);
  const [busEpoch, setBusEpoch] = useState(0);
  const liveTurnRef = useRef<LiveTurn | null>(null);
  const [liveThinking, setLiveThinking] = useState(false);
  const [ownThinking, setOwnThinking] = useState<"start" | "end" | null>(null);
  // Toute remise à zéro du direct (`setLive(null)`) oublie aussi le tour recollé : un rejeu ne le ressuscite pas.
  const setLive = useCallback((v: { turn_id: string; text: string } | null) => {
    if (v === null) {
      liveTurnRef.current = null;
      setLiveThinking(false);
    }
    setLiveState(v);
  }, []);
  const [startedMessage, setStartedMessage] = useState<{ turn_id: string; text: string; truncated: boolean } | null>(null);
  const [unseen, setUnseen] = useState<Record<string, number>>({});
  /** Dernière réponse reçue par fil (`turn.delta` est unique par tour côté noyau P1). */
  const deltas = useRef(new Map<string, { turn_id: string; text: string }>());
  const [crewPulse, setCrewPulse] = useState(0);
  const [focusBubble, setFocusBubble] = useState<string | null>(parseHash().bubble ?? null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [payAgentRev, setPayAgentRev] = useState(0);
  const [signature, setSignatureState] = useState<SignaturePrefs>(() => loadSignaturePrefs());
  const [flying, setFlying] = useState<Set<string>>(() => new Set());

  const currentRef = useRef<string | null>(null);
  useEffect(() => setStartedMessage(null), [currentId]); // l'aperçu appartient au fil courant
  const sendingRef = useRef(new Set<string>());
  const doneTurnsRef = useRef(new Set<string>());
  const signatureRef = useRef(signature);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Liste des fils, lue par les gestionnaires d'événements (qui ne se recréent pas à chaque rendu).
  const threadsRef = useRef<Thread[]>([]);
  threadsRef.current = threads;
  // Fils inconnus signalés par un événement, relus au plus une fois par 1,5 s ; un fil que le noyau ne liste pas est oublié 60 s
  // (sinon chaque événement d'un sous-agent relancerait une lecture).
  const listReloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unlisted = useRef(new Map<string, number>());
  const pendingUnknown = useRef(new Set<string>());
  const scheduleListReload = useCallback(
    (id: string) => {
      const seen = unlisted.current.get(id);
      if (seen !== undefined && Date.now() - seen < 60_000) return;
      pendingUnknown.current.add(id);
      if (listReloadTimer.current) return;
      listReloadTimer.current = setTimeout(() => {
        listReloadTimer.current = null;
        const asked = [...pendingUnknown.current];
        pendingUnknown.current.clear();
        void (async () => {
          try {
            const l = await client.listThreads();
            let merged = l;
            if (lokkalRef.current) {
              const { sessions, registry } = await client.listLocalSessionsAndRoots().catch(() => ({ sessions: [], registry: undefined }));
              applyReopen(sessions, registry);
              if (sessions.length) setCodeSessions(cwdByThread(sessions));
              merged = mergeLocalSessions(l, sessions, lokkalRef.current.user, new Date().toISOString());
            }
            setThreads(sortThreads(merged));
            for (const id2 of asked) if (!merged.some((t) => t.id === id2)) unlisted.current.set(id2, Date.now());
          } catch {
            /* la prochaine mise à jour relira */
          }
        })();
      }, 1500);
    },
    [client],
  );
  const toastSeq = useRef(0);
  currentRef.current = currentId;
  signatureRef.current = signature;

  const toast = useCallback((text: string, tone?: Toast["tone"]) => {
    const id = ++toastSeq.current;
    setToasts((t) => [...t.slice(-3), { id, text, ...(tone ? { tone } : {}) }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);
  /** Toast of one thing that changes (a payment by the agent): replaces the previous one of the same key; `null` text
   * only removes it (the request was answered). */
  const keyedToast = useCallback((key: string, text: string | null, tone?: Toast["tone"]) => {
    if (text === null) return void setToasts((t) => t.filter((x) => x.key !== key));
    const id = ++toastSeq.current;
    setToasts((t) => [...t.filter((x) => x.key !== key).slice(-3), { id, text, key, ...(tone ? { tone } : {}) }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  const setSignature = useCallback((p: SignaturePrefs) => {
    setSignatureState(p);
    saveSignaturePrefs(p);
  }, []);

  const loadThread = useCallback(
    async (id: string, withBubbles: boolean) => {
      // Fenêtre de diagnostic ssh : relue à l'ouverture du fil ET à la reconnexion du bus (loadThread y repasse) ; 404 = fonction éteinte : rien.
      void readSshSession(clientOf(id), id).then((w) => setSshWindows((cur) => applySshRead(cur, id, w)));
      let view: Awaited<ReturnType<NokkerClient["getThread"]>>;
      if (freshCodeRef.current.has(id)) {
        if (currentRef.current === id) {
          setMessages([]);
          setLive(null);
        }
        return;
      }
      try {
        view = await clientOf(id).getThread(id);
        void keepThread(id, view);
      } catch (err) {
        // Pas de réseau : la copie gardée de ce fil, en lecture seule, avec son âge (W6).
        if (isNetworkError(err)) {
          const c = await cachedThread<typeof view>(id);
          if (c && currentRef.current === id) {
            setMessages(c.view.messages);
            if (withBubbles) setBubbles((cur) => [...cur.filter((b) => b.thread_id === null && !b.closed_at), ...(c.view.bubbles ?? [])]);
            setOfflineAt(c.at);
            return;
          }
        }
        // Session de code sans tour : le hub ne la connaît pas encore, la conversation est vide.
        if (err instanceof NokkerApiError && err.status === 404 && codeSessionsRef.current[id]) {
          if (currentRef.current === id) {
            setMessages([]);
            setLive(null);
          }
          return;
        }
        throw err;
      }
      if (currentRef.current !== id) return;
      setMessages(view.messages);
      // Réconciliation : l'aperçu du message d'un autre client part quand le tour est fini, ou quand l'historique porte déjà ce texte.
      setStartedMessage((s) => {
        if (!s) return s;
        const lastUser = [...view.messages].reverse().find((m) => m.role === "user");
        const idx = parseTurnId(s.turn_id)?.index; // le message user et la réponse d'un tour partagent l'index du tour
        const inHistory = idx !== undefined && view.messages.some((m) => m.role === "user" && m.index === idx);
        return inHistory || doneTurnsRef.current.has(s.turn_id) || (!s.truncated && lastUser?.content.trim() === s.text.trim()) ? null : s;
      });
      // Réponse reçue par événement mais pas encore servie par l'historique : on la garde affichée.
      const d = deltas.current.get(id);
      const idx = d ? parseTurnId(d.turn_id)?.index : undefined;
      const maxIdx = view.messages.reduce((m, x) => Math.max(m, x.index), -1);
      if (d && idx !== undefined && idx > maxIdx) setLive(d);
      else {
        deltas.current.delete(id);
        setLive(null);
      }
      // Fil ouvert par un lien et absent de la liste : il y entre.
      if (remoteOriginRef.current?.id === id) setRemoteThread(view.thread);
      else setThreads((list) => sortThreads(list.some((t) => t.id === id) ? list.map((t) => (t.id === id ? view.thread : t)) : [...list, view.thread]));
      if (withBubbles) {
        // Les notify sans fil suivent l'utilisateur d'un fil à l'autre.
        // Les `task` fermées du fil (relire étapes et code) survivent au rechargement de la vue ; les autres bulles fermées n'y sont pas.
        setBubbles((cur) => [...cur.filter((b) => (b.thread_id === null && !b.closed_at) || (isClosedTask(b) && b.thread_id === id && !view.bubbles.some((v) => v.id === b.id))), ...view.bubbles]);
        // Une seule relecture des task fermées par fil et par session ; ensuite l'événement `bubble.closed` suffit.
        if (!closedTasksLoaded.current.has(id)) {
          closedTasksLoaded.current.add(id);
          clientOf(id).listBubbles(id, { includeClosed: true }).then(
            (all) => {
              const closed = all.filter(isClosedTask);
              if (closed.length) setBubbles((cur) => [...cur, ...closed.filter((c) => !cur.some((x) => x.id === c.id))]);
            },
            () => closedTasksLoaded.current.delete(id),
          );
        }
      }
    },
    [clientOf],
  );

  const scheduleRefresh = useCallback(() => {
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => {
      const id = currentRef.current;
      if (id && !sendingRef.current.has(id)) void loadThread(id, false).catch(() => undefined);
    }, 160);
  }, [loadThread]);

  /** Session supprimée (par nous ou par un autre client) : retirée du tiroir ; si c'était la courante, on bascule. */
  const dropThread = useCallback(
    (id: string) => {
      setThreads((list) => {
        const rest = list.filter((t) => t.id !== id);
        if (id === currentRef.current) {
          const next = rest[0] ?? null;
          currentRef.current = next?.id ?? null;
          setCurrentId(next?.id ?? null);
          setMessages([]);
          setStreaming(null);
          setLive(null);
          setBubbles((cur) => cur.filter((b) => b.thread_id === null));
          if (next) {
            writeJson("currentThread", next.id);
            void loadThread(next.id, true).catch(() => undefined);
          }
        }
        return rest;
      });
    },
    [loadThread],
  );

  const closedTasksLoaded = useRef(new Set<string>());
  const codeListeners = useRef(new Set<(e: NokkerEvent) => void>());
  const onCodeEvent = useCallback((fn: (e: NokkerEvent) => void) => {
    codeListeners.current.add(fn);
    return () => void codeListeners.current.delete(fn);
  }, []);

  const onEvent = useCallback(
    (e: NokkerEvent) => {
      if (e.type.startsWith("subagent.") || e.type === "skill.untrusted" || e.type === "session.mode" || e.type === "todo.updated" || e.type.startsWith("house.") || e.type === "presence.changed" || e.type === "turn.done" || e.type.startsWith("browser.") || e.type === "approval.requested" || e.type === "approval.decided" || (e.type === "tool.result" && !!e.reason))
        for (const fn of codeListeners.current) fn(e);
      // X22 : accumulation pure (SDK) ; la même fonction clôt un bloc au tool.result ou au turn.done.
      if (e.type === "tool.input.delta" || e.type === "tool.result" || e.type === "turn.done") setLiveInputs((l) => applyLiveInputEvent(l, e));
      switch (e.type) {
        case "thread.updated":
          // Un fil CONNU se met à jour en place. Un fil inconnu n'est PAS ajouté à la liste sur la foi de l'événement : le noyau
          // émet aussi des événements pour des fils qu'il ne liste pas (sous-agents `<fil>/sa-…`, copies, passages d'agent) et
          // chacun faisait une ligne de plus dans la barre latérale jusqu'au rechargement. On relit la liste (le noyau décide).
          if (threadsRef.current.some((t) => t.id === e.thread.id)) setThreads((list) => sortThreads(list.map((t) => (t.id === e.thread.id ? e.thread : t))));
          else if (isSessionThread(e.thread)) scheduleListReload(e.thread.id);
          if (e.thread.id === currentRef.current) scheduleRefresh();
          return;
        case "thread.tier":
          // Le choix de palier d'un fil a changé (cet onglet ou un autre) : mis à jour en place ; relecture du fil ouvert (raison, paliers permis).
          setThreads((list) => list.map((t) => (t.id === e.thread_id ? { ...t, tier_choice: e.tier_choice } : t)));
          if (e.thread_id === currentRef.current) scheduleRefresh();
          return;
        case "thread.deleted":
          dropThread(e.thread_id);
          return;
        case "task.code":
          taskCodeFeed(e);
          return;
        case "bubble.created":
        case "bubble.updated":
        case "bubble.closed":
          setBubbles((list) => {
            const next = applyBubbleEvent(list, e, currentRef.current);
            if (e.type === "bubble.created" && next.some((b) => b.id === e.bubble.id) && !list.some((b) => b.id === e.bubble.id)) {
              knock(e.bubble.kind === "notify" ? "notification" : "bubble", signatureRef.current);
            }
            return next;
          });
          return;
        case "attachment.skipped":
          // Un événement PAR raison : un tour mixte en émet deux, chacun a son toast (jamais l'un à la place de l'autre).
          toast(skippedText(e.reason, e.count, shellLang()), "error");
          return;
        case "incident.updated":
        case "plan.card.updated":
        case "plan.card.deleted":
        case "plan.proposal.updated":
          setOpsTick((n) => n + 1);
          return;
        case "approval.forwarded":
          setForwardedApprovals((cur) => (cur.has(e.approval_id) ? cur : new Set(cur).add(e.approval_id)));
          return;
        case "ssh.session":
          setSshWindows((w) => applySshEvent(w, e));
          return;
        case "tool.result":
          // Refus d'office (aucune carte) : le libellé du NOYAU pour la personne, tel quel ; sans `reason_label`, rien de changé (jamais le code de règle ni le texte pour le modèle).
          {
            const label = refusalLabel(e);
            if (label) setRefusalNotices((r) => (r[e.thread_id] === label ? r : { ...r, [e.thread_id]: label }));
          }
          return;
        case "hook.untrusted":
          setHookNotices((h) => ({ ...h, [e.thread_id]: { sha256: e.sha256, count: e.count, notice: e.notice } }));
          return;
        case "memory.noted":
          // X1 : la mémoire du projet (ou de l'utilisateur) vient d'apprendre quelque chose : visible, jamais muet.
          toast(e.scope === "user" ? tr("Saved to memory (for you): {0}", e.title) : tr("Saved to memory: {0}", e.title), "ok");
          return;
        case "memory.forgotten":
          toast(tr("Forgotten: {0}", e.name), "ok");
          return;
        case "agent.updated":
          setAgents((a) => (a.some((x) => x.id === e.agent.id) ? a.map((x) => (x.id === e.agent.id ? e.agent : x)) : [...a, e.agent]));
          return;
        case "agent.deleted":
          setAgents((a) => a.filter((x) => x.id !== e.id));
          return;
        case "agent.run":
          setAgentRuns((r) => ({ ...r, [e.agent_id]: e.run }));
          return;
        case "agent.created":
          setAgents((a) => [...a.filter((x) => x.id !== e.agent.id), e.agent]);
          setCrewPulse((n) => n + 1);
          return;
        case "device.request":
          // Données du téléphone à la demande (P8) : platform/pim.ts répond, seulement dans l'app native.
          window.dispatchEvent(new CustomEvent("nokker:device-request", { detail: e }));
          break;
        case "turn.started":
          setRefusalNotices((r) => (e.thread_id in r ? Object.fromEntries(Object.entries(r).filter(([k]) => k !== e.thread_id)) : r));
          // Un tour lancé AILLEURS (autre client, CLI) : son message s'affiche tout de suite. Le nôtre est déjà à l'écran.
          if (e.thread_id === currentRef.current && !sendingRef.current.has(e.thread_id) && e.user_message) {
            setStartedMessage({ turn_id: e.turn_id, text: e.user_message, truncated: e.truncated === true });
          }
          return;
        case "turn.chunk":
        case "turn.thinking": {
          // Tour lancé AILLEURS, fil ouvert : les morceaux s'ajoutent, « réfléchit… » s'allume ; sur un fil où ce web envoie lui-même, son SSE
          // fait foi (on ignore). Jamais le contenu de la réflexion : l'événement n'en porte pas.
          if (e.thread_id !== currentRef.current || shouldIgnoreLive(sendingRef.current, e.thread_id)) return;
          const next = applyLiveEvent(liveTurnRef.current, e);
          liveTurnRef.current = next;
          setLiveThinking(next.thinking);
          setLiveState(next.text ? { turn_id: next.turn_id, text: next.text } : null);
          return;
        }
        case "turn.delta":
          deltas.current.set(e.thread_id, { turn_id: e.turn_id, text: e.text });
          if (e.thread_id === currentRef.current) {
            // Notre propre tour arrive déjà par le flux de /v1/chat/completions.
            if (!sendingRef.current.has(e.thread_id)) {
              liveTurnRef.current = applyLiveEvent(liveTurnRef.current, e); // REMPLACE ce que les morceaux ont recollé
              setLiveThinking(false);
              setLive({ turn_id: e.turn_id, text: e.text });
            }
          } else {
            setUnseen((u) => ({ ...u, [e.thread_id]: (u[e.thread_id] ?? 0) + 1 }));
          }
          return;
        case "turn.cost":
          setTurnCosts((c) => ({ ...c, [e.turn_id]: formatCostLine(chfOnly(e), shellLang()) }));
          if (e.thread_id === currentRef.current) void refreshCost(e.thread_id);
          return;
        case "turn.done":
          // L'historique, relu à la fin du tour, porte le message : l'aperçu part avec la relecture (jamais de doublon).
          doneTurnsRef.current.add(e.turn_id);
          window.setTimeout(() => setStartedMessage((s) => (s?.turn_id === e.turn_id ? null : s)), 8000); // relecture impossible (hors ligne) : ne reste pas affiché
          if (isQuotaError(e.error)) setQuotaTurns((q) => ({ ...q, [e.turn_id]: true }));
          if (typeof e.notice === "string" && e.notice.trim()) setTurnNotices((n) => ({ ...n, [e.turn_id]: e.notice!.trim() }));
          if (e.thread_id === currentRef.current) scheduleRefresh();
          return;
        case "session.message":
          if (e.to_thread === currentRef.current || e.from_thread === currentRef.current) scheduleRefresh();
          return;
        // Paiements (PAYMENTS §5) : la carte arrive par `approval.requested` (une seule bulle) ; un refus AVANT toute
        // carte (budget, mineur) n'a pas de carte : il se dit ici.
        case "payment.refused":
          toast(refusalText(e), "error");
          return;
        // Agent de paiement (PAY-AGENT §8) : jeton émis, utilisé ; 3-D Secure demandé par la banque → la fenêtre de
        // Stripe s'ouvre ici (`handleNextAction`), la personne confirme chez sa banque. Rien de la carte ne passe par nous.
        case "payment.agent": {
          // One line per payment: a request answered (CVV given, code typed) never stays on screen.
          keyedToast(`pay:${e.mandate_id}`, agentEventText(e), e.next_action || e.agent.threeds ? undefined : "ok");
          if (e.next_action) void confirmWithBank(client, e.next_action, toast);
          // Émetteur wise (PAY-AGENT §10.3) : la carte « Confirme ce paiement » (payments/ThreeDSDock) relit les
          // mandats à chaque événement de l'agent ; elle s'efface quand l'agent dit que c'est tranché.
          setPayAgentRev((n) => n + 1);
          return;
        }
        default:
          return;
      }
    },
    [scheduleRefresh, toast, keyedToast, refreshCost, client],
  );

  // Connexion, chargement initial, flux d'événements.
  useEffect(() => {
    let sub: { close(): void } | undefined;
    let cancelled = false;
    let localKey: string | null = null;
    let stopKeyWatch: (() => void) | undefined;
    (async () => {
      try {
        const isMock = await isMockServer(SERVER_URL);
        if (cancelled) return;
        setMock(isMock);
        // Each (re)connection starts not ready: the probes gated on `ready` (team, household, learning…) stop while signed
        // out and run again with the new key once the session is back.
        setReady(false);
        setAccess("booting");
        const a = await restoreLogin(client, isMock);
        if (cancelled) return;
        if (!a) {
          const lokkal = await lokkalWithoutKey(isMock, SERVER_URL);
          if (!cancelled) setAccess(lokkal ? "lokkal-no-key" : "signed-out");
          return;
        }
        localKey = a.mode === "local" ? (a.localKey ?? null) : null;
        if (cancelled) return;
        setAuth(a);
        // Capacités d'abord (une requête) : chaque écran sait ensuite quelles routes existent, sans les sonder.
        const [, threads] = await Promise.all([loadCapabilities(client), client.listThreads()]);
        let list = sortThreads(threads);
        lokkalRef.current = a.mode === "local" || a.mode === "gateway" ? { user: a.user } : null;
        if (lokkalRef.current) {
          // Sessions de code : celles sans tour ne sont pas encore des fils du hub ; racines pour le « + ».
          try {
            const { sessions, roots, registry } = await client.listLocalSessionsAndRoots();
            applyReopen(sessions, registry);
            setCodeSessions(cwdByThread(sessions));
            codeSessionsRef.current = cwdByThread(sessions);
            setLocalRoots(roots);
            list = sortThreads(mergeLocalSessions(list, sessions, a.user, new Date().toISOString()));
          } catch {
            setLocalRoots([]);
          }
        }
        if (list.length === 0) {
          // Premier passage (vrai noyau, aucun fil) : sans fil courant, la saisie n'avait nulle part où envoyer.
          list = [await client.createThread(tr("General"))];
        }
        // Lien direct `#/t/<id>` : CE fil, chargé s'il manque à la liste ; introuvable, aucun autre fil n'est pris à
        // sa place (un message partirait au mauvais endroit).
        const linked = parseHash().thread;
        let first = list.find((t) => t.id === (linked ?? readJson<string | null>("currentThread", null))) ?? null;
        if (!first && linked) {
          try {
            first = (await client.getThread(linked)).thread;
            list = sortThreads([...list, first]);
          } catch {
            setMissingThread(linked);
          }
        } else if (!first) first = list.find((t) => !/^lokkal-mc_/.test(t.id)) ?? list[0] ?? null; // jamais une copie du miroir par défaut
        setThreads(list);
        void keepThreads(list);
        setOfflineAt(null);
        if (first) {
          currentRef.current = first.id;
          setCurrentId(first.id);
          await loadThread(first.id, true);
        }
        // Routes en cours d'ajout côté noyau (p1/bubbles-gaps) : points d'appel dans extensions.ts.
        setAgents(await loadAgents(client));
        setMembers(await loadMembers(client));
        const notes = await loadOpenNotifications(client);
        if (notes.length) setBubbles((cur) => [...cur.filter((b) => !notes.some((n) => n.id === b.id)), ...notes]);
        sub = client.subscribeEvents({
          onEvent,
          onReconnected: () => {
            setStatus(tr("connected"));
            setBusEpoch((n) => n + 1); // re-sonde de la vue Code (App.tsx) si elle n'a pas pu être établie
            setBusEpoch((n) => n + 1); // re-sonde de la vue Code (App.tsx) si elle n'a pas pu être établie
            void client.listThreads().then(async (l) => {
              let merged = l;
              if (lokkalRef.current) {
                const { sessions, registry } = await client.listLocalSessionsAndRoots().catch(() => ({ sessions: [], registry: undefined }));
                applyReopen(sessions, registry);
                if (sessions.length) setCodeSessions(cwdByThread(sessions));
                merged = mergeLocalSessions(l, sessions, lokkalRef.current.user, new Date().toISOString());
              }
              setThreads(sortThreads(merged));
              void keepThreads(merged);
              setOfflineAt(null);
            });
            if (currentRef.current) void loadThread(currentRef.current, true);
          },
          onError: () => setStatus(tr("reconnecting…")),
        });
        setStatus(tr("connected"));
        setAccess("ready");
        // Not after a cleanup that ran during the awaits above: the listener would never be removed.
        if (localKey && !cancelled) {
          // Key refused during the session (install reset, key revoked): confirmed by the core, then THIS key is
          // forgotten and the key page comes back. A 401 about something else keeps the session.
          const key = localKey;
          let checking = false;
          stopKeyWatch = onUnauthorized((bearer) => {
            if (bearer !== key || checking) return;
            checking = true;
            void localKeyRefused(SERVER_URL, key).then((refused) => {
              checking = false;
              if (!refused || cancelled) return;
              stopKeyWatch?.();
              forgetLocalToken(key);
              sub?.close();
              setReady(false);
              setAccess("lokkal-no-key");
            });
          });
        }
        setReady(true);
      } catch (err) {
        if (cancelled) return;
        if (localKey && err instanceof NokkerApiError && err.status === 401) {
          // Local key refused (revoked, or another install's): forgotten, the key page takes over.
          forgetLocalToken(localKey);
          setAccess("lokkal-no-key");
          return;
        }
        if (err instanceof DeviceNotApprovedError) {
          setDeviceStatus(err.deviceStatus);
          setAccess("device-refused");
          return;
        }
        // Pas de réseau et une copie gardée : on la montre en lecture seule ; la connexion se refait quand le réseau revient.
        if (isNetworkError(err)) {
          const c = await cachedThreads();
          if (cancelled) return;
          if (c && c.view.length) {
            const list = sortThreads(c.view);
            const first = list.find((t) => t.id === (parseHash().thread ?? readJson<string | null>("currentThread", null))) ?? list[0]!;
            setThreads(list);
            currentRef.current = first.id;
            setCurrentId(first.id);
            const v = await cachedThread<{ messages: ThreadMessage[]; bubbles?: Bubble[] }>(first.id);
            if (cancelled) return;
            setMessages(v?.view.messages ?? []);
            if (v?.view.bubbles) setBubbles(v.view.bubbles);
            setOfflineAt(v?.at ?? c.at);
            setStatus(tr("offline"));
            setAccess("ready");
            const back = (): void => {
              window.removeEventListener("online", back);
              setAttempt((n) => n + 1);
            };
            window.addEventListener("online", back);
            return;
          }
        }
        setStatus(tr("connection failed: {0}", errText(err)));
        setAccess("error");
      }
    })();
    return () => {
      cancelled = true;
      stopKeyWatch?.();
      sub?.close();
    };
  }, [client, loadThread, onEvent, attempt]);

  const retryAccess = useCallback(() => setAttempt((n) => n + 1), []);
  const forgetDeviceAndRetry = useCallback(() => {
    void forgetDevice().then(() => {
      setDeviceStatus(null);
      setAttempt((n) => n + 1);
    });
  }, []);

  const selectThread = useCallback(
    (id: string) => {
      if (id === currentRef.current && !remoteOriginRef.current) return;
      const prev = currentRef.current;
      // Retour à un fil du cloud : le client et le flux de la machine ouverte se ferment.
      if (remoteOriginRef.current) {
        remoteOriginRef.current.sub?.close();
        remoteOriginRef.current = null;
        setRemoteThread(null);
      }
      currentRef.current = id;
      setCurrentId(id);
      setMissingThread(null);
      setMessages([]);
      setStreaming(null);
      setLive(null);
      setUnseen((u) => ({ ...u, [id]: 0 }));
      setBubbles((cur) => cur.filter((b) => b.thread_id === null));
      writeJson("currentThread", id);
      try {
        // Changer de fil = une entrée d'historique (le retour ramène au fil d'avant, LOKKAL-PHONE §1.1 W2) ; arriver sur
        // le premier fil, ou y revenir par le retour (le hash y est déjà), remplace seulement l'adresse.
        threadUrl(history, id, prev !== null && window.location.hash !== `#/t/${id}`);
      } catch {
        /* pas d'historique (aperçu) */
      }
      void loadThread(id, true).catch((err) => {
        // Fil introuvable (lien, fil supprimé) : on ne reste sur aucun fil plutôt que d'en garder un autre.
        if (err instanceof NokkerApiError && (err.status === 404 || err.status === 403) && currentRef.current === id) {
          currentRef.current = null;
          setCurrentId(null);
          setMissingThread(id);
        } else toast(errText(err), "error");
      });
    },
    [loadThread, toast],
  );

  /** Fil d'une machine (liste unique, LOKKAL-PHONE §1.2) : lu, écrit et suivi par le client de SA passerelle. Seuls les
   * événements de CE fil passent (ceux des autres fils de la machine n'entrent pas dans la liste du cloud). */
  const selectRemote = useCallback(
    (origin: string, thread: Thread, remote: NokkerClient) => {
      const id = thread.id;
      if (id === currentRef.current && remoteOriginRef.current?.origin === origin) return;
      const prev = currentRef.current;
      const route = `#/t/${origin}/${encodeURIComponent(id)}`;
      remoteOriginRef.current?.sub?.close();
      const rec: { origin: string; id: string; client: NokkerClient; sub: { close(): void } | null } = { origin, id, client: remote, sub: null };
      remoteOriginRef.current = rec;
      setRemoteThread(thread);
      currentRef.current = id;
      setCurrentId(id);
      setMissingThread(null);
      setMessages([]);
      setStreaming(null);
      setLive(null);
      setBubbles((cur) => cur.filter((b) => b.thread_id === null));
      try {
        threadUrl(history, id, prev !== null && window.location.hash !== route, route);
      } catch {
        /* pas d'historique (aperçu) */
      }
      const threadOf = (e: { thread?: { id: string }; bubble?: { thread_id: string | null }; thread_id?: string }): string | null | undefined => e.thread?.id ?? e.bubble?.thread_id ?? e.thread_id;
      rec.sub = remote.subscribeEvents({
        onEvent: (e) => {
          if (remoteOriginRef.current !== rec || threadOf(e as never) !== id) return;
          if (e.type === "thread.updated") {
            setRemoteThread(e.thread);
            scheduleRefresh();
            return;
          }
          if (e.type === "thread.deleted") return;
          onEvent(e);
        },
        onError: () => undefined,
      });
      void loadThread(id, true).catch((err) => toast(errText(err), "error"));
    },
    [loadThread, onEvent, scheduleRefresh, toast],
  );

  // Lien `#/t/<id>` suivi pendant que l'app est ouverte (autre onglet, notification) : on va sur CE fil.
  useEffect(() => {
    if (!ready) return;
    const onHash = (): void => {
      const id = parseHash().thread;
      if (id && id !== currentRef.current) selectThread(id);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [ready, selectThread]);

  const refreshThreads = useCallback(async () => setThreads(sortThreads(await client.listThreads())), [client]);

  const deleteThread = useCallback(
    async (id: string) => {
      try {
        await client.deleteThread(id);
        dropThread(id);
      } catch (err) {
        toast(errText(err), "error");
      }
    },
    [client, dropThread, toast],
  );

  /** État « à rouvrir » des sessions de code, derrière la capacité `local_sessions_restore` (sans elle : rien ne change à l'écran). */
  const applyReopen = useCallback((sessions: LocalSessionSummary[], registry?: string): void => {
    const on = capability("local_sessions_restore") === true;
    const ids = toReopenIds(sessions, on);
    setToReopen(ids);
    setRegistryUnreadable(registryAlert(registry, ids, on));
  }, []);

  const reopenCodeSession = useCallback(
    async (threadId: string) => {
      const cwd = codeSessionsRef.current[threadId];
      if (!cwd) return;
      try {
        await client.reopenLocalSession(threadId, cwd);
        const { sessions, registry } = await client.listLocalSessionsAndRoots();
        applyReopen(sessions, registry);
      } catch (e) {
        toast(reopenErrorText(e), "error");
      }
    },
    [client, applyReopen, toast],
  );

  const createCodeSession = useCallback(
    async (cwd: string) => {
      const s = await client.createLocalSession({ cwd });
      setCodeSessions((c) => ({ ...c, [s.thread_id]: s.cwd }));
      codeSessionsRef.current = { ...codeSessionsRef.current, [s.thread_id]: s.cwd };
      freshCodeRef.current.add(s.thread_id);
      const user = lokkalRef.current?.user ?? "";
      setThreads((l) => sortThreads(mergeLocalSessions(l, [{ thread_id: s.thread_id, cwd: s.cwd, title: null }], user, new Date().toISOString())));
      selectThread(s.thread_id);
    },
    [client, selectThread],
  );

  const createThread = useCallback(
    async (title: string) => {
      try {
        const t = await client.createThread(title);
        setThreads((l) => sortThreads([...l.filter((x) => x.id !== t.id), t]));
        selectThread(t.id);
        return t;
      } catch (err) {
        toast(errText(err), "error");
        return null;
      }
    },
    [client, selectThread, toast],
  );

  const send = useCallback(
    async (text: string, images: string[] = [], texts: TextAttachment[] = [], opts: { redaction?: RedactionMeta; files?: FileAttachment[] } = {}): Promise<boolean> => {
      const id = currentRef.current;
      if (!id || (!text.trim() && images.length === 0 && texts.length === 0 && !opts.files?.length)) return false;
      let sent = true;
      sendingRef.current.add(id);
      freshCodeRef.current.delete(id); // le premier tour crée le fil : on peut le relire
      setSendingIds(new Set(sendingRef.current));
      // Une dictée (P9) EST le message de la personne quand le champ est vide (le noyau fait de même).
      const said = text.trim() ? text : texts.filter((x) => x.source === "device_dictation").map((x) => x.text).join("\n");
      const shown = images.length ? `${said}${said ? "\n\n" : ""}_${images.length === 1 ? tr("1 image attached") : tr("{0} images attached", images.length)}_` : said;
      setMessages((m) => [...m, { index: (m.at(-1)?.index ?? -1) + 1, role: "user", content: shown }]);
      setStreaming("");
      try {
        // Jetons en direct (CLIENT-API.md §Streaming) : `nokker.reset` vide le texte en cours (l'appel a fini en
        // outils → l'animation de réflexion reprend), le chunk final `nokker.final` porte la réponse qui fait foi.
        let current = "";
        const content = messageContent(text, images.map((dataUrl) => ({ dataUrl })));
        setOwnThinking(null);
        await clientOf(id).streamChatCompletion(id, [{ role: "user", content }], (chunk) => {
          // `nokker.thinking` (chunk sans delta) : « réfléchit… » piloté par le noyau ; aucun texte n'est attendu pour afficher les morceaux.
          const th = chunk.nokker?.thinking?.state;
          if (th === "start" || th === "end") {
            if (currentRef.current === id) setOwnThinking(th);
          }
          const next = applyChatChunk(current, chunk);
          if (next !== current) {
            current = next;
            if (currentRef.current === id) setStreaming(next);
          }
        }, "nokker", { ...(texts.length || opts.files?.length ? { attachments: [...texts, ...(opts.files ?? [])] } : {}), ...(opts.redaction ? { redaction: opts.redaction } : {}) });
      } catch (err) {
        sent = false;
        // The message went nowhere: the composer puts it back (`false`), the toast says why in plain words.
        toast(sendFailureText(err), "error");
      } finally {
        sendingRef.current.delete(id);
        setOwnThinking(null);
        setSendingIds(new Set(sendingRef.current));
        if (currentRef.current === id) {
          await loadThread(id, false).catch(() => undefined);
          setStreaming(null);
        }
      }
      return sent;
    },
    [clientOf, loadThread, toast],
  );

  const guard = useCallback(
    async (fn: () => Promise<unknown>) => {
      try {
        await fn();
      } catch (err) {
        toast(errText(err), "error");
      }
    },
    [toast],
  );

  const closeBubble = useCallback((b: Bubble) => guard(() => client.closeBubble(b.id)), [client, guard]);

  const transfer = useCallback(
    (b: Bubble, to: string, mode: TransferMode) =>
      guard(async () => {
        await client.transferBubble(b.id, to, mode);
        const title = threads.find((t) => t.id === to)?.title ?? to;
        toast(mode === "copy" ? tr("Copy of “{0}” sent to {1}.", b.title, title) : tr("“{0}” moved to {1}.", b.title, title), "ok");
      }),
    [client, guard, threads, toast],
  );

  const share = useCallback((b: Bubble, req: ShareRequest) => guard(() => client.shareBubble(b.id, req)), [client, guard]);

  const runAction = useCallback(
    (b: Bubble, actionId: string) =>
      guard(async () => {
        if (b.kind === "agent_draft" && actionId === "activate") setFlying((s) => new Set(s).add(b.id));
        const res = await client.bubbleAction(b.id, actionId);
        // Une action d'une bulle non-notify devient un tour du fil (202) : ses effets arrivent par les événements.
        // `pointer` (show me): the bubble itself says « Nina prepares the next step », no toast.
        if ("accepted" in res && b.kind !== "agent_draft" && b.kind !== "pointer") toast(tr("Action “{0}” handed to Nina.", b.actions.find((a) => a.id === actionId)?.label ?? actionId), "ok");
      }),
    [client, guard, toast],
  );

  const gotoFromNotify = useCallback(
    (b: Bubble) => {
      if (b.kind !== "notify") return;
      // Action implicite `goto` (§8) : ferme la notify et renvoie le fil source. Un fil de machine (miroir
      // `tn_…:lokkal-<m>-<fil>`) s'ouvre SUR la machine, comme depuis le tiroir (l'App écoute cet événement).
      const mirror = mirrorOf(b.state.from_thread);
      if (mirror) window.dispatchEvent(new CustomEvent(OPEN_REMOTE_EVENT, { detail: { origin: mirror.machine, id: mirror.thread } }));
      else selectThread(b.state.from_thread);
      void client.bubbleAction(b.id, "goto").catch(() => undefined);
    },
    [client, selectThread],
  );

  const decideLocal = useCallback(
    async (approval: Approval, decision: "approve" | "reject", scope: "once" | "session" = "once") => {
      const r = await client.decideLocalApproval(approval.id, { decision, scope } as Parameters<typeof client.decideLocalApproval>[1]);
      // 202 : une suite tourne (continuation) ; refus : rien ne tourne après.
      if (decision === "approve" && (r as { continuation?: string }).continuation === "queued") toast(tr("Approved: the action will run after the current turn."), "ok");
    },
    [client, toast],
  );

  const trustHooks = useCallback(
    async (threadId: string) => {
      const n = hookNotices[threadId];
      if (!n) return;
      try {
        await client.trustProjectHooks(threadId, n.sha256);
        setHookNotices((h) => {
          const next = { ...h };
          delete next[threadId];
          return next;
        });
        toast(tr("Repository hooks approved for this folder."), "ok");
      } catch (err) {
        const st = err instanceof NokkerApiError ? err.status : 0;
        toast(
          st === 409
            ? tr("The hooks file changed since the session opened: reopen the session to read it again.")
            : st === 403
              ? tr("Trust can only be given on the machine itself.")
              : errText(err),
          "error",
        );
      }
    },
    [client, hookNotices, toast],
  );

  const getApproval = useCallback((id: string) => client.getApproval(id), [client]);

  const [accountGone, setAccountGone] = useState(false);
  /** « Fermer » de la fenêtre de diagnostic ssh : propriétaire seul ; la ligne disparaît sur l'événement `closed` (ou tout de suite si le noyau dit qu'il n'y en avait plus). */
  const closeSshWindow = useCallback(
    async (threadId: string): Promise<boolean> => {
      try {
        await clientOf(threadId).closeSshSession(threadId);
        setSshWindows((w) => {
          if (!(threadId in w)) return w;
          const { [threadId]: _gone, ...rest } = w;
          void _gone;
          return rest;
        });
        return true;
      } catch (err) {
        toast(sshCloseErrorText(err), "error");
        return false;
      }
    },
    [clientOf, toast],
  );
  const markAccountGone = useCallback(() => setAccountGone(true), []);
  const decide = useCallback(
    async (approval: Approval, decision: "approve" | "reject", totp?: string) => {
      if (totp !== undefined) {
        if (approval.strength === "strong") throw new Error("Niveau strong : signature d'appareil obligatoire, jamais de TOTP.");
        const totpUser = auth?.user;
        if (!totpUser) throw new Error(tr("Session without an identity: sign in again."));
        // Le défi reste obligatoire même sur ce chemin (anti-rejeu/anti-falsification, APPROVALS.md §2/§3.5).
        const { challenge } = await client.requestChallenge(approval.id);
        await client.decideApproval(approval.id, { decision, challenge, totp, totp_user: totpUser });
        return;
      }
      if (!auth?.signDecision) throw new Error(tr("No device enrolled in this browser: use the TOTP code."));
      const { challenge } = await client.requestChallenge(approval.id);
      const proof = await auth.signDecision(challenge, decision);
      try {
        const decided = await client.decideApproval(approval.id, {
          decision,
          device_id: proof.device_id,
          challenge,
          ...(proof.signature !== undefined ? { signature: proof.signature } : {}),
          ...(proof.webauthn ? { webauthn: proof.webauthn } : {}),
        } as Parameters<typeof client.decideApproval>[1]);
        if (deletionGranted(decided)) setAccountGone(true);
      } catch (err) {
        if (err instanceof NokkerApiError && err.status === 403 && (err.serverMessage === "strong_device_required" || (err.body as { error?: unknown } | undefined)?.error === "strong_device_required")) {
          throw new Error(t(uiLang(), "strongRequired"));
        }
        // Carte « à payer » : seule une passkey scelle le mandat ; une clé d'appareil brute est refusée (403).
        if (err instanceof NokkerApiError && err.status === 403 && decision === "approve" && !proof.webauthn && /passkey/i.test(err.serverMessage ?? "")) {
          throw new Error(tr("A “to pay” card is approved with a passkey only, and this browser signs with a device key: approve it from a device with a passkey."));
        }
        throw err;
      }
    },
    [auth, client],
  );

  // Nettoie la liste des bulles « en vol » une fois l'animation jouée.
  useEffect(() => {
    if (!flying.size) return;
    const t = setTimeout(() => setFlying(new Set()), 1600);
    return () => clearTimeout(t);
  }, [flying]);

  useEffect(() => {
    if (!focusBubble) return;
    const t = setTimeout(() => setFocusBubble(null), 2400);
    return () => clearTimeout(t);
  }, [focusBubble]);

  return {
    client,
    status,
    ready,
    offlineAt,
    access,
    retryAccess,
    deviceStatus,
    forgetDeviceAndRetry,
    mock,
    authMode: auth?.mode ?? null,
    signDecision: auth?.signDecision ?? null,
    accountGone,
    markAccountGone,
    decideLocal,
    user: auth?.user ?? null,
    threads,
    current: threads.find((t) => t.id === currentId) ?? (remoteThread && remoteThread.id === currentId ? remoteThread : null),
    currentOrigin: remoteThread && remoteThread.id === currentId ? remoteOriginRef.current?.origin ?? "cloud" : "cloud",
    bubbleClient: bubbleClientOf(client, remoteOriginRef.current, !!remoteThread && remoteThread.id === currentId),
    selectRemote,
    messages,
    streaming,
    live,
    busEpoch,
    liveThinking,
    ownThinking,
    startedMessage,
    unseen,
    members,
    sending: currentId !== null && sendingIds.has(currentId),
    bubbles,
    agents,
    agentRuns,
    turnCosts,
  quotaTurns,
  turnNotices,
    liveInputs,
    hookNotices,
    refusalNotices,
    forwardedApprovals,
    sshWindows,
    closeSshWindow,
    opsTick,
    trustHooks,
    costTotals,
    crewPulse,
    focusBubble,
    toasts,
    payAgentRev,
    signature,
    flying,
    setSignature,
    selectThread,
    refreshThreads,
    onCodeEvent,
    createThread,
    codeSessions,
    localRoots,
    toReopen,
    registryUnreadable,
    reopenCodeSession,
    createCodeSession,
    missingThread,
    deleteThread,
    send,
    closeBubble,
    transfer,
    share,
    runAction,
    gotoFromNotify,
    getApproval,
    decide,
    toast,
  };
}
