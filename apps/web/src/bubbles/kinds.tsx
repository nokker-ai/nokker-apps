/**
 * Rendu du corps des bulles, par `kind` (BUBBLES.md §2). Un champ inconnu de `state` est ignoré ; un
 * champ attendu absent ne casse rien (le noyau peut remplir l'état en plusieurs `bubble.updated`).
 */
import { Markdown } from "../Markdown.js";
import { liveTail, strongCardText } from "@nokker-apps/sdk";
import { ApprovalTargetFull, ApprovalTargetLine } from "../approvals/TargetLine.js";
import { gatewayContext, remoteApprovalUrl } from "../auth.js";
import { onPresentScreen } from "../kiosk/scope.js";
import React, { useContext, useEffect, useRef, useState } from "react";
import { fullReadHint, NokkerApiError, blockedByText, isAtelierInstall, isClosedTask, isPayApproval, type Approval, type Bubble, type BubbleBase, type Device } from "@nokker-apps/sdk";
import { GuardedCard } from "../GuardedLink.js";
import { PayBlock } from "../payments/PayBlock.js";
import { AutoReviewBlock, isAutoDecided } from "../approvals/AutoReviewBlock.js";
import { LocalPasskeyDecision } from "../approvals/LocalPasskeyDecision.js";
import { OriginNameContext, useStore } from "../context.js";
import { DecideOnMachine } from "../approvals/DecideOnMachine.js";
import { ScreenBody, screenStatusLabel } from "../screen/ScreenBody.js";
import { Icon } from "../icons.js";
import { shellLang, tr } from "../i18n/index.js";
import { DecideArea } from "../approvals/DecideArea.js";
import { useApproveGate } from "../approvals/useApproveGate.js";
import { requestKey } from "../approvals/reach.js";
import { ApprovalFullText } from "../approvals/FullText.js";
import { fullText, needsFullRead, showReadHint } from "../approvals/fullText.js";
import { approvalStatusLabel } from "../ops/model.js";
import { PublishPanel } from "../publish/PublishPanel.js";
import { PackAgents } from "../packs/PackAgents.js";
import { showMeEnabled } from "../showme/model.js";
import { PointerBody, pointerStatusLabel } from "../showme/PointerBody.js";
import { BrowserBody, browserStatusLabel } from "../browser/BrowserBody.js";
import { frameClientOf } from "../sessions/frameClient.js";
import { decideAbility, approvalTelegramUrl, thisDevice, type DecideAbility } from "../approvals/canDecide.js";
import { MACHINE_ID, RelayedApprovalCard } from "../approvals/RelayedCard.js";
import { NoStrongDevice } from "../approvals/NoStrongDevice.js";
import { readStrongDevice } from "../devices/strong.js";
import { BrowserControl } from "./BrowserControl.js";
import { FileOffer } from "./FileOffer.js";
import { TaskBody, currentStep, stepLabel, taskStatusLabel } from "./TaskBody.js";
import { InstallCard } from "../atelier/InstallCard.js";

type B<K extends Bubble["kind"]> = BubbleBase<K>;

/** Locale des dates et nombres, d'après la langue de l'interface. */
const locale = (): string => (shellLang() === "fr" ? "fr-CH" : "en-GB");

/** Un texte traduit qui entoure un nœud JSX : on traduit avec un repère, puis on coupe dessus. */
const SLOT = "\u0001";
function around(text: string, node: React.ReactNode): React.ReactElement {
  const [before, after] = text.split(SLOT);
  return (
    <>
      {before}
      {node}
      {after ?? ""}
    </>
  );
}

/** Libellé du type de bulle (le thème de la marque porte le français ; ici, la langue de l'interface). */
export function bubbleLabel(kind: string): string {
  switch (kind) {
    case "monitor":
      return tr("Monitoring");
    case "search":
      return tr("Web search");
    case "notify":
      return tr("Notification");
    case "timer":
      return tr("Timer");
    case "script":
      return tr("Script");
    case "media":
      return tr("Preview");
    case "artifact":
      return tr("Page");
    case "agent_draft":
      return tr("New agent");
    case "approval":
      return tr("Approval");
    case "handoff":
      return tr("Handoff");
    case "plan_split":
      return tr("Split");
    case "brief":
      return tr("Brief");
    case "pack_agents":
      return tr("Pack agents");
    case "cast":
      return tr("Screen");
    case "screen": return tr("Wall screen");
    case "pointer":
      return showMeEnabled() ? tr("Show me") : tr("Bubble");
    case "browser":
      return tr("Browser");
    case "file":
      return tr("File");
    case "browser_control":
      return tr("Take over");
    case "episode":
      return tr("Session memory");
    case "task":
      return tr("Task");
    default:
      return tr("Bubble");
  }
}

