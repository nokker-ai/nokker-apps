/**
 * Types du contrat « bulles, fils et sessions qui se parlent » — `docs/BUBBLES.md`
 * (nokker 052b991, 18.10.2026) fait foi. Les champs sont en snake_case, EXACTEMENT comme sur le
 * fil (JSON du contrat) : pas de conversion camelCase côté SDK, pour que le même objet circule
 * tel quel entre noyau, mock, web, CLI et mobile.
 *
 * Écart assumé avec les types plus anciens de `types.ts` (CLIENT-API.md, camelCase) : les
 * événements `turn.*` historiques gardent leur forme camelCase tant que le noyau n'a pas tranché
 * (voir le rapport du chantier feat/bubbles) ; tout ce qui est nouveau suit BUBBLES.md.
 */
import type { PhoneFetched, PhoneFetchOffer } from "./egress.js";
import type { RedactionMeta } from "./redact.js";
import type { PackAgentsState } from "./packs.js";
import type { BriefState, PlanSplitState } from "./ops.js";
import type { BrowserBubbleState } from "./browser-live.js";
import type { ScreenState } from "./screens.js";

// ---------------------------------------------------------------------------
// §1 — Fil (« session » dans l'UI), permanent
// ---------------------------------------------------------------------------

/** Palier choisi pour un fil (THREAD-TIER.md). `astral` est la valeur du noyau (jamais `astra`, nom servi par l'éditeur) ; absente de `tier_available` tant que le Router et la classe de données ne sont pas prêts. */
export type ThreadTier = "auto" | "ship" | "deep" | "astral";

export type ThreadTierReason = "unavailable" | "deep_cap" | "down" | "refused_class";

/** Réponse 200 de `PUT /v1/threads/{id}/tier` : la valeur STOCKÉE et les paliers permis (jamais « auto », toujours possible). */
export interface ThreadTierResult {
  thread_id: string;
  tier_choice: ThreadTier;
  tier_available: ThreadTier[];
}

/** Événement `thread.tier` : le choix d'un fil a changé (autre onglet compris). */
export interface ThreadTierEvent {
  type: "thread.tier";
  thread_id: string;
  tier_choice: ThreadTier;
}

export interface Thread {
  /** Palier choisi pour ce fil (capacité `thread_tier`) ; absent = `auto`. */
  tier_choice?: ThreadTier;
  /** Paliers servis ET autorisés pour ce compte / cette machine. */
  tier_available?: ThreadTier[];
  /** Dernier palier réellement servi. */
  tier_effective?: ThreadTier | null;
  /** Pourquoi le palier forcé n'a pas servi (explicite, ne pas le déduire de `tier_effective`) : `null` en Auto et tant qu'aucun tour forcé n'a échoué ;
   * vidé par le premier appel servi. `refused_class` est réservé à Astral. */
  tier_unavailable_reason?: ThreadTierReason | null;
  /** Nom lisible du modèle servi (sans lieu ni hébergeur). */
  model_name?: string | null;
  /** `th_` + 12 hex ; = la valeur de `X-Session-Id` de `/v1/chat/completions`. */
  id: string;
  title: string;
  owner: string;
  members: string[];
  created_at: string;
  updated_at: string;
  /** Le fil travaille (tour en cours) : le tiroir affiche le point vivant. */
  working: boolean;
  unread: number;
  bubble_count: number;
  last_snippet: string;
  /** Noyau p2/integ-thread-parent : `"subagent"` pour un fil de sous-agent, avec `parent` = le fil de sa session (absents sinon). */
  kind?: string;
  parent?: string;
  /** Fil « Premiers pas » (`kind: "first_steps"`) : épinglé en tête de la liste, sans bouton supprimer. */
  pinned?: boolean;
  /** Fil créé par un automate (CLI de banc, client non humain), posé à la création (capacité `thread_automate`) ; absent = faux. */
  automate?: boolean;
  /** Fil masqué de la liste (capacité `thread_hidden`) ; réversible, jamais une suppression ; absent = faux. */
  hidden?: boolean;
  /** §9.5 : fil d'un passage d'agent ; absent pour un fil de session ordinaire. Rangé sous l'agent, pas dans la liste. */
  origin?: { kind: "agent"; agent_id: string; run_id: string };
}

/** Fil d'un SOUS-AGENT (LOKKAL §7.22) : rangé sous sa session, jamais une ligne de la liste. Le noyau le marque (`kind: "subagent"`,
 * `parent` = le fil de la session) ; à défaut, l'identifiant `<fil parent>/sa-<id>` le dit. */
export const isSubagentThread = (t: string | { id?: string; kind?: string; parent?: string }): boolean => {
  if (typeof t !== "string" && (t.kind === "subagent" || (typeof t.parent === "string" && t.parent !== ""))) return true;
  const id = typeof t === "string" ? t : t.id;
  return !!id && /\/sa-[A-Za-z0-9_-]+$/.test(id);
};

/** Un fil de session ordinaire (à montrer dans la liste des sessions), pas un fil de passage d'agent ni de sous-agent. */
export const isSessionThread = (t: Pick<Thread, "origin"> & { id?: string; kind?: string; parent?: string }): boolean => t.origin?.kind !== "agent" && !isSubagentThread(t);

/**
 * Un message d'un fil = une moitié de TOUR (noyau, BUBBLES.md §8) : chaque tour donne un message `user` puis
 * un `assistant`, avec le même `index` (index du tour). `limit`/`before` comptent des tours. Les blocs de
 * contexte reçus (bulle, message de session) ne sont PAS des messages : le noyau les injecte dans l'entrée
 * du tour suivant (`[Contexte reçu]…[/Contexte]`, docs/CONTEXT-FORMAT.md).
 */
