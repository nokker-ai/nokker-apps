import type { RedactionMeta } from "./redact.js";
/**
 * Types du contrat client Nokker — `docs/CLIENT-API.md` et
 * `docs/APPROVALS.md` (18.10.2026) font foi. Le serveur qui implémente CES routes
 * est en cours d'écriture ailleurs ; seul `/v1/chat/completions` (SSE compatible OpenAI) existe
 * déjà dans `nokker/api/server.py`. `packages/mock-server` implémente tout le reste en mémoire
 * pour développer les clients sans attendre le noyau.
 */

import type { BubbleEvent } from "./bubbles.js";

// ---------------------------------------------------------------------------
// Identité / sessions (APPROVALS.md §3, §3.6, §5 — forme CANONIQUE du noyau, snake_case)
// ---------------------------------------------------------------------------

/** Utilisateur VÉRIFIÉ (contrat : "alice", "bob"...). */
export type VerifiedUser = string;

/** Réponse de `POST /v1/sessions` (APPROVALS.md §3.6/§5). */
export interface SessionToken {
  token: string;
  user: VerifiedUser;
  device_id: string;
  /** ISO 8601. Durée 12h (`BaseApprovals.session_ttl_s`), pas de renouvellement (APPROVALS.md §6). */
  expires_at: string;
}

/** Statut d'un appareil enrôlé (APPROVALS.md §3.1 : "pending jusqu'à confirmation"). */
export type DeviceStatus = "pending" | "approved" | "revoked";

/** Forme CANONIQUE de `POST`/`GET /v1/devices` et de la réponse de `POST /v1/devices/{id}/confirm`
 * (APPROVALS.md §5, `nokker/api/server.py::device_to_json`) — JAMAIS `public_key_spki` dans une
 * réponse (inutile au client une fois l'enrôlement fait). */
export interface Device {
  id: string;
  /** Identifiant COURT (6 car. hex) pour la confirmation humaine (APPROVALS.md §3.1). */
  code: string;
  name: string;
  user: VerifiedUser;
  status: DeviceStatus;
  created_at: string;
  approved_at: string | null;
  approved_via: string | null;
}

/** Corps de `POST /v1/devices` (APPROVALS.md §3.1). */
export interface EnrollDeviceRequest {
  name: string;
  /** SPKI DER, base64url SANS padding (le noyau accepte le base64 standard en repli, mais le
   * client émet toujours la forme canonique — `signing.ts::base64UrlEncode`). */
  public_key_spki: string;
  /** APPROVALS.md §3.1bis : navigateur sans identité préalable — utilisateur DÉCLARÉ ; l'appareil reste `pending`
   * (aucun droit) jusqu'à confirmation par l'hôte ou le TOTP de cet utilisateur. */
  user?: string;
}

/** Corps de `POST /v1/devices/{id}/confirm` (APPROVALS.md §3.1 — TOTP déjà enrôlé côté serveur,
 * hors API). */
export interface ConfirmDeviceRequest {
  totp: string;
  user: string;
}

/** Les trois champs WebAuthn transportés en base64url (ADR `nokker-apps/docs/adr/0001-*.md`). */
export interface WebAuthnProof {
  client_data_json: string;
  authenticator_data: string;
  signature: string;
}

/** Défi signé — même structure pour une approbation (APPROVALS.md §3.2) et une connexion (§3.6).
 * `exp` est un epoch SECONDES (nombre), jamais une chaîne ISO (APPROVALS.md §5). */
export interface Challenge {
  /** JSON canonique (clés triées) à resigner tel quel. */
  challenge: string;
  nonce: string;
  exp: number;
}

/** Corps de `POST /v1/sessions` (APPROVALS.md §3.6) : signature brute sur `challenge + ".login"`
 * (IEEE P1363, base64url) OU preuve WebAuthn (challenge WebAuthn = `SHA-256(challenge)` SANS
 * suffixe — une connexion n'a pas de « décision » à lier). */
export interface CreateSessionRequest {
  device_id: string;
  challenge: string;
  signature?: string;
  webauthn?: WebAuthnProof;
}

// ---------------------------------------------------------------------------
// Fils / tours (§ Ressources)
// ---------------------------------------------------------------------------

export type Channel = "cli" | "web" | "desktop" | "mobile" | "telegram" | "api" | "local-direct";

/** @deprecated forme CLIENT-API.md d'avant BUBBLES.md — `GET /v1/threads` renvoie désormais `Thread` (bubbles.ts). */
export interface ThreadSummary {
  id: string;
  title: string;
  lastTurnAt: string | null;
  channel: Channel;
}

export type ToolEffect = "READ" | "SEND_EXTERNAL" | "SEND_BULK" | "SPEND" | "DESTRUCTIVE" | "NONE";

export interface ToolCallRecord {
  name: string;
  arguments: Record<string, unknown>;
  effect: ToolEffect;
  ok: boolean | null;
  summary: string | null;
}

export interface TurnRecord {
  threadId: string;
  turnIndex: number;
  channel: Channel;
  userText: string;
  reply: string;
  toolCalls: ToolCallRecord[];
  approvalIds: string[];
  createdAt: string;
}

/** @deprecated remplacé par `ThreadView` (bubbles.ts, BUBBLES.md §1). */
export interface ThreadDetail extends ThreadSummary {
  turns: TurnRecord[];
}

// ---------------------------------------------------------------------------
// Approbations (APPROVALS.md)
// ---------------------------------------------------------------------------

/** `strong` : clé d'appareil libérée par biométrie (ou WebAuthn/passkey avec UV) — jamais de TOTP.
 * `standard` : `strong` OU TOTP OU simple signature logicielle (APPROVALS.md §1). */
export type ApprovalStrength = "strong" | "standard";
export type ApprovalStatus = "pending" | "approved" | "rejected" | "expired" | "executing" | "executed" | "failed" | "interrupted";
/** `"signature"` (clé logicielle), `"signature+telegram"` (Mini App, `init_data` vérifié),
 * `"webauthn"` (passkey), `"totp"` — APPROVALS.md §3. */
export type DecidedVia = "signature" | "signature+telegram" | "webauthn" | "totp" | "local" | "auto-review";

/** Relecture automatique d'une carte `standard` (APPROVALS.md §8) : `approve`/`reject` la décident
 * (`decided_via = "auto-review"`), `escalate` la laisse aux humains. `revoked_by`/`revoked_at` : décision révoquée
 * par le propriétaire. */
export interface ApprovalAutoReview {
  decision: "approve" | "reject" | "escalate";
  reason: string;
  model?: string;
  at: string | null;
  by_rule?: boolean;
  revoked_by?: string;
  revoked_at?: string | null;
}

/** Point de retour PAR CARTE d'une écriture de fichier approuvée automatiquement (APPROVALS.md §8), rendu par la
 * révocation. `available: false` + `reason` : pas de point, point incomplet, déjà appliqué, écriture hors fichiers. */
