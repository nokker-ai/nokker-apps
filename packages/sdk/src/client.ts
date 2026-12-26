/**
 * Client HTTP typé du contrat Nokker (CLIENT-API.md). Aucune dépendance au DOM : `fetch` est
 * injecté (par défaut `globalThis.fetch`, présent sous Node ≥ 18, dans tout navigateur et sous
 * React Native ≥ 0.71) — ça permet aussi de brancher un mock en test sans serveur réel.
 */
import type { AtelierCode, AtelierScriptAction, AtelierScriptView, TaskCodeSnapshot } from "./atelier.js";
import { SDK_VERSION } from "./version.js";
import { BUBBLE_KINDS } from "./bubbles.js";
import type { FetchLike, RequestInitLike, ResponseLike } from "./events.js";
import { subscribeEvents, type EventSubscription } from "./events.js";
import { decodeUtf8Stream, parseJsonData, parseSSEFrames } from "./sse.js";
import type {
  Approval,
  ApprovalDecisionRequest,
  AutoReviewRollbackResult,
  SpeechCapability,
  Challenge,
  ChatCompletion,
  ChatAttachment,
  ChatCompletionChunk,
  ChatMessage,
  ConfirmDeviceRequest,
  CreateLocalSessionRequest,
  CreateSessionRequest,
  CancelResult,
  Healthz,
  LocalApprovalDecision,
  LocalApprovalChallenge,
  WebAuthnApprovalDecision,
  LocalToolName,
  LocalCostTotals,
  LocalMemoryStatus,
  LocalToolOutcome,
  LocalApprovalResult,
  LocalSession,
  LocalRegistryState,
  LocalSessionSummary,
  ProjectSkillsStatus,
  SkillsTrustResult,
  Device,
  EnrollDeviceRequest,
  NokkerEvent,
  SessionToken,
  KernelGoal,
  SetKernelGoalRequest,
  SshSessionView,
} from "./types.js";
import type {
  AcceptInvitationRequest,
  AcceptInvitationResult,
  ConnectorCard,
  ConnectorKind,
  ConnectorsListing,
  ConnectorTestResult,
  EmailLoginResult,
  EmailLoginStart,
  EmailLoginVerifyRequest,
  InvitationInfo,
  PutConnectorRequest,
  TelegramPairing,
  TermsDocument,
} from "./onboarding.js";
import type {
  AccountDeleteResult,
  AccountExport,
  AccountExportFile,
  AccountConsentResult,
  AccountInfo,
  AccountLang,
  CurrentTerms,
  TermsAcceptResult,
  AccountUsage,
  BillingStatus,
  VoucherCheck,
} from "./account.js";
import type { LocalProcess, LocalSecrets } from "./local-machine.js";
import type { AccountModels, AccountModelTestRequest, AccountModelTestResult, PutAccountModelsRequest } from "./account-models.js";
import type { Capabilities } from "./capabilities.js";
import type { ImportReport, ImportSource } from "./importers.js";
import type { LongMemory, LongNoteInput, LongNoteResult, LongScope } from "./longmemory.js";
import type { ApprovalSuggestions, ImportedMemoryEntry, JournalEntry, LearnedSkill, LearnedSkillDetail, PendingNote, PendingStatus, SkillRevertResult } from "./learning.js";
import type { PackDetail, PackInstallResult, PackRemoveResult, PackSummary } from "./packs.js";
import type { PageLocalityResult, PublishPageResult, UnpublishPageResult } from "./pages.js";
import type { AddSiteRequest, SealedValue, SiteCard, SiteRequest, SitesListing } from "./sites.js";
import type { OAuthStartRequest, OAuthStartResult, PickedFile, PickerGrant } from "./connectors-oauth.js";
import type { ConnectorLevel, ConnectorsMultiListing, CreateConnectorRequest, GrantResult, MultiConnector, PatchConnectorRequest } from "./connectors-multi.js";
import type { LocalConnectorsListing, LocalMailCard, PutLocalMailRequest } from "./local-connectors.js";
import type { AccordDevice, AccordStatus } from "./accord.js";
import type { AccessScope, AccessSession, SessionCode, SessionExchange } from "./session-code.js";
import type { LocalMirrorPage, LocalMirrorProject, LocalMirrorStatus, MirrorSpace, QuarantinedNote } from "./mirror.js";
import type { AlertSource, AlertSourceSecret, BriefDelivery, Incident, IncidentState, PlanCard, PlanCardDetail, PlanCardInput, PlanContext, PlanProposal } from "./ops.js";
import type {
  MyInvitation,
  Project,
  ProjectAgentEntry,
  ProjectAuditEvent,
  ProjectBudgetCap,
  ProjectBudgetView,
  ProjectEntry,
  ProjectInvitation,
  ProjectMember,
  ProjectNote,
  ProjectRole,
  ProjectRules,
  ProjectSkill,
} from "./team.js";
import type {
  OidcCallbackRequest,
  OidcCallbackResult,
  OidcStart,
  OidcStartRequest,
  SsoAuditEvent,
  SsoBinding,
  SsoBindingInput,
  SsoConnection,
  SsoConnectionInput,
  SsoDomain,
} from "./sso.js";
import type { HomeScenarios, Zone, ZoneEventRequest, ZoneEventResult } from "./zones.js";
import type { DeviceCaps, DeviceError, DeviceItem } from "./device.js";
import type { EgressHosts } from "./egress.js";
import type { RedactionMeta, RedactRules } from "./redact.js";
import type { PhoneInfo, PhoneRegisterRequest, PhoneRegistered, PhoneTaskLog } from "./node.js";
import type { DeckView, ThreadSearch, LinkApproveResult, LinkDecision, LinkedMachines, RenamedMachine, LinkPending, RemoteApproval, RemoteDecision, RemoteDecisionProof } from "./link.js";
import type {
  LocalLinkStart,
  LocalLinkRemoved,
  LocalLinkStatus,
  LocalModelTestRequest,
  LocalModelTestResult,
  LocalSetup,
  PutLocalModelsRequest,
} from "./local-setup.js";
import type { Household, HouseholdApproval, HouseholdAttestation, HouseholdConsentRecord, HouseholdConsentText, HouseholdInvitation, HouseholdMember, HouseholdNote, HouseholdPolicy, HouseholdProfile, HouseholdQuarantined, ReceivedHouseholdInvitation } from "./household.js";
import type { PatchThreadRequest, ThreadTier, ThreadTierResult } from "./bubbles.js";
import type { CodeCredential, CodeSession, CodeSessionClosed, CodeSessionCreate, CodeSessionList, CodeSkillsTrusted, CodeToolName } from "./code-sessions.js";
import type { PermissionMode } from "./permissions.js";
import type { SessionModeState } from "./session-mode.js";
import type { CameraThumb, CameraWatchResult } from "./camera.js";
import type { GlanceClaim, GlanceDevice, GlanceOffer, GlanceSurface, GlanceView } from "./glance.js";
import type { HouseMessagesPage, HousePostResult, HouseView } from "./house.js";
import type { PresenceView } from "./presence.js";
import type { Persona, PersonaCatalog, PersonaPreviewRequest, PutPersonaRequest, TimedSpeech } from "./persona.js";
import type { NinaLiveSession, NinaLiveUsage } from "./ninaLive.js";
import type { GuideAnswer, GuideTurn, GuideView } from "./guide.js";
import type { FirstStepResult, FirstStepsView } from "./firststeps.js";
import type { FolderRun, FolderRunCreate, FolderRunSummary } from "./folder.js";
import type { BudgetInput, BudgetLine, BudgetsView, MandateDetail, MandateVerification, PayCard, PayMethod, LocalPasskey, LocalPasskeyOptions, LocalPasskeyRegistration, OwnCard, OwnCardInput, PayBalance, PayLink, PayLinkPerson, PayMethodProof, PayMethodView, ThreeDSPending } from "./payments.js";
import type { ConsolidationOpUndo, ConsolidationReport, ConsolidationRun, ConsolidationRunUndo, ConsolidationSettings } from "./consolidation.js";
import type {
  Agent,
  AgentRun,
  AgentRunPage,
  PatchAgentRequest,
  Bubble,
  OfferedFile,
  MachineFile,
  MachineUpload,
  CreateAgentRequest,
  KnownUser,
  BubbleActionResult,
  BubbleKind,
  CreateBubbleRequest,
  PageLink,
  PatchBubbleRequest,
  Preview,
  SessionMessageRequest,
  SessionMessageResult,
  ShareRequest,
  Thread,
  ThreadView,
  TransferMode,
  TransferResult,
} from "./bubbles.js";
import type { BrowserSessionStatus, BrowserSessionView, BrowserTakeover } from "./browser-live.js";
import type { GlanceHousehold, GlanceHouseholdRead } from "./household-wall.js";
import type { KioskView } from "./kiosk.js";

/** Le morceau de `XMLHttpRequest` utilisé pour la progression d'un dépôt (le SDK n'embarque pas la bibliothèque DOM). */
interface MinimalXhr {
  open(method: string, url: string): void;
  setRequestHeader(k: string, v: string): void;
  upload: { onprogress: ((e: { lengthComputable: boolean; loaded: number; total: number }) => void) | null };
  onerror: (() => void) | null;
  onload: (() => void) | null;
  status: number;
  responseText: string;
  send(body: unknown): void;
}

/** `Retry-After` in seconds when the server sent the numeric form. */
function retryAfterOf(res: ResponseLike): number | null {
  const v = res.headers?.get("retry-after");
  if (!v || !/^\d+$/.test(v.trim())) return null;
  return Number(v.trim());
}

export class NokkerApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body: unknown,
    /** `Retry-After` of a 429/503, in seconds (only the numeric form), `null` when absent. */
    public readonly retryAfterS: number | null = null,
  ) {
    super(message);
    this.name = "NokkerApiError";
  }

  /** Message d'erreur du serveur (`{"error": {"message"}}`), sinon le message HTTP. */
  get serverMessage(): string {
    const m = (this.body as { error?: { message?: unknown } } | undefined)?.error?.message;
    return typeof m === "string" ? m : this.message;
  }

  /** Code d'erreur machine : `{error: "<code>"}` (chaîne) ou `{error: {code}}`. */
  get code(): string | undefined {
    const e = (this.body as { error?: unknown } | undefined)?.error;
    if (typeof e === "string") return e;
    const c = (e as { code?: unknown } | null | undefined)?.code;
    return typeof c === "string" ? c : undefined;
  }

  /** 403 `approval_required` (FILE-LOCAL.md §2) : identifiant de la carte de sortie qui attend l'accord sur la machine. */
  get approvalId(): string | undefined {
    const e = (this.body as { error?: unknown; approval_id?: unknown } | undefined);
    const v = (e?.error as { approval_id?: unknown } | undefined)?.approval_id ?? e?.approval_id;
    return typeof v === "string" ? v : undefined;
  }

  /** 429 `export_limit` : instant ISO où une nouvelle demande sera acceptée. */
  get retryAt(): string | undefined {
    const r = (this.body as { retry_at?: unknown } | undefined)?.retry_at;
    return typeof r === "string" ? r : undefined;
  }

  /** 409 `if_version` périmé : version courante de la bulle (noyau §8), pour rejouer le PATCH. */
  get currentVersion(): number | undefined {
    const v = (this.body as { error?: { current_version?: unknown } } | undefined)?.error?.current_version;
    return typeof v === "number" ? v : undefined;
  }
}

export interface NokkerClientOptions {
  baseUrl: string;
  /** Jeton de session (`Authorization: Bearer <...>`). Peut être mis à jour après `/v1/sessions`. */
  token?: string;
  fetchImpl?: FetchLike;
  userAgent?: string;
  /** Kinds de bulle que ce client sait afficher (`X-Nokker-Kinds`) ; tous ceux du SDK par défaut. */
  kinds?: readonly string[];
  /** Surface du client, posée sur les appels de chat (`X-Nokker-Surface`) : le noyau la range dans le bloc [Environnement]
   * du tour (ligne « Canal »). Valeur fixe par client : `web`, `pwa`, `cli`, `vscode`, `acp`. Absente : en-tête omis. */
  surface?: ClientSurface;
  /** Étiquette d'un client NON HUMAIN (`cli-run` : `nokker -p`, scripts, bancs), posée en `X-Nokker-Client` : le noyau y reconnaît un fil d'automate à la création
   * (champ `automate` du fil). Absente pour tout client interactif : ses fils sont des conversations humaines. */
  clientLabel?: string;
  /** Langue de la personne, posée en `Accept-Language` (clients hors navigateur : un navigateur l'envoie déjà) : sans
   * elle le noyau retombe sur le français. Une fonction est relue à chaque appel (la langue peut changer en cours de route). */
  language?: string | (() => string | undefined);
  /** Langue réellement AFFICHÉE par l'interface, posée en `X-Nokker-Lang` (2 lettres) sur toutes les requêtes : le noyau la prend pour
   * parler dans la langue de l'écran tant que le compte n'a pas choisi la sienne (`lang_is_default`). Une fonction est relue à chaque appel. */
  uiLang?: string | (() => string | undefined);
}