export interface ThreadMessage {
  /** Index du TOUR (partagé par le message user et le message assistant du tour). */
  index: number;
  role: "user" | "assistant";
  content: string;
  /** Message user : identité de l'émetteur et canal du tour (`web`, `telegram`, `session`…). */
  sender?: string | null;
  channel?: string;
  /** Absent côté noyau (`BubbleHub.messages`) ; le mock ne le pose plus non plus (contrat test/core-contract). */
  created_at?: string;
  /** LOKKAL §7.6 (X7) : images jointes au message user ; octets par `GET /v1/threads/{id}/images/{sha256}`. */
  images?: {
    sha256: string;
    media_type: string;
    size: number;
    name?: string | null;
    /** Absent ou `"user"` : pièce jointe de la personne. `"tool:read_file"` (r44) : image lue par Nina pendant le tour,
     * à montrer côté outil, JAMAIS comme envoyée par la personne. */
    origin?: "user" | "tool:read_file" | (string & {});
  }[];
  /** Pièces texte du message de la personne (P9) ; le texte se relit par `GET /v1/threads/{id}/attachments/{att_id}`. */
  attachments?: { id: string; kind: "text"; source: "device_ocr" | "device_stt" | "device_dictation"; name: string; chars: number }[];
  /** `"approval"` : message user du tour qui suit une décision (bloc `[Approbation]` écrit par le noyau pour le
   * modèle, APPROVALS §2). Absent pour un message de la personne et pour les tours d'avant le champ. */
  origin?: "approval" | "phone_fetch" | "phone_continue" | (string & {});
  /** P11 : réponse dont un `web_fetch` a été refusé (403, 451, CAPTCHA, blocage) alors que la personne a un téléphone
   * dont `egress` est allumé : bouton « Ouvrir par mon téléphone » (geste → `POST /v1/threads/{id}/phone-fetch`). */
  phone_fetch_offers?: PhoneFetchOffer[];
  /** P11 : pages ouvertes par le téléphone pendant ce tour (« page ouverte par ton téléphone (hôte) »). */
  phone_fetched?: PhoneFetched[];
  /** P7b : tâches du téléphone qui ont dépassé les 20 s du tour (bulle `phone_task`) ; l'état se relit avec le fil. La
   * suite arrive dans un tour du noyau (message user `origin: "phone_continue"`, jamais affiché comme la personne). */
  phone_tasks?: PhoneTaskNote[];
  /** P9b : message de la personne masqué sur son appareil (compteurs par code, jamais de valeur). ⚠ Le noyau
   * (p2/integ-beta-core, 07.12) ne le garde ni ne le rend : ne pas s'y fier à la relecture d'un fil. */
  redaction?: RedactionMeta;
}

/** P7b (`nokker/cloud/phone_tools.py::PhoneFollow.message_fields`). */
export interface PhoneTaskNote {
  task_id: string;
  op: "zone.state" | "ocr.image" | "calendar.list" | "stt.audio" | (string & {});
  machine_id: string;
  name: string;
  status: "pending" | "done" | "failed" | "expired" | "cancelled";
}

export interface ThreadView {
  thread: Thread;
  messages: ThreadMessage[];
  /** Bulles ouvertes du fil (y compris celles partagées avec lui, `shared: true`). */
  bubbles: Bubble[];
}

export interface CreateThreadRequest {
  title: string;
}

export interface PatchThreadRequest {
  title?: string;
  /** Épingler / désépingler (capacité `thread_pin` : le noyau l'accepte seulement quand il la liste). */
  pinned?: boolean;
  /** Masquer / afficher à nouveau (capacité `thread_hidden`) : réversible, aucune suppression. */
  hidden?: boolean;
  /** Propriétaire seulement (403 sinon), utilisateurs connus seulement (400 sinon). */
  members?: string[];
}

/** §4 — message d'une session à une autre. */
export interface SessionMessageRequest {
  from_thread: string;
  text: string;
  /** Lance un tour dans le fil destinataire ; sa réponse revient au fil `from_thread`. */
  ask?: boolean;
}

/** `{delivered, ask}` — HTTP 202 quand `ask` (un tour tourne en tâche de fond dans le fil destinataire). */
export interface SessionMessageResult {
  delivered: true;
  ask: boolean;
}

// ---------------------------------------------------------------------------
// §2 — Bulle
// ---------------------------------------------------------------------------

export const BUBBLE_KINDS = ["monitor", "search", "notify", "timer", "script", "media", "artifact", "agent_draft", "approval", "handoff", "plan_split", "brief", "pack_agents", "cast", "pointer", "browser", "screen", "file", "browser_control", "episode", "task"] as const;
export type BubbleKind = (typeof BUBBLE_KINDS)[number];

/** Valeur de l'en-tête `X-Nokker-Kinds` : les kinds que CE client sait afficher (une seule source : la liste ci-dessus). Le noyau n'émet un kind
 * récent (`file`…) qu'à qui l'annonce, et envoie un texte de repli aux autres. */
export const KNOWN_KINDS_HEADER = BUBBLE_KINDS.join(",");

export const BUBBLE_STATUSES = ["idle", "working", "done", "failed"] as const;
export type BubbleStatus = (typeof BUBBLE_STATUSES)[number];

export interface BubbleAction {
  id: string;
  label: string;
  primary?: boolean;
}

export interface BubbleOrigin {
  thread_id: string;
  bubble_id: string;
  mode: TransferMode;
}

export interface BubbleSharing {
  members: string[];
  threads: string[];
}