export function statusLabel(b: Bubble, now: number): string {
  switch (b.kind) {
    case "monitor":
      return b.status === "working" ? tr("measuring") : b.status === "failed" ? tr("failed") : tr("live");
    case "search":
      return b.status === "working" ? tr("searching") : tr("{0} sources", b.state.results?.length ?? 0);
    case "timer": {
      if (b.status === "done") return tr("finished");
      const left = Math.max(0, Date.parse(b.state.ends_at) - now);
      return fmtDuration(left);
    }
    case "script":
      return b.status === "working" ? tr("running") : b.state.exit_code === 0 ? "exit 0" : b.state.exit_code != null ? `exit ${b.state.exit_code}` : b.status;
    case "media":
      return b.state.mime?.split("/")[0] ?? tr("preview");
    case "artifact":
      return b.status === "working" ? tr("writing") : `v${b.state.version ?? 1}`;
    case "notify":
      return b.state.from_title;
    case "agent_draft":
      return b.status === "working" ? tr("Nina is filling it in") : tr("ready");
    case "approval":
      // Display only (a bubble can be rewritten); the card itself is read again from GET /v1/approvals/{id}.
      if (b.state.decided_via === "auto-review") return b.state.rollback_applied ? tr("restored") : b.state.revoked ? tr("revoked") : tr("approved");
      // L'état de la CARTE (`state.status`, écrit par le noyau) dit « en cours » / « exécutée » / « interrompue » ; le statut
      // de la bulle (working/done/failed) ne distingue pas une carte en attente d'une carte en cours d'exécution.
      // Toute carte TRANCHÉE ou finie dit son état : une carte refusée ou expirée a le statut de bulle « done » (comme une approuvée), mais
      // elle n'est pas « approuvée » (défaut vu sur rc.9.39 : en-tête « approuvée » sur une carte refusée).
      if (b.state.status === "executing" || b.state.status === "interrupted" || b.state.status === "executed" || b.state.status === "failed" || b.state.status === "rejected" || b.state.status === "expired") return approvalStatusLabel(b.state.status);
      return b.status === "working" ? tr("pending") : b.status === "done" ? tr("approved") : b.status === "failed" ? tr("rejected") : b.status;
    case "browser_control":
      return b.state.state === "waiting" ? tr("waiting for you") : b.state.state === "resumed" ? tr("taken over") : tr("closed");
    case "handoff":
      return handoffLabel(b.state.state);
    case "plan_split":
      return splitLabel(b.state.state);
    case "brief":
      return b.state.date ? new Date(b.state.date).toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short" }) : tr("brief");
    case "cast":
      return castStatusLabel(b.state.status);
    case "screen": return screenStatusLabel(b.state.status);
    case "pointer":
      return showMeEnabled() ? pointerStatusLabel(b) : b.status;
    case "browser":
      return browserStatusLabel(b.state.state);
    case "episode":
      return tr("{0} turns", b.state.turns ?? 0);
    case "task": {
      // Fermée (conservée) : état final · dernière étape.
      const last = isClosedTask(b) ? currentStep(b.state) : undefined;
      return last ? `${taskStatusLabel(b.state.status)} · ${stepLabel(last)}` : taskStatusLabel(b.state.status);
    }
    default:
      return (b as { status: string }).status;
  }
}

export function fmtDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h} h ${String(m).padStart(2, "0")}` : `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export function useNow(active: boolean, every = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(t);
  }, [active, every]);
  return now;
}

function Actions({ b, readOnly }: { b: Bubble; readOnly: boolean }) {
  const store = useStore();
  if (!b.actions.length || readOnly) return null;
  return (
    <div className="bubble-actions">
      {b.actions.map((a) => (
        <button key={a.id} type="button" className={`btn ${a.primary ? "btn-brass" : ""}`} onClick={() => void store.runAction(b, a.id)}>
          {a.label}
        </button>
      ))}
    </div>
  );
}

function Skel({ w = "100%", h = 10 }: { w?: string; h?: number }) {
  return <div className="skel" style={{ width: w, height: h }} />;
}

function Monitor({ b, readOnly }: { b: B<"monitor">; readOnly: boolean }) {
  const s = b.state;
  const pct = s.max ? Math.min(100, (s.value / s.max) * 100) : null;
  const hot = pct !== null && pct >= 85;
  const series = s.series ?? [];
  const vals = series.map(([, v]) => v);
  const lo = Math.min(...vals, s.value) - 2;
  const hi = Math.max(...vals, s.value) + 1;
  const pts = series.map(([, v], i) => `${(i / Math.max(1, series.length - 1)) * 100},${30 - ((v - lo) / Math.max(1, hi - lo)) * 28}`).join(" ");
  return (
    <div className="bubble-body">
      <code className="mono cyan">{s.target} · {s.metric}</code>
      <div className="metric">
        <span className={`metric-value ${hot ? "hot" : ""}`}>
          {s.value.toLocaleString(locale(), { maximumFractionDigits: 1 })}
          <small>{s.unit}</small>
        </span>
        {series.length > 1 ? (
          <svg className="spark" viewBox="0 0 100 32" preserveAspectRatio="none" role="img" aria-label={tr("Trend: from {0} to {1} {2}", vals[0]!, vals.at(-1)!, s.unit)}>
            <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
          </svg>
        ) : null}
      </div>
      {pct !== null ? (
        <div className="bar" role="meter" aria-valuemin={0} aria-valuemax={s.max} aria-valuenow={s.value} aria-label={`${s.metric} ${s.value} ${s.unit}`}>
          <div className="bar-fill" style={{ width: `${pct}%` }} />
        </div>
      ) : null}
      {s.items?.length ? (
        <dl className="kv">
          {s.items.map((i) => (
            <React.Fragment key={i.label}>
              <dt className="mono">{i.label}</dt>
              <dd>{i.value}</dd>
            </React.Fragment>
          ))}
        </dl>
      ) : b.status === "working" ? (
        <div className="skel-stack">
          <Skel w="80%" />
          <Skel w="60%" />
        </div>
      ) : null}
      <Actions b={b} readOnly={readOnly} />
    </div>
  );
}

function Search({ b }: { b: B<"search"> }) {
  const store = useStore();
  const s = b.state;
  return (
    <div className="bubble-body">
      <span className="query">{tr("“{0}”", s.query)}</span>
      <div className="sources">
        {(s.results ?? []).map((r) => {
          const p = r.preview;
          return (
            <GuardedCard key={r.url} className="source" href={r.url} title={p?.excerpt ?? r.snippet}>
              {p?.image ? (
                <img src={store.client.resolveUrl(p.image) ?? undefined} alt="" loading="lazy" className="source-img" />
              ) : s.previews_done || p ? (
                <div className="source-img source-img-none" aria-hidden="true">
                  {(p?.site_name ?? r.site ?? "?").slice(0, 1).toUpperCase()}
                </div>
              ) : (
                <div className="skel source-img" aria-hidden="true" />
              )}
              <span className="source-site">
                {p?.favicon ? <img src={store.client.resolveUrl(p.favicon) ?? undefined} alt="" width={14} height={14} /> : null}
                {p?.site_name ?? r.site}
              </span>
              <span className="source-title">{p?.title ?? r.title}</span>
              <span className="sr-only">{r.snippet}</span>
            </GuardedCard>
          );
        })}
      </div>
      <span className="fine">
        {s.took_ms ? `${s.took_ms} ms · ${s.engines.join(", ")} · ` : ""}
        {tr("Sources are shown, not quoted.")}
      </span>
    </div>
  );
}