export interface AutoReviewRollbackOffer {
  available: boolean;
  checkpoint_id: string | null;
  /** Chemins relatifs au dossier de travail. Absent quand aucun point n'existe. */
  files?: string[];
  reason?: string;
  applied_at?: string;
  /** Point déjà appliqué (`GET /v1/approvals/{id}` d'une approbation révoquée) : avec ce qui a été remis en place et
   * ce qui ne l'a pas été. Un noyau peut aussi ranger le résultat sous `applied: {restored, conflicts}`. */
  applied?: boolean | { restored?: string[]; conflicts?: string[] };
  restored?: string[];
  conflicts?: string[];
}

/** `POST /v1/approvals/{id}/auto-review/rollback` : fichiers remis en place ; `conflicts` = modifiés depuis l'écriture,
 * laissés tels quels. */
export interface AutoReviewRollbackResult {
  approval_id: string;
  checkpoint_id: string;
  restored: string[];
  conflicts: string[];
}

/** Forme CANONIQUE de `GET /v1/approvals/{id}` et des éléments de `GET /v1/approvals?status=…`
 * (APPROVALS.md §5, `nokker/api/server.py::approval_to_json`) — snake_case exact du noyau. */
export interface Approval {
  id: string;
  thread_id: string;
  turn_index: number;
  channel: Channel;
  tool_name: string;
  arguments: Record<string, unknown>;
  /** La cible lisible de l'action (« la commande qui va s'exécuter », le chemin, l'adresse…), calculée PAR LE NOYAU selon l'outil et
   * passée par le même caviardage que l'historique (≤ 200 caractères). C'est la seule chose que les clients montrent sur la face de la
   * carte : jamais `arguments` (la personne a pu y taper une valeur réelle) ; absente : rien à montrer. */
  target?: string;
  /** JSON canonique (clés triées, sans espaces, UTF-8) de `arguments`, hashé SHA-256, hex. */
  args_sha256: string;
  /** Dérivé de `rule` (`"effect:xxx[:...]"` → `"xxx"`) pour l'affichage ; `null` sinon — ce n'est
   * PAS un champ propre d'`Approval` côté noyau. */
  effect: string | null;
  rule: string;
  reason: string;
  /** Avis de Nina — jamais rempli aujourd'hui, le champ existe déjà (APPROVALS.md §6). */
  advice: string | null;
  /** Le texte ENTIER de ce que la carte lance ou écrit (terminal : la commande ; `write_file`/`patch` : le chemin puis le contenu ou le diff), CAVIARDÉ par la même règle que `target`, sauts de ligne gardés, plafond 8 000. Absent d'un noyau d'avant : le web garde l'affichage actuel sans dire qu'il est entier. Le web n'affiche JAMAIS `arguments`. */
  full_text?: string | null;
  /** Longueur d'origine de ce texte (avant le plafond). */
  full_text_chars?: number | null;
  /** Longueur d'origine de la cible et « coupée à 200 ? » (dérivées des arguments à la lecture, local seulement). */
  target_chars?: number | null;
  target_truncated?: boolean | null;
  /** Commande qui LANCE un fichier (bash f.sh, python x.py, ./run…) : son contenu n'est pas affiché. `label` : texte gelé par HPC, DÉJÀ dans la langue, `{path}` échappé et tronqué au milieu par le noyau : à afficher TEL QUEL sur la FACE. */
  runs_file?: Array<{ path: string; content: string; label: string }>;
  strength: ApprovalStrength;
  status: ApprovalStatus;
  created_at: string;
  expires_at: string;
  decided_by: VerifiedUser | null;
  decided_via: DecidedVia | null;
  decided_at: string | null;
  result_summary: string | null;
  error: string | null;
  /** Lien `https://t.me/<bot>[/<app>]?startapp=<carte>` qui ouvre la Mini App d'approbation sur cette carte ; absent si Telegram
   * n'est pas lié à ce compte. */
  telegram_url?: string;
  /** Appel d'outil resté « en attente » dans le tour qui a posé la carte (LOKKAL.md §7.4.9) : le `tool.result` de
   * l'exécuteur porte ce même `call_id`. `null` (ou absent, noyau d'avant le 25.10) : carte d'appel direct, carte
   * distante. */
  call_id?: string | null;
  /** Calculé PAR LE NOYAU, présent dans `GET /v1/local/approvals` (pas forcément dans `approval.requested`) :
   * terminal → [`terminal(<cmd>)`, `terminal(<2 premiers mots>*)`] ; fichier → [`<outil>(<chemin>)`, `<outil>(<dossier>/**)`] ;
   * carte forte → []. Absent/vide = pas d'« always ». */
  suggested_rules?: string[];
  /** Ce que couvre chaque règle de `suggested_rules`, même ordre (noyau du 01.11, `GET /v1/local/approvals`) : pour un
   * libellé juste (« this file », « this folder »…). Absent d'un noyau plus ancien. */
  suggested_rule_kinds?: SuggestedRuleKind[];
  /** Libellé de `rule` dans la langue de la personne (BROWSER-LIVE §1) ; absent → on affiche `rule`. */
  rule_label?: string | null;
  /** Les mêmes libellés en fr/en/de/it (pour un client qui choisit sa langue). */
  rule_labels?: Partial<Record<"fr" | "en" | "de" | "it", string>>;
  /** Origine de la règle : `household` porte le nom donné par le foyer (« Bloqué par : <name> »). */
  rule_source?: ApprovalRuleSource | null;
  /** Carte née d'une session navigateur : s'ancre sur la vignette de ce `seq` dans la frise de la bulle `browser`. */
  context?: { browser?: { session_id: string; seq: number } } & Record<string, unknown>;
  /** Présent dans `GET /v1/local/approvals` (noyau du 25.10, LOKKAL.md §7.3) : carte forte déposée chez nokker.ai, le
   * lien de décision est parti au téléphone. Faux ou absent : machine non liée, ou dépôt pas encore fait (il sera
   * annoncé par `approval.forwarded`) — elle se décide au terminal. */
  forwarded?: boolean;
  /** Relecture automatique (APPROVALS.md §8) ; absent si la carte n'a pas été relue. */
  auto_review?: ApprovalAutoReview;
  /** Rendu par `POST …/auto-review/revoke` d'une approbation automatique (point de retour, §8). */
  rollback?: AutoReviewRollbackOffer;
  /** Présent dans `GET /v1/local/approvals` (PAY-AGENT §11, own_card) : carte `payments:to_pay` dont le mandat est
   * own_card, signée sur la machine avec la passkey LOCALE (rpId `localhost`), jamais déposée chez nokker.ai
   * (`forwarded: false`). Absent ou faux : rien ne change. */
  local_passkey?: boolean;
}

/** `POST /v1/local/approvals/{id}/challenge` (own_card) : défi canonique à re-signer tel quel, avec `.approve` |
 * `.reject` (SHA-256, comme APPROVALS §3.4). `allow_credentials` : identifiants base64url des passkeys locales. */
export interface LocalApprovalChallenge {
  challenge: string;
  nonce: string;
  exp: number;
  rp_id: string;
  allow_credentials: string[];
}


/** `tool` (tout appel de l'outil), `file` (ce fichier), `dir` (ce dossier), `prefix` (commandes qui commencent ainsi),
 * `exact` (cette commande, cet hôte:chemin) — `nokker/local/approvals.py::rule_kind`. */