/** §5 — aperçu d'une URL (rempli après coup dans une bulle `search` / `media`). */
export interface Preview {
  url: string;
  final_url: string;
  title: string;
  site_name: string;
  description: string;
  /** Chemin RELATIF au serveur Nokker (`/v1/previews/img/<sha256>`) : le client ne contacte jamais le site tiers. */
  image: string | null;
  favicon: string | null;
  excerpt: string;
  lang: string;
  kind: "article" | "video" | "repo" | "doc" | "other";
  embed?: { provider: string; id: string } | null;
  fetched_at: string;
}

export interface SearchResult {
  url: string;
  title: string;
  snippet: string;
  site: string;
  preview?: Preview | null;
}

export interface SearchState {
  query: string;
  took_ms: number;
  engines: string[];
  results: SearchResult[];
  /** Vrai quand le lot d'aperçus est fini (réussi ou non) : plus de squelette de chargement. */
  previews_done?: boolean;
}

export interface MonitorState {
  target: string;
  metric: string;
  value: number;
  unit: string;
  max?: number;
  /** `[ts_ms, valeur]` */
  series?: [number, number][];
  items?: { label: string; value: string | number }[];
}

export interface TimerState {
  label: string;
  ends_at: string;
  started_at: string;
}

export interface ScriptState {
  command: string;
  host?: string;
  /** ≤ 40 lignes */
  log_tail: string[];
  exit_code?: number | null;
}

export interface MediaState {
  url: string;
  mime: string;
  poster?: string | null;
  preview?: Preview | null;
}

/** BUBBLES.md §10 — page HTML autonome écrite par une session (`page_create`). Jamais de HTML dans le state. */
/** Exposé des motifs d'une page retirée (`moderation_notices` de nokker.ai, gardé par la page). */
export interface PageModeration {
  /** Secondes epoch ; null si inconnue. */
  at: number | null;
  /** Motif nettoyé ; null si nokker.ai ne l'a pas (encore) donné. */
  reason: string | null;
  /** Comment contester, FR et EN (phrase fixe de nokker.ai). */
  appeal: { fr: string; en: string };
}

/** Fichier proposé par Nina (core docs/FILE-OFFER.md §3) : jamais le contenu, seulement de quoi l'afficher et le télécharger. */
export interface FileOfferState {
  /** `fl_` + 16 hex. */
  file_id: string;
  name: string;
  size: number;
  /** Liste fermée : md, txt, csv, json. */
  type: string;
  /** Secondes epoch (flottant) chez le noyau (`nokker/files/tool.py`, `row.expires_at`) ; lire avec `kernelDate`. */
  expires_at: number | string;
  /** FILE-LOCAL.md : `"machine"` = fichier resté sur la machine liée (id `lf_` + 16 hex), servi par son noyau ; absent = nokker.ai. Additif : même kind `file`. */
  origin?: "machine";
  /** `mc_` + 16 hex de la machine, quand le fichier en vient (sinon l'origine du fil). */
  machine_id?: string;
}

/** Fichier de la machine (`GET /v1/local/files`, FILE-LOCAL.md §1). */
export interface MachineFile {
  id: string;
  name: string;
  size: number;
  type: string;
  expires_at: number | string;
}

/** Réponse de `POST …/uploads` (FILE-LOCAL.md §3) : le fichier est posé dans `.nokker/inbox/<fil>/` de la session. */
export interface MachineUpload {
  upload_id: string;
  name: string;
  size: number;
  type: string;
}

/**
 * « Prendre la main » (core docs/BROWSER-POOL.md, drapeau `browser_control`, KIND NÉGOCIÉ : sans `browser_control` dans `X-Nokker-Kinds`
 * le noyau pose une bulle `notify` de repli, sans lien). `screen_url` et `expires_at` n'existent que pendant `waiting` ; absents si le fil
 * est partagé (alors seul Telegram porte le lien). `screen_url` est un IDENTIFIANT (il donne le pilotage du navigateur) : jamais affiché,
 * journalisé, copié ni envoyé à une mesure ; ouvert seulement par le bouton, dans une fenêtre à part.
 */
export interface BrowserControlState {
  control_id: string;
  state: "waiting" | "resumed" | "closed";
  reason: "captcha" | "challenge" | "login" | "2fa";
  /** `view` (regarder Nina) = lot D. */
  mode: "control";
  url_host?: string;
  screen_url?: string;
  /** ISO 8601. */
  expires_at?: string;
}

/**
 * `episode` (core docs/NEVER-CLEAR.md §3) : mémoire de session déchargée de la fenêtre, créée par le noyau à la clôture d'un épisode
 * (jamais négociée : tout client la reçoit). `status` toujours `done` ; actions de la bulle : `reload` (« Recharger dans le contexte »)
 * et `archive` (« Archiver »).
 */
export interface EpisodeState {
  episode_id: string;
  title: string;
  summary: string;
  turns: number;
  from_turn?: number | null;
  to_turn?: number | null;
  tokens_raw?: number;
  closed_reason?: string;
  day?: string;
  keywords?: string[];
}

/**
 * `task` (core p2/desktop-l2, e42d3723) : flux « ce que fait l'agent » d'une tâche du Bureau (`source: "desktop"`) ou de l'Atelier
 * (`"atelier"`). Créée par le noyau, jamais par un client ; UNE par tâche et par fil ; `actions: []` (aucun bouton : Arrête =
 * `cancelTurn`, Guide = `sendGuide`). Mise à jour = même bulle, `bubble.updated`, `state` COMPLET à chaque fois (pas de delta),
 * `revision` croissant. Fermée (`closed_at`) à la fin ou à l'Arrête. `waiting` : la tâche attend la personne (le pas se traite sur
 * la bulle `pointer`, séparée). `label` est en français côté noyau ; `op` / `detail` (optionnels, à venir) sont des codes stables
 * et un paramètre brut NON FIABLE (texte, jamais HTML).
 */