/** Vrai dans un navigateur quand `baseUrl` est une adresse absolue d'une AUTRE origine que la page (hors navigateur : faux). */
export function isCrossOrigin(baseUrl: string | undefined, here: string | undefined = (globalThis as { location?: { origin?: string } }).location?.origin): boolean {
  if (!baseUrl || !here || !/^https?:\/\//i.test(baseUrl)) return false;
  try {
    return new URL(baseUrl).origin !== here;
  } catch {
    return false;
  }
}

export type ClientSurface = "web" | "pwa" | "cli" | "vscode" | "acp";

/** Langue de base seulement : `en_US.UTF-8` → `en`, `fr-CH` → `fr`, `de_DE@euro` → `de` ; `C`/`POSIX`/vide/illisible → `en`. */
export function acceptLanguageOf(raw: string): string {
  const m = /^([A-Za-z]{2,3})(?:[-_.@]|$)/.exec(raw.trim());
  return m && !/^(c|posix)$/i.test(m[1]!) ? m[1]!.toLowerCase() : "en";
}

function defaultFetch(): FetchLike {
  const g = globalThis as unknown as { fetch?: FetchLike };
  if (!g.fetch) {
    throw new Error(
      "Aucun fetch global disponible — passer `fetchImpl` explicitement (Node < 18, ou runtime RN sans polyfill).",
    );
  }
  // Lié à globalThis : `this.fetchImpl(...)` appellerait sinon le fetch du navigateur avec `this` = client
  // (« Illegal invocation » dans Chrome).
  return g.fetch.bind(globalThis);
}

export class NokkerClient {
  private baseUrl: string;
  private token: string | undefined;
  private fetchImpl: FetchLike;
  private userAgent: string | undefined;
  private kinds: readonly string[] | undefined;
  private surface: ClientSurface | undefined;
  private clientLabel: string | undefined;
  /** Le client parle à une autre origine que la page (navigateur) : pas d'en-tête personnalisé hors chat (pré-vol CORS). */
  private crossOrigin = false;
  private language: string | (() => string | undefined) | undefined;
  private uiLang: string | (() => string | undefined) | undefined;

  constructor(opts: NokkerClientOptions) {
    this.baseUrl = opts.baseUrl.replace(/\/+$/, "");
    this.token = opts.token;
    this.fetchImpl = opts.fetchImpl ?? defaultFetch();
    // Dans un navigateur, « User-Agent » n'est pas un en-tête qu'on pose (Chromium le laisse passer et déclenche une requête de pré-vérification CORS,
    // Safari l'ignore) : le navigateur envoie le sien. Ailleurs (CLI, VS Code, Node) le SDK se nomme.
    this.userAgent = opts.userAgent ?? (typeof (globalThis as { window?: unknown }).window === "undefined" ? `nokker-sdk/${SDK_VERSION}` : undefined);
    this.surface = opts.surface;
    this.clientLabel = opts.clientLabel;
    this.crossOrigin = isCrossOrigin(opts.baseUrl);
    this.kinds = opts.kinds;
    this.language = opts.language;
    this.uiLang = opts.uiLang;
  }

  setToken(token: string): void {
    this.token = token;
  }

  private headers(extra?: Record<string, string>): Record<string, string> {
    const h: Record<string, string> = { ...extra };
    if (this.token) h.Authorization = `Bearer ${this.token}`;
    if (this.userAgent) h["User-Agent"] = this.userAgent;
    const lang = typeof this.language === "function" ? this.language() : this.language;
    if (lang && !h["Accept-Language"]) h["Accept-Language"] = acceptLanguageOf(lang);
    // Surface du client (web | pwa | cli | vscode | acp) sur TOUTES les requêtes de MÊME ORIGINE : sans elle le noyau traite
    // l'appelant comme un script (règle de notification des fins de session). Vers une AUTRE origine (passerelle d'une machine
    // liée) un en-tête de plus coûte un pré-vol CORS par route : seul le chat la pose (streamChatCompletion), comme avant.
    if (this.surface && !this.crossOrigin && !h["X-Nokker-Surface"]) h["X-Nokker-Surface"] = this.surface;
    if (this.clientLabel && !this.crossOrigin && !h["X-Nokker-Client"]) h["X-Nokker-Client"] = this.clientLabel;
    const ui = typeof this.uiLang === "function" ? this.uiLang() : this.uiLang;
    const code = (ui ?? "").trim().slice(0, 2).toLowerCase();
    if (/^[a-z]{2}$/.test(code) && !h["X-Nokker-Lang"]) h["X-Nokker-Lang"] = code;
    return h;
  }

  /** Les kinds de bulle que ce client sait afficher (`X-Nokker-Kinds`) : sur le flux d'événements et les lectures de fil / de bulles. */
  private kindsHeader(): Record<string, string> {
    return { "X-Nokker-Kinds": (this.kinds ?? BUBBLE_KINDS).join(",") };
  }

  // -- Fichiers proposés (core docs/FILE-OFFER.md §4) ---------------------------------

  /** `GET /v1/files` : les fichiers vivants du compte. */
  async listFiles(): Promise<OfferedFile[]> {
    const r = await this.request<{ files: OfferedFile[] } | OfferedFile[]>("/v1/files");
    return Array.isArray(r) ? r : r.files;
  }

  /** `GET /v1/files/{id}` AVEC l'en-tête d'auth (une balise `<a download>` ne l'enverrait pas) : le web en fait une URL `blob:`. 404 : pas à toi ; 410 : expiré. */
  async getFile(id: string): Promise<Blob> {
    const res = await this.fetchImpl(`${this.baseUrl}/v1/files/${encodeURIComponent(id)}`, { headers: this.headers() });
    if (!res.ok) throw new NokkerApiError(`fichier ${id.slice(0, 8)} → ${res.status}`, res.status, undefined);
    return await (res as unknown as Response).blob();
  }

  /** `POST /v1/files/{id}/link` : lien SIGNÉ valable 2 minutes, pour un navigateur qui ne peut pas poser l'en-tête (iOS, `<a download>`). */
  async fileLink(id: string): Promise<{ url: string; expires_in: number }> {
    // Le noyau rend `{path, expires_in}` (nokker/files/service.py Files.link) ; `url` absolu reconstruit ici. Lire `url` seul donnait
    // `undefined` → navigation vers « /undefined » sur iOS (06.12).
    const r = await this.request<{ path?: string; url?: string; expires_in: number }>(`/v1/files/${encodeURIComponent(id)}/link`, { method: "POST" });
    const url = this.resolveUrl(r.path ?? r.url);
    if (!url) throw new NokkerApiError("lien de fichier sans chemin", 502, undefined);
    return { url, expires_in: r.expires_in };
  }

  /** `DELETE /v1/files/{id}` : le propriétaire supprime. */
  async deleteFile(id: string): Promise<void> {
    await this.request<unknown>(`/v1/files/${encodeURIComponent(id)}`, { method: "DELETE" });
  }


  // -- Fichiers de la machine (FILE-LOCAL.md) : `machineId` null = le noyau de la machine lui-même (même origine, jamais de carte),
  //    sinon la passerelle de nokker.ai vers la machine `mc_…` (carte de sortie au premier GET). ----------

  private machineFilesBase(machineId: string | null): string {
    return machineId ? `/v1/link/machines/${encodeURIComponent(machineId)}` : "/v1/local";
  }

  /** `GET …/files` : les fichiers vivants offerts par la machine. */
  async listMachineFiles(machineId: string | null): Promise<MachineFile[]> {
    const r = await this.request<{ files: MachineFile[] } | MachineFile[]>(`${this.machineFilesBase(machineId)}/files`);
    return Array.isArray(r) ? r : r.files;
  }

  /** `GET …/files/{id}` avec l'en-tête d'auth. 403 `approval_required` (`approvalId`) : la carte attend l'accord ; 410 `file_changed` / expiré ;
   * 404 pas à toi ; 502 machine hors ligne. */
  async getMachineFile(machineId: string | null, id: string): Promise<Blob> {
    const res = await this.fetchImpl(`${this.baseUrl}${this.machineFilesBase(machineId)}/files/${encodeURIComponent(id)}`, { headers: this.headers() });
    if (!res.ok) {
      let body: unknown;
      try {
        body = JSON.parse(await readAllText(res));
      } catch {
        body = undefined;
      }
      throw new NokkerApiError(`fichier ${id.slice(0, 8)} → ${res.status}`, res.status, body);
    }
    return await (res as unknown as Response).blob();
  }

  /** `POST …/files/{id}/link` : lien SIGNÉ de 2 minutes (iOS). Mêmes erreurs que `getMachineFile`. */
  async machineFileLink(machineId: string | null, id: string): Promise<{ url: string; expires_in: number }> {
    const r = await this.request<{ path?: string; url?: string; expires_in: number }>(`${this.machineFilesBase(machineId)}/files/${encodeURIComponent(id)}/link`, { method: "POST" });
    const url = this.resolveUrl(r.path ?? r.url);
    if (!url) throw new NokkerApiError("lien de fichier sans chemin", 502, undefined);
    return { url, expires_in: r.expires_in };
  }

  /** `DELETE …/files/{id}`. */
  async deleteMachineFile(machineId: string | null, id: string): Promise<void> {
    await this.request<unknown>(`${this.machineFilesBase(machineId)}/files/${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  /** `POST …/uploads` (multipart, champ `file`, + `thread_id`) : dépose un fichier pour Nina sur la machine. 413 trop gros (`size`), 415 type refusé,
   * 409 `local_files_quota`, 502 machine hors ligne. `onProgress(0..1)` quand le navigateur sait le dire (XMLHttpRequest). */
  async uploadMachineFile(machineId: string | null, file: Blob, name: string, threadId?: string, onProgress?: (done: number) => void): Promise<MachineUpload> {
    const form = new FormData();
    form.append("file", file, name);
    if (threadId) form.append("thread_id", threadId);
    const url = `${this.baseUrl}${this.machineFilesBase(machineId)}/uploads`;
    const headers = this.headers();
    delete headers["Content-Type"];
    const Xhr = (globalThis as { XMLHttpRequest?: new () => MinimalXhr }).XMLHttpRequest;
    if (Xhr && onProgress) {
      return await new Promise<MachineUpload>((resolve, reject) => {
        const x = new Xhr();
        x.open("POST", url);
        for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v);
        x.upload.onprogress = (e: { lengthComputable: boolean; loaded: number; total: number }) => e.lengthComputable && onProgress(e.loaded / e.total);
        x.onerror = () => reject(new NokkerApiError("envoi interrompu", 0, undefined));
        x.onload = () => {
          let body: unknown;
          try {
            body = JSON.parse(x.responseText);
          } catch {
            body = undefined;
          }
          if (x.status >= 200 && x.status < 300) resolve(body as MachineUpload);
          else reject(new NokkerApiError(`dépôt → ${x.status}`, x.status, body));
        };
        x.send(form);
      });
    }
    const res = await this.fetchImpl(url, { method: "POST", headers, body: form as unknown as string });
    const text = await readAllText(res);
    let body: unknown;
    try {
      body = text ? JSON.parse(text) : undefined;
    } catch {
      body = undefined;
    }
    if (!res.ok) throw new NokkerApiError(`dépôt → ${res.status}`, res.status, body);
    return body as MachineUpload;
  }

  private async request<T>(path: string, init: RequestInitLike = {}): Promise<T> {
    const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
      ...init,
      headers: { ...this.headers(init.headers), ...(init.body ? { "Content-Type": "application/json" } : {}) },
    });
    const bodyText = await readAllText(res);
    let parsed: unknown = undefined;
    if (bodyText) {
      try {
        parsed = JSON.parse(bodyText);
      } catch {
        parsed = bodyText;
      }
    }
    if (!res.ok) {
      throw new NokkerApiError(`${path} → ${res.status}`, res.status, parsed, retryAfterOf(res));
    }
    return parsed as T;
  }

  // -- Sessions / appareils ------------------------------------------------

  async createSession(req: CreateSessionRequest): Promise<SessionToken> {
    const token = await this.request<SessionToken>("/v1/sessions", { method: "POST", body: JSON.stringify(req) });
    this.token = token.token;
    return token;
  }

  async enrollDevice(req: EnrollDeviceRequest): Promise<Device> {
    return this.request<Device>("/v1/devices", { method: "POST", body: JSON.stringify(req) });
  }

  /** `POST /v1/devices/{id}/cosign/challenge` (APPROVALS.md §3.1ter, chemin A) : défi de co-signature d'un appareil `pending` du
   * compte, demandé par la SESSION du compte pour l'appareil FORT qui va signer (`approver_device_id`). 120 s, usage unique. */
  async cosignChallenge(newDeviceId: string, approverDeviceId: string): Promise<{ challenge: string; nonce: string; exp: number }> {
    return this.request(`/v1/devices/${encodeURIComponent(newDeviceId)}/cosign/challenge`, {
      method: "POST",
      body: JSON.stringify({ approver_device_id: approverDeviceId }),
    });
  }

  /** `POST /v1/devices/{id}/cosign` : l'appareil fort signe (WebAuthn UV, `SHA-256(challenge + ".cosign")`) ; l'appareil devient
   * décideur (`approved_via` = `device:<approbateur>`). 403 `strong_device_required` si l'approbateur n'est pas fort. */
  async cosignDevice(newDeviceId: string, req: { approver_device_id: string; challenge: string; webauthn: { client_data_json: string; authenticator_data: string; signature: string } }): Promise<Device> {
    return this.request<Device>(`/v1/devices/${encodeURIComponent(newDeviceId)}/cosign`, { method: "POST", body: JSON.stringify(req) });
  }

  /** `POST /v1/devices/{id}/confirm` (APPROVALS.md §3.1) — confirme un appareil `pending` par TOTP
   * déjà enrôlé côté serveur (alternative à `python -m nokker devices approve <code>` sur l'hôte). */
  async confirmDevice(deviceId: string, req: ConfirmDeviceRequest): Promise<Device> {
    return this.request<Device>(`/v1/devices/${encodeURIComponent(deviceId)}/confirm`, {
      method: "POST",
      body: JSON.stringify(req),
    });
  }

  /** `POST /v1/devices/{id}/session-challenge` (APPROVALS.md §3.6) — ROUTE RÉELLE du noyau depuis
   * le 18.10.2026 (plus une extension du mock) : aucune identité requise, c'est ce défi signé qui en
   * établit une. */
  async requestSessionChallenge(deviceId: string): Promise<Challenge> {
    return this.request<Challenge>(`/v1/devices/${encodeURIComponent(deviceId)}/session-challenge`, { method: "POST" });
  }

  /** @deprecated renommée `requestSessionChallenge` — la route est désormais réelle côté noyau
   * (APPROVALS.md §3.6), ce n'est plus une extension du mock. Alias gardé pour ne pas casser un
   * appelant existant. */
  async requestSessionChallengeMockExtension(deviceId: string): Promise<Challenge> {
    return this.requestSessionChallenge(deviceId);
  }

  /** HORS CONTRAT, mock uniquement : jeton de démo sans appareil (navigateur hors contexte sécurisé,
   * où ni WebCrypto ni WebAuthn n'existent). Le noyau réel n'a pas — et ne doit pas avoir — cette route. */
  async demoSessionMockExtension(): Promise<SessionToken> {
    const token = await this.request<SessionToken>("/v1/dev/demo-session", { method: "POST" });
    this.token = token.token;
    return token;
  }

  /** `GET /healthz` (sans jeton). */
  async healthz(signal?: AbortSignal): Promise<Healthz> {
    return this.request<Healthz>("/healthz", signal ? { signal } : {});
  }

  // -- Session de code locale (LOKKAL.md §7.4) ------------------------------------------

  /** `POST /v1/local/sessions` — 403 si `cwd` n'est pas sous une racine déclarée. `resume` reprend un fil. */
  async createLocalSession(req: CreateLocalSessionRequest): Promise<LocalSession> {
    return this.request<LocalSession>("/v1/local/sessions", { method: "POST", body: JSON.stringify(req) });
  }

  /** Sessions ouvertes ET racines où une session peut s'ouvrir (`roots`, noyau 0bb77d3 ; absent avant : `[]`). Le web
   * servi par Lokkal (local ou passerelle) s'en sert pour son « + session de code ». */
  async listLocalSessionsAndRoots(): Promise<{ sessions: LocalSessionSummary[]; roots: string[]; registry?: LocalRegistryState }> {
    const r = await this.request<LocalSessionSummary[] | { sessions?: LocalSessionSummary[]; roots?: string[]; registry?: LocalRegistryState }>("/v1/local/sessions");
    if (Array.isArray(r)) return { sessions: r, roots: [] };
    return { sessions: r.sessions ?? [], roots: r.roots ?? [], ...(r.registry ? { registry: r.registry } : {}) };
  }

  /** Rouvre une session de code `to_reopen` : `POST /v1/local/sessions {cwd, thread_id}` avec le `cwd` de l'enregistrement. Le POST fait foi
   * (il remplace l'enregistrement, les options non envoyées sont effacées : on n'en envoie aucune). */
  async reopenLocalSession(threadId: string, cwd: string): Promise<LocalSession> {
    return this.createLocalSession({ cwd, thread_id: threadId });
  }

  /** Le noyau répond `{"sessions": [...]}` ; un tableau nu (anciens mocks) est accepté aussi. */
  async listLocalSessions(): Promise<LocalSessionSummary[]> {
    const r = await this.request<LocalSessionSummary[] | { sessions?: LocalSessionSummary[] }>("/v1/local/sessions");
    return Array.isArray(r) ? r : (r.sessions ?? []);
  }

  /** `GET /v1/local/approvals` (jeton local) : cartes en attente des sessions locales, avec `suggested_rules` calculées
   * par le noyau. Accepte `{approvals: [...]}` et un tableau nu. */
  async listLocalApprovals(): Promise<Approval[]> {
    const r = await this.request<Approval[] | { approvals?: Approval[] }>("/v1/local/approvals");
    return Array.isArray(r) ? r : (r.approvals ?? []);
  }

  /** `DELETE /v1/local/sessions/{fil}` (jeton local) : ferme la session de code (le noyau supprime son bac docker ;
   * dossier de travail et historique restent). 404 `session_not_found` = déjà fermée : ce n'est pas une erreur. */
  async closeLocalSession(threadId: string, signal?: AbortSignal): Promise<{ closed: boolean }> {
    try {
      await this.request<unknown>(`/v1/local/sessions/${encodeURIComponent(threadId)}`, { method: "DELETE", ...(signal ? { signal } : {}) });
      return { closed: true };
    } catch (e) {
      if (e instanceof NokkerApiError && e.status === 404) return { closed: false };
      throw e;
    }
  }

  /** `POST /v1/local/approvals/{id}/decide` — décision locale (once|session|always). `POST /v1/approvals/{id}/decision`
   * reste réservé aux preuves d'appareil (web). */
  async decideLocalApproval(approvalId: string, req: LocalApprovalDecision): Promise<LocalApprovalResult> {
    return this.request<LocalApprovalResult>(`/v1/local/approvals/${encodeURIComponent(approvalId)}/decide`, {
      method: "POST",
      body: JSON.stringify(req),
    });
  }

  /** `POST /v1/local/approvals/{id}/challenge` (own_card, PAY-AGENT §11) : défi d'une carte signée avec la passkey
   * locale. 409 `not_local` (carte à décider sur nokker.ai) / `not_pending`, 412 `no_passkey`, 404. */
  async localApprovalChallenge(approvalId: string): Promise<LocalApprovalChallenge> {
    return this.request<LocalApprovalChallenge>(`/v1/local/approvals/${encodeURIComponent(approvalId)}/challenge`, { method: "POST" });
  }

  /** `POST /v1/local/approvals/{id}/decision` (own_card) : décision prouvée par la passkey locale. Distincte de
   * `…/decide` (décision locale ordinaire). 403 `proof_invalid` (redemander un défi), 409 `not_local` / `not_pending`. */
  async decideLocalWithPasskey(approvalId: string, body: WebAuthnApprovalDecision): Promise<Approval> {
    return this.request<Approval>(`/v1/local/approvals/${encodeURIComponent(approvalId)}/decision`, { method: "POST", body: JSON.stringify(body) });
  }

  /** Permission mode of a local session (local token). */
  async getLocalSessionMode(threadId: string): Promise<SessionModeState> {
    return this.request<SessionModeState>(`/v1/local/sessions/${encodeURIComponent(threadId)}/mode`);
  }
  /** 400 outside `modes` or more permissive than the project rules; every client of the thread gets `session.mode`. */
  async setLocalSessionMode(threadId: string, mode: PermissionMode): Promise<SessionModeState> {
    return this.request<SessionModeState>(`/v1/local/sessions/${encodeURIComponent(threadId)}/mode`, { method: "PUT", body: JSON.stringify({ mode }) });
  }

  /** `POST /v1/local/tools/call` (jeton local, fil de session locale) : 200 `{content, is_error}` ou 202 `{approval_id}` si
   * l'effet exige une carte (le résultat suit dans `tool.result`, `approval_id`). Un refus par règle ou mode plan est un 200
   * `is_error: true`. 403 : outil hors liste blanche ; 404 : fil non local ; 400 : `todo` avec des arguments ; 409 : tour en cours.
   * Route PROPOSÉE : le chemin vit dans `LOCAL_TOOL_CALL_PATH`. */
  async callLocalTool(threadId: string, name: LocalToolName, args: Record<string, unknown> = {}): Promise<LocalToolOutcome> {
    return this.request<LocalToolOutcome>(LOCAL_TOOL_CALL_PATH, {
      method: "POST",
      body: JSON.stringify({ thread_id: threadId, name, arguments: args }),
    });
  }

  /** `GET /v1/local/cost` (jeton local, lecture seule, LOKKAL.md §7.8) : totaux de la session (fil + sous-agents) et du
   * jour UTC. Sans `threadId`, `session` vaut `null`. 404 : noyau sans journal des coûts. */
  async getLocalCost(threadId?: string, day?: string): Promise<LocalCostTotals> {
    const q = new URLSearchParams();
    if (threadId) q.set("thread_id", threadId);
    if (day) q.set("day", day);
    const qs = q.toString();
    return this.request<LocalCostTotals>(`/v1/local/cost${qs ? `?${qs}` : ""}`);
  }

  /** `GET /v1/local/memory` (jeton local, LOKKAL.md §7.13.6) : état de la mémoire longue (contrôle de `nokker doctor`).
   * 401 hors jeton local ; 404 : noyau d'avant la mémoire directe. */
  async getLocalMemory(signal?: AbortSignal): Promise<LocalMemoryStatus> {
    return this.request<LocalMemoryStatus>("/v1/local/memory", signal ? { signal } : {});
  }

  /** `POST /v1/local/skills/trust {thread_id, sha256}` (jeton local, LOKKAL.md §7.21.4) : faire confiance aux skills du
   * dépôt de ce fil, tels que relus (`sha256` rendue à l'ouverture ou par `skill.untrusted`). */
  async trustProjectSkills(threadId: string, sha256: string): Promise<SkillsTrustResult> {
    return this.request<SkillsTrustResult>("/v1/local/skills/trust", {
      method: "POST",
      body: JSON.stringify({ thread_id: threadId, sha256 }),
    });
  }

  /** `GET /v1/local/sessions/{id}/skills` (LOKKAL.md §7.21.4) : état des skills du dépôt d'une session déjà ouverte (reprise), sans
   * rouvrir la session. 404 : fil inconnu ou drapeau `local.project_skills` éteint. */
  async getLocalSessionSkills(threadId: string): Promise<{ thread_id: string; skills: ProjectSkillsStatus }> {
    return this.request<{ thread_id: string; skills: ProjectSkillsStatus }>(`/v1/local/sessions/${encodeURIComponent(threadId)}/skills`);
  }

  /** `POST /v1/threads/{id}/cancel` (202) — arrête le tour en cours ; le flux se termine par `turn.done {cancelled: true}`. */
  async cancelTurn(threadId: string): Promise<CancelResult> {
    return this.request<CancelResult>(`/v1/threads/${encodeURIComponent(threadId)}/cancel`, { method: "POST" });
  }

  /** `GET /v1/local/atelier/drafts/{id}/code` : le code du brouillon que la carte d'installation fait approuver (texte brut, jeton local). 404 `unknown_draft` : inconnu ou déjà installé. */
  async getAtelierDraftCode(draftId: string): Promise<AtelierCode> {
    return this.request<AtelierCode>(`/v1/local/atelier/drafts/${encodeURIComponent(draftId)}/code`);
  }

  /** `GET /v1/local/atelier/scripts` : les scripts installés (jeton local). 404 `disabled` : Atelier éteint. */
  async listAtelierScripts(): Promise<AtelierScriptView[]> {
    return (await this.request<{ scripts: AtelierScriptView[] }>("/v1/local/atelier/scripts")).scripts ?? [];
  }

  /** `POST /v1/local/atelier/scripts/{id}/pause|resume|remove|rollback` → la vue à jour ; `run` → `{run}` (passage manuel). 409 : état qui ne le permet pas. */
  async atelierScriptAction(id: string, action: "run"): Promise<{ run: unknown }>;
  async atelierScriptAction(id: string, action: Exclude<AtelierScriptAction, "run">): Promise<AtelierScriptView>;
  async atelierScriptAction(id: string, action: AtelierScriptAction): Promise<AtelierScriptView | { run: unknown }> {
    return this.request(`/v1/local/atelier/scripts/${encodeURIComponent(id)}/${action}`, { method: "POST" });
  }

  /** `GET /v1/local/atelier/tasks/{task_id}/code` : rattrapage du code d'une tâche de l'Atelier (jeton propriétaire ; 404 `unknown_task`). */
  async getTaskCode(taskId: string): Promise<TaskCodeSnapshot> {
    return this.request<TaskCodeSnapshot>(`/v1/local/atelier/tasks/${encodeURIComponent(taskId)}/code`);
  }

  /** `GET /v1/local/atelier/scripts/{id}/code` : le code installé d'un script (texte brut, jeton local). */
  async getAtelierScriptCode(scriptId: string): Promise<AtelierCode> {
    return this.request<AtelierCode>(`/v1/local/atelier/scripts/${encodeURIComponent(scriptId)}/code`);
  }

  /**
   * `POST /v1/threads/{id}/guide {text}` (≤ 500 car., une ligne) → 202 `{accepted: true}` : consigne jointe au résultat de la PROCHAINE
   * action de la tâche en cours (jamais en cours de geste), 3 en attente au plus. 409 `no_task` sans tâche en cours ; 400 `bad_guide`
   * si vide. Distinct de `GET /v1/guide` (aide produit).
   */
  async sendTaskGuide(threadId: string, text: string): Promise<{ accepted: boolean }> {
    return this.request<{ accepted: boolean }>(`/v1/threads/${encodeURIComponent(threadId)}/guide`, { method: "POST", body: JSON.stringify({ text: text.replace(/\s+/g, " ").trim().slice(0, 500) }) });
  }

  /** `GET /v1/threads/{id}/goal` → objectif courant (ou le dernier), `null` sans objectif. 404 : noyau sans objectifs
   * (`goals_enabled` éteint ou noyau ancien). */
  async getThreadGoal(threadId: string): Promise<KernelGoal | null> {
    const r = await this.request<{ goal: KernelGoal | null }>(`/v1/threads/${encodeURIComponent(threadId)}/goal`);
    return r?.goal ?? null;
  }

  /** `POST /v1/threads/{id}/goal` (201) — pose l'objectif du fil (en remplace un vivant). 400 : rubrique refusée. */
  async setThreadGoal(threadId: string, req: SetKernelGoalRequest): Promise<KernelGoal> {
    const r = await this.request<{ goal: KernelGoal }>(`/v1/threads/${encodeURIComponent(threadId)}/goal`, { method: "POST", body: JSON.stringify(req) });
    return r.goal;
  }

  /** `POST /v1/threads/{id}/goal/stop` — 409 s'il n'y a pas d'objectif vivant. */
  async stopThreadGoal(threadId: string): Promise<KernelGoal> {
    const r = await this.request<{ goal: KernelGoal }>(`/v1/threads/${encodeURIComponent(threadId)}/goal/stop`, { method: "POST" });
    return r.goal;
  }

  async listDevices(): Promise<Device[]> {
    return this.request<Device[]>("/v1/devices");
  }

  /** `DELETE /v1/devices/{id}`. Le noyau refuse de retirer le DERNIER appareil qui peut approuver les actions sensibles (409
   * `last_deciding_device`) sauf avec `confirm: true` (`?confirm=true`). */
  async deleteDevice(id: string, opts: { confirm?: boolean } = {}): Promise<void> {
    await this.request<unknown>(`/v1/devices/${encodeURIComponent(id)}${opts.confirm ? "?confirm=true" : ""}`, { method: "DELETE" });
  }

  // -- Fils (BUBBLES.md §1) -------------------------------------------------------

  /** Fils de l'utilisateur, triés par `updated_at` desc. */
  /** `GET /v1/threads/{id}/ssh-session` (docs/SSH-SESSION-CARD.md, relecture) : 200 `{open: false}` ou `{open: true, hosts, until, used, max}` ; 404 = fonction éteinte (comme une route
   * inconnue) et 401 `jeton local requis` = pas le propriétaire : dans les DEUX cas `null` (ni bouton ni erreur). Toute autre erreur est levée. */
  async getSshSession(threadId: string): Promise<SshSessionView | null> {
    try {
      return await this.request<SshSessionView>(`/v1/threads/${encodeURIComponent(threadId)}/ssh-session`);
    } catch (e) {
      if (e instanceof NokkerApiError && (e.status === 404 || e.status === 401)) return null;
      throw e;
    }
  }

  /** `POST /v1/threads/{id}/ssh-session/close` (docs/SSH-SESSION-CARD.md) : le bouton « Fermer » de la fenêtre de diagnostic ssh. 200 `{closed, used}` (`closed: false` : plus de fenêtre) ;
   * 401 sans propriétaire (jeton local ou relayé du propriétaire seulement) ; route absente (404) quand le drapeau est éteint. */
  async closeSshSession(threadId: string): Promise<{ closed: boolean; used: number }> {
    return this.request<{ closed: boolean; used: number }>(`/v1/threads/${encodeURIComponent(threadId)}/ssh-session/close`, { method: "POST", body: "{}" });
  }

  /** `GET /v1/threads` ; `{hidden: true}` ajoute les fils masqués aux autres (`?hidden=1`, capacité `thread_hidden`) ; exclus par défaut : filtrer sur `thread.hidden`. */
  async listThreads(opts: { hidden?: boolean } = {}): Promise<Thread[]> {
    return this.request<Thread[]>(opts.hidden ? "/v1/threads?hidden=1" : "/v1/threads");
  }

  /** `PATCH /v1/threads/{id} {hidden}` : masque ou affiche à nouveau (capacité `thread_hidden`) ; réversible, rien n'est supprimé. */
  async setThreadHidden(id: string, hidden: boolean): Promise<Thread> {
    return this.patchThread(id, { hidden });
  }

  async createThread(title: string): Promise<Thread> {
    return this.request<Thread>("/v1/threads", { method: "POST", body: JSON.stringify({ title }) });
  }

  async getThread(id: string, opts: { before?: number; limit?: number } = {}): Promise<ThreadView> {
    const qs = new URLSearchParams();
    if (opts.before !== undefined) qs.set("before", String(opts.before));
    if (opts.limit !== undefined) qs.set("limit", String(opts.limit));
    const q = qs.toString();
    return this.request<ThreadView>(`/v1/threads/${encodeURIComponent(id)}${q ? `?${q}` : ""}`, { headers: this.kindsHeader() });
  }

  /** `members` : propriétaire seulement (403), utilisateurs connus seulement (400). */
  async patchThread(id: string, patch: PatchThreadRequest): Promise<Thread> {
    return this.request<Thread>(`/v1/threads/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(patch) });
  }

  /** `PUT /v1/threads/{id}/tier {tier}` (THREAD-TIER.md) : 200 {thread_id, tier_choice, tier_available} ; 400 / 403 / 404 sans `code` (décider sur le statut) ; 409 `tier_unavailable` {message, available} et le choix précédent est conservé ; événement `thread.tier`. */
  async setThreadTier(id: string, tier: ThreadTier): Promise<ThreadTierResult> {
    return this.request<ThreadTierResult>(`/v1/threads/${encodeURIComponent(id)}/tier`, { method: "PUT", body: JSON.stringify({ tier }) });
  }

  /** Supprime la session (propriétaire seulement, 403 sinon). Ses bulles ouvertes sont fermées ; événement `thread.deleted`. */
  async deleteThread(id: string): Promise<{ deleted: string }> {
    return this.request<{ deleted: string }>(`/v1/threads/${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  /** §4 — une session écrit à une autre (`ask: true` lance un tour dans `toThread`, réponse 202). Il faut être
   * membre des deux fils (403 sinon) ; un fil ne s'écrit pas à lui-même (400). */
  async sendSessionMessage(toThread: string, req: SessionMessageRequest): Promise<SessionMessageResult> {
    return this.request<SessionMessageResult>(`/v1/threads/${encodeURIComponent(toThread)}/messages`, {
      method: "POST",
      body: JSON.stringify(req),
    });
  }

  // -- Bulles (BUBBLES.md §2-§3) -----------------------------------------------------

  async listBubbles(threadId: string, opts: { includeClosed?: boolean } = {}): Promise<Bubble[]> {
    const q = opts.includeClosed ? "?include_closed=1" : "";
    return this.request<Bubble[]>(`/v1/threads/${encodeURIComponent(threadId)}/bubbles${q}`, { headers: this.kindsHeader() });
  }

  async createBubble<K extends BubbleKind>(threadId: string, req: CreateBubbleRequest<K>): Promise<Bubble> {
    return this.request<Bubble>(`/v1/threads/${encodeURIComponent(threadId)}/bubbles`, {
      method: "POST",
      body: JSON.stringify(req),
    });
  }

  /** V3 (BROWSER-LIVE §2) : état courant d'une session navigateur — à l'ouverture de la bulle et après une coupure. */
  async getBrowserSession(id: string): Promise<BrowserSessionView> {
    return this.request<BrowserSessionView>(`/v1/browser/sessions/${encodeURIComponent(id)}`);
  }

  /** « Je prends la main » : échange le code à usage unique (Bearer) → l'URL de l'écran + le cookie de reprise. */
  async takeOverBrowser(takeoverUrl: string): Promise<BrowserTakeover> {
    return this.request<BrowserTakeover>(takeoverUrl.replace(/^https?:\/\/[^/]+/, ""), { method: "POST", body: "{}" });
  }

  /** « J'ai fini » après une reprise en main (idempotent : 200 si la session tourne déjà ou est finie). */
  async resumeBrowserSession(id: string): Promise<{ state: BrowserSessionStatus }> {
    return this.request(`/v1/browser/sessions/${encodeURIComponent(id)}/resume`, { method: "POST", body: "{}" });
  }

  async getBubble(id: string): Promise<Bubble> {
    return this.request<Bubble>(`/v1/bubbles/${encodeURIComponent(id)}`, { headers: this.kindsHeader() });
  }

  /** `if_version` → 409 (`NokkerApiError.status === 409`) si la bulle a bougé entre-temps. */
  async patchBubble(id: string, patch: PatchBubbleRequest): Promise<Bubble> {
    return this.request<Bubble>(`/v1/bubbles/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(patch) });
  }

  async closeBubble(id: string): Promise<Bubble> {
    return this.request<Bubble>(`/v1/bubbles/${encodeURIComponent(id)}/close`, { method: "POST" });
  }

  /** Déplacer (`move`, même id) ou copier (`copy`, nouvel id) vers un autre fil — modifie son contexte au
   * prochain tour. Même fil → 400 ; une `notify` ne se transfère pas (400). */
  async transferBubble(id: string, toThread: string, mode: TransferMode): Promise<TransferResult> {
    return this.request<TransferResult>(`/v1/bubbles/${encodeURIComponent(id)}/transfer`, {
      method: "POST",
      body: JSON.stringify({ to_thread: toThread, mode }),
    });
  }

  /** LOKKAL §7.6 : octets d'une image d'un message (membres du fil). Avec l'en-tête d'auth : une balise `<img>` seule
   * ne l'enverrait pas — le web en fait une URL `blob:`. */
  async getThreadImage(threadId: string, sha256: string): Promise<Blob> {
    const res = await this.fetchImpl(`${this.baseUrl}/v1/threads/${encodeURIComponent(threadId)}/images/${encodeURIComponent(sha256)}`, { headers: this.headers() });
    if (!res.ok) throw new NokkerApiError(`image ${sha256.slice(0, 8)} → ${res.status}`, res.status, undefined);
    return await (res as unknown as Response).blob();
  }

  /** `GET /v1/speech` : lecture à voix haute disponible, ou `null` (404 : tts éteinte ou sans fournisseur). */
  async getSpeechCapability(): Promise<SpeechCapability | null> {
    try {
      return await this.request<SpeechCapability>("/v1/speech");
    } catch (e) {
      if (e instanceof NokkerApiError && e.status === 404) return null;
      throw e;
    }
  }

  /** `POST /v1/threads/{id}/messages/{index}/speech` : la voix d'UNE réponse, que le noyau lit lui-même (le client
   * n'envoie jamais de texte). Rend la réponse HTTP telle quelle, son corps en flux `audio/mpeg` (chunked) ; une
   * erreur avant le premier octet lève `NokkerApiError` avec `{error: {code}}` (not_found, not_a_reply, too_long,
   * rate_limited, provider_failed, tts_off). */
  async speechStream(threadId: string, index: number, opts: { lang?: string; signal?: AbortSignal } = {}): Promise<Response> {
    const res = (await this.fetchImpl(`${this.baseUrl}/v1/threads/${encodeURIComponent(threadId)}/messages/${index}/speech`, {
      method: "POST",
      headers: { ...this.headers(), "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify(opts.lang ? { lang: opts.lang } : {}),
      ...(opts.signal ? { signal: opts.signal } : {}),
    } as RequestInitLike)) as unknown as Response;
    if (!res.ok) {
      const body = await res.json().catch(() => undefined);
      const retry = Number(res.headers?.get?.("Retry-After"));
      throw new NokkerApiError(`speech → ${res.status}`, res.status, body, Number.isFinite(retry) && retry > 0 ? retry : null);
    }
    return res;
  }

  /** `POST /v1/threads/{id}/messages/{index}/speech/timed` : la voix d'UNE réponse avec le minutage de chaque mot, pour
   * un avatar qui parle. Erreurs comme `speechStream` (404 not_found, 409 not_a_reply, 413 too_long, 429 rate_limited,
   * 502 provider_failed, 503 tts_off). */
  async timedSpeech(threadId: string, index: number, opts: { lang?: string } = {}): Promise<TimedSpeech> {
    return this.request<TimedSpeech>(`/v1/threads/${encodeURIComponent(threadId)}/messages/${index}/speech/timed`, {
      method: "POST",
      body: JSON.stringify(opts.lang ? { lang: opts.lang } : {}),
    });
  }

  /** `POST /v1/browser/sessions/{id}/narrations/{seq}/speech/timed` : la voix de Nina pour UN point désigné (`seq` d'un
   * `browser.point`) ; le texte est celui que le NOYAU a émis pour ce seq (`why`, repli `label`), jamais un texte du
   * client. Même réponse et mêmes erreurs que `timedSpeech` (404 : rien à dire ou route absente, 429, 502, 503 tts_off). */
  async narrationSpeech(sessionId: string, seq: number, opts: { lang?: string } = {}): Promise<TimedSpeech> {
    return this.request<TimedSpeech>(`/v1/browser/sessions/${encodeURIComponent(sessionId)}/narrations/${seq}/speech/timed`, {
      method: "POST",
      body: JSON.stringify(opts.lang ? { lang: opts.lang } : {}),
    });
  }

  // -- Persona de l'assistant (nom, voix, avatar) ---------------------------------------------------------------------

  /** `GET /v1/persona/catalog` : voix et avatars proposés (liste fermée), bornes du nom, valeurs par défaut. */
  async getPersonaCatalog(): Promise<PersonaCatalog> {
    return this.request<PersonaCatalog>("/v1/persona/catalog");
  }

  async getPersona(): Promise<Persona> {
    return this.request<Persona>("/v1/persona");
  }

  /** 400 `{error: {code: "bad_name" | "bad_voice" | "bad_avatar"}}`. */
  async putPersona(req: PutPersonaRequest): Promise<Persona> {
    return this.request<Persona>("/v1/persona", { method: "PUT", body: JSON.stringify(req) });
  }

  /** `POST /v1/persona/preview` : une phrase fixe dite par cette voix, horodatée ; 429 si trop d'aperçus. */
  async previewPersona(req: PersonaPreviewRequest): Promise<TimedSpeech> {
    return this.request<TimedSpeech>("/v1/persona/preview", { method: "POST", body: JSON.stringify(req) });
  }

  /** Nina en direct : ouvre la session vidéo du titulaire (jeton LiveKit éphémère). */
  async openNinaLive(opts: { threadId?: string } = {}): Promise<NinaLiveSession> {
    return this.request<NinaLiveSession>("/v1/nina-live/session", {
      method: "POST",
      body: JSON.stringify(opts.threadId ? { thread_id: opts.threadId } : {}),
    });
  }

  /** `keepalive` : la fin part même si la page se ferme (sinon l'appel est coupé et la session court jusqu'au plafond). */
  async endNinaLive(sessionId: string, opts: { keepalive?: boolean } = {}): Promise<NinaLiveUsage> {
    return this.request<NinaLiveUsage>(`/v1/nina-live/session/${encodeURIComponent(sessionId)}/end`, { method: "POST", body: "{}", ...(opts.keepalive ? { keepalive: true } : {}) });
  }

  async ninaLiveUsage(): Promise<NinaLiveUsage> {
    return this.request<NinaLiveUsage>("/v1/nina-live/usage");
  }

  /** Remplace la liste de partage (membres = personnes, threads = fils). */
  async shareBubble(id: string, req: ShareRequest): Promise<Bubble> {
    return this.request<Bubble>(`/v1/bubbles/${encodeURIComponent(id)}/share`, { method: "POST", body: JSON.stringify(req) });
  }

  /** BUBBLES.md §10.3 — lien d'une page, demandé au Lokkal sur l'origine courante. En local : lien signé
   * `/v1/pages/{id}?exp=&sig=` (`embed` ignoré). Par la passerelle : le Lokkal obtient de nokker.ai un lien
   * `https://<nom>--pages.nokker.app/_auth?token=…` à USAGE UNIQUE (`embed` pour l'`<iframe>`) ; 502 si nokker.ai est
   * injoignable. Un lien par usage (iframe, onglet), redemandé à chaque montage et à chaque `bubble.updated`. */
  async getPageLink(pageId: string, opts: { embed?: boolean; download?: boolean } = {}): Promise<PageLink> {
    const body: Record<string, boolean> = { embed: opts.embed === true };
    // `download` : la page revient en pièce jointe (`Content-Disposition: attachment`), proposé à dev le 24.10.
    if (opts.download) body.download = true;
    return this.request<PageLink>(`/v1/pages/${encodeURIComponent(pageId)}/link`, { method: "POST", body: JSON.stringify(body) });
  }

  /** Depuis app.nokker.ai (« mes machines ») : nokker.ai signe un jeton pages (60 s, usage unique) pour la page d'une
   * machine liée ; `embed` pour l'`<iframe>` (le relais redirige vers une capacité d'URL, sans cookie tiers). Un lien
   * par usage : jamais réutilisé entre l'iframe et l'onglet. */
  async getGatewayPageLink(machineId: string, pageId: string, opts: { embed?: boolean } = {}): Promise<PageLink> {
    return this.request<PageLink>(`/v1/link/machines/${encodeURIComponent(machineId)}/pages-token`, {
      method: "POST",
      body: JSON.stringify({ page_id: pageId, embed: opts.embed === true }),
    });
  }

  /** Publier une page (§7.26) : 202 avec la carte forte à signer ; 409 `local_page` | `not_linked`, 403
   * `pages_public_not_allowed`, 400 index non booléen. */
  async publishPage(pageId: string, opts: { index?: boolean } = {}): Promise<PublishPageResult> {
    return this.request<PublishPageResult>(`/v1/pages/${encodeURIComponent(pageId)}/publish`, { method: "POST", body: JSON.stringify({ index: opts.index === true }) });
  }

  /** Dépublier : immédiat, sans carte ; l'URL publique meurt pour toujours. */
  async unpublishPage(pageId: string): Promise<UnpublishPageResult> {
    return this.request<UnpublishPageResult>(`/v1/pages/${encodeURIComponent(pageId)}/unpublish`, { method: "POST" });
  }

  /** Épingler la page sur la machine (`local` : ni copie ni publication ; une page publique est dépubliée). */
  async setPageLocality(pageId: string, locality: "local" | null): Promise<PageLocalityResult> {
    return this.request<PageLocalityResult>(`/v1/pages/${encodeURIComponent(pageId)}/locality`, { method: "PUT", body: JSON.stringify({ locality }) });
  }

  /** Déclenche une action (voir `BubbleActionResult`) : notify → fermée (+ `goto`) ; autre bulle → 202, un tour
   * du fil en tâche de fond. Action absente de la bulle → 404. */
  async bubbleAction(id: string, actionId: string): Promise<BubbleActionResult> {
    return this.request<BubbleActionResult>(
      `/v1/bubbles/${encodeURIComponent(id)}/actions/${encodeURIComponent(actionId)}`,
      { method: "POST" },
    );
  }

  // -- Onboarding du testeur (publiques : pas encore de session) ------------------------

  /** `GET /v1/onboarding/invitation?t=` — `{valid:false}` pour un jeton inconnu, expiré ou déjà utilisé. */
  async getInvitation(token: string): Promise<InvitationInfo> {
    return this.request<InvitationInfo>(`/v1/onboarding/invitation?t=${encodeURIComponent(token)}`);
  }

  async getTerms(lang: string): Promise<TermsDocument> {
    return this.request<TermsDocument>(`/v1/onboarding/terms?lang=${encodeURIComponent(lang)}`);
  }

  /** `POST /v1/onboarding/accept` — conditions + clé vérifiées avant de consommer le jeton. */
  async acceptInvitation(req: AcceptInvitationRequest): Promise<AcceptInvitationResult> {
    return this.request<AcceptInvitationResult>("/v1/onboarding/accept", { method: "POST", body: JSON.stringify(req) });
  }

  // -- Connexion par code mail (publiques) ---------------------------------------------------

  /** `POST /v1/auth/email/start` — répond toujours `{sent:true}` ; 429 quand la limite par adresse/IP est atteinte. */
  async startEmailLogin(email: string, lang: string): Promise<EmailLoginStart> {
    return this.request<EmailLoginStart>("/v1/auth/email/start", { method: "POST", body: JSON.stringify({ email, lang }) });
  }

  /** `POST /v1/auth/email/verify` — 401 `invalid_code` pour tout échec (faux, expiré, utilisé, adresse inconnue). */
  async verifyEmailCode(req: EmailLoginVerifyRequest): Promise<EmailLoginResult> {
    return this.request<EmailLoginResult>("/v1/auth/email/verify", { method: "POST", body: JSON.stringify(req) });
  }

  /** `POST /v1/auth/google/exchange` — échange le ticket posé par le retour OIDC contre un appareil actif. */
  async exchangeGoogleTicket(req: { ticket: string; name: string; public_key_spki: string }): Promise<EmailLoginResult> {
    return this.request<EmailLoginResult>("/v1/auth/google/exchange", { method: "POST", body: JSON.stringify(req) });
  }

  // -- Mon compte et abonnement (session requise) ----------------------------------------------

  /** nokker.ai, page `/gateway/authorize` : code d'autorisation (60 s, usage unique, lié au compte, à l'hôte et au
   * défi PKCE) pour se connecter à `<nom>.nokker.app`. 403 : cette machine n'est pas au compte. */
  async gatewayAuthorize(host: string, codeChallenge: string): Promise<{ code: string; redirect: string; expires_in: number }> {
    return this.request<{ code: string; redirect: string; expires_in: number }>("/v1/gateway/authorize", {
      method: "POST",
      body: JSON.stringify({ host, code_challenge: codeChallenge, code_challenge_method: "S256" }),
    });
  }

  /** `PATCH /v1/account {first_name}` : prénom du profil ; vide l'efface. 400 `bad_first_name` (chiffre, balisage, > 40). */
  async setFirstName(firstName: string): Promise<{ first_name: string; name: string }> {
    return this.request<{ first_name: string; name: string }>("/v1/account", { method: "PATCH", body: JSON.stringify({ first_name: firstName }) });
  }

  /** `PATCH /v1/account {lang}` : la langue du compte (fr|en|de|it ; `null` : suivre la détection). Rend le compte. 400 `bad_lang`.
   * Cloud seulement : un Lokkal garde la langue posée à l'installation. */
  async setAccountLang(lang: AccountLang | null): Promise<AccountInfo> {
    return this.request<AccountInfo>("/v1/account", { method: "PATCH", body: JSON.stringify({ lang }) });
  }

  async getAccount(): Promise<AccountInfo> {
    return this.request<AccountInfo>("/v1/account");
  }

  /** `GET /v1/terms?lang=` — texte courant des conditions (réacceptation), public. */
  async getCurrentTerms(lang: string): Promise<CurrentTerms> {
    return this.request<CurrentTerms>(`/v1/terms?lang=${encodeURIComponent(lang)}`);
  }

  /** `POST /v1/account/terms` — 409 `stale_version` : relire `getCurrentTerms`. */
  async acceptCurrentTerms(version: string): Promise<TermsAcceptResult> {
    return this.request<TermsAcceptResult>("/v1/account/terms", { method: "POST", body: JSON.stringify({ version }) });
  }

  async setAccountConsent(scope: "training", granted: boolean): Promise<AccountConsentResult> {
    return this.request<AccountConsentResult>("/v1/account/consent", { method: "PUT", body: JSON.stringify({ scope, granted }) });
  }

  async getAccountUsage(): Promise<AccountUsage> {
    return this.request<AccountUsage>("/v1/account/usage");
  }

  /** Page `/link` : la machine derrière un code, SANS effet de bord (404 : code inconnu ou expiré, 429 : trop d'essais). */
  async getLinkPending(code: string): Promise<LinkPending> {
    return this.request<LinkPending>(`/v1/link/pending?code=${encodeURIComponent(code)}`);
  }

  /** Approuve ou refuse la liaison d'une machine au compte connecté (404 : code expiré entre-temps). */
  async decideLink(userCode: string, decision: LinkDecision): Promise<LinkApproveResult> {
    return this.request<LinkApproveResult>("/v1/link/approve", { method: "POST", body: JSON.stringify({ user_code: userCode, decision }) });
  }

  /** « Mes machines » : les machines Lokkal liées au compte connecté (les révoquées n'y sont plus). */
  async listMachines(): Promise<LinkedMachines> {
    return this.request<LinkedMachines>("/v1/link/machines");
  }

  /** Carte forte d'une machine liée, à signer depuis cet appareil (page `/approve/<machine>/<approbation>`). */
  async getMachineApproval(machineId: string, approvalId: string): Promise<RemoteApproval> {
    return this.request<RemoteApproval>(`/v1/link/machines/${encodeURIComponent(machineId)}/approvals/${encodeURIComponent(approvalId)}`);
  }

  /** Transmet la décision signée : 202 `{status: "forwarded"}` ; le statut final vient du Lokkal. */
  async decideMachineApproval(machineId: string, approvalId: string, decision: RemoteDecision, proof: RemoteDecisionProof): Promise<{ status: string }> {
    return this.request<{ status: string }>(
      `/v1/link/machines/${encodeURIComponent(machineId)}/approvals/${encodeURIComponent(approvalId)}/decision`,
      { method: "POST", body: JSON.stringify({ decision, proof }) },
    );
  }

  /** X15 : deck de toutes les machines (404 tant que `cloud_link.crew` est éteint : le web n'affiche pas la vue). */
  /** `POST /v1/gateway/token {host}` (session du compte) → jeton d'accès de 900 s pour `https://<host>/v1/*`. */
  async gatewayAccessToken(host: string): Promise<{ access_token: string; expires_in: number }> {
    return this.request<{ access_token: string; expires_in: number }>("/v1/gateway/token", { method: "POST", body: JSON.stringify({ host }) });
  }

  /** « Continuer dans le cloud » : nouveau fil cloud amorcé, côté serveur, par la copie du miroir d'un fil Lokkal (les 40
   * derniers messages caviardés, plus une ligne « suite de … ») ; 404 `not_mirrored`, 403 si pas au propriétaire. */
  async continueInCloud(seed: { machine_id: string; thread_id: string }, title?: string): Promise<{ thread_id: string; title: string }> {
    return this.request<{ thread_id: string; title: string }>("/v1/threads", { method: "POST", body: JSON.stringify({ ...(title ? { title } : {}), seed_from: seed }) });
  }

  /** Texte d'une pièce jointe d'un message (P9). */
  async getAttachment(threadId: string, attId: string): Promise<{ id: string; kind: "text"; source: string; name: string; text: string; lang?: string; pages?: number; duration_s?: number }> {
    return this.request(`/v1/threads/${encodeURIComponent(threadId)}/attachments/${encodeURIComponent(attId)}`);
  }

  /** `GET /v1/threads/search` (C3), même route dans le noyau cloud et dans celui d'une machine. */
  async searchThreads(q: string, limit = 20): Promise<ThreadSearch> {
    return this.request<ThreadSearch>(`/v1/threads/search?q=${encodeURIComponent(q)}&limit=${limit}`);
  }

  // -- Données du téléphone à la demande (LOKKAL-PHONE §4.3, P8 ; voir device.ts) --
  async putDeviceCaps(deviceId: string, caps: DeviceCaps): Promise<DeviceCaps> {
    return this.request<DeviceCaps>(`/v1/me/devices/${encodeURIComponent(deviceId)}/caps`, { method: "PUT", body: JSON.stringify(caps) });
  }
  async getDeviceCaps(deviceId: string): Promise<DeviceCaps> {
    return this.request<DeviceCaps>(`/v1/me/devices/${encodeURIComponent(deviceId)}/caps`);
  }
  async deleteDeviceCaps(deviceId: string): Promise<void> {
    await this.request<unknown>(`/v1/me/devices/${encodeURIComponent(deviceId)}/caps`, { method: "DELETE" });
  }
  async answerDeviceRequest(requestId: string, body: { device_id: string; items: DeviceItem[] } | { device_id: string; error: DeviceError }): Promise<void> {
    await this.request<unknown>(`/v1/me/device-requests/${encodeURIComponent(requestId)}/result`, { method: "POST", body: JSON.stringify(body) });
  }

  // -- Nœud téléphone, côté session du membre (LOKKAL-PHONE §3, P7 ; voir node.ts) --
  async registerPhone(body: PhoneRegisterRequest): Promise<{ approval_id: string; key_fingerprint: string; expires_at: string }> {
    return this.request(`/v1/link/phone`, { method: "POST", body: JSON.stringify(body) });
  }
  /** `{status: "pending"}` tant que la carte attend ; le jeton de machine, une seule fois, une fois approuvée. 403 refusée, 410 échue. */
  async phoneRegistration(approvalId: string): Promise<{ status: "pending" } | PhoneRegistered> {
    return this.request(`/v1/link/phone/registrations/${encodeURIComponent(approvalId)}`);
  }
  async listPhones(): Promise<{ phones: PhoneInfo[] }> {
    return this.request(`/v1/link/phone`);
  }
  async phoneTasks(machineId: string, limit = 200): Promise<{ tasks: PhoneTaskLog[] }> {
    return this.request(`/v1/link/phone/${encodeURIComponent(machineId)}/tasks?limit=${limit}`);
  }

  // -- Masquage sur l'appareil (LOKKAL-PHONE §4.3.2, P9b ; voir redact.ts) --
  /** Motifs publiés par le noyau (source unique), avec leurs vecteurs. */
  async getRedactRules(): Promise<RedactRules> {
    return this.request(`/v1/redact/rules`);
  }

  // -- Pages par le téléphone (LOKKAL-PHONE §4.5, P11 ; voir egress.ts) --
  /** P10c : événements (texte) de la caméra de veille d'un nœud maison du titulaire, lus à la demande. */
  async phoneCameraEvents(machineId: string, after = 0): Promise<CameraWatchResult> {
    return this.request<CameraWatchResult>(`/v1/link/phone/${encodeURIComponent(machineId)}/camera/events?after=${Math.max(0, Math.floor(after))}`);
  }
  /** P10c : URL LAN à usage unique et clé de la vignette (jamais journalisées ; à passer au natif seulement). */
  async phoneCameraThumb(machineId: string, id: string): Promise<CameraThumb> {
    return this.request<CameraThumb>(`/v1/link/phone/${encodeURIComponent(machineId)}/camera/thumb`, { method: "POST", body: JSON.stringify({ id }) });
  }
  /** P10d : appareils du réseau local vus par un nœud maison du titulaire (noms et types seulement). */
  async phoneLanServices(machineId: string, types?: string[]): Promise<{ services: { id: string; types: string[]; name: string }[]; at: string }> {
    return this.request(`/v1/link/phone/${encodeURIComponent(machineId)}/lan/services${types?.length ? `?types=${encodeURIComponent(types.join(","))}` : ""}`);
  }
  async getEgressHosts(): Promise<EgressHosts> {
    return this.request(`/v1/me/egress/hosts`);
  }
  async putEgressHosts(hosts: string[]): Promise<EgressHosts> {
    return this.request(`/v1/me/egress/hosts`, { method: "PUT", body: JSON.stringify({ hosts }) });
  }
  /** Geste « Ouvrir par mon téléphone » sur une offre : un tour de la personne avec un droit signé par le noyau. */
  async phoneFetch(threadId: string, body: { url: string; call_id: string }): Promise<{ turn_id: string }> {
    return this.request(`/v1/threads/${encodeURIComponent(threadId)}/phone-fetch`, { method: "POST", body: JSON.stringify(body) });
  }

  // -- Zones du membre (LOKKAL-PHONE §4.2, P6 ; voir zones.ts) --
  async getZones(): Promise<{ zones: Zone[] }> {
    return this.request<{ zones: Zone[] }>("/v1/me/zones");
  }
  async putZones(zones: Zone[]): Promise<{ zones: Zone[] }> {
    return this.request<{ zones: Zone[] }>("/v1/me/zones", { method: "PUT", body: JSON.stringify({ zones }) });
  }
  async postZoneEvent(zoneId: string, e: ZoneEventRequest): Promise<ZoneEventResult> {
    return this.request<ZoneEventResult>(`/v1/me/zones/${encodeURIComponent(zoneId)}/event`, { method: "POST", body: JSON.stringify(e) });
  }
  async getHomeScenarios(): Promise<HomeScenarios> {
    return this.request<HomeScenarios>("/v1/home/scenarios");
  }

  async getDeck(): Promise<DeckView> {
    return this.request<DeckView>("/v1/link/deck");
  }

  /** X15 : déménager un agent (`web`, `auto` ou `mc_…`). 409 `{error: {message, missing: [...]}}` : ce qui manque. */
  async moveAgent(id: string, to: string): Promise<Agent> {
    return this.request<Agent>(`/v1/agents/${encodeURIComponent(id)}/move`, { method: "POST", body: JSON.stringify({ to }) });
  }

  // -- Lokkal local (jeton local) : processus X6, coffre X4, hooks X3 ------------------------

  async listLocalProcesses(): Promise<{ processes: LocalProcess[] }> {
    return this.request<{ processes: LocalProcess[] }>("/v1/local/processes");
  }

  /** Lien signé (1 h) vers l'aperçu du port d'un processus ; 404 sans port ou arrêté. À ouvrir en iframe sandbox. */
  async getProcessLink(id: string): Promise<{ url: string; expires_at: string | number; port: number }> {
    return this.request<{ url: string; expires_at: string | number; port: number }>(`/v1/local/processes/${encodeURIComponent(id)}/link`, { method: "POST" });
  }

  /** Import d'un autre agent, à blanc : ce qui serait repris, et ce qui ne le serait pas (avec la raison). */
  async importScan(source: ImportSource, project?: string): Promise<ImportReport> {
    return this.request<ImportReport>("/v1/local/import/scan", { method: "POST", body: JSON.stringify(project ? { source, project } : { source }) });
  }

  /** Écrit ce qui est prévu (jamais les serveurs MCP : ils s'ajoutent dans une session, sous carte forte). */
  async importApply(source: ImportSource, project?: string): Promise<ImportReport> {
    return this.request<ImportReport>("/v1/local/import/apply", { method: "POST", body: JSON.stringify(project ? { source, project } : { source }) });
  }

  /** Dernier rapport écrit par la commande lancée sur l'hôte ; 404 s'il n'y en a pas. */
  async importLatestReport(source?: ImportSource): Promise<ImportReport> {
    return this.request<ImportReport>(`/v1/local/import/report${source ? `?source=${encodeURIComponent(source)}` : ""}`);
  }

  // ── Apprentissage (docs/LEARNING.md) : 404 si le drapeau du noyau est éteint ──

  async listPendingMemory(status: PendingStatus | "all" = "pending"): Promise<{ notes: PendingNote[] }> {
    return this.request<{ notes: PendingNote[] }>(`/v1/memory/pending?status=${status}`);
  }

  /** Sans corps. 409 already_decided, 503 no_memory (la note reste en attente), 403 machine_only (par la passerelle). */
  async decidePendingMemory(id: string, decision: "approve" | "reject"): Promise<{ note: PendingNote }> {
    return this.request<{ note: PendingNote }>(`/v1/memory/pending/${encodeURIComponent(id)}/${decision}`, { method: "POST", body: "{}" });
  }

  // ── Mémoire longue côté nuage (404 : fonction éteinte) ──

  async getLongMemory(scope?: LongScope): Promise<LongMemory> {
    return this.request<LongMemory>(`/v1/memory/long${scope ? `?scope=${scope}` : ""}`);
  }

  /** 400 bad_note (titre ≤ 120, texte ≤ 1500), 403, 409. */
  async writeLongNote(input: LongNoteInput): Promise<LongNoteResult> {
    return this.request<LongNoteResult>("/v1/memory/long/notes", { method: "POST", body: JSON.stringify(input) });
  }

  async deleteLongNote(name: string): Promise<{ deleted: boolean }> {
    return this.request<{ deleted: boolean }>(`/v1/memory/long/notes/${encodeURIComponent(name)}`, { method: "DELETE" });
  }

  /** Plus récent d'abord ; pas de curseur : plus d'entrées = un `limit` plus grand (1–1000). */
  async getLearningJournal(limit = 200): Promise<{ entries: JournalEntry[] }> {
    return this.request<{ entries: JournalEntry[] }>(`/v1/learning/journal?limit=${limit}`);
  }

  async listLearnedSkills(): Promise<{ skills: LearnedSkill[] }> {
    return this.request<{ skills: LearnedSkill[] }>("/v1/learning/skills");
  }

  async getLearnedSkill(name: string, opts: { version?: number; diffFrom?: number } = {}): Promise<LearnedSkillDetail> {
    const q = new URLSearchParams();
    if (opts.version) q.set("version", String(opts.version));
    if (opts.diffFrom) q.set("diff_from", String(opts.diffFrom));
    const qs = q.toString();
    return this.request<LearnedSkillDetail>(`/v1/learning/skills/${encodeURIComponent(name)}${qs ? `?${qs}` : ""}`);
  }

  /** Revient à `version` ; `0` désactive le skill. 409 unchanged, 422 scan_refused. */
  async revertLearnedSkill(name: string, version: number): Promise<SkillRevertResult> {
    return this.request<SkillRevertResult>(`/v1/learning/skills/${encodeURIComponent(name)}/revert`, { method: "POST", body: JSON.stringify({ version }) });
  }

  /** Mémoire importée (Codex) gardée comme données : jeton local seulement ; 404 drapeau éteint. */
  async listImportedMemory(): Promise<{ entries: ImportedMemoryEntry[] }> {
    return this.request<{ entries: ImportedMemoryEntry[] }>("/v1/local/import/memory");
  }

  /** Défait tout l'import de mémoire Codex, ou une entrée (`name`) : rien n'est détruit côté noyau. */
  async undoImportedMemory(name?: string): Promise<{ undone: number }> {
    return this.request<{ undone: number }>("/v1/local/import/undo", { method: "POST", body: JSON.stringify(name ? { source: "codex", what: "memory", name } : { source: "codex", what: "memory" }) });
  }

  /** « Retenir en note personnelle » : geste explicite, l'entrée devient une note de portée user. */
  async promoteImportedMemory(name: string): Promise<{ note: { name: string; title: string; scope: "user" } }> {
    return this.request<{ note: { name: string; title: string; scope: "user" } }>(`/v1/local/import/memory/${encodeURIComponent(name)}/promote`, { method: "POST", body: "{}" });
  }

  async listApprovalSuggestions(): Promise<ApprovalSuggestions> {
    return this.request<ApprovalSuggestions>("/v1/approvals/suggestions");
  }

  /** Accepter : 409 no_rule_store hors Lokkal. Écarter : partout, la suggestion ne revient pas. */
  async decideApprovalSuggestion(id: string, decision: "accept" | "dismiss"): Promise<{ id: string; state: "accepted" | "dismissed"; rule: string }> {
    return this.request<{ id: string; state: "accepted" | "dismissed"; rule: string }>(`/v1/approvals/suggestions/${encodeURIComponent(id)}/${decision}`, { method: "POST", body: "{}" });
  }

  async listLocalSecrets(): Promise<LocalSecrets> {
    return this.request<LocalSecrets>("/v1/local/secrets");
  }

  /** La valeur part une fois et n'est jamais renvoyée. Par la passerelle : 403 (elle traverserait le relais). */
  async putLocalSecret(name: string, value: string): Promise<{ name: string; updated_at: string | number }> {
    return this.request<{ name: string; updated_at: string | number }>(`/v1/local/secrets/${encodeURIComponent(name)}`, { method: "PUT", body: JSON.stringify({ value }) });
  }

  async deleteLocalSecret(name: string): Promise<{ name: string; deleted: true }> {
    return this.request<{ name: string; deleted: true }>(`/v1/local/secrets/${encodeURIComponent(name)}`, { method: "DELETE" });
  }

  // -- Packs d'agents (LOKKAL §7.30 ; web : drapeau packs_web, éteint → 404) -------------------------

  async listPacks(): Promise<{ packs: PackSummary[]; refused?: string[] }> {
    return this.request<{ packs: PackSummary[]; refused?: string[] }>("/v1/packs");
  }
  async getPack(name: string): Promise<PackDetail> {
    return this.request<PackDetail>(`/v1/packs/${encodeURIComponent(name)}`);
  }
  /** 409 `machine_only` (avec `machine`) | `invalid_pack`, 422 `scan_refused` (`report`), 503 `no_scanner`, 404
   * `unknown_pack` | `unknown_thread`. Avec `thread_id` : cartes `agent_draft` posées ; `handoff` : relais vers la machine. */
  async installPack(name: string, req: { thread_id?: string; handoff?: boolean; bind?: Record<string, string> } = {}): Promise<PackInstallResult> {
    return this.request<PackInstallResult>(`/v1/packs/${encodeURIComponent(name)}/install`, { method: "POST", body: JSON.stringify(req) });
  }
  async proposePack(name: string, req: { thread_id: string; templates?: string[] }): Promise<{ pack: string; proposed: { template: string; bubble_id: string }[]; to_propose?: PackInstallResult["to_propose"] }> {
    return this.request(`/v1/packs/${encodeURIComponent(name)}/propose`, { method: "POST", body: JSON.stringify(req) });
  }
  /** Idempotent ; les agents créés depuis le pack restent (carte `pack_agents` dans `thread_id`). */
  async removePack(name: string, threadId?: string): Promise<PackRemoveResult> {
    return this.request<PackRemoveResult>(`/v1/packs/${encodeURIComponent(name)}${threadId ? `?thread_id=${encodeURIComponent(threadId)}` : ""}`, { method: "DELETE" });
  }
  /** Lokkal (jeton local) : `pack_list`. */
  async listLocalPacks(): Promise<{ packs: Omit<PackSummary, "web" | "machine">[]; refused?: string[] }> {
    return this.request<{ packs: Omit<PackSummary, "web" | "machine">[]; refused?: string[] }>("/v1/local/packs");
  }
  /** Lokkal (jeton local ; par la passerelle : 403) : même retrait que l'outil `pack_remove`. */
  async removeLocalPack(name: string, threadId?: string): Promise<PackRemoveResult> {
    return this.request<PackRemoveResult>(`/v1/local/packs/${encodeURIComponent(name)}/remove`, { method: "POST", body: JSON.stringify(threadId ? { thread_id: threadId } : {}) });
  }

  // -- ACCORD (appareil Autoriser / Refuser ; propriétaire local seulement ; drapeau éteint : 404) -------------------

  /** État : empreinte de l'hôte, fenêtre d'appairage, demandes (key8), appareils. 404 : ACCORD éteint sur cette machine. */
  async getLocalAccord(): Promise<AccordStatus> {
    return this.request<AccordStatus>("/v1/local/accord");
  }
  /** « Ajouter un appareil » : ouvre la fenêtre de 2 min ; rend l'état. 423 `pairing_locked` si l'appairage est bloqué. */
  async openAccordPairing(): Promise<AccordStatus> {
    return this.request<AccordStatus>("/v1/local/accord/pair/open", { method: "POST" });
  }
  /** Code à 6 chiffres lu sur l'appareil → l'appareil appairé. 400 `bad_code`, 409 `pairing_closed` | `ambiguous`,
   * 423 `pairing_locked`. */
  async pairAccordDevice(code: string): Promise<AccordDevice> {
    return this.request<AccordDevice>("/v1/local/accord/pair", { method: "POST", body: JSON.stringify({ code }) });
  }
  /** Nom de l'appareil (1 à 40 caractères, NFC, sans caractère de contrôle ; vide : retour à « ACCORD <key8> »). 400 `bad_name`,
   * 404 : inconnu ou révoqué. Rend l'appareil à jour. */
  async renameAccordDevice(deviceId: string, name: string): Promise<AccordDevice> {
    return this.request<AccordDevice>(`/v1/local/accord/devices/${encodeURIComponent(deviceId)}`, { method: "PATCH", body: JSON.stringify({ name }) });
  }
  /** Révocation : la clé est oubliée, toute réponse de l'appareil est refusée ensuite. 404 : inconnu ou déjà révoqué. */
  async revokeAccordDevice(deviceId: string): Promise<{ device_id: string; revoked: true }> {
    return this.request<{ device_id: string; revoked: true }>(`/v1/local/accord/devices/${encodeURIComponent(deviceId)}`, { method: "DELETE" });
  }

  // -- Accès sans jeton dans l'URL (code à usage unique → jeton de session) ----------------------------------------

  /** Un code d'ouverture (60 s, une fois) pour `#code=` ; jeton LOCAL seulement (une session d'accès est refusée : 403). */
  async mintSessionCode(scope?: AccessScope): Promise<SessionCode> {
    return this.request<SessionCode>("/v1/local/session-code", { method: "POST", ...(scope ? { body: JSON.stringify({ scope }) } : {}) });
  }
  /** Échange le code contre un jeton de session. SANS Authorization (le code est le secret) : 410 `code_used` | `code_expired`.
   * `expect` : la portée que la page attend ; un autre code → 409 `wrong_scope`, le code n'est PAS consommé (noyau qui le sait). */
  async exchangeSessionCode(code: string, expect?: AccessScope): Promise<SessionExchange> {
    const res = await this.fetchImpl(`${this.baseUrl}/v1/local/session-code/exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(this.userAgent ? { "User-Agent": this.userAgent } : {}), ...(this.surface ? { "X-Nokker-Surface": this.surface } : {}) },
      body: JSON.stringify(expect ? { code, expect } : { code }),
    });
    const text = await readAllText(res);
    let parsed: unknown = undefined;
    try {
      parsed = text ? JSON.parse(text) : undefined;
    } catch {
      parsed = text;
    }
    if (!res.ok) throw new NokkerApiError(`/v1/local/session-code/exchange → ${res.status}`, res.status, parsed, retryAfterOf(res));
    return parsed as SessionExchange;
  }
  /** Les sessions d'accès de la machine (jeton local seulement). */
  async listAccessSessions(): Promise<{ sessions: AccessSession[] }> {
    return this.request<{ sessions: AccessSession[] }>("/v1/local/access-sessions");
  }
  /** Révoque une session d'accès (jeton local seulement) ; 404 : inconnue ou déjà révoquée. */
  async revokeAccessSession(id: string): Promise<{ id: string; revoked: true }> {
    return this.request<{ id: string; revoked: true }>(`/v1/local/access-sessions/${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  // -- Boîte mail de la machine (LOKKAL §7.25, jeton local ; passerelle : 403) -------------------

  async listLocalConnectors(): Promise<LocalConnectorsListing> {
    return this.request<LocalConnectorsListing>("/v1/local/connectors");
  }
  /** Testée (IMAP puis SMTP) avant d'être rangée : 400 réglages ou secret, 422 identifiants refusés, 502 injoignable. */
  async putLocalMail(req: PutLocalMailRequest): Promise<LocalMailCard> {
    return this.request<LocalMailCard>("/v1/local/connectors/mail", { method: "PUT", body: JSON.stringify(req) });
  }
  async testLocalMail(): Promise<ConnectorTestResult> {
    return this.request<ConnectorTestResult>("/v1/local/connectors/mail/test", { method: "POST" });
  }
  async deleteLocalMail(): Promise<{ revoked: boolean }> {
    return this.request<{ revoked: boolean }>("/v1/local/connectors/mail", { method: "DELETE" });
  }

  // -- Miroir de la machine (LOKKAL §7.23, jeton local) --------------------------------------------

  async getLocalMirror(): Promise<LocalMirrorStatus> {
    return this.request<LocalMirrorStatus>("/v1/local/mirror");
  }
  /** 202 avec l'état ; 409 en pause (copies effacées : reprendre d'abord). */
  async resyncLocalMirror(): Promise<LocalMirrorStatus> {
    return this.request<LocalMirrorStatus>("/v1/local/mirror/resync", { method: "POST" });
  }
  /** Reprise après effacement des copies : tout est renvoyé. */
  async resumeLocalMirror(): Promise<LocalMirrorStatus> {
    return this.request<LocalMirrorStatus>("/v1/local/mirror/resume", { method: "POST" });
  }
  async listLocalMirrorPages(): Promise<{ pages: LocalMirrorPage[]; space: MirrorSpace | null }> {
    return this.request<{ pages: LocalMirrorPage[]; space: MirrorSpace | null }>("/v1/local/mirror/pages");
  }
  /** « Garder en ligne » : copie servie machine éteinte (400 corps, 404 page inconnue, 409 `local_page`). */
  async setLocalMirrorPage(pageId: string, mirror: boolean): Promise<{ page_id: string; mirror: boolean }> {
    return this.request<{ page_id: string; mirror: boolean }>(`/v1/local/mirror/pages/${encodeURIComponent(pageId)}`, { method: "PUT", body: JSON.stringify({ mirror }) });
  }
  async listLocalMirrorProjects(): Promise<{ projects: LocalMirrorProject[] }> {
    return this.request<{ projects: LocalMirrorProject[] }>("/v1/local/mirror/projects");
  }
  async setLocalMirrorProject(project: string, mirror: boolean): Promise<{ project: string; mirror: boolean }> {
    return this.request<{ project: string; mirror: boolean }>(`/v1/local/mirror/projects/${encodeURIComponent(project)}`, { method: "PUT", body: JSON.stringify({ mirror }) });
  }

  /** Confiance aux hooks du dépôt de ce fil, pour CETTE empreinte (409 si le bloc a changé depuis l'ouverture). */
  async trustProjectHooks(threadId: string, sha256: string): Promise<{ thread_id: string; root: string; sha256: string; trusted: true }> {
    return this.request<{ thread_id: string; root: string; sha256: string; trusted: true }>("/v1/local/hooks/trust", {
      method: "POST",
      body: JSON.stringify({ thread_id: threadId, sha256 }),
    });
  }

  // -- X17 : projets d'équipe (session du compte ; 404 tant que le drapeau `team` est éteint) --------------

  private pj(id: string, tail = ""): string {
    return `/v1/projects/${encodeURIComponent(id)}${tail}`;
  }
  /** Un projet « SSO obligatoire » sans connexion SSO récente arrive réduit (`GatedProject`, §7.24). */
  async listProjects(): Promise<{ projects: ProjectEntry[]; invitations: number }> {
    return this.request<{ projects: ProjectEntry[]; invitations: number }>("/v1/projects");
  }
  async createProject(req: { name: string; description?: string }): Promise<Project> {
    return this.request<Project>("/v1/projects", { method: "POST", body: JSON.stringify(req) });
  }
  async getProject(id: string): Promise<Project> {
    return this.request<Project>(this.pj(id));
  }
  async patchProject(id: string, req: Partial<Pick<Project, "name" | "description" | "budget" | "mirror">> & { repos?: string[] }): Promise<Project> {
    return this.request<Project>(this.pj(id), { method: "PATCH", body: JSON.stringify(req) });
  }
  async deleteProject(id: string): Promise<{ deleted: true }> {
    return this.request<{ deleted: true }>(this.pj(id), { method: "DELETE" });
  }
  async listProjectMembers(id: string): Promise<{ members: ProjectMember[] }> {
    return this.request<{ members: ProjectMember[] }>(this.pj(id, "/members"));
  }
  async setProjectMemberRole(id: string, account: string, role: ProjectRole): Promise<ProjectMember> {
    return this.request<ProjectMember>(this.pj(id, `/members/${encodeURIComponent(account)}`), { method: "PATCH", body: JSON.stringify({ role }) });
  }
  async removeProjectMember(id: string, account: string): Promise<{ removed: true }> {
    return this.request<{ removed: true }>(this.pj(id, `/members/${encodeURIComponent(account)}`), { method: "DELETE" });
  }
  async listProjectInvitations(id: string): Promise<{ invitations: ProjectInvitation[] }> {
    return this.request<{ invitations: ProjectInvitation[] }>(this.pj(id, "/invitations"));
  }
  async inviteToProject(id: string, email: string, role: ProjectRole = "member"): Promise<ProjectInvitation> {
    return this.request<ProjectInvitation>(this.pj(id, "/invitations"), { method: "POST", body: JSON.stringify({ email, role }) });
  }
  async revokeProjectInvitation(id: string, iv: string): Promise<{ revoked: true }> {
    return this.request<{ revoked: true }>(this.pj(id, `/invitations/${encodeURIComponent(iv)}`), { method: "DELETE" });
  }
  async listMyInvitations(): Promise<{ invitations: MyInvitation[] }> {
    return this.request<{ invitations: MyInvitation[] }>("/v1/projects/invitations");
  }
  async answerInvitation(iv: string, accept: boolean): Promise<Project | { declined: true }> {
    return this.request<Project | { declined: true }>(`/v1/projects/invitations/${encodeURIComponent(iv)}/${accept ? "accept" : "decline"}`, { method: "POST" });
  }
  async listProjectSkills(id: string): Promise<{ skills: ProjectSkill[] }> {
    return this.request<{ skills: ProjectSkill[] }>(this.pj(id, "/skills"));
  }
  async putProjectSkill(id: string, name: string, req: { source: string; description?: string; requires_local?: boolean }): Promise<ProjectSkill> {
    return this.request<ProjectSkill>(this.pj(id, `/skills/${encodeURIComponent(name)}`), { method: "PUT", body: JSON.stringify(req) });
  }
  async removeProjectSkill(id: string, name: string): Promise<{ removed: true }> {
    return this.request<{ removed: true }>(this.pj(id, `/skills/${encodeURIComponent(name)}`), { method: "DELETE" });
  }
  async getProjectRules(id: string): Promise<{ rules: ProjectRules }> {
    return this.request<{ rules: ProjectRules }>(this.pj(id, "/rules"));
  }
  /** Restreindre seulement : `allow` ou `mode: auto` → 400 `rules_widen`. */
  async putProjectRules(id: string, rules: ProjectRules): Promise<{ rules: ProjectRules }> {
    return this.request<{ rules: ProjectRules }>(this.pj(id, "/rules"), { method: "PUT", body: JSON.stringify(rules) });
  }
  async listProjectSecrets(id: string): Promise<{ secrets: { name: string; description?: string | null }[] }> {
    return this.request<{ secrets: { name: string; description?: string | null }[] }>(this.pj(id, "/secrets"));
  }
  /** Un NOM et sa description, jamais une valeur (un corps avec `value` → 400 `secret_value_refused`). */
  async putProjectSecret(id: string, name: string, description?: string): Promise<{ name: string; description?: string | null }> {
    return this.request<{ name: string; description?: string | null }>(this.pj(id, `/secrets/${encodeURIComponent(name)}`), { method: "PUT", body: JSON.stringify({ description }) });
  }
  async removeProjectSecret(id: string, name: string): Promise<{ removed: true }> {
    return this.request<{ removed: true }>(this.pj(id, `/secrets/${encodeURIComponent(name)}`), { method: "DELETE" });
  }
  /** Projet en miroir seulement (409 `mirror_off` sinon). */
  async listProjectNotes(id: string, since?: string): Promise<{ notes: ProjectNote[]; cursor: string | number | null }> {
    return this.request<{ notes: ProjectNote[]; cursor: string | number | null }>(this.pj(id, `/notes${since ? `?since=${encodeURIComponent(since)}` : ""}`));
  }
  /** Versions remplacées ou oubliées des notes d'un projet d'équipe (maintainer ; §7.15, §7.23). */
  async listProjectQuarantine(id: string): Promise<{ quarantine: QuarantinedNote[] }> {
    return this.request<{ quarantine: QuarantinedNote[] }>(this.pj(id, "/notes/quarantine"));
  }
  /** Remet une version de la quarantaine en version courante (maintainer) ; la version courante y part à son tour.
   * 404 ligne inconnue, 409 `already_current`. */
  async restoreQuarantinedNote(id: string, quarantineId: number | string): Promise<{ note: ProjectNote }> {
    return this.request<{ note: ProjectNote }>(this.pj(id, `/notes/quarantine/${encodeURIComponent(String(quarantineId))}/restore`), { method: "POST" });
  }
  /** Les agents rattachés au projet par TOUS ses membres (§7.27.2) : les miens complets, ceux des autres réduits. */
  async listProjectAgents(id: string): Promise<{ agents: ProjectAgentEntry[] }> {
    return this.request<{ agents: ProjectAgentEntry[] }>(this.pj(id, "/agents"));
  }
  /** Son propriétaire, ou l'owner du projet (journalisé) ; 403 sinon, 404 hors du projet. */
  async disarmProjectAgent(id: string, agentId: string): Promise<{ agent: ProjectAgentEntry }> {
    return this.request<{ agent: ProjectAgentEntry }>(this.pj(id, `/agents/${encodeURIComponent(agentId)}/disarm`), { method: "POST" });
  }
  async getProjectBudget(id: string): Promise<ProjectBudgetView> {
    return this.request<ProjectBudgetView>(this.pj(id, "/budget"));
  }
  /** Owner ou maintainer ; `daily` et/ou `monthly`. */
  async putProjectBudget(id: string, budget: Partial<ProjectBudgetCap>): Promise<{ budget: ProjectBudgetCap }> {
    return this.request<{ budget: ProjectBudgetCap }>(this.pj(id, "/budget"), { method: "PUT", body: JSON.stringify(budget) });
  }
  async deleteProjectBudget(id: string): Promise<{ budget: null }> {
    return this.request<{ budget: null }>(this.pj(id, "/budget"), { method: "DELETE" });
  }
  /** Journal du projet (maintainer), le plus récent d'abord. */
  async getProjectAudit(id: string, limit?: number): Promise<{ events: ProjectAuditEvent[] }> {
    return this.request<{ events: ProjectAuditEvent[] }>(this.pj(id, `/audit${limit ? `?limit=${limit}` : ""}`));
  }

  // -- SSO OIDC des équipes (LOKKAL §7.24, drapeau `sso` ; éteint : 404) ------------------------

  async listSsoConnections(): Promise<{ connections: SsoConnection[] }> {
    return this.request<{ connections: SsoConnection[] }>("/v1/sso/connections");
  }
  /** 5 par compte ; une VALEUR de secret dans le corps → 400 `secret_value_refused` (elle passe par `setSsoClientSecret`). */
  async createSsoConnection(req: SsoConnectionInput): Promise<SsoConnection> {
    return this.request<SsoConnection>("/v1/sso/connections", { method: "POST", body: JSON.stringify(req) });
  }
  async getSsoConnection(id: string): Promise<SsoConnection> {
    return this.request<SsoConnection>(this.sc(id));
  }
  async patchSsoConnection(id: string, req: Partial<SsoConnectionInput>): Promise<SsoConnection> {
    return this.request<SsoConnection>(this.sc(id), { method: "PATCH", body: JSON.stringify(req) });
  }
  async deleteSsoConnection(id: string): Promise<{ deleted: true }> {
    return this.request<{ deleted: true }>(this.sc(id), { method: "DELETE" });
  }
  /** Écriture seule : la valeur part au coffre du noyau et ne revient jamais. */
  async setSsoClientSecret(id: string, value: string): Promise<{ client_secret: { name: string; set: true } }> {
    return this.request<{ client_secret: { name: string; set: true } }>(this.sc(id, "/client-secret"), { method: "PUT", body: JSON.stringify({ value }) });
  }
  async addSsoDomain(id: string, domain: string): Promise<SsoDomain> {
    return this.request<SsoDomain>(this.sc(id, "/domains"), { method: "POST", body: JSON.stringify({ domain }) });
  }
  /** 409 `not_verified` (TXT absent ou différent) | 409 `domain_claimed` | 503 `dns_unavailable`. */
  async verifySsoDomain(id: string, domain: string): Promise<SsoDomain> {
    return this.request<SsoDomain>(this.sc(id, `/domains/${encodeURIComponent(domain)}/verify`), { method: "POST" });
  }
  async removeSsoDomain(id: string, domain: string): Promise<{ removed: true }> {
    return this.request<{ removed: true }>(this.sc(id, `/domains/${encodeURIComponent(domain)}`), { method: "DELETE" });
  }
  async getSsoAudit(id: string, limit?: number): Promise<{ events: SsoAuditEvent[] }> {
    return this.request<{ events: SsoAuditEvent[] }>(this.sc(id, `/audit${limit ? `?limit=${limit}` : ""}`));
  }
  /** 404 sans lien ; 403 `forbidden` hors propriétaire. */
  async getProjectSso(projectId: string): Promise<SsoBinding> {
    return this.request<SsoBinding>(this.pj(projectId, "/sso"));
  }
  async putProjectSso(projectId: string, req: SsoBindingInput): Promise<SsoBinding> {
    return this.request<SsoBinding>(this.pj(projectId, "/sso"), { method: "PUT", body: JSON.stringify(req) });
  }
  async deleteProjectSso(projectId: string): Promise<{ removed: true }> {
    return this.request<{ removed: true }>(this.pj(projectId, "/sso"), { method: "DELETE" });
  }
  /** Public (sans session) : la clé de l'appareil est générée par l'appelant, comme pour le code e-mail. */
  async startOidc(req: OidcStartRequest): Promise<OidcStart> {
    return this.request<OidcStart>("/v1/auth/oidc/start", { method: "POST", body: JSON.stringify(req) });
  }
  /** Public : rend l'appareil enrôlé (`approved_via = "sso:<sc>"`) ; la session s'ouvre ensuite par le défi habituel. */
  async oidcCallback(req: OidcCallbackRequest): Promise<OidcCallbackResult> {
    return this.request<OidcCallbackResult>("/v1/auth/oidc/callback", { method: "POST", body: JSON.stringify(req) });
  }
  private sc(id: string, rest = ""): string {
    return `/v1/sso/connections/${encodeURIComponent(id)}${rest}`;
  }

  // ── X18 (LOKKAL §7.18) : incidents (drapeau `operate`) et plan (drapeau `plan`) ; drapeau éteint = 404.
  async listAlertSources(): Promise<{ sources: AlertSource[] }> {
    return this.request<{ sources: AlertSource[] }>("/v1/alerts/sources");
  }
  /** La clé (ou le jeton Bearer) n'est rendue qu'ICI et à la rotation. */
  async createAlertSource(req: { name: string; format: AlertSource["format"]; auth?: AlertSource["auth"] }): Promise<AlertSourceSecret> {
    return this.request<AlertSourceSecret>("/v1/alerts/sources", { method: "POST", body: JSON.stringify(req) });
  }
  async rotateAlertSource(id: string): Promise<AlertSourceSecret> {
    return this.request<AlertSourceSecret>(`/v1/alerts/sources/${encodeURIComponent(id)}/secret`, { method: "POST" });
  }
  async deleteAlertSource(id: string): Promise<{ deleted: true }> {
    return this.request<{ deleted: true }>(`/v1/alerts/sources/${encodeURIComponent(id)}`, { method: "DELETE" });
  }
  async listIncidents(q: { state?: IncidentState | "live"; limit?: number; before?: string } = {}): Promise<{ incidents: Incident[]; next_before: string | null }> {
    const p = new URLSearchParams();
    if (q.state) p.set("state", q.state);
    if (q.limit) p.set("limit", String(q.limit));
    if (q.before) p.set("before", q.before);
    const qs = p.toString();
    return this.request<{ incidents: Incident[]; next_before: string | null }>(`/v1/incidents${qs ? `?${qs}` : ""}`);
  }
  async getIncident(id: string): Promise<Incident> {
    return this.request<Incident>(`/v1/incidents/${encodeURIComponent(id)}`);
  }
  async ackIncident(id: string): Promise<Incident> {
    return this.request<Incident>(`/v1/incidents/${encodeURIComponent(id)}/ack`, { method: "POST" });
  }
  async resolveIncident(id: string, note?: string): Promise<Incident> {
    return this.request<Incident>(`/v1/incidents/${encodeURIComponent(id)}/resolve`, { method: "POST", body: JSON.stringify(note ? { note } : {}) });
  }
  async listPlanCards(q: { project?: string; roots?: boolean } = {}): Promise<{ cards: PlanCard[] }> {
    const p = new URLSearchParams();
    if (q.project) p.set("project", q.project);
    if (q.roots) p.set("roots", "1");
    const qs = p.toString();
    return this.request<{ cards: PlanCard[] }>(`/v1/plan/cards${qs ? `?${qs}` : ""}`);
  }
  async createPlanCard(req: PlanCardInput & { title: string }): Promise<PlanCard> {
    return this.request<PlanCard>("/v1/plan/cards", { method: "POST", body: JSON.stringify(req) });
  }
  async getPlanCard(id: string): Promise<PlanCardDetail> {
    return this.request<PlanCardDetail>(`/v1/plan/cards/${encodeURIComponent(id)}`);
  }
  /** `status` sur une carte mère → 400 `computed`. */
  async patchPlanCard(id: string, req: PlanCardInput): Promise<PlanCard> {
    return this.request<PlanCard>(`/v1/plan/cards/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(req) });
  }
  /** Les filles remontent d'un cran (`lifted`). */
  async deletePlanCard(id: string): Promise<{ deleted: true; lifted: string[] }> {
    return this.request<{ deleted: true; lifted: string[] }>(`/v1/plan/cards/${encodeURIComponent(id)}`, { method: "DELETE" });
  }
  /** Ce que reçoit un fil (ou un agent) qui travaille sur la carte. */
  async getPlanContext(id: string): Promise<PlanContext> {
    return this.request<PlanContext>(`/v1/plan/cards/${encodeURIComponent(id)}/context`);
  }
  async attachPlanThread(id: string, threadId: string): Promise<PlanCard> {
    return this.request<PlanCard>(`/v1/plan/cards/${encodeURIComponent(id)}/threads`, { method: "POST", body: JSON.stringify({ thread_id: threadId }) });
  }
  async detachPlanThread(id: string, threadId: string): Promise<PlanCard> {
    return this.request<PlanCard>(`/v1/plan/cards/${encodeURIComponent(id)}/threads/${encodeURIComponent(threadId)}`, { method: "DELETE" });
  }
  async listPlanProposals(q: { card_id?: string; state?: PlanProposal["state"] } = {}): Promise<{ proposals: PlanProposal[] }> {
    const p = new URLSearchParams();
    if (q.card_id) p.set("card_id", q.card_id);
    if (q.state) p.set("state", q.state);
    const qs = p.toString();
    return this.request<{ proposals: PlanProposal[] }>(`/v1/plan/proposals${qs ? `?${qs}` : ""}`);
  }
  async decidePlanProposal(id: string, decision: "accept" | "refuse"): Promise<{ proposal: PlanProposal; cards: PlanCard[] }> {
    return this.request<{ proposal: PlanProposal; cards: PlanCard[] }>(`/v1/plan/proposals/${encodeURIComponent(id)}/${decision}`, { method: "POST" });
  }
  async getBrief(): Promise<{ agent: Agent | null }> {
    return this.request<{ agent: Agent | null }>("/v1/plan/brief");
  }
  /** Crée (201) ou rend (200) l'agent « Brief du matin », armé. */
  async setBrief(req: { cron?: string; tz?: string; model?: string } = {}): Promise<{ agent: Agent }> {
    return this.request<{ agent: Agent }>("/v1/plan/brief", { method: "POST", body: JSON.stringify(req) });
  }
  async deleteBrief(): Promise<{ deleted: boolean }> {
    return this.request<{ deleted: boolean }>("/v1/plan/brief", { method: "DELETE" });
  }
  /** Livraison du brief (§7.18.5). */
  async getBriefDelivery(): Promise<BriefDelivery> {
    return this.request<BriefDelivery>("/v1/plan/brief/delivery");
  }
  /** 409 `no_telegram` | `no_mail_connector`, 503 `approvals_unavailable`, 400 `invalid`. Une adresse nouvelle pose une carte forte. */
  async putBriefDelivery(req: { telegram?: boolean; email?: string | null }): Promise<BriefDelivery> {
    return this.request<BriefDelivery>("/v1/plan/brief/delivery", { method: "PUT", body: JSON.stringify(req) });
  }

  /** Délie une machine : son jeton est révoqué, la passerelle se ferme (404 : machine inconnue de ce compte). */
  /** `POST /v1/link/machines/{id}/rename {name}` (GATEWAY.md §4.1) : 400 `name_invalid` / `name_reserved`, 409 `name_taken`, 429 `rate` (5 par jour). */
  async renameMachine(machineId: string, name: string): Promise<RenamedMachine> {
    return this.request<RenamedMachine>(`/v1/link/machines/${encodeURIComponent(machineId)}/rename`, { method: "POST", body: JSON.stringify({ name }) });
  }
  async revokeMachine(machineId: string): Promise<{ revoked: true }> {
    return this.request<{ revoked: true }>(`/v1/link/machines/${encodeURIComponent(machineId)}/revoke`, { method: "POST" });
  }

  /** Construit l'export tout de suite (202 `ready`) ; au plus un par 24 h : 429 `export_limit` + `retry_at`. */
  async startAccountExport(): Promise<AccountExport> {
    return this.request<AccountExport>("/v1/account/export", { method: "POST" });
  }

  async getAccountExport(id: string): Promise<AccountExport> {
    return this.request<AccountExport>(`/v1/account/exports/${encodeURIComponent(id)}`);
  }

  /** Télécharge le JSON de l'export (route authentifiée : un simple lien ne porterait pas le jeton). 410 `export_expired` après 24 h. */
  async downloadAccountExport(id: string): Promise<AccountExportFile> {
    const path = `/v1/account/exports/${encodeURIComponent(id)}/download`;
    const res = await this.fetchImpl(`${this.baseUrl}${path}`, { headers: this.headers() });
    const text = await readAllText(res);
    if (!res.ok) {
      let parsed: unknown = text;
      try {
        parsed = JSON.parse(text);
      } catch {
        /* corps non JSON conservé tel quel */
      }
      throw new NokkerApiError(`${path} → ${res.status}`, res.status, parsed);
    }
    return { filename: `nokker-export-${id}.json`, json: text };
  }

  /** Pose la carte d'approbation forte de suppression (202). L'effacement n'a lieu qu'une fois la carte accordée. */
  async deleteAccount(): Promise<AccountDeleteResult> {
    return this.request<AccountDeleteResult>("/v1/account/delete", { method: "POST" });
  }

  /** 404 tant que l'abonnement n'est pas activé côté noyau. */
  async getBillingStatus(): Promise<BillingStatus> {
    return this.request<BillingStatus>("/v1/billing/plan");
  }

  // ── X23 (LOKKAL §7.29) : le foyer. Drapeau `household` éteint = 404 partout ; sans foyer, GET /v1/household = 404.
  async getHousehold(): Promise<Household> {
    return this.request<Household>("/v1/household");
  }
  /** 409 `household_exists` ; 402 `plan_required` quand la facturation exige Famille ou Large. */
  async createHousehold(name?: string): Promise<Household> {
    return this.request<Household>("/v1/household", { method: "POST", body: JSON.stringify(name ? { name } : {}) });
  }
  async deleteHousehold(): Promise<{ deleted: true }> {
    return this.request<{ deleted: true }>("/v1/household", { method: "DELETE" });
  }
  async getHouseholdConsentText(lang: "fr" | "en"): Promise<HouseholdConsentText> {
    return this.request<HouseholdConsentText>(`/v1/household/consent?lang=${lang}`);
  }
  async listHouseholdConsents(): Promise<{ consents: HouseholdConsentRecord[] }> {
    return this.request<{ consents: HouseholdConsentRecord[] }>("/v1/household/consents");
  }
  async listHouseholdInvitations(): Promise<{ invitations: HouseholdInvitation[] }> {
    return this.request<{ invitations: HouseholdInvitation[] }>("/v1/household/invitations");
  }
  async inviteToHousehold(email: string, profile: HouseholdProfile = "adult", attestation?: HouseholdAttestation, firstName?: string): Promise<HouseholdInvitation> {
    const first = firstName?.trim();
    return this.request<HouseholdInvitation>("/v1/household/invitations", { method: "POST", body: JSON.stringify({ email, profile, ...(attestation ? { attestation } : {}), ...(first ? { first_name: first } : {}) }) });
  }
  /** `POST /v1/household/invitations/{id}/resend` (payeur) : renvoie le mail ; 409 `mail_limit` (3 envois au plus), `not_pending`, `mail_unavailable`. */
  async resendHouseholdInvitation(id: string, lang?: string): Promise<HouseholdInvitation> {
    return this.request<HouseholdInvitation>(`/v1/household/invitations/${encodeURIComponent(id)}/resend`, { method: "POST", body: JSON.stringify(lang ? { lang } : {}) });
  }
  async revokeHouseholdInvitation(id: string): Promise<{ revoked: true }> {
    return this.request<{ revoked: true }>(`/v1/household/invitations/${encodeURIComponent(id)}`, { method: "DELETE" });
  }
  async listReceivedHouseholdInvitations(): Promise<{ invitations: ReceivedHouseholdInvitation[] }> {
    return this.request<{ invitations: ReceivedHouseholdInvitation[] }>("/v1/household/invitations/received");
  }
  async answerHouseholdInvitation(id: string, accept: boolean): Promise<Household | { declined: true }> {
    return this.request<Household | { declined: true }>(`/v1/household/invitations/${encodeURIComponent(id)}/${accept ? "accept" : "decline"}`, { method: "POST" });
  }
  /** Le payeur retire un membre ; un adulte se retire lui-même (« Quitter »). 409 `payer_fixed`, 403 `minor_cannot_leave`. */
  async removeHouseholdMember(account: string): Promise<{ removed: true }> {
    return this.request<{ removed: true }>(`/v1/household/members/${encodeURIComponent(account)}`, { method: "DELETE" });
  }
  /** `null` = aucun plafond ; `resetHouseholdCap` = retour au défaut. */
  async setHouseholdCap(account: string, turnsPerDay: number | null): Promise<HouseholdMember> {
    return this.request<HouseholdMember>(`/v1/household/members/${encodeURIComponent(account)}/cap`, { method: "PUT", body: JSON.stringify({ turns_per_day: turnsPerDay }) });
  }
  async resetHouseholdCap(account: string): Promise<HouseholdMember> {
    return this.request<HouseholdMember>(`/v1/household/members/${encodeURIComponent(account)}/cap`, { method: "DELETE" });
  }
  async setHouseholdProfile(account: string, profile: HouseholdProfile, attestation?: HouseholdAttestation): Promise<HouseholdMember> {
    return this.request<HouseholdMember>(`/v1/household/members/${encodeURIComponent(account)}/profile`, { method: "PUT", body: JSON.stringify({ profile, ...(attestation ? { attestation } : {}) }) });
  }
  async renewHouseholdConsent(account: string, attestation: HouseholdAttestation): Promise<HouseholdMember> {
    return this.request<HouseholdMember>(`/v1/household/members/${encodeURIComponent(account)}/consent`, { method: "POST", body: JSON.stringify({ attestation }) });
  }
  /** Le profil passe `suspended` : plus aucun tour. */
  async revokeHouseholdConsent(account: string): Promise<HouseholdMember> {
    return this.request<HouseholdMember>(`/v1/household/members/${encodeURIComponent(account)}/consent`, { method: "DELETE" });
  }
  async getHouseholdPolicy(): Promise<HouseholdPolicy> {
    return this.request<HouseholdPolicy>("/v1/household/policy");
  }
  async setHouseholdPolicy(p: Partial<HouseholdPolicy>): Promise<HouseholdPolicy> {
    return this.request<HouseholdPolicy>("/v1/household/policy", { method: "PUT", body: JSON.stringify(p) });
  }
  async listHouseholdNotes(since?: number): Promise<{ notes: HouseholdNote[]; cursor: number | null }> {
    return this.request<{ notes: HouseholdNote[]; cursor: number | null }>(`/v1/household/notes${since != null ? `?since=${since}` : ""}`);
  }
  async putHouseholdNote(name: string, note: { kind: HouseholdNote["kind"]; title: string; text: string; base_sha?: string; deleted?: boolean }): Promise<{ note: HouseholdNote | null; accepted: number; skipped: number; quarantined: number; refused: number }> {
    return this.request(`/v1/household/notes/${encodeURIComponent(name)}`, { method: "PUT", body: JSON.stringify(note) });
  }
  async forgetHouseholdNote(name: string): Promise<{ forgotten: boolean }> {
    return this.request<{ forgotten: boolean }>(`/v1/household/notes/${encodeURIComponent(name)}`, { method: "DELETE" });
  }
  async listHouseholdQuarantine(): Promise<{ quarantine: HouseholdQuarantined[] }> {
    return this.request<{ quarantine: HouseholdQuarantined[] }>("/v1/household/notes/quarantine");
  }
  async restoreHouseholdQuarantine(id: string): Promise<{ note: HouseholdNote }> {
    return this.request<{ note: HouseholdNote }>(`/v1/household/notes/quarantine/${encodeURIComponent(id)}/restore`, { method: "POST" });
  }
  async listHouseholdApprovals(): Promise<{ approvals: HouseholdApproval[] }> {
    return this.request<{ approvals: HouseholdApproval[] }>("/v1/household/approvals");
  }
  async householdApprovalChallenge(id: string, member: string): Promise<{ challenge: string; nonce: string; exp: number }> {
    return this.request<{ challenge: string; nonce: string; exp: number }>(`/v1/household/approvals/${encodeURIComponent(id)}/challenge`, { method: "POST", body: JSON.stringify({ member }) });
  }
  /** Seul le représentant décide, depuis SES appareils (passkey UV ou Mini App). */
  async householdApprovalDecision(
    id: string,
    body: { member: string; decision: "approve" | "reject"; challenge: string; device_id: string; signature?: string; init_data?: string; webauthn?: { client_data_json: string; authenticator_data: string; signature: string } },
  ): Promise<HouseholdApproval["approval"]> {
    return this.request<HouseholdApproval["approval"]>(`/v1/household/approvals/${encodeURIComponent(id)}/decision`, { method: "POST", body: JSON.stringify(body) });
  }

  // ── LOKKAL §7.28 : sessions de code d'un compte. Drapeau `code.enabled` éteint = 404 partout ; le jeton local : 403
  // `account_required`.
  async listCodeSessions(): Promise<CodeSessionList> {
    return this.request<CodeSessionList>("/v1/code/sessions");
  }
  /** 409 `session_limit` ; 400 `bad_mode`, `bad_repo`, `host_not_allowed`… ; 502 `clone_failed` ; 503 `git_missing`. */
  async createCodeSession(body: CodeSessionCreate = {}): Promise<CodeSession> {
    return this.request<CodeSession>("/v1/code/sessions", { method: "POST", body: JSON.stringify(body) });
  }
  async getCodeSession(id: string): Promise<CodeSession> {
    return this.request<CodeSession>(`/v1/code/sessions/${encodeURIComponent(id)}`);
  }
  /** Ferme (bac à sable libéré, espace gardé) ; `purge` efface aussi l'espace de travail et les points de retour. */
  async closeCodeSession(id: string, purge = false): Promise<CodeSessionClosed> {
    return this.request<CodeSessionClosed>(`/v1/code/sessions/${encodeURIComponent(id)}${purge ? "?purge=1" : ""}`, { method: "DELETE" });
  }
  /** Confiance du propriétaire à l'arbre `.nokker/skills` de la session, pour CETTE empreinte (lue dans `skills.sha256`). */
  async trustCodeSessionSkills(id: string, sha256: string): Promise<CodeSkillsTrusted> {
    return this.request<CodeSkillsTrusted>(`/v1/code/sessions/${encodeURIComponent(id)}/skills/trust`, { method: "POST", body: JSON.stringify({ sha256 }) });
  }
  /** Points de retour de la session, hors tour, avec les portes de la boucle : 200 `{content, is_error}`, ou 202
   * `{approval_id}` (une restauration : carte forte, décidée par `/v1/approvals/{id}/decision`). 409 `turn_running`. */
  async callCodeSessionTool(id: string, name: CodeToolName, args: Record<string, unknown> = {}): Promise<LocalToolOutcome> {
    return this.request<LocalToolOutcome>(`/v1/code/sessions/${encodeURIComponent(id)}/tools/call`, { method: "POST", body: JSON.stringify({ name, arguments: args }) });
  }
  /** Changes the permission mode of an open code session: 400 `bad_mode` outside `modes` or above the project rules. */
  async setCodeSessionMode(id: string, mode: PermissionMode): Promise<SessionModeState> {
    return this.request<SessionModeState>(`/v1/code/sessions/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ mode }) });
  }
  async listCodeCredentials(): Promise<{ credentials: CodeCredential[] }> {
    return this.request<{ credentials: CodeCredential[] }>("/v1/code/credentials");
  }
  /** Valeur `jeton` ou `utilisateur:jeton`, en écriture seule : rien ne la relit. */
  async putCodeCredential(name: string, value: string): Promise<{ name: string; set: true }> {
    return this.request<{ name: string; set: true }>(`/v1/code/credentials/${encodeURIComponent(name)}`, { method: "PUT", body: JSON.stringify({ value }) });
  }
  async deleteCodeCredential(name: string): Promise<{ name: string; deleted: true }> {
    return this.request<{ name: string; deleted: true }>(`/v1/code/credentials/${encodeURIComponent(name)}`, { method: "DELETE" });
  }

  /** `code` : code d'essai (voucher) — session d'essai d'un mois, carte enregistrée, jamais de coupon. */
  async billingCheckout(plan: string, code?: string): Promise<{ url: string }> {
    return this.request<{ url: string }>("/v1/billing/checkout", {
      method: "POST",
      body: JSON.stringify(code ? { plan, code } : { plan }),
    });
  }

  async checkVoucher(code: string): Promise<VoucherCheck> {
    return this.request<VoucherCheck>(`/v1/billing/voucher?code=${encodeURIComponent(code)}`);
  }

  async billingPortal(): Promise<{ url: string }> {
    return this.request<{ url: string }>("/v1/billing/portal", { method: "POST" });
  }

  // -- Connecteurs (session requise) ------------------------------------------------------

  // -- Sites connectés (noyau Lokkal, docs/CONNECTED-SITES.md §15 ; voir sites.ts) --
  async listSites(): Promise<SitesListing> {
    return this.request<SitesListing>("/v1/local/sites");
  }
  async acceptSiteConsent(site: string, version: string): Promise<void> {
    await this.request<unknown>("/v1/local/sites/consent", { method: "POST", body: JSON.stringify({ site, version }) });
  }
  /** Ajoute un compte et lance la connexion : jamais de mot de passe ici (le noyau ouvre une demande `password`). */
  async addSite(req: AddSiteRequest): Promise<SiteCard & { flow: string }> {
    return this.request<SiteCard & { flow: string }>("/v1/local/sites", { method: "POST", body: JSON.stringify(req) });
  }
  async getSite(id: string): Promise<SiteCard> {
    return this.request<SiteCard>(`/v1/local/sites/${encodeURIComponent(id)}`);
  }
  async connectSite(id: string, opts: { answer_here?: true } = {}): Promise<{ status: string }> {
    return this.request<{ status: string }>(`/v1/local/sites/${encodeURIComponent(id)}/connect`, { method: "POST", body: JSON.stringify(opts) });
  }
  /** Arrête une connexion en cours : la demande ouverte tombe, rien n'est rejoué (`failed`, signal `cancelled`). */
  async cancelSite(id: string): Promise<{ status: string }> {
    return this.request<{ status: string }>(`/v1/local/sites/${encodeURIComponent(id)}/cancel`, { method: "POST" });
  }
  /** Lien de passation `/sites/h/<jeton>` → adresse de l'écran du navigateur du site (une seule fois, 15 min). */
  async openSiteHandoff(token: string): Promise<{ screen_url: string }> {
    return this.request<{ screen_url: string }>(`/v1/local/sites/handoff/${encodeURIComponent(token)}`, { method: "POST" });
  }
  async patchSite(id: string, req: { label?: string; default?: true }): Promise<SiteCard> {
    return this.request<SiteCard>(`/v1/local/sites/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(req) });
  }
  async liftSitePause(id: string): Promise<SiteCard> {
    return this.request<SiteCard>(`/v1/local/sites/${encodeURIComponent(id)}/pause`, { method: "DELETE" });
  }
  async deleteSite(id: string, forgetCredentials = true): Promise<{ deleted: boolean }> {
    return this.request<{ deleted: boolean }>(`/v1/local/sites/${encodeURIComponent(id)}?forget_credentials=${forgetCredentials}`, { method: "DELETE" });
  }
  async getSiteRequest(rid: string): Promise<SiteRequest> {
    return this.request<SiteRequest>(`/v1/local/sites/requests/${encodeURIComponent(rid)}`);
  }
  async answerSiteRequest(rid: string, answer: { sealed: SealedValue } | { done: true }): Promise<void> {
    await this.request<unknown>(`/v1/local/sites/requests/${encodeURIComponent(rid)}/answer`, { method: "POST", body: JSON.stringify(answer) });
  }
  /** Remplacer le mot de passe enregistré : ouvre une demande `password`, à laquelle la page répond scellé. */
  async replaceSitePassword(id: string): Promise<{ request: SiteRequest }> {
    return this.request<{ request: SiteRequest }>(`/v1/local/sites/${encodeURIComponent(id)}/credentials`, { method: "POST" });
  }

  /** Cadre de l'aperçu cast (SCREEN-CAST, noyau Lokkal p2/cast-frame b48cc48) : URL signée de 2 min, servie par le noyau
   * avec sa propre CSP (sandbox allow-scripts, default-src 'none'). 404 : pas au propriétaire, inconnu, ou noyau d'avant ;
   * 413 `html_too_large`. */
  async castFrameUrl(castId: string): Promise<{ url: string; expires_at: string }> {
    return this.request<{ url: string; expires_at: string }>(`/v1/cast/${encodeURIComponent(castId)}/frame-url`, { method: "POST" });
  }

  /** Screens for the wall (core docs/SCREENS.md §3): signed URL (5 min) of the preview of the LATEST version, served by
   * the core under its own CSP (sandbox without scripts). 404 on an older core: fall back to `srcdoc`. */
  async screenFrameUrl(screenId: string): Promise<{ url: string; version: number }> {
    return this.request<{ url: string; version: number }>(`/v1/screens/${encodeURIComponent(screenId)}/frame-url`, { method: "POST" });
  }

  /** OAuth : URL du fournisseur à suivre dans le même onglet. 404 `provider_off`, 400 `bad_service`. */
  async startOAuth(provider: string, req: OAuthStartRequest): Promise<OAuthStartResult> {
    return this.request<OAuthStartResult>(`/v1/connectors/oauth/${encodeURIComponent(provider)}/start`, { method: "POST", body: JSON.stringify(req) });
  }

  async reconnectOAuth(oauthAccountId: string): Promise<OAuthStartResult> {
    return this.request<OAuthStartResult>(`/v1/connectors/oauth/accounts/${encodeURIComponent(oauthAccountId)}/reconnect`, { method: "POST" });
  }

  /** Le compte OAuth et TOUS ses connecteurs (partages compris) ; le jeton est révoqué chez le fournisseur. */
  async deleteOAuthAccount(oauthAccountId: string): Promise<{ revoked: boolean }> {
    return this.request<{ revoked: boolean }>(`/v1/connectors/oauth/accounts/${encodeURIComponent(oauthAccountId)}`, { method: "DELETE" });
  }

  /** Jeton du sélecteur Google (drive.file seul, ≤ 10 min) : à garder en mémoire le temps du sélecteur, jamais ailleurs. */
  async pickerGrant(connectorId: string): Promise<PickerGrant> {
    return this.request<PickerGrant>(`/v1/connectors/${encodeURIComponent(connectorId)}/picker`, { method: "POST" });
  }

  async listPickedFiles(connectorId: string): Promise<{ files: PickedFile[] }> {
    return this.request<{ files: PickedFile[] }>(`/v1/connectors/${encodeURIComponent(connectorId)}/files`);
  }

  async addPickedFiles(connectorId: string, ids: string[]): Promise<{ files: PickedFile[] }> {
    return this.request<{ files: PickedFile[] }>(`/v1/connectors/${encodeURIComponent(connectorId)}/picker/files`, { method: "POST", body: JSON.stringify({ ids }) });
  }

  async removePickedFile(connectorId: string, fileId: string): Promise<{ removed: boolean }> {
    return this.request<{ removed: boolean }>(`/v1/connectors/${encodeURIComponent(connectorId)}/files/${encodeURIComponent(fileId)}`, { method: "DELETE" });
  }

  /** `GET /v1/connectors` d'un noyau `connectors_multi` : toutes mes boîtes et agendas, ceux partagés avec moi, les
   * bénéficiaires possibles et les préréglages. */
  async listConnectorsMulti(): Promise<ConnectorsMultiListing> {
    return this.request<ConnectorsMultiListing>("/v1/connectors");
  }

  /** 201 carte (testé avant d'être enregistré) ; 409 `label_taken` | `too_many`, 400 `bad_label` | `bad_settings`… */
  async createConnector(req: CreateConnectorRequest): Promise<MultiConnector> {
    return this.request<MultiConnector>("/v1/connectors", { method: "POST", body: JSON.stringify(req) });
  }

  async patchConnector(id: string, req: PatchConnectorRequest): Promise<MultiConnector> {
    return this.request<MultiConnector>(`/v1/connectors/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(req) });
  }

  async testConnectorById(id: string): Promise<ConnectorTestResult> {
    return this.request<ConnectorTestResult>(`/v1/connectors/${encodeURIComponent(id)}/test`, { method: "POST" });
  }

  async deleteConnectorById(id: string): Promise<{ revoked: boolean }> {
    return this.request<{ revoked: boolean }>(`/v1/connectors/${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  /** Donner (ou monter) un accès = carte forte (202 pending) ; même niveau = 200 unchanged ; descendre = immédiat. */
  async grantConnector(id: string, accountId: string, level: ConnectorLevel): Promise<GrantResult> {
    return this.request<GrantResult>(`/v1/connectors/${encodeURIComponent(id)}/grants`, { method: "POST", body: JSON.stringify({ account_id: accountId, level }) });
  }

  /** Retirer un accès : le propriétaire pour un bénéficiaire, ou moi pour mon propre accès (`"me"`). */
  async revokeConnectorGrant(id: string, accountId: string | "me"): Promise<{ revoked: boolean }> {
    return this.request<{ revoked: boolean }>(`/v1/connectors/${encodeURIComponent(id)}/grants/${encodeURIComponent(accountId)}`, { method: "DELETE" });
  }

  async listConnectors(): Promise<ConnectorsListing> {
    return this.request<ConnectorsListing>("/v1/connectors");
  }

  /** Testé côté serveur AVANT d'être enregistré ; une erreur n'écrit rien. */
  async putConnector(kind: ConnectorKind, req: PutConnectorRequest): Promise<ConnectorCard> {
    return this.request<ConnectorCard>(`/v1/connectors/${kind}`, { method: "PUT", body: JSON.stringify(req) });
  }

  async testConnector(kind: ConnectorKind): Promise<ConnectorTestResult> {
    return this.request<ConnectorTestResult>(`/v1/connectors/${kind}/test`, { method: "POST" });
  }

  async deleteConnector(kind: ConnectorKind): Promise<{ revoked: boolean }> {
    return this.request<{ revoked: boolean }>(`/v1/connectors/${kind}`, { method: "DELETE" });
  }

  // -- Lokkal : réglage du premier lancement (docs/LOKKAL.md §7) ------------------------------

  async getLocalSetup(): Promise<LocalSetup> {
    return this.request<LocalSetup>("/v1/local/setup");
  }

  /** Essai d'un point d'accès « ma propre clé » ; la clé n'est jamais renvoyée. 200 même si `ok` est faux. */
  async testLocalModel(req: LocalModelTestRequest): Promise<LocalModelTestResult> {
    return this.request<LocalModelTestResult>("/v1/local/setup/models/test", { method: "POST", body: JSON.stringify(req) });
  }

  /** `GET /v1/capabilities` : fonctions actives pour l'appelant (404 : noyau d'avant 6aaccb4, le client sonde). */
  async getCapabilities(): Promise<Capabilities> {
    return this.request<Capabilities>("/v1/capabilities");
  }

  /** `GET /v1/account/models` (nokker.ai, BYOK cloud) : modèle par défaut, inférences du client, droit à la formule. */
  async getAccountModels(): Promise<AccountModels> {
    return this.request<AccountModels>("/v1/account/models");
  }

  /** `PUT /v1/account/models` : `byok` remplace la liste ; une clé omise reste au coffre. Rend l'état à jour. */
  async putAccountModels(req: PutAccountModelsRequest): Promise<AccountModels> {
    return this.request<AccountModels>("/v1/account/models", { method: "PUT", body: JSON.stringify(req) });
  }

  /** `POST /v1/account/models/test` : essai d'un point d'accès compatible OpenAI (200 même si `ok` est faux). */
  async testAccountModel(req: AccountModelTestRequest): Promise<AccountModelTestResult> {
    return this.request<AccountModelTestResult>("/v1/account/models/test", { method: "POST", body: JSON.stringify(req) });
  }

  /** Modèle par défaut et clés de l'utilisateur ; rend le réglage à jour (forme de `getLocalSetup`). */
  async putLocalModels(req: PutLocalModelsRequest): Promise<LocalSetup> {
    return this.request<LocalSetup>("/v1/local/setup/models", { method: "PUT", body: JSON.stringify(req) });
  }

  /** Marque le réglage comme terminé (rend `{done:true}`, sans condition côté noyau). */
  async finishLocalSetup(): Promise<{ done: true }> {
    return this.request<{ done: true }>("/v1/local/setup/done", { method: "POST" });
  }

  /** Démarre le flux d'appareil pour lier Lokkal à un compte nokker.ai (docs/LOKKAL.md §7.2). */
  async startLocalLink(): Promise<LocalLinkStart> {
    return this.request<LocalLinkStart>("/v1/local/link/start", { method: "POST" });
  }

  /** Sondage du flux d'appareil (404 `no_link_in_progress` sans flux). */
  async getLocalLinkStatus(): Promise<LocalLinkStatus> {
    return this.request<LocalLinkStatus>("/v1/local/link/status");
  }

  /** Délie Lokkal du compte : la clé du Router est effacée du coffre local et révoquée côté nokker.ai. */
  async unlinkLocal(): Promise<LocalLinkRemoved> {
    return this.request<LocalLinkRemoved>("/v1/local/link", { method: "DELETE" });
  }

  // -- Telegram (contrat C4) ---------------------------------------------------------------

  async createTelegramPairing(): Promise<TelegramPairing> {
    return this.request<TelegramPairing>("/v1/telegram/pairing", { method: "POST" });
  }

  // -- Aperçus (BUBBLES.md §5) -------------------------------------------------------

  async getPreview(url: string): Promise<Preview> {
    return this.request<Preview>(`/v1/previews?url=${encodeURIComponent(url)}`);
  }

  /** URL absolue d'une image re-servie par le noyau, à poser dans un `<img>`. Le noyau la SIGNE
   * (`/v1/previews/img/<sha>?exp=&sig=`, §9.3, TTL 24 h) : la chaîne de requête est gardée telle quelle, aucun
   * jeton n'est ajouté (un `<img>` ne pose jamais `Authorization`). */
  resolveUrl(path: string | null | undefined): string | null {
    if (!path) return null;
    if (/^https?:\/\//.test(path)) return path;
    return `${this.baseUrl}${path.startsWith("/") ? "" : "/"}${path}`;
  }

  // -- Notifications, utilisateurs, Crew (BUBBLES.md §9) ------------------------------

  /** §9.1 — bulles `notify` ouvertes adressées à l'appelant (pour qu'un rechargement ne les perde pas). */
  async listNotifications(): Promise<Bubble[]> {
    return this.request<Bubble[]>("/v1/notifications");
  }

  /** §9.2 — utilisateurs connus (cibles du partage, membres d'un fil). */
  async listUsers(): Promise<KnownUser[]> {
    return this.request<KnownUser[]>("/v1/users");
  }

  /** §9.4 — agents du Crew. */
  async listAgents(): Promise<Agent[]> {
    return this.request<Agent[]>("/v1/agents");
  }

  /** §9.4 — `status` vaut toujours `armed` à la création ; `name`/`role` requis (400 sinon). */
  async createAgent(req: CreateAgentRequest): Promise<Agent> {
    return this.request<Agent>("/v1/agents", { method: "POST", body: JSON.stringify(req) });
  }

  // §9.5 (X14) — moteur du Crew. Le clic de l'humain EST la décision ; seul `arm` avec une écriture levée
  // (`auto_approve`) demande une carte forte (202 `{approval_id}`).
  private agentPath(id: string, tail = ""): string {
    return `/v1/agents/${encodeURIComponent(id)}${tail}`;
  }

  /** Changer trigger, tools, auto_approve ou secrets d'un agent armé le remet en `paused`. */
  async patchAgent(id: string, req: PatchAgentRequest): Promise<Agent> {
    return this.request<Agent>(this.agentPath(id), { method: "PATCH", body: JSON.stringify(req) });
  }

  /** 200 : l'agent armé ; 202 `{approval_id, agent}` : une carte forte d'abord (règle d'écriture pas encore approuvée
   * sous cette forme) ; un second `arm` pendant l'attente rend la même carte. */
  async armAgent(id: string): Promise<Agent | { approval_id: string; agent: Agent }> {
    return this.request<Agent | { approval_id: string; agent: Agent }>(this.agentPath(id, "/arm"), { method: "POST" });
  }

  async getAgent(id: string): Promise<Agent> {
    return this.request<Agent>(this.agentPath(id));
  }

  /** Agent déclenché par `webhook:<id>` : nouvelle clé, rendue UNE seule fois (503 sans moteur). */
  async rotateAgentWebhookSecret(id: string): Promise<{ secret: string; url?: string }> {
    return this.request<{ secret: string; url?: string }>(this.agentPath(id, "/webhook-secret"), { method: "POST" });
  }

  /** L'agent passe `paused` ; un passage en cours continue (l'annuler à part). */
  async disarmAgent(id: string): Promise<Agent> {
    return this.request<Agent>(this.agentPath(id, "/disarm"), { method: "POST" });
  }

  /** Lancer maintenant (tout statut sauf `running`) : 202 `{run_id}`. */
  async runAgent(id: string): Promise<{ run_id: string }> {
    return this.request<{ run_id: string }>(this.agentPath(id, "/run"), { method: "POST" });
  }

  /** 204 ; un passage en cours est annulé d'abord, les fils des passages restent. */
  async deleteAgent(id: string): Promise<void> {
    await this.request<unknown>(this.agentPath(id), { method: "DELETE" });
  }

  async listAgentRuns(id: string, opts: { limit?: number; before?: string } = {}): Promise<AgentRunPage> {
    const q = new URLSearchParams();
    if (opts.limit) q.set("limit", String(opts.limit));
    if (opts.before) q.set("before", opts.before);
    const qs = q.toString();
    return this.request<AgentRunPage>(this.agentPath(id, `/runs${qs ? `?${qs}` : ""}`));
  }

  async cancelAgentRun(id: string, runId: string): Promise<AgentRun> {
    return this.request<AgentRun>(this.agentPath(id, `/runs/${encodeURIComponent(runId)}/cancel`), { method: "POST" });
  }

  /** @deprecated `GET /v1/agents` est au contrat (§9.4) : utiliser `listAgents`. */
  async listAgentsMockExtension(): Promise<Agent[]> {
    return this.listAgents();
  }


  // -- Approbations -----------------------------------------------------------------

  // -- Nightly memory consolidation (CONSOLIDATION.md §6): 404 when the flag is off ------------------------------------

  // ---- Folder mode (FOLDER-MODE §6; local token only, gateway → 403 local_only; flag off → 404) ----
  async listFolderRuns(): Promise<{ runs: FolderRunSummary[] }> {
    return this.request<{ runs: FolderRunSummary[] }>("/v1/local/folder/runs");
  }
  /** 202: the run starts `planning`; read it again until it waits for approval. */
  async createFolderRun(body: FolderRunCreate): Promise<FolderRun> {
    return this.request<FolderRun>("/v1/local/folder/runs", { method: "POST", body: JSON.stringify(body) });
  }
  async getFolderRun(id: string): Promise<FolderRun> {
    return this.request<FolderRun>(`/v1/local/folder/runs/${encodeURIComponent(id)}`);
  }
  /** An in-place run is approved only with `confirmInPlace` (400 `confirm_in_place` else). */
  async decideFolderRun(id: string, decision: "approve" | "reject", confirmInPlace = false): Promise<FolderRun> {
    return this.request<FolderRun>(`/v1/local/folder/runs/${encodeURIComponent(id)}/decide`, { method: "POST", body: JSON.stringify(confirmInPlace ? { decision, confirm_in_place: true } : { decision }) });
  }
  /** Back to the restore point; files changed since are conflicts, kept unless `force`. 409 `busy` while it runs. */
  async undoFolderRun(id: string, force = false): Promise<FolderRun> {
    return this.request<FolderRun>(`/v1/local/folder/runs/${encodeURIComponent(id)}/undo`, { method: "POST", body: JSON.stringify(force ? { force: true } : {}) });
  }

  // ---- Payments « à payer » + budgets (PAYMENTS §5; flag off → 404) ----
  async getPaymentBudgets(): Promise<BudgetsView> {
    return this.request<BudgetsView>("/v1/payments/budgets");
  }
  /** Payer only (403 `payer_only`); amounts in units; per purchase ≤ per day ≤ per month (400 `invalid`). */
  async putPaymentBudget(account: string, body: BudgetInput): Promise<BudgetLine> {
    return this.request<BudgetLine>(`/v1/payments/budgets/${encodeURIComponent(account)}`, { method: "PUT", body: JSON.stringify(body) });
  }
  /** Back to the default budget (the payer's default, or none for a member). */
  async resetPaymentBudget(account: string): Promise<BudgetLine> {
    return this.request<BudgetLine>(`/v1/payments/budgets/${encodeURIComponent(account)}`, { method: "DELETE" });
  }
  async listPayCards(member?: string): Promise<{ mandates: PayCard[] }> {
    return this.request<{ mandates: PayCard[] }>(`/v1/payments/mandates${member ? `?member=${encodeURIComponent(member)}` : ""}`);
  }
  async getMandate(id: string, member?: string): Promise<MandateDetail> {
    return this.request<MandateDetail>(`/v1/payments/mandates/${encodeURIComponent(id)}${member ? `?member=${encodeURIComponent(member)}` : ""}`);
  }
  // ---- Payment agent (PAY-AGENT §8; flag `pay_agent` off → 404) ----
  async getPayMethod(): Promise<PayMethodView> {
    return this.request<PayMethodView>("/v1/payments/method");
  }
  /** Issuer wise: `paymentMethod` is ignored, the core names the account it opened (`payment_method` in the answer). */
  async payMethodChallenge(paymentMethod?: string): Promise<{ challenge: string; payment_method?: string }> {
    return this.request<{ challenge: string; payment_method?: string }>("/v1/payments/method/challenge", { method: "POST", body: JSON.stringify(paymentMethod ? { payment_method: paymentMethod } : {}) });
  }
  async putPayMethod(paymentMethod: string, proof: PayMethodProof, holderName?: string): Promise<{ method: PayMethod }> {
    return this.request<{ method: PayMethod }>("/v1/payments/method", { method: "PUT", body: JSON.stringify({ payment_method: paymentMethod, proof, ...(holderName ? { holder_name: holderName } : {}) }) });
  }
  async startPayLink(person: PayLinkPerson): Promise<{ link: PayLink | null }> {
    return this.request<{ link: PayLink | null }>("/v1/payments/method/link", { method: "POST", body: JSON.stringify({ person }) });
  }
  async payLinkUrl(): Promise<{ url: string; expires_at: string }> {
    return this.request<{ url: string; expires_at: string }>("/v1/payments/method/link/url", { method: "POST", body: "{}" });
  }
  async payBalance(): Promise<{ balances: PayBalance[] }> {
    return this.request<{ balances: PayBalance[] }>("/v1/payments/method/balance");
  }
  // ── own_card (Lokkal) : the person's card, kept in the machine's vault by the payment agent ──
  async putOwnCard(card: OwnCardInput): Promise<{ method: OwnCard }> {
    return this.request<{ method: OwnCard }>("/v1/payments/method/card", { method: "PUT", body: JSON.stringify(card) });
  }
  async ownCardCvvMode(keep: boolean, cvv?: string): Promise<{ cvv_kept: boolean }> {
    return this.request<{ cvv_kept: boolean }>("/v1/payments/method/cvv-mode", { method: "POST", body: JSON.stringify(keep ? { keep, cvv } : { keep }) });
  }
  /** Give what the payment agent asked for THIS payment (`cvv` or `otp`); 404 when nothing is asked. */
  async providePaymentValue(mandateId: string, kind: "cvv" | "otp", value: string): Promise<{ accepted: boolean }> {
    return this.request<{ accepted: boolean }>(`/v1/payments/mandates/${encodeURIComponent(mandateId)}/${kind}`, { method: "POST", body: JSON.stringify({ value }) });
  }
  async listLocalPasskeys(): Promise<{ passkeys: LocalPasskey[] }> {
    return this.request<{ passkeys: LocalPasskey[] }>("/v1/local/passkeys");
  }
  async localPasskeyOptions(): Promise<LocalPasskeyOptions> {
    return this.request<LocalPasskeyOptions>("/v1/local/passkeys/options", { method: "POST", body: "{}" });
  }
  async registerLocalPasskey(reg: LocalPasskeyRegistration): Promise<LocalPasskey> {
    return this.request<LocalPasskey>("/v1/local/passkeys", { method: "POST", body: JSON.stringify(reg) });
  }
  async deleteLocalPasskey(deviceId: string): Promise<{ removed: boolean }> {
    return this.request<{ removed: boolean }>(`/v1/local/passkeys/${encodeURIComponent(deviceId)}`, { method: "DELETE" });
  }
  async deletePayMethod(): Promise<{ removed: boolean }> {
    return this.request<{ removed: boolean }>("/v1/payments/method", { method: "DELETE" });
  }
  async revokeAgentPayment(mandateId: string): Promise<PayCard> {
    return this.request<PayCard>(`/v1/payments/mandates/${encodeURIComponent(mandateId)}/revoke`, { method: "POST" });
  }
  /** Issuer `wise`: the 3-D Secure confirmation waiting for this mandate (404 when none). */
  async getThreeDS(mandateId: string): Promise<ThreeDSPending> {
    return this.request<ThreeDSPending>(`/v1/payments/mandates/${encodeURIComponent(mandateId)}/3ds`);
  }
  /** Confirm with the passkey proof on `challenge` (as is), or decline. 410 when the bank's delay has passed. */
  async answerThreeDS(mandateId: string, challengeId: string, answer: { proof: PayMethodProof } | { decline: true }): Promise<PayCard & { agent: unknown }> {
    return this.request<PayCard & { agent: unknown }>(`/v1/payments/mandates/${encodeURIComponent(mandateId)}/3ds`, {
      method: "POST",
      body: JSON.stringify({ challenge_id: challengeId, ...answer }),
    });
  }
  async verifyMandate(id: string, member?: string): Promise<MandateVerification> {
    return this.request<MandateVerification>(`/v1/payments/mandates/${encodeURIComponent(id)}/verify${member ? `?member=${encodeURIComponent(member)}` : ""}`);
  }

  async listConsolidationRuns(limit = 30): Promise<{ runs: ConsolidationRun[] }> {
    return this.request<{ runs: ConsolidationRun[] }>(`/v1/memory/consolidation/runs?limit=${limit}`);
  }
  async getConsolidationRun(id: string): Promise<ConsolidationReport> {
    return this.request<ConsolidationReport>(`/v1/memory/consolidation/runs/${encodeURIComponent(id)}`);
  }
  /** The whole night, last op first; idempotent; ops in conflict stay and are listed. */
  async undoConsolidationRun(id: string): Promise<ConsolidationRunUndo> {
    return this.request<ConsolidationRunUndo>(`/v1/memory/consolidation/runs/${encodeURIComponent(id)}/undo`, { method: "POST", body: "{}" });
  }
  /** 409 `conflict` when a touched note changed since (nothing written). */
  async undoConsolidationOp(id: string): Promise<ConsolidationOpUndo> {
    return this.request<ConsolidationOpUndo>(`/v1/memory/consolidation/ops/${encodeURIComponent(id)}/undo`, { method: "POST", body: "{}" });
  }
  /** Now, or as a preview (`dryRun`: nothing written). 409 `busy`; `{status: "already"}` when tonight is done. */
  async runConsolidation(dryRun = false): Promise<ConsolidationReport | { status: "already"; night: string }> {
    return this.request<ConsolidationReport | { status: "already"; night: string }>("/v1/memory/consolidation/run", { method: "POST", body: JSON.stringify({ dry_run: dryRun }) });
  }
  async getConsolidationSettings(): Promise<ConsolidationSettings> {
    return this.request<ConsolidationSettings>("/v1/memory/consolidation/settings");
  }
  /** 400 `bad_schedule` for an unknown time zone or a cron that is not five fields. */
  async putConsolidationSettings(body: { enabled?: boolean; tz?: string; cron?: string }): Promise<ConsolidationSettings> {
    return this.request<ConsolidationSettings>("/v1/memory/consolidation/settings", { method: "PUT", body: JSON.stringify(body) });
  }
  async listConsolidationPins(): Promise<{ pins: string[] }> {
    return this.request<{ pins: string[] }>("/v1/memory/consolidation/pins");
  }
  /** A pinned note is never touched by a consolidation. */
  async pinConsolidationNote(name: string, pinned: boolean): Promise<{ name: string; pinned: boolean; pins: string[] }> {
    return this.request<{ name: string; pinned: boolean; pins: string[] }>(`/v1/memory/consolidation/pins/${encodeURIComponent(name)}`, { method: "PUT", body: JSON.stringify({ pinned }) });
  }

  // -- « Who does what » (WHO-DOES-WHAT.md): 404 when the flag is off --------------------------------------------------

  async getPresence(): Promise<PresenceView> {
    return this.request<PresenceView>("/v1/presence");
  }

  // -- Premiers pas (`GET /v1/first-steps`, indépendant du Guide) ------------------------------------------------------

  async getFirstSteps(): Promise<FirstStepsView> {
    return this.request<FirstStepsView>("/v1/first-steps", { headers: this.surface === "pwa" ? { "X-Nokker-Surface": "pwa" } : {} });
  }

  /** « Déjà fait » sur une étape à confirmer. */
  async confirmFirstStep(id: string): Promise<FirstStepResult> {
    return this.request<FirstStepResult>(`/v1/first-steps/${encodeURIComponent(id)}/confirm`, { method: "POST", body: "{}" });
  }

  /** « Passer » : l'étape ne gêne plus (statut `skipped`). */
  async skipFirstStep(id: string): Promise<FirstStepResult> {
    return this.request<FirstStepResult>(`/v1/first-steps/${encodeURIComponent(id)}/skip`, { method: "POST", body: "{}" });
  }

  // -- Le Guide (GUIDE.md): 404 when the flag is off ------------------------------------------------------------------

  async getGuide(): Promise<GuideView> {
    return this.request<GuideView>("/v1/guide");
  }

  async guideIntroSeen(): Promise<{ seen: true }> {
    return this.request<{ seen: true }>("/v1/guide/intro", { method: "POST", body: "{}" });
  }

  async guideAsk(text: string, history: GuideTurn[] = []): Promise<GuideAnswer> {
    return this.request<GuideAnswer>("/v1/guide/ask", { method: "POST", body: JSON.stringify({ text, ...(history.length ? { history } : {}) }) });
  }

  // -- « Maison » room (HOUSE-ROOM.md §6): 404 when the flags are off ------------------------------------------------

  async getHouse(): Promise<HouseView> {
    return this.request<HouseView>("/v1/house");
  }
  /** Without `after`: the latest; with `after`: what follows, in order; `before`: older ones. */
  async listHouseMessages(q: { after?: number | string; before?: number | string; limit?: number } = {}): Promise<HouseMessagesPage> {
    const p = new URLSearchParams();
    if (q.after !== undefined) p.set("after", String(q.after));
    if (q.before !== undefined) p.set("before", String(q.before));
    if (q.limit !== undefined) p.set("limit", String(q.limit));
    const qs = p.toString();
    return this.request<HouseMessagesPage>(`/v1/house/messages${qs ? `?${qs}` : ""}`);
  }
  /** 202: the reply comes later as a `house.message` event. */
  async postHouseMessage(text: string): Promise<HousePostResult> {
    return this.request<HousePostResult>("/v1/house/messages", { method: "POST", body: JSON.stringify({ text }) });
  }

  // -- Glance view for display glasses (AMBIENT.md §6) --------------------------------------------------------------

  /** From the phone (account session; Lokkal: local token): a code and a QR to pair glasses, 5 minutes. */
  async pairGlance(name?: string, surface?: GlanceSurface): Promise<GlanceOffer> {
    return this.request<GlanceOffer>("/v1/glance/pair", { method: "POST", body: JSON.stringify({ ...(name ? { name } : {}), ...(surface ? { surface } : {}) }) });
  }
  /** From the glasses, without any session: the code (any case, dash or not) or the QR text → a read-only token. */
  async claimGlance(code: string): Promise<GlanceClaim> {
    return this.request<GlanceClaim>("/v1/glance/claim", { method: "POST", body: JSON.stringify({ code }) });
  }
  /** With a client whose token is the `nkg_…` glance token: the whole view in one read. */
  async getGlance(): Promise<GlanceView> {
    return this.request<GlanceView>("/v1/glance");
  }
  /** V6, nkg_ d'un mur : l'annonce du brief déjà affiché, en parole minutée. 403 not_wall | brief_hidden, 404 no_brief,
   * 429 glance_speech_rate (retry_after), 503 tts_off. */
  async getGlanceBriefSpeech(): Promise<TimedSpeech> {
    return this.request<TimedSpeech>("/v1/glance/brief/speech");
  }
  /** Kiosque HDMI d'un Lokkal (jeton local du titulaire, sur la machine seulement) : vue locale en lecture seule. */
  async getKiosk(): Promise<KioskView> {
    return this.request<KioskView>("/v1/local/kiosk");
  }
  /** F1, nkg_ d'un mur : la vue « Foyer » ; `etag` → `{status: 304}` si rien n'a bougé. `household: null` quand le
   * foyer n'a rien de partagé avec le mur. */
  async getGlanceHousehold(etag?: string | null): Promise<GlanceHouseholdRead> {
    const res = await this.fetchImpl(`${this.baseUrl}/v1/glance/household`, { headers: this.headers(etag ? { "If-None-Match": etag } : undefined) });
    if (res.status === 304) return { status: 304 };
    const text = await readAllText(res);
    let parsed: unknown = undefined;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = text;
    }
    if (!res.ok) throw new NokkerApiError(`/v1/glance/household → ${res.status}`, res.status, parsed, retryAfterOf(res));
    return { status: 200, household: (parsed as GlanceHousehold | null) ?? null, etag: res.headers?.get("etag") ?? null };
  }
  /** F1 : coche d'une tâche depuis le mur (idempotente, sans effet externe). */
  async glanceTaskDone(id: string, done: boolean): Promise<{ id: string; done: boolean }> {
    return this.request(`/v1/glance/tasks/${encodeURIComponent(id)}/done`, { method: "POST", body: JSON.stringify({ done }) });
  }
  /** F1 : coche d'un article de courses depuis le mur. */
  async glanceShoppingDone(id: string, done: boolean): Promise<{ id: string; done: boolean }> {
    return this.request(`/v1/glance/shopping/${encodeURIComponent(id)}/done`, { method: "POST", body: JSON.stringify({ done }) });
  }
  /** F1 : mode invité du mur (on: false seulement après le code du propriétaire de l'appareil, côté natif). */
  async setGlanceGuest(on: boolean): Promise<{ guest: boolean; until: string | null }> {
    return this.request(`/v1/glance/guest`, { method: "POST", body: JSON.stringify({ on }) });
  }
  async listGlanceDevices(): Promise<{ devices: GlanceDevice[] }> {
    return this.request<{ devices: GlanceDevice[] }>("/v1/glance/devices");
  }
  /** P10b: wall only — show the brief summary and event titles to anyone in the room. */
  async setGlanceShowBrief(id: string, show_brief: boolean): Promise<GlanceDevice> {
    return this.request<GlanceDevice>(`/v1/glance/devices/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ show_brief }) });
  }
  async revokeGlanceDevice(id: string): Promise<{ revoked: true }> {
    return this.request<{ revoked: true }>(`/v1/glance/devices/${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  async listApprovals(status?: Approval["status"]): Promise<Approval[]> {
    const qs = status ? `?status=${encodeURIComponent(status)}` : "";
    return this.request<Approval[]>(`/v1/approvals${qs}`);
  }

  async getApproval(id: string): Promise<Approval> {
    return this.request<Approval>(`/v1/approvals/${encodeURIComponent(id)}`);
  }

  async requestChallenge(approvalId: string): Promise<Challenge> {
    return this.request<Challenge>(`/v1/approvals/${encodeURIComponent(approvalId)}/challenge`, {
      method: "POST",
    });
  }

  async decideApproval(approvalId: string, decision: ApprovalDecisionRequest): Promise<Approval> {
    return this.request<Approval>(`/v1/approvals/${encodeURIComponent(approvalId)}/decision`, {
      method: "POST",
      body: JSON.stringify(decision),
    });
  }

  /** `POST /v1/approvals/{id}/dismiss` : REFUS par la session, sans preuve d'appareil (jamais une approbation). Rend la carte
   * refusée ; 404 inconnue, 409 déjà décidée. */
  async dismissApproval(approvalId: string): Promise<Approval> {
    return this.request<Approval>(`/v1/approvals/${encodeURIComponent(approvalId)}/dismiss`, { method: "POST", body: "{}" });
  }

  /** Révoque la décision du relecteur automatique (APPROVALS.md §8). Approbation d'une écriture de fichier : la
   * réponse porte `rollback` (rien n'est restauré ici). `409` : rien à révoquer ou déjà révoquée. */
  async revokeAutoReview(approvalId: string): Promise<Approval> {
    return this.request<Approval>(`/v1/approvals/${encodeURIComponent(approvalId)}/auto-review/revoke`, { method: "POST", body: "{}" });
  }

  /** Applique le point de retour d'une approbation automatique DÉJÀ révoquée ; un fichier modifié depuis n'est pas
   * écrasé (`conflicts`). `409` : pas révoquée, pas de point, point incomplet ou déjà appliqué. */
  async rollbackAutoReview(approvalId: string): Promise<AutoReviewRollbackResult> {
    return this.request<AutoReviewRollbackResult>(`/v1/approvals/${encodeURIComponent(approvalId)}/auto-review/rollback`, { method: "POST", body: "{}" });
  }

  // -- Événements -----------------------------------------------------------------

  subscribeEvents(handlers: {
    onEvent: (event: NokkerEvent) => void;
    onReconnected?: () => void;
    onConnected?: () => void;
    onError?: (err: unknown) => void;
  }): EventSubscription {
    if (!this.token) throw new Error("subscribeEvents nécessite un jeton de session");
    return subscribeEvents({
      baseUrl: this.baseUrl,
      token: () => this.token ?? "",
      fetchImpl: this.fetchImpl,
      headers: this.kindsHeader(),
      ...handlers,
    });
  }

  // -- Chat completions (seule route déjà implémentée côté noyau, server.py) ----------

  /** Tour non-streamé : renvoie la complétion complète. */
  async chatCompletion(threadId: string, messages: ChatMessage[], model = "nokker"): Promise<ChatCompletion> {
    return this.request<ChatCompletion>("/v1/chat/completions", {
      method: "POST",
      headers: { "X-Session-Id": threadId },
      body: JSON.stringify({ model, messages, stream: false }),
    });
  }

  /**
   * Tour streamé : appelle `onChunk` pour chaque frame SSE OpenAI-compatible, jusqu'à `[DONE]` (sans attendre la fin de la connexion).
   *
   * Pose `X-Nokker-Stream-Tokens: 1` (jetons en direct, CLIENT-API.md §Streaming) sauf `liveTokens: false` :
   * le flux peut alors contenir des chunks `nokker.reset` et un chunk final `nokker.final` qui REMPLACE le texte
   * reçu — utiliser `applyChatChunk` pour tenir le texte courant, jamais une concaténation naïve. Les
   * commentaires SSE (`: ping`, battement du noyau toutes les ~10 s) sont ignorés par le parseur. Un chunk
   * `{"error"}` (erreur du tour après les en-têtes) lève une `NokkerApiError` (statut 500).
   */
  async streamChatCompletion(
    threadId: string,
    messages: ChatMessage[],
    onChunk: (chunk: ChatCompletionChunk) => void,
    model = "nokker",
    opts: { liveTokens?: boolean; signal?: AbortSignal; attachments?: ChatAttachment[]; metadata?: Record<string, string>; redaction?: RedactionMeta } = {},
  ): Promise<void> {
    const extra: Record<string, string> = { "X-Session-Id": threadId };
    if (opts.liveTokens !== false) extra["X-Nokker-Stream-Tokens"] = "1";
    if (this.clientLabel) extra["X-Nokker-Client"] = this.clientLabel; // un fil créé par le chat doit aussi se dire « automate »
    if (this.surface) extra["X-Nokker-Surface"] = this.surface; // chat : aussi vers une autre origine (la passerelle l'accepte déjà)
    const res = await this.fetchImpl(`${this.baseUrl}/v1/chat/completions`, {
      method: "POST",
      headers: { ...this.headers(extra), "Content-Type": "application/json" },
      // Images du dernier message user (LOKKAL.md §7.6) : `attachments` à côté de `content`, jamais d'adresse http(s).
      // `metadata` (ex. `cli_control`) : étiquette du tour, stockée par le noyau ; un noyau plus ancien l'ignore.
      body: JSON.stringify({ model, messages, stream: true, ...(opts.attachments?.length ? { attachments: opts.attachments } : {}),
        ...(opts.metadata && Object.keys(opts.metadata).length ? { metadata: opts.metadata } : {}),
        // P9b : le message tapé a été masqué sur l'appareil (compteurs seulement).
        ...(opts.redaction ? { redaction: opts.redaction } : {}) }),
      timeout: false, // un tour peut attendre une approbation plus de 5 min (délai d'inactivité par défaut de bun)
      ...(opts.signal ? { signal: opts.signal } : {}),
    });
    if (!res.ok || !res.body) {
      const bodyText = await readAllText(res);
      throw new NokkerApiError(`/v1/chat/completions → ${res.status}`, res.status, bodyText);
    }
    const text = decodeUtf8Stream(asAsyncIterable(res.body));
    // Le tour finit à `[DONE]` (ou au chunk qui porte `finish_reason`), pas à la fermeture de la connexion : un relais,
    // un tunnel ou une connexion HTTP/2 réutilisée peut la garder ouverte, et l'envoi resterait bloqué. Sortir de la
    // boucle referme le lecteur (et annule le corps de la réponse).
    for await (const frame of parseSSEFrames(text)) {
      if (frame.data === "[DONE]") return;
      const chunk = parseJsonData<ChatCompletionChunk>(frame);
      if (!chunk) continue;
      if (chunk.error) {
        throw new NokkerApiError(chunk.error.message ?? "erreur du tour", 500, { error: chunk.error });
      }
      onChunk(chunk);
      if (chunk.choices?.[0]?.finish_reason) return;
    }
  }
}

/**
 * Texte courant d'une réponse streamée après ce chunk : `nokker.reset` vide d'abord, puis le delta s'ajoute.
 * Sans extension Nokker (gateway, ancien noyau), c'est la concaténation OpenAI habituelle.
 */
export function applyChatChunk(current: string, chunk: ChatCompletionChunk): string {
  const base = chunk.nokker?.reset ? "" : current;
  const delta = chunk.choices?.[0]?.delta?.content;
  return delta ? base + delta : base;
}

async function readAllText(res: ResponseLike): Promise<string> {
  if (!res.body) return "";
  const decoder = new TextDecoder("utf-8");
  let out = "";
  for await (const part of asAsyncIterable(res.body)) {
    out += decoder.decode(part, { stream: true });
  }
  out += decoder.decode();
  return out;
}

function asAsyncIterable(body: NonNullable<ResponseLike["body"]>): AsyncIterable<Uint8Array> {
  if (Symbol.asyncIterator in body) return body as AsyncIterable<Uint8Array>;
  const streamLike = body as { getReader(): { read(): Promise<{ done: boolean; value?: Uint8Array }>; cancel?(): Promise<void> } };
  return {
    async *[Symbol.asyncIterator]() {
      const reader = streamLike.getReader();
      let done = false;
      try {
        for (;;) {
          const r = await reader.read();
          if (r.done) {
            done = true;
            return;
          }
          if (r.value) yield r.value;
        }
      } finally {
        // Lecteur abandonné avant la fin (tour clos à `[DONE]`, erreur) : on annule le flux, la connexion se libère.
        if (!done) void reader.cancel?.().catch(() => undefined);
      }
    },
  };
}

/** Chemin de la route locale d'appel d'outil (proposée au noyau ; à renommer ici seulement). */
export const LOCAL_TOOL_CALL_PATH = "/v1/local/tools/call";

/** Liste blanche des outils appelables par la route (tout autre nom : 403) : les 7 de base, plus `memory` (drapeau
 * `local.project_memory`), `delegate_status` et `delegate_cancel` (serveur local, sous-agents en arrière-plan ;
 * `delegate_cancel` accepté par le noyau depuis 03c3164 — un noyau plus ancien répond 403, d'où le repli de l'appelant),
 * et `lsp_diagnostics` (drapeau `local.lsp.enabled`, sinon 403). */
export const LOCAL_TOOL_NAMES: readonly LocalToolName[] = [
  "checkpoint_list",
  "checkpoint_diff",
  "checkpoint_create",
  "checkpoint_restore",
  "skill_list",
  "skill_view",
  "todo",
  "memory",
  "delegate_status",
  "delegate_cancel",
  "lsp_diagnostics",
];

/** Décode le `content` JSON d'un appel (null si ce n'est pas du JSON). */
export function parseToolJson<T>(content: string): T | null {
  try {
    return JSON.parse(content) as T;
  } catch {
    return null;
  }
}