export type SuggestedRuleKind = "tool" | "file" | "dir" | "prefix" | "exact";

export type ApprovalDecisionKind = "approve" | "reject";

/** Signature brute (CLI, Mini App Telegram) — signe `challenge + "." + decision`, IEEE P1363,
 * base64url (APPROVALS.md §3.3). */
export interface SignedApprovalDecision {
  decision: ApprovalDecisionKind;
  device_id: string;
  challenge: string;
  signature: string;
}

/** WebAuthn/passkey (web) — le challenge WebAuthn transporte `SHA-256(challenge + "." + decision)`
 * (APPROVALS.md §3.4). */
export interface WebAuthnApprovalDecision {
  decision: ApprovalDecisionKind;
  device_id: string;
  challenge: string;
  webauthn: WebAuthnProof;
}

/** TOTP (niveau `standard` SEULEMENT, APPROVALS.md §3.5) — `challenge` reste obligatoire : la
 * vérification du nonce/anti-falsification d'`args_sha256` se fait sur TOUS les chemins de preuve,
 * pas seulement la signature (`BaseApprovals.decide`). */
export interface TotpApprovalDecision {
  decision: ApprovalDecisionKind;
  challenge: string;
  totp: string;
  /** Alias serveur accepté : `"user"`. Le SDK émet toujours `totp_user`. */
  totp_user: string;
}

/** Portée d'une décision locale (LOKKAL.md §7.4.3) : `session` = règle `allow` en mémoire pour le fil ;
 * `always` = règle écrite dans `~/.config/nokker/settings.json` (jamais sur une carte `strong`). */
export type ApprovalScope = "once" | "session" | "always";

export type ApprovalDecisionRequest = SignedApprovalDecision | WebAuthnApprovalDecision | TotpApprovalDecision;

/** Corps de `POST /v1/local/approvals/{id}/decide` (jeton local). 400 si `rule` ∉ `suggested_rules` ou si la carte est
 * `strong` avec `scope` ≠ `once` ; 409 si la carte n'est plus en attente. La réponse part tout de suite ; l'outil et le
 * tour de suite tournent en fond (LOKKAL.md §7.4.3, §7.4.9). */
export interface LocalApprovalDecision {
  decision: ApprovalDecisionKind;
  scope: ApprovalScope;
  /** `always` : l'une des `suggested_rules` de la carte. */
  rule?: string;
}

/** Ce qui tourne après une décision locale : `running` (l'outil et le tour de suite partent tout de suite), `queued` (un
 * tour tourne ou attend sur le fil : ils passeront après, dans l'ordre des décisions), `none` (refus : rien). */
export type ApprovalContinuation = "running" | "queued" | "none";

/** Réponse de `POST /v1/local/approvals/{id}/decide` (LOKKAL.md §7.4.3) : `202` (`running`/`queued`) ou `200` (`none`),
 * TOUT DE SUITE. `status` vaut `approved` ou `rejected` (plus `executed`/`failed`, sauf noyau d'avant le 25.10) :
 * l'issue de l'outil arrive par le `tool.result` de l'exécuteur (`approval_id` + `call_id` de l'appel en attente), la
 * suite par les `turn.*` du fil. `rule` : `null` pour `scope: "once"`. */
export type LocalApprovalResult = Approval & {
  approval_id: string;
  scope: ApprovalScope;
  rule?: string | null;
  continuation: ApprovalContinuation;
  call_id: string | null;
};

// ---------------------------------------------------------------------------
// Événements SSE (`/v1/events`)
// ---------------------------------------------------------------------------

/** Événements de tour — forme du noyau (BUBBLES.md §6 + §8, branche p1/bubbles c4d04ff) : snake_case,
 * `turn_id` = `<thread_id>:<index du tour>`. Sur le SSE du noyau, le type est dans la ligne `event:` et
 * pas dans `data` : `subscribeEvents` le recopie dans `type`. */
export interface TurnStartedEvent {
  type: "turn.started";
  thread_id: string;
  turn_id: string;
  /** Le message de la personne tel que le fil le garde (caviardé, 16 Kio au plus), pour qu'un AUTRE client l'affiche dès le
   * début du tour. Absent : suite de carte, page jointe, tâche, sous-agent, message vide, ou noyau plus ancien. */
  user_message?: string;
  /** Vrai : `user_message` est coupé à 16 Kio ; l'historique a le texte entier (réconcilié au `turn.done`). */
  truncated?: boolean;
}

/** UNIQUE par tour tant que le noyau ne streame pas token par token : la réponse complète, juste avant
 * `turn.done`. Un client doit savoir l'afficher comme s'il s'agissait d'un flux (un seul morceau). */
export interface TurnDeltaEvent {
  type: "turn.delta";
  thread_id: string;
  turn_id: string;
  text: string;
}

/** Morceau du texte d'un appel modèle d'un tour lancé AILLEURS (CLIENT-API.md « Morceaux en direct », 23.12.2026, additif) : le même texte caviardé
 * que le SSE. `seq` croît de 1 par événement du TOUR (un client qui rejoue par `Last-Event-ID` ignore un `seq` déjà vu) ; `reset: true` : le
 * texte reçu n'est pas la réponse (l'appel a fini en outil), le client le vide. `turn.delta` reste la réponse qui fait foi. Un client qui
 * lance lui-même le tour par le SSE ignore cet événement pour ce fil. */
export interface TurnChunkEvent {
  type: "turn.chunk";
  thread_id: string;
  turn_id: string;
  seq: number;
  call_index: number;
  text: string;
  reset?: boolean;
}

/** « Réfléchit… » : `start` à l'envoi de l'appel au modèle, `end` au premier morceau VISIBLE ou à la fin de l'appel. Jamais le contenu de la réflexion. */
export interface TurnThinkingEvent {
  type: "turn.thinking";
  thread_id: string;
  turn_id: string;
  call_index: number;
  state: "start" | "end";
}

/** Effet d'un outil en session locale (LOKKAL.md §7.4.2). */
export type LocalToolEffect = "read" | "write" | "destructive" | "send_external" | "spend" | "secret";

export interface ToolCallEvent {
  type: "tool.call";
  thread_id: string;
  turn_id: string;
  call_id: string;
  name: string;
  /** Session locale : effet de l'appel. Absent sur les anciens noyaux. */
  effect?: LocalToolEffect;
  /** Session locale : arguments complets mais caviardés (gros champs tronqués à 200 car.). */
  args?: Record<string, unknown>;
  /** Compat : ancienne forme (≤ 200 caractères, caviardé). Les nouveaux champs (`args`, ≤ 2000 car.) priment. */
  args_preview?: string;
}