export type TaskStatus = "running" | "waiting" | "done" | "stopped" | "failed";
export type TaskStepState = "planned" | "running" | "done" | "refused" | "self" | "failed" | "stopped";
/** Le texte dans la langue de l'interface : la version anglaise du noyau (`*_en`) quand l'interface n'est pas en français et qu'elle existe ; sinon le texte français. Le noyau ne choisit rien : la bulle est stockée une fois, lue par plusieurs clients. */
export const localized = (lang: string, fr: string, en?: string | null): string => (lang !== "fr" && typeof en === "string" && en ? en : fr);

export interface TaskStep {
  id: string;
  label: string;
  /** Même libellé en anglais (`label_en`) ; absent : le français. */
  label_en?: string;
  state: TaskStepState;
  op?: string;
  detail?: string;
}
export interface TaskState {
  task_id: string;
  source: "desktop" | "atelier";
  title: string;
  /** Titre anglais, SEULEMENT pour un titre par défaut (« Pilotage du bureau », « Atelier ») ; un titre de script reste tel quel. */
  title_en?: string;
  status: TaskStatus;
  steps: TaskStep[];
  /** Étapes anciennes repliées par le noyau (> 0 au-delà de 50). */
  folded?: number;
  /** Ligne du noyau à afficher EN TÊTE, avant les étapes (≤ 300) : texte brut (ex. « Domaine ajouté par Nokker : … »). */
  notice?: string;
  /** `notice` en anglais quand `notice` existe. */
  notice_en?: string;
  /** Consignes de Guide que la tâche n'a PAS prises (arrivées après la fin du tour, en file à l'Arrête, à la fin ou à l'expiration) : chaînes brutes, texte seul ; ABSENT tant qu'il n'y en a pas ; la liste peut grossir d'une révision à l'autre. Jamais rejouées automatiquement. */
  guides_dropped?: string[];
  revision: number;
  app?: string;
}

/** Ligne de `GET /v1/files`. */
export interface OfferedFile {
  id: string;
  name: string;
  size: number;
  type: string;
  /** Type MIME stocké (`text/markdown`…), `FileRow.public()`. */
  media_type?: string;
  /** Secondes epoch (flottant) chez le noyau, pas une chaîne ISO. */
  created_at: number | string;
  expires_at: number | string;
}

export interface ArtifactState {
  /** `pg_` + 16 hex, jamais dérivé du chemin ; une page par (fil, chemin). */
  page_id: string;
  path: string;
  title: string;
  /** `text/html` seulement en v1. */
  mime: string;
  /** Version de la page (copie gardée par le noyau), distincte du `version` de la bulle. */
  version: number;
  size: number;
  /** Publique : choix explicite page par page ; privée sinon. */
  public: boolean;
  /** Version publiée (figée par la carte forte) ; une version plus récente attend une nouvelle publication (§7.26). */
  public_version?: number | null;
  /** Indexable par les moteurs (non par défaut). */
  public_index?: boolean;
  /** `"local"` : épinglée sur la machine, ni copie ni publication ; null : rien d'épinglé. */
  locality?: "local" | null;
  /** Dernière écriture de la page, en secondes epoch (`nokker/pages/store.py`). */
  updated_at: number;
  /** Retirée par la modération de nokker.ai (§7.26 point 6) : heure (secondes epoch) où la machine l'a appris ; la page
   * reste à son auteur, la publier rend 403 `page_moderated`. Absent ou null hors retrait. */
  moderated_at?: number | null;
  /** Exposé des motifs (DSA art. 17) : date du retrait, motif nettoyé (jamais d'adresse), phrase fixe pour contester. */
  moderation?: PageModeration | null;
  /** Écriture en direct (X22, BUBBLES.md §10.2) : le modèle écrit le fichier de la page. Pendant ce temps, le client
   * montre le texte des `tool.input.delta` de ce `call_id` (vue du code, sans l'exécuter) et ne recharge pas
   * l'aperçu ; la bulle se recale (`bubble.updated` sans `writing`, nouvelle `version` si l'outil a écrit). */
  writing?: ArtifactWriting;
}

export interface ArtifactWriting {
  call_id: string;
  turn_id: string;
  name: string;
  /** Début de l'écriture, en secondes epoch. */
  since: number;
}

/** `POST /v1/pages/{id}/link` (local) ou `pages-token` de nokker.ai (passerelle) — lien signé d'une page. */
export interface PageLink {
  url: string;
  expires_at: string;
  /** Adresse publique (`https://<nom>--pub.nokker.app/<public_id>`, autre origine, id tiré au hasard), présente
   * seulement si la page est publique et la machine liée (LOKKAL §7.26). */
  public_url?: string;
  /** Version servie à cette adresse. */
  public_version?: number;
}

export interface NotifyState {
  from_thread: string;
  from_title: string;
  /** Fil qui a reçu le message (§8). */
  to_thread?: string;
  /** ≤ 280 caractères côté noyau. */
  text: string;
  approval_id?: string | null;
  /** Actions directes, `[]` par défaut ; l'action implicite `goto` (« Aller à la session ») est toujours
   * acceptée par `POST …/actions/goto` → `{closed: true, goto: from_thread}`. Toute action ferme la notify. */
  actions: BubbleAction[];
}