function Timer({ b }: { b: B<"timer"> }) {
  const now = useNow(b.status !== "done");
  const start = Date.parse(b.state.started_at);
  const end = Date.parse(b.state.ends_at);
  const total = Math.max(1, end - start);
  const left = Math.max(0, end - now);
  const pct = b.status === "done" ? 100 : Math.min(100, ((total - left) / total) * 100);
  return (
    <div className="bubble-body">
      <div className="metric">
        <span className="metric-value timer-value" aria-live="off">{b.status === "done" ? "00:00" : fmtDuration(left)}</span>
        <span className="fine">{b.state.label}</span>
      </div>
      <div className="bar">
        <div className="bar-fill" style={{ width: `${pct}%` }} />
      </div>
      <span className="fine">{tr("Ends: {0}", new Date(end).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }))}</span>
    </div>
  );
}

function Script({ b }: { b: B<"script"> }) {
  const s = b.state;
  return (
    <div className="bubble-body">
      <code className="mono blue">
        {s.host ? `${s.host} $ ` : "$ "}
        {s.command}
      </code>
      <pre className="log" aria-label={tr("End of log")}>
        {(s.log_tail ?? []).slice(-8).join("\n") || " "}
      </pre>
      {s.exit_code != null ? <span className={`chip ${s.exit_code === 0 ? "ok" : "ko"}`}>{tr("exit code {0}", s.exit_code)}</span> : null}
    </div>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function Media({ b }: { b: B<"media"> }) {
  const store = useStore();
  const s = b.state;
  // `bubble_show` (noyau 19.10) : une PAGE montrée = carte d'aperçu cliquable (OpenGraph), pas une vidéo.
  const isPage = (s.mime ?? "").startsWith("text/html");
  const p = s.preview;
  const image = store.client.resolveUrl(s.poster ?? p?.image ?? null);
  const site = p?.site_name || hostOf(s.url);
  if (isPage) {
    return (
      <div className="bubble-body">
        <GuardedCard className="link-card" href={s.url} label={tr("Open {0}", p?.title ?? b.title)}>
          {image ? (
            <img src={image} alt="" className="link-card-img" />
          ) : b.status === "working" ? (
            <div className="skel link-card-img" />
          ) : (
            <div className="link-card-img source-img-none" aria-hidden="true">
              {site.slice(0, 1).toUpperCase()}
            </div>
          )}
          <span className="link-card-text">
            <span className="source-site">
              {p?.favicon ? <img src={store.client.resolveUrl(p.favicon) ?? undefined} alt="" width={14} height={14} /> : null}
              {site}
            </span>
            <span className="link-card-title">{p?.title ?? b.title}</span>
            {p?.description ? <span className="link-card-desc">{p.description}</span> : null}
          </span>
        </GuardedCard>
      </div>
    );
  }
  return (
    <div className="bubble-body">
      <GuardedCard className="media" href={s.url} label={tr("Open {0}", b.title)}>
        {image ? <img src={image} alt="" className="media-img" /> : <div className="skel media-img" />}
        <span className="media-play" aria-hidden="true">
          <Icon name="play" size={22} />
        </span>
      </GuardedCard>
      <span className="fine">
        {p?.site_name ?? ""} · {s.mime}
      </span>
    </div>
  );
}

/**
 * Page créée en session (BUBBLES.md §10). Le state ne porte JAMAIS le HTML : on demande au noyau un lien signé
 * neuf à chaque montage et à chaque `bubble.updated` (usage court), et l'iframe reste en sandbox sans
 * `allow-same-origin` — la page vit sur une origine séparée et ne touche ni la session ni le DOM de l'app.
 */
function Artifact({ b }: { b: B<"artifact"> }) {
  const store = useStore();
  const s = b.state;
  const pageId = s.page_id;
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [opening, setOpening] = useState(false);
  const [busy, setBusy] = useState<"download" | null>(null);
  const [dl, setDl] = useState<string | null>(null);
  const writing = (s as { writing?: { call_id: string } }).writing;
  const live = writing ? store.liveInputs.get(writing.call_id) : undefined;
  // Capacité d'URL expirée (relais, 1 h) : la page d'erreur du relais poste `nokker:pages-expired` ; on redemande un
  // lien, au plus une fois par minute (la page elle-même pourrait envoyer ce message en boucle).
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const [relink, setRelink] = useState(0);
  const lastRelink = useRef(0);
  useEffect(() => {
    const onMessage = (e: MessageEvent): void => {
      if (e.source !== frameRef.current?.contentWindow) return;
      if ((e.data as { type?: unknown } | null)?.type !== "nokker:pages-expired") return;
      if (Date.now() - lastRelink.current < 60_000) return;
      lastRelink.current = Date.now();
      setRelink((n) => n + 1);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);
  useEffect(() => {
    if (!pageId) return;
    let live = true;
    setFailed(false);
    store.client
      .getPageLink(pageId, { embed: true })
      .then((l) => live && setSrc(store.client.resolveUrl(l.url)))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
    // Version de la PAGE (pas de la bulle) : une bulle qui passe en `writing`, se publie ou se renomme ne recharge pas
    // l'aperçu ; seule une nouvelle version écrite le recharge (X22, BUBBLES §10.2).
  }, [store.client, pageId, s.version, relink]);

  const open = async () => {
    if (!pageId || opening) return;
    setOpening(true);
    const w = window.open("", "_blank");
    try {
      const l = await store.client.getPageLink(pageId);
      if (w) {
        w.opener = null;
        w.location.href = store.client.resolveUrl(l.url) ?? l.url;
      }
    } catch {
      w?.close();
      setFailed(true);
    } finally {
      setOpening(false);
    }
  };

  // Téléchargement : lien `download` à usage unique, chargé dans un iframe caché sandboxé qui n'a droit qu'au
  // téléchargement (pièce jointe) — une réponse d'erreur s'y afficherait sans quitter l'app ni exécuter de script.
  const download = async () => {
    if (!pageId || busy) return;
    setBusy("download");
    try {
      const l = await store.client.getPageLink(pageId, { download: true });
      setDl(store.client.resolveUrl(l.url) ?? l.url);
    } catch {
      setFailed(true);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="bubble-body artifact">
      <div className="artifact-frame">
        {src && !failed ? (
          <iframe
            ref={frameRef}
            key={src}
            className="artifact-iframe"
            src={src}
            title={s.title || b.title}
            sandbox="allow-scripts allow-forms allow-popups allow-modals allow-downloads"
            referrerPolicy="no-referrer"
            loading="lazy"
          />
        ) : failed ? (
          <p className="fine artifact-fail">{tr("The preview could not load — open the page in a tab.")}</p>
        ) : (
          <div className="skel artifact-iframe" />
        )}
        {live ? (
          // X22 : le texte qui s'écrit, en vue code — jamais exécuté (pas de srcdoc), l'iframe reste montée dessous.
          <pre className="artifact-code" aria-label={tr("Writing {0}", s.path)}>
            {liveTail(live.text, 40, 200).join("\n")}
            {live.truncated ? "\n…" : ""}
          </pre>
        ) : null}
        {b.status === "working" ? <span className="artifact-writing">{tr("writing…")}</span> : null}
      </div>
      <div className="artifact-meta fine">
        <span>
          {s.path} · v{s.version ?? 1}
        </span>
        <span className={`artifact-vis ${s.public ? "is-public" : ""}`}>{s.public ? tr("public") : tr("private")}</span>
      </div>
      <div className="bubble-actions">
        <button type="button" className="btn" disabled={!pageId || opening} onClick={() => void open()}>
          <Icon name="goto" /> {tr("Open")}
        </button>
        <button type="button" className="btn" disabled={!pageId || busy !== null} onClick={() => void download()}>
          {tr("Download")}
        </button>
        {b.actions.map((a) => (
          <button key={a.id} type="button" className={`btn ${a.primary ? "btn-brass" : ""}`} onClick={() => void store.runAction(b, a.id)}>
            {a.label}
          </button>
        ))}
      </div>
      {pageId ? <PublishPanel client={store.client} state={s} authMode={store.authMode} toast={store.toast} /> : null}
      {dl ? <iframe key={dl} className="artifact-dl" src={dl} title="" aria-hidden="true" sandbox="allow-downloads" /> : null}
    </div>
  );
}

function PackAgentsBody({ b }: { b: B<"pack_agents"> }) {
  const store = useStore();
  return <PackAgents b={b} onAction={(id) => void store.runAction(b, id)} />;
}

function Notify({ b }: { b: B<"notify"> }) {
  const store = useStore();
  return (
    <div className="bubble-body">
      <p className="notify-text">{b.state.text}</p>
      <div className="bubble-actions">
        {b.state.actions.map((a) => (
          <button key={a.id} type="button" className={`btn ${a.primary ? "btn-brass" : ""}`} onClick={() => void store.runAction(b, a.id)}>
            {a.label}
          </button>
        ))}
        <button type="button" className="btn btn-ghost" onClick={() => store.gotoFromNotify(b)}>
          <Icon name="goto" /> {tr("Go to the session")}
        </button>
      </div>
    </div>
  );
}

function AgentDraft({ b, readOnly }: { b: B<"agent_draft">; readOnly: boolean }) {
  const s = b.state;
  const rows: [string, React.ReactNode, boolean][] = [
    [tr("Name"), <span className="agent-name">{s.name}</span>, !!s.name],
    [tr("Role"), s.role, !!s.role],
    [tr("Model"), <span className="mono cyan">{s.model}</span>, !!s.model],
    [tr("Tools"), <span className="tools">{s.tools.map((t) => <span key={t} className="chip">{t}</span>)}</span>, s.tools.length > 0],
  ];
  return (
    <div className="bubble-body">
      <dl className="agent-grid">
        {rows.map(([k, v, has]) => (
          <React.Fragment key={k}>
            <dt>{k}</dt>
            <dd>{has ? v : <Skel w="60%" h={12} />}</dd>
          </React.Fragment>
        ))}
      </dl>
      <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(s.fill * 100)} aria-label={tr("Card completion")}>
        <div className="bar-fill" style={{ width: `${s.fill * 100}%` }} />
      </div>
      <span className="fine">{tr("On activation, the card shrinks and joins the Crew deck.")}</span>
      <Actions b={b} readOnly={readOnly} />
    </div>
  );
}

function ApprovalBody({ b }: { b: B<"approval"> }) {
  const store = useStore();
  const m = b.state.machine_id;
  const machineName = useContext(OriginNameContext);
  // Fil d'une machine, carte sans machine_id : carte standard non déposée chez nokker.ai, décidable sur la machine seulement.
  if (!m && store.currentOrigin !== "cloud") return <DecideOnMachine name={machineName} />;
  // Carte posée par une machine liée : route des machines, jamais /v1/approvals (404).
  if (m && MACHINE_ID.test(m)) return <RelayedApprovalCard machineId={m} approvalId={b.state.approval_id} rev={b.version} />;
  return <ApprovalCard approvalId={b.state.approval_id} rev={b.version} uid={b.id} />;
}

/** Délai d'armement des boutons qui approuvent, après l'apparition (ou le changement d'état) d'une carte. */
export const ARM_MS = 600;

export function ApprovalCard({ approvalId, rev, uid }: { approvalId: string; rev?: number; uid: string }) {
  const store = useStore();
  const [a, setA] = useState<Approval | null>(null);
  // « Approuver » ne s'active qu'une fois la carte en vue (plateau court du téléphone) ; « Refuser » jamais verrouillé (approvals/reach.ts).
  const gate = useApproveGate(requestKey(a));
  // Le texte entier (`full_text`) doit avoir été LU jusqu'en bas (« Détails » ouvert) avant tout bouton qui approuve ; propre à cette demande (clé) : une autre carte ou un autre texte le remet à zéro. « Refuser » jamais verrouillé.
  const [fullSeenKey, setFullSeenKey] = useState<string | null>(null);
  const fullKey = requestKey(a);
  const fullLocked = a ? needsFullRead(a) && fullSeenKey !== fullKey : false;
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Armement (600 ms) : un bouton qui APPROUVE ne prend aucun clic juste après l'apparition de la carte — un clic ou
  // un toucher déjà en route (bulle qui s'ouvre, liste qui saute) ne vaut jamais accord.
  const [armed, setArmed] = useState(false);
  const [thisDev, setThisDev] = useState<Device | null>(null);
  const [totp, setTotp] = useState("");
  const [totpOpen, setTotpOpen] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let live = true;
    // En local, `forwarded` et `local_passkey` (own_card, PAY-AGENT §11) sont calculés par le noyau dans la liste des
    // cartes locales (pas forcément sur la carte seule).
    const read = async (): Promise<Approval> => {
      const x = await store.getApproval(approvalId);
      if (store.authMode !== "local" || (x.forwarded !== undefined && x.local_passkey !== undefined)) return x;
      const l = await store.client.listLocalApprovals().catch(() => []);
      const y = l.find((z) => z.id === approvalId);
      const f = x.forwarded ?? y?.forwarded;
      const lp = x.local_passkey ?? y?.local_passkey;
      return { ...x, ...(f !== undefined ? { forwarded: f } : {}), ...(lp !== undefined ? { local_passkey: lp } : {}) };
    };
    read().then((x) => live && setA(x), (e) => live && setErr(e instanceof NokkerApiError && e.status === 404 ? tr("Card not found or reserved for another account.") : String(e)));
    return () => {
      live = false;
    };
  }, [approvalId, rev, reload, store]);
  const waiting = a?.status === "pending";
  useEffect(() => {
    if (!waiting) return;
    let live = true;
    void thisDevice(store.client).then((d) => live && setThisDev(d));
    return () => {
      live = false;
    };
  }, [waiting, store.client]);
  useEffect(() => {
    if (!a) return;
    setArmed(false);
    const t = window.setTimeout(() => setArmed(true), ARM_MS);
    return () => window.clearTimeout(t);
  }, [a?.id, a?.status]);
  if (!a) return <div className="bubble-body">{err ? <span className="error">{err}</span> : <Skel />}</div>;
  // Decided by the automatic review (APPROVALS.md §8): a compact card, never one that reads as waiting.
  if (isAutoDecided(a)) {
    return (
      <div className="bubble-body">
        <AutoReviewBlock a={a} client={store.client} readOnly={store.authMode === null} onRevoked={(next) => setA({ ...a, ...next })} />
      </div>
    );
  }
  const pending = a.status === "pending";
  const guardLocal = async (decision: "approve" | "reject", scope: "once" | "session"): Promise<void> => {
    setBusy(true);
    setErr(null);
    try {
      await store.decideLocal(a, decision, scope);
      setReload((n) => n + 1);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const go = async (decision: "approve" | "reject", withTotp: boolean): Promise<void> => {
    if (onPresentScreen()) return; // défense en profondeur : rien ne part depuis /present
    setBusy(true);
    setErr(null);
    try {
      await store.decide(a, decision, withTotp ? totp : undefined);
      setReload((n) => n + 1);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  // « Refuser » sans appareil de confiance : refus par la session (jamais une approbation), le noyau le permet sans preuve.
  const refuse = async (): Promise<void> => {
    setBusy(true);
    setErr(null);
    try {
      await store.client.dismissApproval(a.id);
      setReload((n) => n + 1);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  // Par la passerelle, cette origine n'a pas de clé d'appareil : l'approbation forte se signe là où elle existe
  // (app.nokker.ai ou le téléphone, LOKKAL.md §7.3).
  const viaGateway = store.authMode === "gateway";
  const gwHost = viaGateway ? gatewayContext() : null;
  const local = store.authMode === "local";
  const canSign = store.authMode !== "demo" && store.authMode !== null && !viaGateway && !local;
  // Carte « à payer » (PAYMENTS §5) : le détail de l'achat remplace outil/effet ; seule une passkey l'approuve.
  const pays = isPayApproval(a);
  // Savoir d'avance si CE navigateur peut décider : sinon on propose les chemins réels (Telegram, passkey) au lieu d'un bouton en 403.
  const ability = decideAbility({ strong: a.strength === "strong" || pays, authMode: store.authMode, passkeyApproved: !!readStrongDevice()?.approved, device: thisDev });
  const blocked = pending && canSign && ability !== "yes";
  // Ce qui demande l'accord (BROWSER-LIVE §1) : le nom donné par le foyer, sinon le libellé de la règle, sinon son id.
  const blockedBy = blockedByText(a);
  return (
    <div className="bubble-body" ref={gate.ref}>
      {/* A « to pay » card: its reason is written for the model (third person); the purchase below says it to the person. */}
      {pays ? null : <p className="notify-text">{a.reason}</p>}
      {blockedBy ? (
        // Le libellé du noyau seul (il formule déjà l'accord : « … — ton accord est requis ») ; jamais « Bloqué par »,
        // qui se lit comme un refus. Règle nommée par le foyer : « Règle du foyer : … ».
        <p className="approval-blocked-by" data-approval-blocked-by>
          {a.rule_source?.kind === "household" && a.rule_source.name?.trim() ? around(tr("Household rule: {0}", SLOT), <strong>{blockedBy}</strong>) : <strong>{blockedBy}</strong>}
        </p>
      ) : null}
      {pays || isAtelierInstall(a) ? null : <ApprovalTargetLine approval={a} />}
      {a.runs_file?.length ? (
        // Une commande qui LANCE un fichier : le libellé du noyau (gelé par HPC, déjà dans la langue, chemin échappé et tronqué par le noyau) sur la FACE, tel quel, en texte brut.
        <div className="approval-runs-file" data-runs-file role="note">
          {a.runs_file.map((r) => (
            <p key={r.path} className="fine">{r.label}</p>
          ))}
        </div>
      ) : null}
      {isAtelierInstall(a) ? <InstallCard a={a} /> : null}
      {pays ? (
        <PayBlock client={store.client} approvalId={a.id} rev={reload + (rev ?? 0)} ownCard={local && a.local_passkey === true} />
      ) : (
        // Le détail technique (outil, effet, niveau) est replié : la phrase et le libellé de la règle suffisent pour décider.
        <details className="approval-details" data-approval-details>
          <summary>{tr("Details")}</summary>
          <dl className="kv">
            <dt>{tr("Tool")}</dt>
            <dd className="mono">{a.tool_name}</dd>
            <dt>{tr("Effect")}</dt>
            <dd>{tr("{0} · level {1}", a.effect ?? "", a.strength)}</dd>
            {fullText(a) ? (
              <>
                <dt>{tr("Target")}</dt>
                <dd><ApprovalFullText text={fullText(a)!} chars={a.full_text_chars} onSeen={() => setFullSeenKey(fullKey)} /></dd>
              </>
            ) : (
              <ApprovalTargetFull approval={a} />
            )}
          </dl>
        </details>
      )}
      {a.advice ? <p className="fine">{a.advice}</p> : null}
      {a.auto_review ? <AutoReviewBlock a={a} client={store.client} readOnly={store.authMode === null} onRevoked={(next) => setA({ ...a, ...next })} /> : null}
      {pending && onPresentScreen() ? (
        // Écran de présentation : une carte qui attend se DIT, elle ne se tranche jamais ici (portée `present`).
        <p className="fine" data-present-wait>{tr("Waiting for your approval: decide it on your phone or on the machine.")}</p>
      ) : pending ? (
        <DecideArea gate={gate}>
          {a && showReadHint(a, fullSeenKey === fullKey) ? <p className="fine" role="status" data-full-read-hint>{fullReadHint(shellLang() as "fr" | "en")}</p> : null}
          {blocked ? <NoStrongDevice ability={ability as Exclude<DecideAbility, "yes">} onRefuse={() => void refuse()} busy={busy} telegramUrl={approvalTelegramUrl(a, import.meta.env.VITE_NOKKER_TELEGRAM_MINIAPP_URL)} /> : null}
          {canSign && !blocked ? (
            <div className="bubble-actions">
              <button type="button" className="btn btn-brass" disabled={busy || !armed || gate.locked || fullLocked} onClick={() => void go("approve", false)} data-armed={armed ? "1" : "0"}>
                <Icon name="shield" /> {pays ? tr("Approve with my passkey") : tr("Approve (device)")}
              </button>
              <button type="button" className="btn" disabled={busy} onClick={() => void go("reject", false)} data-refuse>
                {tr("Reject")}
              </button>
            </div>
          ) : null}
          {local && a.local_passkey === true && pays ? (
            // « Ta carte » (own_card) : signée ICI avec la passkey locale, jamais déposée chez nokker.ai.
            <LocalPasskeyDecision a={a} client={store.client} reject={() => guardLocal("reject", "once")} onDecided={() => setReload((n) => n + 1)} />
          ) : local && a.strength !== "strong" ? (
            <div className="bubble-actions">
              <button type="button" className="btn btn-brass" disabled={busy || !armed || gate.locked || fullLocked} onClick={() => void guardLocal("approve", "once")}>
                {tr("Approve once")}
              </button>
              <button type="button" className="btn" disabled={busy || !armed || gate.locked || fullLocked} onClick={() => void guardLocal("approve", "session")}>
                {tr("For the session")}
              </button>
              <button type="button" className="btn" disabled={busy} onClick={() => void guardLocal("reject", "once")} data-refuse>
                {tr("Reject")}
              </button>
            </div>
          ) : local ? (
            <p className="fine">{strongCardText({ forwarded: a.forwarded === true || store.forwardedApprovals.has(a.id) }).replace(/`/g, "")}</p>
          ) : null}
          {viaGateway && gwHost ? (
            <p className="fine">
              {tr("Strong approval: confirm it from an enrolled device.")}{" "}
              <a href={remoteApprovalUrl(gwHost, a.id)} target="_blank" rel="noopener noreferrer">
                {tr("Open on app.nokker.ai")}
              </a>
            </p>
          ) : null}
          {a.strength === "standard" && !pays && !viaGateway && store.authMode !== "local" && canSign && !totpOpen ? (
            // UNE voie : l'appareil ; le code TOTP en repli, pour qui n'a pas son appareil sous la main.
            <button type="button" className="linkish approval-totp-open" onClick={() => setTotpOpen(true)} data-approval-totp-open>
              {tr("Not your device?")}
            </button>
          ) : a.strength === "standard" && !pays && !viaGateway && store.authMode !== "local" ? (
            <form
              className="totp"
              onSubmit={(e) => {
                e.preventDefault();
                if (armed) void go("approve", true);
              }}
            >
              <label htmlFor={`totp-${uid}`}>{tr("TOTP code")}</label>
              <input id={`totp-${uid}`} inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={totp} onChange={(e) => setTotp(e.target.value.replace(/\D/g, ""))} autoComplete="one-time-code" />
              <button type="submit" className="btn btn-brass" disabled={busy || !armed || gate.locked || fullLocked || totp.length !== 6}>
                {tr("Approve")}
              </button>
              <button type="button" className="btn" disabled={busy || totp.length !== 6} onClick={() => void go("reject", true)} data-refuse>
                {tr("Reject")}
              </button>
            </form>
          ) : null}
        </DecideArea>
      ) : (
        // A « to pay » card: the purchase block already says its state (one badge, not two).
        pays ? null : (
          <>
            <span className={`chip ${chipTone(a.status)}`}>{approvalStatusLabel(a.status)}</span>
            {a.status === "interrupted" ? <span className="fine" role="note">{tr("Interrupted: the outcome is unknown, please check.")}</span> : null}
          </>
        )
      )}
      {err ? <span className="error" role="alert">{err}</span> : null}
    </div>
  );
}

/** Teinte de la pastille d'une carte décidée : exécutée/approuvée = ok ; en cours = neutre (ni échec ni succès) ; interrompue =
 * à vérifier ; refusée, expirée, en échec = ko. Toujours accompagnée du libellé (jamais la couleur seule). */
export function chipTone(status: string): "ok" | "running" | "warn" | "ko" {
  if (status === "executed" || status === "approved") return "ok";
  // « running », jamais « run » : `.run` est déjà la ligne d'une exécution (grille, marges) et écrasait la pastille.
  if (status === "executing") return "running";
  if (status === "interrupted") return "warn";
  return "ko";
}

function handoffLabel(state: string): string {
  switch (state) {
    case "proposed":
      return tr("proposed");
    case "waiting":
      return tr("waiting for the machine");
    case "accepted":
      return tr("accepted");
    case "running":
      return tr("in progress");
    case "awaiting_approval":
      return tr("awaiting your decision");
    case "done":
      return tr("finished");
    case "refused":
      return tr("refused");
    case "expired":
      return tr("request expired");
    case "failed":
      return tr("failed");
    default:
      return state;
  }
}
function needLabel(kind: string): string {
  switch (kind) {
    case "repo":
      return tr("repository");
    case "host":
      return tr("host");
    case "connector":
      return tr("connector");
    case "mcp":
      return tr("MCP server");
    default:
      return kind;
  }
}

/** X21 (LOKKAL §7.16) : la session web propose de passer le relais à la machine qui a la ressource. L'utilisateur seul
 * décide ; la machine travaille avec SES permissions ; seule sa réponse finale revient ici. Actions selon l'état. */
function splitLabel(state: string): string {
  switch (state) {
    case "proposed":
      return tr("to decide");
    case "accepted":
      return tr("cards created");
    case "refused":
      return tr("refused");
    case "stale":
      return tr("card gone");
    default:
      return state;
  }
}

/** X18 : découpage proposé par le modèle. Seul l'humain crée les cartes (actions accept/refuse, en direct). */
function PlanSplit({ b, readOnly }: { b: B<"plan_split">; readOnly: boolean }) {
  const s = b.state;
  return (
    <div className="bubble-body plan-split">
      <p className="fine">
        {around(tr("Card “{0}” split into {1}:", SLOT, s.children.length), <strong>{s.card_title}</strong>)}
      </p>
      <ol className="plan-split-list">
        {s.children.map((c, i) => (
          <li key={i}>
            <strong>{c.title}</strong>
            {c.intent ? <span className="fine"> — {c.intent}</span> : null}
            {c.constraints.length ? <span className="fine"> · {c.constraints.join(" · ")}</span> : null}
          </li>
        ))}
      </ol>
      {s.reason ? <p className="fine">{tr("Why: {0}", s.reason)}</p> : null}
      {s.state === "proposed" ? <Actions b={b} readOnly={readOnly} /> : <p className="fine">{splitLabel(s.state)}.</p>}
    </div>
  );
}

function Handoff({ b }: { b: B<"handoff"> }) {
  const store = useStore();
  const s = b.state;
  const actions =
    s.state === "proposed"
      ? b.actions
      : s.state === "waiting"
        ? b.actions.filter((a) => a.id === "refuse").map((a) => ({ ...a, label: tr("Cancel"), primary: false }))
        : [];
  return (
    <div className="bubble-body handoff">
      <p className="handoff-task">{s.task}</p>
      <dl className="kv">
        <dt>{tr("Need")}</dt>
        <dd>
          {needLabel(s.need.kind)} <code>{s.need.name}</code>
        </dd>
        <dt>{tr("Machine")}</dt>
        <dd>
          {s.machine_name} <span className={`chip ${s.online ? "ok" : ""}`}>{s.online ? tr("online") : tr("offline")}</span>
        </dd>
      </dl>
      {!s.online && (s.state === "proposed" || s.state === "waiting") ? (
        <p className="fine">{tr("The machine is off: the request will wait until it is back (24 h at most).")}</p>
      ) : null}
      {s.state === "proposed" ? <p className="fine">{tr("It will work with its own permissions; only its final answer will come back here.")}</p> : null}
      {s.pending_approvals > 0 ? (
        <p className="fine">
          {s.pending_approvals === 1
            ? tr("1 card is waiting on the machine: it will arrive on your phone.")
            : tr("{0} cards are waiting on the machine: they will arrive on your phone.", s.pending_approvals)}
        </p>
      ) : null}
      {s.reply ? (
        <div className="handoff-reply">
          <span className="eyebrow">{tr("Reply from “{0}”", s.machine_name)}</span>
          <Markdown text={s.reply} />
        </div>
      ) : null}
      {s.error ? (
        <p className="error" role="alert">
          {s.error}
        </p>
      ) : null}
      {actions.length ? (
        <div className="bubble-actions">
          {actions.map((a) => (
            <button key={a.id} type="button" className={`btn ${a.primary ? "btn-brass" : ""}`} onClick={() => void store.runAction(b, a.id)}>
              {a.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** SCREEN-CAST §7: what the bubble says about a display on a screen of the home. */
export function castStatusLabel(status: B<"cast">["state"]["status"]): string {
  switch (status) {
    case "pending":
      return tr("to approve");
    case "showing":
      return tr("on screen");
    case "stopped":
      return tr("stopped");
    case "expired":
      return tr("expired");
    case "refused":
      return tr("refused");
    case "failed":
      return tr("failed");
    default:
      return String(status);
  }
}

/** The preview frame (core p2/cast-frame): a SIGNED URL served by the core with its own CSP (sandbox allow-scripts,
 * default-src 'none'), so the page's CSP never has to allow inline code; a new URL per version of the bubble (2 min
 * validity). Older core (404 / 401 / 403 on frame-url): NO preview (a srcdoc fallback would let the model's HTML load things without a click). 413:
 * too large to preview. */
function CastFrame({ castId, version, title }: { castId: string; version: number; title: string }) {
  const store = useStore();
  const fc = frameClientOf(store); // le client du fil (passerelle d'une machine), pas celui du cloud
  const [src, setSrc] = useState<{ v: number; url: string | null; fallback: boolean; tooLarge: boolean } | null>(null);
  useEffect(() => {
    let live = true;
    fc.castFrameUrl(castId).then(
      (r) => live && setSrc({ v: version, url: fc.resolveUrl(r.url), fallback: false, tooLarge: false }),
      (e) => {
        if (!live) return;
        const status = e instanceof NokkerApiError ? e.status : 0;
        setSrc({ v: version, url: null, fallback: status === 404 || status === 401 || status === 403, tooLarge: status === 413 });
      },
    );
    return () => {
      live = false;
    };
  }, [fc, castId, version]);
  if (!src || src.v !== version) return null;
  if (src.tooLarge) return <p className="fine">{tr("The page is too large to preview here: look at the screen.")}</p>;
  if (src.url) return <iframe key={src.url} className="cast-frame" title={title} sandbox="allow-scripts" src={src.url} referrerPolicy="no-referrer" />;
  // Sans cadre signé du noyau : pas d'aperçu.
  return src.fallback ? <p className="fine" data-cast-no-preview>{tr("This version of Nokker cannot preview the page safely: look at the screen.")}</p> : null;
}

/** The page shown on the screen, in a sandbox WITHOUT allow-same-origin (opaque origin: no cookie, no storage, no DOM of
 * the app), as SCREEN-CAST §7 requires; actions come from `state.actions` (approve / refuse while pending, stop while
 * showing). The screen's link, token or address never reach the web. */
function CastBody({ b, readOnly }: { b: B<"cast">; readOnly: boolean }) {
  const store = useStore();
  const st = b.state;
  const screen = st.screen;
  const where = screen ? (screen.room ? `${screen.name} · ${screen.room}` : screen.name) : tr("a screen");
  const ask =
    st.status === "pending"
      ? st.request?.reason === "new_screen"
        ? tr("First time on {0}: nothing is shown before you approve.", where)
        : st.request?.reason === "consent"
          ? tr("This shows another member's content: only that member can approve.")
          : tr("Waiting for a decision before anything is shown on {0}.", where)
      : null;
  return (
    <div className="bubble-body cast">
      <p className="cast-where">
        <Icon name="screen" size={14} /> {where}
        {screen?.personal ? <span className="chip">{tr("personal")}</span> : null}
      </p>
      {st.view?.title ? <p className="cast-title">{st.view.title}</p> : null}
      {ask ? <p className="fine cast-ask">{ask}</p> : null}
      {st.html ? (
        <CastFrame castId={st.cast_id} version={st.version} title={tr("What the screen shows: {0}", st.view?.title ?? where)} />
      ) : st.html_too_large ? (
        <p className="fine">{tr("The page is too large to preview here: look at the screen.")}</p>
      ) : null}
      {st.masked > 0 ? <p className="fine">{st.masked === 1 ? tr("1 private item is masked.") : tr("{0} private items are masked.", st.masked)}</p> : null}
      {st.error ? (
        <p className="error" role="alert">
          {st.error}
        </p>
      ) : null}
      {!readOnly && st.actions?.length ? (
        <div className="bubble-actions">
          {st.actions.map((a) => (
            <button key={a.id} type="button" className={`btn ${a.primary ? "btn-brass" : ""}`} onClick={() => void store.runAction(b, a.id)}>
              {a.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function BubbleBody({ b, readOnly }: { b: Bubble; readOnly: boolean }): React.ReactElement {
  switch (b.kind) {
    case "monitor":
      return <Monitor b={b} readOnly={readOnly} />;
    case "search":
      return <Search b={b} />;
    case "timer":
      return <Timer b={b} />;
    case "script":
      return <Script b={b} />;
    case "media":
      return <Media b={b} />;
    case "artifact":
      return <Artifact b={b} />;
    case "notify":
      return <Notify b={b} />;
    case "file":
      return <FileOffer b={b} />;
    case "browser_control":
      return <BrowserControl b={b} />;
    case "agent_draft":
      return <AgentDraft b={b} readOnly={readOnly} />;
    case "approval":
      return <ApprovalBody b={b} />;
    case "handoff":
      return <Handoff b={b} />;
    case "plan_split":
      return <PlanSplit b={b} readOnly={readOnly} />;
    case "pack_agents":
      return <PackAgentsBody b={b} />;
    case "cast":
      return <CastBody b={b} readOnly={readOnly} />;
    case "screen": return <ScreenBody b={b} readOnly={readOnly} />;
    case "pointer":
      return showMeEnabled() ? <PointerBody b={b} readOnly={readOnly} /> : <UnknownBody />;
    case "browser":
      return <BrowserBody state={b.state} readOnly={readOnly} />;
    case "episode":
      return <EpisodeBody b={b} readOnly={readOnly} />;
    case "task":
      return <TaskBody b={b} readOnly={readOnly} />;
    case "brief":
      return (
        <div className="bubble-body brief">
          <Markdown text={b.state.text || tr("(empty brief)")} />
        </div>
      );
    default:
      return <UnknownBody />;
  }
}

function EpisodeBody({ b, readOnly }: { b: B<"episode">; readOnly: boolean }) {
  const s = b.state;
  return (
    <div className="bubble-body" data-episode>
      {s.summary ? <Markdown text={s.summary} /> : null}
      {s.keywords?.length ? (
        <p className="tools">{s.keywords.map((k) => <span key={k} className="chip">{k}</span>)}</p>
      ) : null}
      <Actions b={b} readOnly={readOnly} />
    </div>
  );
}

function UnknownBody(): React.ReactElement {
  return (
    <div className="bubble-body">
      <p className="fine">{tr("This bubble type is not handled by this version of the app.")}</p>
    </div>
  );
}