export interface ToolResultEvent {
  type: "tool.result";
  thread_id: string;
  turn_id?: string;
  /** Absent sur le `tool.result` d'une carte issue d'un appel direct (`POST /v1/local/tools/call`) : apparier par `approval_id`. */
  call_id?: string;
  name: string;
  /** `true` si l'outil est revenu en erreur (refus de permission compris, p. ex. « permissions:hardline »). */
  is_error?: boolean;
  /** Libellé du refus POUR LA PERSONNE (texte gelé par HPC, dans la langue de la requête) : le web l'affiche TEL QUEL (ligne durable `role=status`) ; absent d'un noyau d'avant : rien de changé. Jamais `reason` ni `content` (texte pour le modèle). */
  reason_label?: string;
  /** Compat (ancien format) : `!is_error`. Lire `is_error` d'abord. */
  ok?: boolean;
  ms?: number;
  effect?: LocalToolEffect;
  /** Carte à l'origine de ce résultat. Avec `call_id` : sortie publiée par l'exécuteur après une carte approuvée posée
   * par le modèle, même `call_id` que l'appel resté « en attente », `turn_id` = le tour qui a posé la carte (aussi en
   * échec : outil en erreur, arguments changés, annulation), AVANT le tour de suite (LOKKAL.md §7.4.9). Sans `call_id` :
   * carte d'un appel direct (`POST /v1/local/tools/call`, le résultat d'un `checkpoint_restore` approuvé arrive ici). */
  approval_id?: string;
  /** Résultat complet (non tronqué) d'un appel par `POST /v1/local/tools/call` ; `preview` en garde le début. */
  content?: string;
  /** Caviardé, tronqué à 1200 caractères par le noyau ; la CLI n'en montre que 3 lignes. */
  preview?: string;
  /** `"refused"` : l'appel n'a pas tourné, refusé d'emblée par les permissions (`reason` dit pourquoi) ; absent sur un
   * noyau plus ancien (on retombe sur `is_error` + `reason`). */
  status?: "ok" | "error" | "refused" | (string & {});
  /** Refused outright (`is_error: true`): `plan_mode`, `deny_rule`, `hardline`, `no_code_session` (see session-mode.ts). */
  reason?: string;
}

/** Écriture en direct (lot X22, BUBBLES.md §6) : pendant que le modèle écrit les arguments de `write_file`, `patch` ou
 * `page_create`, AVANT le `tool.call` du même `call_id` (rien n'est écrit sur le disque avant l'exécution normale de
 * l'outil). `text` est un morceau À AJOUTER, déjà caviardé. Au plus un événement par `call_id` toutes les 100 ms (ou
 * 2 Ko). Le bloc se clôt par le `tool.result` du même `call_id`, ou à défaut par le `turn.done` du tour. Seulement
 * pour un tour streamé (`X-Nokker-Stream-Tokens: 1`). */
export interface ToolInputDeltaEvent {
  type: "tool.input.delta";
  thread_id: string;
  turn_id: string;
  call_id: string;
  name: "write_file" | "patch" | "page_create" | (string & {});
  /** 0, 1, 2… par `call_id` : un `seq` déjà vu (ou plus petit) est ignoré. */
  seq: number;
  /** Morceau à ajouter au texte déjà reçu ; peut être vide (annonce du chemin, événement final). */
  text: string;
  /** Dès qu'il est connu, répété ensuite ; patch V4A : le fichier du dernier en-tête `*** Update/Add File:` vu. */
  path?: string;
  /** Champ streamé : `content` (write_file), `new_string` ou `patch` (patch) ; absent pour `page_create`. */
  field?: "content" | "new_string" | "patch" | (string & {});
  /** Dernier événement : le direct s'arrête (appel trop gros) ; garder ce qui est affiché et marquer « … ». */
  truncated?: boolean;
  /** Proposition abandonnée (flux coupé, appel rejoué) : retirer le bloc ; aucun `tool.result` ne suivra. */
  discarded?: boolean;
}

/** Sous-agents (LOKKAL.md §7.4.4, arrière-plan §7.22). Formes publiées par le noyau : `subagent.started {thread_id,
 * parent_thread_id, parent_turn, child_id, child_thread_id, goal, background?}`, `subagent.progress {parent_thread_id,
 * child_id, tool, ms}`, `subagent.finished {parent_thread_id, child_id, status, commits, dirty, kept, background?,
 * exit_reason?, resumed?}`. `parent_thread_id` relie l'événement au fil parent (seul `started` porte `thread_id`). */
export interface SubagentStartedEvent {
  type: "subagent.started";
  thread_id: string;
  parent_thread_id?: string;
  /** Numéro du tour du parent (noyau) ; les anciens mocks envoyaient l'id du tour. */
  parent_turn: number | string;
  child_id: string;
  /** `<parent>/sa-<id>` : le fil de l'enfant (ses cartes y sont posées). */
  child_thread_id?: string;
  goal: string;
  /** Enfant de fond (`delegate(background: true)`, §7.22) : le tour du parent n'attend pas. */
  background?: boolean;
}

export interface SubagentProgressEvent {
  type: "subagent.progress";
  thread_id?: string;
  parent_thread_id?: string;
  child_id: string;
  tool: string;
  ms: number;
}

/** `status` : `completed | failed | interrupted` (noyau). */
export type SubagentStatus = "completed" | "failed" | "interrupted" | (string & {});

export interface SubagentFinishedEvent {
  type: "subagent.finished";
  thread_id?: string;
  parent_thread_id?: string;
  child_id: string;
  status: SubagentStatus;
  commits: number;
  dirty: boolean;
  /** Worktree conservé (commits, arbre modifié, annulé ou en attente d'une carte). */
  kept?: boolean;
  background?: boolean;
  /** `completed | error | approval_pending | escalated | cancelled | …` (enfants de fond et repris). */
  exit_reason?: string | null;
  /** Fin d'un enfant repris après sa carte (§7.22.7). */
  resumed?: boolean;
}

/** Fil parent d'un événement `subagent.*` (`parent_thread_id`, sinon `thread_id`). */
export function subagentParent(e: { parent_thread_id?: string; thread_id?: string }): string | undefined {
  return e.parent_thread_id ?? e.thread_id;
}

export interface ApprovalRequestedEvent {
  type: "approval.requested";
  approval: Approval;
}

/** Carte forte déposée chez nokker.ai (machine liée, LOKKAL.md §7.3) : elle attend aussi le téléphone. */
export interface ApprovalForwardedEvent {
  type: "approval.forwarded";
  approval_id: string;
  thread_id: string;
}

export interface ApprovalDecidedEvent {
  type: "approval.decided";
  approval_id: string;
  /** Le STATUT posé par la décision (`"approved"`/`"rejected"`, APPROVALS.md §2 — `BaseApprovals.decide`
   * publie `approval.status`, pas `decision` au sens de la requête). */
  decision: ApprovalStatus;
  by: VerifiedUser;
  via: DecidedVia;
}

/** Relecture automatique rangée sur la carte (APPROVALS.md §8). Le noyau la publie pour `escalate` (la carte part aux
 * humains) ; une approbation ou un refus automatiques arrivent par `approval.decided` (`via: "auto-review"`). */
export interface ApprovalAutoReviewEvent {
  type: "approval.auto_review";
  approval_id: string;
  decision: "approve" | "reject" | "escalate";
  reason: string;
}

/** Décision automatique révoquée par le propriétaire : un refus revient `pending` (ou `expired`), une approbation
 * garde son statut (l'effet a eu lieu). */
export interface ApprovalAutoReviewRevokedEvent {
  type: "approval.auto_review_revoked";
  approval_id: string;
  by: VerifiedUser;
  decision: "approve" | "reject";
  status: ApprovalStatus;
}