export interface AgentDraftState {
  name: string;
  role: string;
  model: string;
  tools: string[];
  /** Avancement du remplissage de la carte, 0..1. */
  fill: number;
  /** Carte posée par l'installation d'un pack (§7.30) : son nom, le modèle, et ce qu'il exige de la machine. */
  pack?: string;
  template?: string;
  needs?: unknown;
}

export interface ApprovalBubbleState {
  approval_id: string;
  /** Carte déposée chez nokker.ai par une machine liée (`mc_<16 hex>`) : à lire et décider par `/v1/link/machines/{m}/approvals/{id}`
   * (RELAYED-CARDS-FRONT.md). Absent = carte du compte. */
  machine_id?: string;
  /** Bulle posée par le noyau à une approbation du relecteur automatique (APPROVALS.md §8, BUBBLES.md) : affichage
   * seulement. Une bulle peut être réécrite : Révoquer et Restaurer se décident sur `GET /v1/approvals/{id}`. */
  tool_name?: string;
  status?: string;
  decision?: "approve" | "reject" | "escalate" | null;
  decided_via?: string | null;
  reason?: string;
  revoked?: boolean;
  rollback_applied?: boolean;
}

export interface BubbleStateByKind {
  monitor: MonitorState;
  search: SearchState;
  notify: NotifyState;
  timer: TimerState;
  script: ScriptState;
  media: MediaState;
  artifact: ArtifactState;
  agent_draft: AgentDraftState;
  approval: ApprovalBubbleState;
  pack_agents: PackAgentsState;
  handoff: HandoffState;
  plan_split: PlanSplitState;
  brief: BriefState;
  cast: CastState;
  pointer: PointerState;
  browser: BrowserBubbleState;
  screen: ScreenState;
  file: FileOfferState;
  browser_control: BrowserControlState;
  episode: EpisodeState;
  task: TaskState;
}

/**
 * Showing something on a screen of the home (core docs/SCREEN-CAST.md §7, Lokkal, flag `local.cast.enabled`). One bubble
 * per `cast_id`, updated by the hub. The web never sees the screen's link, token or address. `html` is shown in
 * `<iframe sandbox="allow-scripts" srcdoc>` — never `allow-same-origin`; `null` with `html_too_large` beyond 256 KB.
 * Decisions: `POST /v1/bubbles/{id}/actions/{action}` (approve | refuse while pending, stop while showing) → `{cast}`.
 */
export interface CastState {
  cast_id: string;
  status: "pending" | "showing" | "stopped" | "expired" | "refused" | "failed";
  bubble_status?: BubbleStatus;
  screen: { id: string; name: string; room: string | null; kind: "chromecast" | "airplay" | "dlna"; caps: ("page" | "image")[]; approved: boolean; personal: boolean };
  /** Why a decision is asked: a screen used for the first time, or showing another member's content. */
  request: { id: string; reason: "new_screen" | "consent" } | null;
  view: { kind: "diagram" | "table" | "image" | "map" | "slides" | "web"; title: string };
  html: string | null;
  html_too_large: boolean;
  /** Number of items masked as private in the page. */
  masked: number;
  version: number;
  expires_at: string | null;
  error: string | null;
  actions: BubbleAction[];
}

/** Element of the Nokker interface a pointer can aim at (core docs/SHOW-ME.md §2, closed list). */
export const POINTER_UI_TARGETS = ["composer", "attach", "send", "new_session", "sessions", "account", "bubbles"] as const;
export type PointerUiTarget = (typeof POINTER_UI_TARGETS)[number];

/** What the pointer aims at. `label`, `name` and `caption` are untrusted text (never HTML). */
export type PointerTarget =
  /** Element of the thread's browser snapshot: no shared view of the browser, so no position on screen. */
  | { kind: "browser"; ref: string; label: string }
  | { kind: "ui"; ui: PointerUiTarget | (string & {}) }
  /** Image attached to the thread (`GET /v1/threads/{id}/images/{sha256}`), point in % of width and height. */
  | { kind: "image"; sha256: string; media_type: string; name: string; x: number; y: number };

/**
 * « Show me » mode (core docs/SHOW-ME.md, flag `show_me`, off by default): Nina points instead of clicking. ONE open
 * `pointer` bubble per thread, updated at each step. Answers: `POST /v1/bubbles/{id}/actions/done|lost` → 202
 * `{accepted, thread_id, closed}` (a turn of the thread; `done` on the last announced step closes the bubble).
 */
export interface PointerState {
  target: PointerTarget;
  caption: string;
  step: number | null;
  steps: number | null;
  /** `true` after an answer, until Nina posts the next step. */
  waiting: boolean;
  answer: "done" | "lost" | null;
}

/** X21 (LOKKAL §7.16) : relais d'une session web vers une machine Lokkal. Actions `accept`/`refuse` = décision de
 * l'utilisateur, jamais un tour ; montrées selon `state` (`proposed` : les deux ; `waiting` : « Annuler » = refuse). */
export interface HandoffState {
  handoff_id: string;
  state: "proposed" | "waiting" | "accepted" | "running" | "awaiting_approval" | "done" | "refused" | "expired" | "failed";
  need: { kind: "repo" | "host" | "connector" | "mcp" | (string & {}); name: string };
  machine_id: string;
  machine_name: string;
  /** `false` : la machine est éteinte, la demande attendra. */
  online: boolean;
  task: string;
  lokkal_thread: string | null;
  /** Réponse finale de la machine (caviardée par nokker.ai, ≤ 8 000 car.). */
  reply: string | null;
  error: string | null;
  pending_approvals: number;
  created_at: number;
  updated_at: number;
}

export interface BubbleBase<K extends BubbleKind = BubbleKind> {
  /** `bu_` + 12 hex */
  id: string;
  /** `null` pour une bulle `notify` née d'un message entre sessions (§4) : affichée dans le fil courant. */
  thread_id: string | null;
  kind: K;
  title: string;
  status: BubbleStatus;
  state: BubbleStateByKind[K];
  actions: BubbleAction[];
  origin: BubbleOrigin | null;
  shared_with: BubbleSharing;
  created_by: string;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  version: number;
  /** Posé par `GET /v1/threads/{id}/bubbles` quand la bulle est vue par partage (lecture seule). */
  shared?: boolean;
}

/** Union discriminée par `kind` : `if (b.kind === "search") b.state.results…` est typé. */
export type Bubble = { [K in BubbleKind]: BubbleBase<K> }[BubbleKind];

export interface CreateBubbleRequest<K extends BubbleKind = BubbleKind> {
  kind: K;
  title: string;
  state: BubbleStateByKind[K];
  status?: BubbleStatus;
  actions?: BubbleAction[];
}

export interface PatchBubbleRequest {
  title?: string;
  /** Fusionné champ par champ dans `state` (les champs absents sont conservés). */
  state?: Record<string, unknown>;
  status?: BubbleStatus;
  /** 409 si la version courante diffère. */
  if_version?: number;
}

// ---------------------------------------------------------------------------
// §3 — Transfert
// ---------------------------------------------------------------------------

export type TransferMode = "move" | "copy";

export interface TransferRequest {
  to_thread: string;
  mode: TransferMode;
}

/** Réponse de `POST /v1/bubbles/{id}/transfer` (noyau §8) : les champs de `bubble.transferred` + la bulle
 * d'arrivée (même id en `move`, nouvel id en `copy`). */
export interface TransferResult {
  bubble_id: string;
  new_bubble_id: string;
  from_thread: string;
  to_thread: string;
  mode: TransferMode;
  bubble: Bubble;
}

export interface ShareRequest {
  /** Utilisateurs connus seulement (400 sinon). */
  members?: string[];
  /** Fils dont l'appelant est membre seulement (403 sinon). */
  threads?: string[];
}

/**
 * Réponse de `POST /v1/bubbles/{id}/actions/{action_id}` (noyau §8) :
 *  - bulle `notify` : `{closed: true, goto}` (200) — `goto` = fil source pour l'action `goto`, sinon `null` ;
 *  - toute autre bulle : `{accepted: true, thread_id}` (202) — l'action devient un TOUR du fil de la bulle
 *    (« [Action « libellé » demandée sur la bulle …] »), jamais exécutée en direct ; ses effets (approbation,
 *    agent créé, bulle mise à jour) arrivent par les événements.
 */
export type BubbleActionResult =
  | { closed: true; goto: string | null }
  | { accepted: true; thread_id: string; /** `pointer` : the answer closed the guide (last step done). */ closed?: boolean }
  /** `agent_draft` → `activate` (§9.4) : exécutée en direct (200), la bulle est fermée, `agent.created` publié. */
  | { activated: true; agent: Agent };

// ---------------------------------------------------------------------------
// Agents (onglet Crew) — `agent.created` est au contrat (§2, §6) ; la LISTE ne l'est pas encore.
// ---------------------------------------------------------------------------

/** Couleur d'état côté client (deck Crew) : idle = bleu, armed = vert, running = orange, error = rouge. */
/** BUBBLES.md §9.5 (X14, contrat provisoire du 25.10) : paused = au repos/désarmé (bleu), armed = prêt (vert),
 * running = un passage en cours (orange), failed = dernier passage en échec (rouge). */
export type AgentStatus = "paused" | "armed" | "running" | "failed";

export type AgentTrigger =
  | { kind: "manual" }
  | { kind: "schedule"; cron: string; tz: string }
  | { kind: "once"; at: string }
  | { kind: "event"; event: string };

export type AgentRunStatus = "queued" | "running" | "waiting_approval" | "succeeded" | "failed" | "cancelled" | "skipped";

export interface AgentBudget {
  max_calls: number;
  max_cost: number;
  currency: string;
}

/** Agent du Crew — §9.4, plus le moteur de §9.5 (champs facultatifs : un noyau P1 ne les envoie pas). */
export interface Agent {
  id: string;
  name: string;
  role: string;
  model: string;
  tools: string[];
  status: AgentStatus;
  created_by: string;
  created_at: string;
  updated_at: string;
  instructions?: string;
  trigger?: AgentTrigger;
  next_run_at?: string | null;
  last_run?: { run_id: string; status: AgentRunStatus; ended_at: string | null } | null;
  /** Noms du coffre (X4), jamais de valeur. */
  secrets?: string[];
  budget?: AgentBudget | null;
  /** Règles levées sans carte pendant un passage, `outil(motif)`. */
  auto_approve?: string[];
  placement?: { machine: "auto" | "web" | string } | null;
  /** X15 : ce que l'agent exige de sa machine, par noms. */
  needs?: { repos?: string[]; hosts?: string[]; connectors?: string[]; mcp?: string[]; gpu?: boolean } | null;
  /** X17 : projet d'équipe (`pj_…`), `null` hors projet. */
  project?: string | null;
  /** Carte forte d'armement en attente (règle d'écriture à approuver), sinon `null`. */
  arm_approval_id?: string | null;
  /** Créé depuis un pack (§7.30) : le pack et le modèle. */
  origin?: { pack: string; template: string } | null;
  /** Relève du courrier d'un agent `mail:<filtre>` (BUBBLES §9.5 « Courrier ») ; absent hors déclencheur mail ou sans
   * relève sur l'instance. Jamais d'identifiant. */
  mail_watch?: AgentMailWatch | null;
}