/** Fenêtre de diagnostic ssh en lecture seule d'un fil (core docs/SSH-SESSION-CARD.md) : jamais de contenu de commande, de sortie ni de raison. */
export type SshSessionState = "opened" | "closed" | "expired" | "exhausted";
export interface SshSessionEvent {
  type: "ssh.session";
  thread_id: string;
  state: SshSessionState;
  hosts: string[];
  /** Échéance, ISO 8601. */
  until: string;
  used: number;
  max: number;
}

/** `GET /v1/threads/{id}/ssh-session` : la fenêtre de diagnostic ouverte de ce fil (relecture au chargement et à la reconnexion du bus). */
export type SshSessionView = { open: false } | { open: true; thread_id: string; hosts: string[]; until: string; used: number; max: number };

/** Images du tour non lues : le modèle n'a pas la vision (LOKKAL.md §7.6), une fois par tour. */
export interface AttachmentSkippedEvent {
  type: "attachment.skipped";
  thread_id: string;
  turn_id: string;
  count: number;
  reason: string;
}

export interface TurnUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
}

export interface TurnDoneEvent {
  type: "turn.done";
  thread_id: string;
  turn_id: string;
  usage: TurnUsage;
  tier?: string;
  cost_chf?: number;
  /** `true` quand le tour a été arrêté par `POST /v1/threads/{id}/cancel` (absent sinon). */
  cancelled?: boolean;
  /** Le tour a échoué (noyau du 01.11, CLIENT-API.md §Fin de tour) : code stable + message caviardé (≤ 500 car.).
   * Absent pour un tour réussi, annulé, refusé par un plafond ou escaladé ; absent aussi d'un noyau plus ancien. */
  error?: TurnDoneError;
  /** Une ligne d'état POUR LA PERSONNE, déjà dans sa langue (noyau 3992fc13) : le tour devait être profond et s'est replié sur le palier
   * rapide. À afficher À PART, telle quelle, jamais comme réponse ni comme erreur ; absente sinon. Jamais dans l'historique relu. */
  notice?: string;
  /** Le tour a été servi par un autre palier que celui demandé (`{from: "deep", to: "ship"}`) ; absent sans repli. */
  fallback?: { from: string; to: string };
  /** `true` : au moins un effet a été refusé d'office pendant le tour (règle `deny`, mode plan, « hardline »,
   * invariant) ou une carte du tour était déjà rejetée à sa fin. Absent sinon. */
  refused?: boolean;
}

/** Codes d'échec d'un tour (`turn.done.error.code`). Un code inconnu d'un noyau plus récent reste une chaîne. */
export type TurnErrorCode = "tier_unavailable" | "provider_error" | "max_calls" | "stopped" | "internal_error";

/** Code du quota d'utilisation atteint (403/429 `quota_exceeded` de l'amont) : la phrase de la personne dit quand il se
 * renouvelle ; ce n'est pas une panne. */
export const QUOTA_EXCEEDED = "quota_exceeded";

export interface TurnDoneError {
  code: TurnErrorCode | (string & {});
  message: string;
  /** Renouvellement du quota (ISO 8601 UTC), seulement pour `quota_exceeded` et si la fin de période est connue. */
  retry_at?: string;
}

export const isQuotaError = (e: TurnDoneError | null | undefined): boolean => e?.code === QUOTA_EXCEEDED;

// ---------------------------------------------------------------------------
// Coût par tour (LOKKAL.md §7.8, lot X2)
// ---------------------------------------------------------------------------

/** Montants par devise (`{"EUR": 0.0312}`) : la devise est celle du catalogue de prix du noyau, jamais convertie côté
 * client ; vide quand aucun modèle du tour n'a de prix (jetons seulement). */
export type CostByCurrency = Record<string, number>;

/** Jetons d'un ensemble d'appels modèle. `input_tokens` compte le cache (`cached_tokens` en est la part) et
 * `output_tokens` le raisonnement (`reasoning_tokens`) ; `null` = l'amont ne l'a déclaré pour aucun appel. */
export interface CostTokens {
  calls: number;
  input_tokens: number;
  cached_tokens: number | null;
  output_tokens: number;
  reasoning_tokens: number | null;
  total_tokens: number;
}

export interface ModelCost extends CostTokens {
  model: string;
  tiers: string[];
  /** `null` : modèle absent du catalogue de prix (jamais un prix inventé). */
  cost: CostByCurrency | null;
  /** Même coût en CHF (noyau 6aaccb4) ; `null` : pas de prix ou devise sans taux. Absent d'un noyau plus ancien. */
  cost_chf?: number | null;
  price_source: string | null;
}

export interface CostSummary extends CostTokens {
  cost: CostByCurrency;
  /** Total en CHF au taux de la config du noyau (6aaccb4) : `null` = une devise sans taux ou aucun prix (jetons
   * seulement) ; `0` = tour sans appel modèle. Absent d'un noyau plus ancien. */
  cost_chf?: number | null;
  /** Taux USD → CHF appliqué. */
  usd_chf?: number | null;
  unpriced_models: string[];
  models: ModelCost[];
}

/** Publié juste AVANT `turn.done` ; appels des sous-agents du tour compris (`subagent_calls`). */
export interface TurnCostEvent extends CostSummary {
  type: "turn.cost";
  thread_id: string;
  turn_id: string;
  subagent_calls: number;
}

/** `GET /v1/local/cost?thread_id=&day=` — `session` couvre le fil et ses sous-agents ; `day` tous les fils du jour UTC. */
export interface LocalCostTotals {
  session: (CostSummary & { thread_id: string; turns: number }) | null;
  day: CostSummary & { date: string; turns: number };
}

/** `GET /v1/local/memory` (jeton local, LOKKAL.md §7.13.6) — état de la mémoire longue, gardé 15 s par le noyau.
 * `ok: null` : pas de contrôle (`mcp` : le service distant a le sien ; `off` : aucune mémoire). `error` : la raison
 * d'une panne (DSN caviardé, jamais de mot de passe). */
export interface LocalMemoryStatus {
  mode: "direct" | "mcp" | "off";
  ok: boolean | null;
  error?: string;
  projects?: string[] | null;
  profile?: string | null;
  store?: { ok: boolean; notes?: number | null; chunks?: number | null; generation?: string | number | null; model?: string | null };
  embed?: { ok: boolean; dim?: number; ms?: number };
  last_error?: string;
  last_recall_ms?: number;
  /** Heure (ISO) où le noyau a lu cet état ; absent d'un noyau qui ne le donne pas encore (le client affiche alors l'heure locale de sa lecture). */
  checked_at?: string;
}

/** `turn_id` du noyau → `{thread_id, index}` (l'index est après le DERNIER « : »). */
export function parseTurnId(turnId: string): { thread_id: string; index: number } | null {
  const i = turnId.lastIndexOf(":");
  if (i <= 0) return null;
  const index = Number(turnId.slice(i + 1));
  return Number.isInteger(index) ? { thread_id: turnId.slice(0, i), index } : null;
}