/** `mail_watch` (`MailWatcher.describe`) : `off` = agent au repos ; `waiting` = armé, première relève pas encore faite ;
 * `ok` / `error` = dernière relève, avec ses dates et ce qui attend. */
export interface AgentMailWatch {
  state: "off" | "waiting" | "ok" | "error";
  folder: string;
  poll_s: number;
  max_runs_per_hour: number;
  runs_last_hour?: number;
  /** Messages nouveaux qui attendent le prochain passage (un passage vivant, ou le plafond horaire). */
  pending?: number;
  /** Pourquoi ils attendent. */
  held?: string | null;
  /** Code et message caviardés de la dernière erreur de relève. */
  error?: string | null;
  last_poll_at?: string | null;
  last_ok_at?: string | null;
  next_poll_at?: string | null;
  uidvalidity?: number | null;
  /** Dossier reconstruit (UIDVALIDITY changée) : nouvelle ligne de base, aucun passage. */
  resync_at?: string | null;
  last_run_id?: string | null;
}

export interface AgentRun {
  run_id: string;
  agent_id: string;
  trigger: AgentTrigger["kind"];
  scheduled_for: string | null;
  started_at: string | null;
  ended_at: string | null;
  status: AgentRunStatus;
  thread_id: string | null;
  cost: { tokens_in: number; tokens_out: number; amount: number; currency: string; calls?: number; amounts?: Record<string, number> } | null;
  summary: string | null;
  /** Échéance manquée rattrapée. */
  catch_up?: boolean;
  /** Événement déclencheur (`alert:…`, `webhook:…`, `mail:…`), sinon `null`. */
  event?: string | null;
}

export interface AgentRunPage {
  runs: AgentRun[];
  next_before: string | null;
}

export interface CreateAgentRequest {
  name: string;
  role: string;
  model?: string;
  tools?: string[];
  instructions?: string;
  trigger?: AgentTrigger;
  secrets?: string[];
  budget?: AgentBudget | null;
  auto_approve?: string[];
}

export type PatchAgentRequest = Partial<CreateAgentRequest>;

/** `GET /v1/users` (§9.2) : utilisateurs connus de la config — seules cibles valides d'un partage. */
export interface KnownUser {
  id: string;
  name: string;
  /** 2 lettres majuscules (ex. "AL"). */
  initials: string;
}

// ---------------------------------------------------------------------------
// §6 — Événements ajoutés à /v1/events
// ---------------------------------------------------------------------------

export interface ThreadUpdatedEvent {
  type: "thread.updated";
  thread: Thread;
}

export interface ThreadDeletedEvent {
  type: "thread.deleted";
  thread_id: string;
}

export interface BubbleCreatedEvent {
  type: "bubble.created";
  bubble: Bubble;
}

export interface BubbleUpdatedEvent {
  type: "bubble.updated";
  bubble: Bubble;
}

export interface BubbleClosedEvent {
  type: "bubble.closed";
  bubble_id: string;
  thread_id: string | null;
}

export interface BubbleTransferredEvent {
  type: "bubble.transferred";
  bubble_id: string;
  new_bubble_id: string;
  from_thread: string;
  to_thread: string;
  mode: TransferMode;
}

export interface SessionMessageEvent {
  type: "session.message";
  from_thread: string;
  to_thread: string;
  text: string;
}

export interface AgentCreatedEvent {
  type: "agent.created";
  agent: Agent;
}

/** §9.5 : tout changement d'un agent (status, next_run_at, last_run…). */
export interface AgentUpdatedEvent {
  type: "agent.updated";
  agent: Agent;
}

export interface AgentDeletedEvent {
  type: "agent.deleted";
  id: string;
}

/** §9.5 : chaque changement d'état d'un passage. */
export interface AgentRunEvent {
  type: "agent.run";
  agent_id: string;
  run: AgentRun;
}

export type BubbleEvent =
  | ThreadUpdatedEvent
  | ThreadTierEvent
  | ThreadDeletedEvent
  | BubbleCreatedEvent
  | BubbleUpdatedEvent
  | BubbleClosedEvent
  | BubbleTransferredEvent
  | SessionMessageEvent
  | AgentCreatedEvent
  | AgentUpdatedEvent
  | AgentDeletedEvent
  | AgentRunEvent;

export const BUBBLE_EVENT_TYPES = [
  "thread.updated",
  "thread.tier",
  "thread.deleted",
  "bubble.created",
  "bubble.updated",
  "bubble.closed",
  "bubble.transferred",
  "session.message",
  "agent.created",
  "agent.updated",
  "agent.deleted",
  "agent.run",
] as const satisfies readonly BubbleEvent["type"][];

// ---------------------------------------------------------------------------
// Petits utilitaires purs (partagés web / CLI / mobile)
// ---------------------------------------------------------------------------

/** Applique un événement de bulle à une liste locale (fil courant), sans muter l'entrée. Les
 * bulles `notify` sans fil (`thread_id: null`) sont gardées : elles s'affichent dans le fil courant. */
export const CLOSED_TASKS_MAX = 5;

type CapRow = { id: string; kind: string; thread_id?: string | null; closed_at?: string | null; updated_at?: string };

/** Interface sobre : par fil, seules les `max` tâches fermées les plus récentes (ordre de mise à jour) restent dans la pile ; le reste passe tel quel. */
export function capClosedTasks<T extends CapRow>(list: readonly T[], max: number = CLOSED_TASKS_MAX): T[] {
  const closed = list.filter((b) => b.kind === "task" && !!b.closed_at);
  if (closed.length <= max) return [...list];
  const keep = new Set<string>();
  const byThread = new Map<string, T[]>();
  for (const b of closed) byThread.set(b.thread_id ?? "", [...(byThread.get(b.thread_id ?? "") ?? []), b]);
  for (const rows of byThread.values()) {
    rows.sort((x, y) => String(y.updated_at ?? "").localeCompare(String(x.updated_at ?? "")));
    for (const r of rows.slice(0, max)) keep.add(r.id);
  }
  return list.filter((b) => !(b.kind === "task" && !!b.closed_at) || keep.has(b.id));
}

/** Une bulle `task` fermée : conservée dans le fil, repliée, sans bouton (ni Arrête/Guide) ; son état est le dernier reçu. */
export const isClosedTask = (b: { kind: string; closed_at?: string | null }): boolean => b.kind === "task" && !!b.closed_at;

export function applyBubbleEvent(list: Bubble[], event: BubbleEvent, currentThread: string | null): Bubble[] {
  // Une bulle d'un fil de sous-agent (`<fil>/sa-<id>`, ses cartes) se montre dans le fil racine (§7.22, §7.28.14).
  const visible = (b: Bubble): boolean =>
    b.closed_at === null &&
    (b.thread_id === null ||
      b.thread_id === currentThread ||
      (currentThread !== null && b.thread_id.startsWith(`${currentThread}/sa-`)) ||
      (currentThread !== null && b.shared_with.threads.includes(currentThread)));
  switch (event.type) {
    case "bubble.created":
    case "bubble.updated": {
      const b = event.bubble;
      const rest = list.filter((x) => x.id !== b.id);
      if (!visible(b)) return rest;
      const idx = list.findIndex((x) => x.id === b.id);
      if (idx === -1) return [...rest, b];
      const out = list.slice();
      out[idx] = b;
      return out;
    }
    case "bubble.closed":
      // Une `task` (Bureau, Atelier) fermée RESTE dans le fil, repliée : on relit ses étapes et son code. Les autres kinds partent.
      return list.flatMap((x) => (x.id !== event.bubble_id ? [x] : x.kind === "task" ? [{ ...x, closed_at: x.closed_at ?? new Date().toISOString() } as Bubble] : []));
    default:
      return list;
  }
}

/** Contexte compact injecté dans le fil d'arrivée (§3) — reproduction du rendu noyau
 * `render_for_context`, utile au mock et aux tests : borné à 600 caractères de résumé. */
export function renderBubbleForContext(bubble: Bubble, fromTitle: string): string {
  const head = `[Bulle reçue de « ${fromTitle} » — ${bubble.kind} « ${bubble.title} »]`;
  return `${head} ${summarizeState(bubble).slice(0, 600)}`;
}

export function summarizeState(bubble: Bubble): string {
  switch (bubble.kind) {
    case "monitor": {
      const s = bubble.state;
      const items = (s.items ?? []).map((i) => `${i.label} ${i.value}`).join(", ");
      return `${s.target} ${s.metric} = ${s.value}${s.unit}${s.max !== undefined ? ` / ${s.max}${s.unit}` : ""}${items ? ` ; ${items}` : ""}`;
    }
    case "search":
      return `« ${bubble.state.query} » : ${bubble.state.results.map((r) => `${r.title} (${r.site})`).join(" · ")}`;
    case "timer":
      return `${bubble.state.label}, fin ${bubble.state.ends_at}`;
    case "script":
      return `${bubble.state.command}${bubble.state.host ? ` sur ${bubble.state.host}` : ""} : ${bubble.state.log_tail.slice(-3).join(" | ")}`;
    case "media":
      return `${bubble.state.mime} ${bubble.state.url}`;
    case "artifact":
      return `page « ${bubble.state.title} » ${bubble.state.path} (v${bubble.state.version})`;
    case "notify":
      return `${bubble.state.from_title} : ${bubble.state.text}`;
    case "browser_control":
      // Jamais `screen_url` : c'est un identifiant de pilotage.
      return `Nina bloquée${bubble.state.url_host ? ` sur ${bubble.state.url_host}` : ""} (${bubble.state.reason}, ${bubble.state.state})`;
    case "episode":
      return `mémoire de session « ${bubble.state.title} » (${bubble.state.turns} tours)`;
    case "task":
      return `tâche ${bubble.state.source === "atelier" ? "Atelier" : "Bureau"} « ${bubble.state.title} » (${bubble.state.status}, ${bubble.state.steps?.length ?? 0} étapes)`;
    case "file":
      return `fichier proposé « ${bubble.state.name} » (${bubble.state.type}, ${bubble.state.size} octets)`;
    case "agent_draft":
      return `${bubble.state.name} (${bubble.state.role}, ${bubble.state.model}) outils ${bubble.state.tools.join(", ")}`;
    case "approval":
      return `approbation ${bubble.state.approval_id}`;
    case "plan_split":
      return `découpage proposé de « ${bubble.state.card_title} » : ${bubble.state.children.map((c) => c.title).join(" · ")} (${bubble.state.state})`;
    case "brief":
      return `brief du ${bubble.state.date.slice(0, 10)} : ${bubble.state.text.slice(0, 300)}`;
    case "handoff":
      return `relais vers « ${bubble.state.machine_name} » (${bubble.state.need.kind} « ${bubble.state.need.name} ») : ${bubble.state.state}${bubble.state.reply ? ` — ${bubble.state.reply}` : ""}`;
    default:
      return `bulle « ${(bubble as { kind: string }).kind} »`;
  }
}