import type { HookRanEvent, HookUntrustedEvent, MemoryForgottenEvent, MemoryNotedEvent, SkillUntrustedEvent } from "./local-machine.js";
import type { LspDiagnosticsEvent } from "./lsp.js";
import type { IncidentUpdatedEvent, PlanCardDeletedEvent, PlanCardUpdatedEvent, PlanProposalUpdatedEvent } from "./ops.js";
import type { SessionModeEvent, TodoUpdatedEvent } from "./session-mode.js";
import type { HouseAgentEvent, HouseMessageEvent } from "./house.js";
import type { PaymentEvent } from "./payments.js";
import type { PresenceChangedEvent } from "./presence.js";
import type { DeviceRequestEvent } from "./device.js";
import type { ApprovalRuleSource, BrowserEvent } from "./browser-live.js";
import type { TaskCodeEvent } from "./atelier.js";

export type NokkerEvent =
  | IncidentUpdatedEvent
  | PlanCardUpdatedEvent
  | PlanCardDeletedEvent
  | PlanProposalUpdatedEvent
  | HookUntrustedEvent
  | HookRanEvent
  | SkillUntrustedEvent
  | MemoryNotedEvent
  | MemoryForgottenEvent
  | LspDiagnosticsEvent
  | AttachmentSkippedEvent
  | SshSessionEvent
  | TurnStartedEvent
  | TurnDeltaEvent
  | TurnChunkEvent
  | TurnThinkingEvent
  | ToolCallEvent
  | ToolResultEvent
  | ToolInputDeltaEvent
  | CheckpointCreatedEvent
  | SubagentStartedEvent
  | SubagentProgressEvent
  | SubagentFinishedEvent
  | ApprovalRequestedEvent
  | ApprovalForwardedEvent
  | ApprovalDecidedEvent
  | ApprovalAutoReviewEvent
  | ApprovalAutoReviewRevokedEvent
  | TurnCostEvent
  | TurnDoneEvent
  | SessionModeEvent
  | TodoUpdatedEvent
  | HouseMessageEvent
  | PaymentEvent
  | HouseAgentEvent
  | PresenceChangedEvent
  | DeviceRequestEvent
  | BrowserEvent
  | BubbleEvent
  | TaskCodeEvent;

export const NOKKER_EVENT_TYPES = [
  "device.request",
  "hook.untrusted",
  "hook.ran",
  "skill.untrusted",
  "memory.noted",
  "memory.forgotten",
  "lsp.diagnostics",
  "attachment.skipped",
  "ssh.session",
  "turn.started",
  "turn.delta",
  "turn.chunk",
  "turn.thinking",
  "tool.call",
  "tool.result",
  "tool.input.delta",
  "checkpoint.created",
  "subagent.started",
  "subagent.progress",
  "subagent.finished",
  "approval.requested",
  "approval.forwarded",
  "approval.decided",
  "approval.auto_review",
  "approval.auto_review_revoked",
  "turn.cost",
  "turn.done",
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
  "incident.updated",
  "plan.card.updated",
  "plan.card.deleted",
  "plan.proposal.updated",
  "session.mode",
  "todo.updated",
  "house.message",
  "house.agent",
  "presence.changed",
  "payment.to_pay",
  "payment.mandate_signed",
  "payment.rejected",
  "payment.refused",
  "payment.budget_changed",
  "payment.agent",
  "browser.frame",
  "browser.action",
  "browser.point",
  "browser.handoff",
  "browser.resumed",
  "browser.ended",
  "task.code",
] as const satisfies readonly NokkerEvent["type"][];

// ---------------------------------------------------------------------------
// Chat completions — compatible OpenAI, SEULE route déjà implémentée côté noyau.
// ---------------------------------------------------------------------------

/** Partie d'un message multimodal (format OpenAI) : texte, ou image en `data:` (X7, dépôt d'images dans la demande). */
export type ChatContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | ChatContentPart[];
}

/** Texte d'un message, quelle que soit sa forme (les images ne comptent pas). */
export function messageText(content: ChatMessage["content"]): string {
  return typeof content === "string" ? content : content.flatMap((p) => (p.type === "text" ? [p.text] : [])).join("\n");
}

/** Image jointe au DERNIER message user (LOKKAL.md §7.6) : octets en base64, data URL, ou chemin relatif au dossier de la
 * session locale (lu par le noyau). png, jpeg, webp, gif ; 5 Mo et 4 images par message ; le type est lu dans les octets. */
export type ChatAttachment =
  | { data: string; media_type?: string; name?: string }
  | { url: string }
  | { path: string }
  | TextAttachment
  | FileAttachment;

/** Fichier déposé sur la machine (`POST …/uploads`), joint au message par son identifiant (FILE-LOCAL.md §3). */
export interface FileAttachment {
  kind: "file";
  upload_id: string;
  name: string;
}

/** Texte reconnu SUR L'APPAREIL (LOKKAL-PHONE §4.3.1, lot P9), jamais un résultat d'outil :
 * - `device_ocr` : texte d'une photo ou d'un PDF — pièce de la personne, clôturée comme un contenu de tiers ;
 * - `device_stt` : transcription d'un fichier audio JOINT (réunion, message reçu) — clôturée, rendue en [Transcription] ;
 * - `device_dictation` : note DICTÉE au micro du composeur — c'est le message de la personne (texte du message, sans
 *   clôture).
 * 20 000 caractères et 4 pièces texte par message au plus ; `name` coupé à 80 caractères par l'app. */
export type TextSource = "device_ocr" | "device_stt" | "device_dictation";
export interface TextAttachment {
  kind: "text";
  source: TextSource;
  name: string;
  text: string;
  lang?: string;
  pages?: number;
  duration_s?: number;
  /** P9b : masquée sur l'appareil (compteurs par code, jamais de valeur). */
  redaction?: RedactionMeta;
}
export const TEXT_ATTACHMENT_MAX_CHARS = 20_000;
export const TEXT_ATTACHMENTS_MAX = 4;
export const TEXT_ATTACHMENT_NAME_MAX = 80;

export interface ChatCompletionRequest {
  model: string;
  messages: ChatMessage[];
  stream?: boolean;
}

export interface ChatCompletionChunkDelta {
  role?: "assistant";
  content?: string;
}

export interface ChatCompletionChunk {
  id: string;
  object: "chat.completion.chunk";
  created: number;
  model: string;
  choices?: Array<{
    index: number;
    delta: ChatCompletionChunkDelta;
    finish_reason: string | null;
  }>;
  usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
  /**
   * Extension Nokker (opt-in `X-Nokker-Stream-Tokens: 1`, CLIENT-API.md §Streaming) : `reset` = vider le texte
   * reçu jusqu'ici AVANT d'appliquer le delta de ce chunk (l'appel modèle a fini en outils, ou chunk final) ;
   * `final` = ce chunk porte la réponse complète qui fait foi ; `thinking` = « réfléchit… » (`start` à l'envoi de l'appel au modèle, `end` au 1er
   * morceau visible ou à la fin de l'appel), chunk SANS delta, jamais le contenu de la réflexion.
   */
  nokker?: { reset?: boolean; final?: boolean; thinking?: { state: "start" | "end"; call_index: number } };
  /** Erreur du tour survenue après les en-têtes SSE (le noyau ne peut plus répondre en HTTP 500). */
  error?: { message?: string };
}

export interface ChatCompletion {
  id: string;
  object: "chat.completion";
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: { role: "assistant"; content: string };
    finish_reason: string;
  }>;
  usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
}

// ---------------------------------------------------------------------------
// Session de code locale (LOKKAL.md §7.4.1)
// ---------------------------------------------------------------------------

export interface CreateLocalSessionRequest {
  /** Dossier de travail ; doit être sous une racine déclarée du compose (403 sinon). */
  cwd: string;
  /** Reprise d'un fil local existant (alias de `thread_id` côté noyau depuis le 25.10 ; les deux, différents : 400). */
  resume?: string;
  thread_id?: string;
}

/** `POST /v1/local/sessions` → 201 `{thread_id, cwd}` ; `skills` quand le noyau lit les skills du dépôt (§7.21). */
export interface LocalSession {
  thread_id: string;
  cwd: string;
  /** Où le noyau monte `cwd` dans son bac à sable (`/workspace`), chaîne ; `null` : pas de montage (chemins déjà réels,
   * rien à traduire). Absent : noyau d'avant ce champ (le client suppose `/workspace`). */
  workspace?: string | null;
  /** Drapeau `local.project_skills` allumé seulement (sinon absent). */
  skills?: ProjectSkillsStatus;
}

/** Skills du dépôt d'une session (LOKKAL.md §7.21.3) : `untrusted` = invisibles tant que l'utilisateur ne fait pas
 * confiance à CE dossier et CETTE empreinte (`POST /v1/local/skills/trust`). */
export interface ProjectSkillsStatus {
  enabled: boolean;
  project: "absent" | "trusted" | "untrusted" | "invalid" | (string & {});
  /** Racine du dépôt (chemin réel côté noyau). */
  root: string;
  /** Empreinte de l'arbre `.nokker/skills` entier ; `null` sans arbre lisible. */
  sha256: string | null;
  count: number;
  notice: string | null;
}

/** `POST /v1/local/skills/trust` → 200. 409 : empreinte différente ; 404 : fil sans skills de dépôt (ou drapeau
 * éteint) ; 403 par la passerelle (jeton local seulement). */
export interface SkillsTrustResult {
  thread_id: string;
  root: string;
  sha256: string;
  trusted: true;
}

/** `GET /v1/local/sessions` → `{sessions: [{thread_id, cwd, title, last_turn_at, working, pending_approvals}]}` (§7.4.1).
 * Un noyau d'avant le 25.10 ne rend que `{thread_id, cwd}` : les autres champs sont facultatifs ici. */
export interface LocalSessionSummary {
  thread_id: string;
  cwd: string;
  /** Même champ que `LocalSession.workspace`. */
  workspace?: string | null;
  /** `null` avant le premier tour. */
  title?: string | null;
  /** ISO 8601 UTC, fin du dernier tour rangé ; `null` sans tour. */
  last_turn_at?: string | null;
  /** Un tour tourne ou attend dans la file du fil (une décision de carte en file compte). */
  working?: boolean;
  /** Cartes en attente du fil ET de ses sous-agents `<fil>/sa-…`. */
  pending_approvals?: number;
  /** Après un redémarrage du noyau (capacité `local_sessions_restore`, contrat provisoire de features) : `to_reopen` = session de
   * code dont le bac n'est PAS rouvert, ses outils sont refusés jusqu'à `POST /v1/local/sessions {cwd, thread_id}`. Absent : `open`. */
  state?: LocalSessionState;
}

export type LocalSessionState = "open" | "to_reopen";

/** `GET /v1/local/sessions` : `registry: "unreadable"` = le registre des sessions est illisible, tous les fils non rouverts sont sans outils. */
export type LocalRegistryState = "ok" | "unreadable";

/** Réponse (202) de `POST /v1/threads/{id}/cancel` : cartes en attente du fil et de ses `/sa-` retirées ; sous-agents
 * (fond et premier plan) arrêtés (`subagents_cancelled`, §7.22.4). */
export interface CancelResult {
  /** Accusé de réception : le noyau rend TOUJOURS l'id du fil (même sans tour en cours) ; les anciens mocks, un booléen. */
  cancelled: boolean | string;
  approvals_cancelled: number;
  /** Noyau du 01.11 (LOKKAL.md §7.4.4) : un tour TOURNAIT sur le fil au moment de la demande (un tour en file ne compte
   * pas) ; il finira par `turn.done {cancelled: true}`. Absent d'un noyau plus ancien. */
  running?: boolean;
  subagents_cancelled?: number;
}

/** `GET /v1/speech` (tts allumée avec un fournisseur) : la lecture à voix haute d'une réponse est disponible ; 404
 * sinon. Contrat validé le 03.11.2026 (noyau p2/tts-stream). */
export interface SpeechCapability {
  available: boolean;
  /** Pourquoi la lecture n'est pas disponible (réponse 200 avec `available: false`) : `terms_outdated` = conditions à réaccepter. */
  reason?: "terms_outdated" | (string & {});
  /** Plafond du texte lu, après nettoyage (`tts.web_max_chars`) : au-delà, 413 `too_long`. */
  max_chars: number;
  /** Format du flux de `POST …/speech` : `audio/mpeg` (lu par MediaSource pendant qu'il arrive). */
  format: string;
}

/** `GET /healthz` — champs optionnels annoncés par le serveur. */
export interface Healthz {
  status?: string;
  version?: string;
  /** Version minimale du client acceptée par le serveur (semver). */
  min_client_version?: string;
  /** Mock de dev uniquement. */
  mock?: boolean;
  [k: string]: unknown;
}

// ---------------------------------------------------------------------------
// Route locale d'appel d'outil (PROPOSÉE au noyau, nom susceptible de changer : voir LOCAL_TOOL_CALL_PATH)
// ---------------------------------------------------------------------------

export type LocalToolName =
  | "checkpoint_list"
  | "checkpoint_diff"
  | "checkpoint_create"
  | "checkpoint_restore"
  | "skill_list"
  | "skill_view"
  | "todo"
  /** Mémoire du projet (§7.11.7) : drapeau `local.project_memory` allumé seulement (sinon 403). */
  | "memory"
  /** Sous-agents en arrière-plan (§7.22.3) : sans `wait_s` hors tour (400 sinon). */
  | "delegate_status"
  /** §7.22.4 — dans la liste blanche du noyau depuis 03c3164 ; un noyau plus ancien répond 403 (l'appelant replie sur l'annulation du fil). */
  | "delegate_cancel"
  /** Diagnostics de langage (lot 13, LOKKAL-LSP.md) : `{paths?, severity?}`, lecture ; drapeau `local.lsp.enabled`, sinon 403. */
  | "lsp_diagnostics";

export interface LocalToolCallRequest {
  thread_id: string;
  name: LocalToolName;
  arguments: Record<string, unknown>;
}

/** 200 : outil exécuté. `content` est une chaîne (JSON pour les outils structurés, texte pour `checkpoint_diff`,
 * Markdown pour `skill_view`). */
export interface LocalToolResult {
  content: string;
  is_error: boolean;
  /** Refus d'office (noyau du 01.11, LOKKAL.md §7.4.2) : `plan_mode`, `deny_rule`, `hardline`, `no_code_session`. */
  reason?: string;
  /** Outil de points de retour (noyau du 01.11, §7.4.7) : `{hash: reason_code}` de chaque point nommé dans `content`
   * (hash complet d'une liste, `restored_to` et `snapshot` d'une restauration). Absent d'un noyau plus ancien. */
  reason_codes?: Record<string, CheckpointReasonCode>;
}

/** 202 : l'effet exige une carte ; le résultat arrivera dans un événement `tool.result` (champ `approval_id`). */
export interface LocalToolPending {
  approval_id: string;
}

export type LocalToolOutcome = LocalToolResult | LocalToolPending;

export interface CheckpointInfo {
  hash: string;
  short_hash: string;
  timestamp: string;
  reason: string;
  files_changed: number;
  insertions?: number;
  deletions?: number;
  /** Tour qui a pris le point (§7.4.7, depuis le 25.10) : absents si le lien n'est pas connu (point d'avant, d'un autre
   * programme, ou noyau plus ancien) — jamais inventés. */
  thread_id?: string;
  turn_index?: number;
  /** Outil avant lequel la photo a été prise (`patch`, `checkpoint_create`, `checkpoint_restore`…). */
  tool?: string;
}

/** Code STABLE de la raison d'un point de retour (noyau du 01.11) : `before_<outil>` (`before_terminal`,
 * `before_write_file`…), `before_rollback`, `manual`, `auto`, `session_start`, `other`. Le texte (`reason`) reste celui du
 * noyau, en français : le client affiche la raison d'après le code. */
export type CheckpointReasonCode = "before_rollback" | "manual" | "auto" | "session_start" | "other" | `before_${string}` | (string & {});

/** Point de retour nouveau (§7.4.7) : avant un outil non READ, `checkpoint_create`, point « avant retour ». */
export interface CheckpointCreatedEvent {
  type: "checkpoint.created";
  thread_id: string;
  turn_index: number;
  hash: string;
  tool: string;
  /** Noyau du 01.11 ; absent d'un noyau plus ancien. */
  reason_code?: CheckpointReasonCode;
}

/** `content` de `checkpoint_diff`. */
export interface CheckpointDiff {
  stat?: string;
  diff?: string;
  message?: string;
}

/** `content` de `todo` (lecture seule). */
export interface TodoResult {
  todos: TodoItem[];
  revision?: number;
  summary?: { total: number; pending: number; in_progress: number; completed: number; cancelled: number };
}

export interface CheckpointRestoreResult {
  success: boolean;
  restored_files: string[];
  skipped_user_edits: string[];
  error?: string;
}

/** `checkpoint_restore {hash, file}` (un fichier) : `{success, restored_to, reason?, directory?, file}` ; fichier ABSENT
 * du point (créé depuis, noyau du 25.10) : supprimé après un point « avant retour » vérifié — `deleted` (faux s'il
 * était déjà absent) et `snapshot` (le point « avant retour », d'où le faire revenir). */
export interface CheckpointFileRestoreResult {
  success: boolean;
  restored_to?: string;
  reason?: string;
  directory?: string;
  file?: string;
  deleted?: boolean;
  snapshot?: string;
  message?: string;
  error?: string;
}

export interface SkillInfo {
  name: string;
  category: string;
  description: string;
  source: string;
}

export interface TodoItem {
  id: string;
  content: string;
  status: "pending" | "in_progress" | "completed" | "cancelled";
}

// ---------------------------------------------------------------------------
// Mémoire de projet (LOKKAL.md §7.11.7) : outil `memory {action: list|view|forget, name?}` par la route d'appel d'outil
// ---------------------------------------------------------------------------

export interface ProjectMemoryNote {
  name: string;
  kind: "rule" | "feedback" | "fact" | (string & {});
  scope: "project" | "user" | (string & {});
  title: string;
  /** `fil#tour` d'où vient la note. */
  origin?: string;
  derived_from?: "user" | "repo" | "agent" | (string & {});
  created?: string;
  links?: string[];
  locality?: string;
  /** Dans le noyau du message système (sinon rappelée par pertinence). */
  in_core?: boolean;
}

export interface ProjectMemorySection {
  name: string;
  title: string;
  in_core: boolean;
}

/** `memory {action: "list"}`. `project` : `null` sur un fil sans session de code. */
export interface ProjectMemoryList {
  project: string | null;
  notes: ProjectMemoryNote[];
  sources: { path: string; sections: ProjectMemorySection[] }[];
}

/** `memory {action: "view"}` : une note apprise (`text` en plus), ou une section d'un fichier d'instructions (`source`). */
export type ProjectMemoryView = (ProjectMemoryNote & { text: string }) | { name: string; source: string; title: string; text: string };

// ---------------------------------------------------------------------------
// Sous-agents en arrière-plan (LOKKAL.md §7.22.3) : `delegate_status` par la route d'appel d'outil
// ---------------------------------------------------------------------------

/** Vue d'un enfant : en cours (`queued|running|stopping`, `last_tool`) ou fini (résultat complet d'un `delegate`). */
export interface SubagentView {
  child_id: string;
  thread_id: string;
  task_index: number;
  goal: string;
  elapsed_s: number;
  status: "queued" | "running" | "stopping" | SubagentStatus;
  last_tool?: string;
  exit_reason?: string;
  summary?: string;
  error?: string;
  worktree?: { path: string; branch: string; commits?: number; dirty?: boolean; kept?: boolean; note?: string };
  isolated?: boolean;
  note?: string;
  tokens?: number;
  /** Montant en CHF (comptes du ledger du noyau). */
  cost?: number;
}

export interface DelegateStatusResult {
  children: SubagentView[];
  running: number;
  finished: number;
  unknown?: string[];
}

export interface DelegateCancelResult {
  cancelled: string[];
  unknown?: string[];
}

// -- Objectif persistant du noyau (docs/OUTCOMES-GOAL.md du noyau, drapeau `goals_enabled`) --------------------------

/** Statut d'un objectif tenu par le noyau. */
export type KernelGoalStatus = "draft" | "active" | "done" | "budget" | "blocked" | "stopped";

/** Note du correcteur (`Grade.to_json`). */
export interface KernelGoalGrade {
  total: number;
  max: number;
  need: number;
  passed: boolean;
  scores?: { id: string; score: number; justification?: string }[];
}

/** `GET|POST /v1/threads/{id}/goal` → `{goal}` (champs utiles au client ; le noyau en rend d'autres). */
export interface KernelGoal {
  id: string;
  text: string;
  status: KernelGoalStatus;
  driver: "kernel" | "client";
  mode?: "goal" | "task";
  stop_reason?: string;
  budget?: Record<string, unknown>;
  spent?: { tokens?: number; turns?: number; auto_turns?: number; [k: string]: unknown };
  gradings?: number;
  last_grade?: KernelGoalGrade | null;
  rubric?: { id: string; text: string }[] | null;
}

export interface SetKernelGoalRequest {
  text: string;
  criteria?: string[];
  driver?: "kernel" | "client";
  mode?: "goal" | "task";
  budget?: Record<string, unknown>;
}
