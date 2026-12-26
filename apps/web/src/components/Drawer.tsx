import React, { useRef, useState } from "react";
import { isSessionThread, type Thread } from "@nokker-apps/sdk";
import { BRAND } from "@nokker-apps/brand";
import { Icon } from "../icons.js";
import { tr } from "../i18n/index.js";
import { RenameForm, SessionMenu, useLongPress } from "./SessionMenu.js";
import { isPlaceholderTitle, titleToSend } from "../sessions/title.js";
import { NewCodeSession } from "../lokkal/NewCodeSession.js";
import type { NavView, ViewId } from "../nav/views.js";
import { anchor } from "../showme/model.js";
import { dateGroup, groupItems, groupLabel, readAutomatesOpen, threadGroup, writeAutomatesOpen, type DateGroup } from "../sessions/groups.js";
import { CLOUD, filterRows, offlineMinutes, type OriginInfo, type SearchRow, type UnifiedRow } from "../sessions/origins.js";

/** Liste unique cloud + machines (LOKKAL-PHONE §1.2) : lignes fusionnées, origines, ouverture d'un fil d'une machine. */
export interface UnifiedDrawer {
  rows: UnifiedRow[];
  origins: OriginInfo[];
  onOpenRemote: (row: { origin: string; id: string }) => void;
  /** Fil ouvert, avec son origine (`cloud` ou la machine). */
  current?: { origin: string; id: string } | null;
  search: (q: string) => Promise<{ rows: SearchRow[]; silent: string[] }>;
  /** Crée la session SUR la machine choisie (le formulaire de création a un choix de lieu explicite). */
  onCreateOn?: (origin: string, title: string) => Promise<void>;
}

/** Tiroir gauche : les sessions (fils permanents). Chaque ligne est aussi une cible de dépôt de bulle. Sur téléphone, il
 * glisse par-dessus le chat (App : bouton en bas à gauche). */
export function Drawer({
  id,
  closed = false,
  threads,
  unseen = {},
  currentId,
  dropTargetId,
  onSelect,
  onCreate,
  onDelete,
  codeSessions = {},
  toReopen = {},
  roots = null,
  onCreateCode,
  places = [],
  view = "chat",
  onOpenView,
  crewPulse = false,
  crewTarget = true,
  unified,
  onRename,
  onPin,
  automates = false,
  onHide,
  hiddenThreads = [],
}: {
  id?: string;
  /** Téléphone, tiroir rentré : hors de l'ordre de tabulation et de l'arbre d'accessibilité. */
  closed?: boolean;
  threads: Thread[];
  unseen?: Record<string, number>;
  currentId: string | null;
  dropTargetId: string | null;
  onSelect: (id: string) => void;
  onCreate: (title: string) => void;
  onDelete: (id: string) => void;
  /** Web servi par Lokkal : `thread_id` → dossier des sessions de code. */
  codeSessions?: Record<string, string>;
  /** Sessions de code à rouvrir après un redémarrage du noyau : pastille « à rouvrir » (capacité `local_sessions_restore`). */
  toReopen?: Record<string, boolean>;
  /** Racines où ouvrir une session de code ; `null` hors Lokkal (le « + » crée une conversation, comme avant). */
  roots?: string[] | null;
  onCreateCode?: (cwd: string) => Promise<void>;
  /** Vues de travail (Crew, Code, Incidents, Plan) : sous la marque, au-dessus des sessions. */
  places?: NavView[];
  /** Vue affichée : une session n'est « la page courante » que dans le chat. */
  view?: ViewId;
  onOpenView?: (id: ViewId) => void;
  /** Un agent vient d'être créé : l'entrée Crew s'illumine. */
  crewPulse?: boolean;
  /** L'entrée Crew est la cible du vol de la carte d'agent (`data-crew-tab`) ; au téléphone c'est le bouton du tiroir. */
  crewTarget?: boolean;
  /** app.nokker.ai avec au moins une machine liée : liste unique. */
  unified?: UnifiedDrawer;
  onRename?: (origin: string, id: string, title: string) => Promise<void>;
  onPin?: (origin: string, id: string, pinned: boolean) => Promise<void>;
  /** Capacité `thread_automate` : les fils d'automates sont rangés dans un groupe « Automates », replié par défaut. */
  automates?: boolean;
  /** Capacité `thread_hidden` : « Masquer » (menu de ligne d'un automate) ; réversible, rien n'est supprimé. */
  onHide?: (id: string, hidden: boolean) => Promise<void>;
  /** Fils masqués (relus par `?hidden=1`) : rangés sous « Masqués » dans le groupe Automates, avec « Afficher à nouveau ». */
  hiddenThreads?: Thread[];
}): React.ReactElement {
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ q: string; rows: SearchRow[]; silent: string[] } | null>(null);
  const multi = !!unified && unified.origins.length > 0;
  const nameOf = (origin: string): string => (origin === CLOUD ? tr("cloud") : unified?.origins.find((o) => o.id === origin)?.name ?? origin);
  const runSearch = (q: string): void => {
    setQuery(q);
    if (!unified || q.trim().length < 2) return setFound(null);
    const want = q.trim();
    void unified.search(want).then((r) => setQuery((cur) => (cur.trim() === want && setFound({ q: want, ...r }), cur)));
  };
  // Lokkal : le « + » propose d'abord le choix (conversation ou session de code).
  const [creating, setCreating] = useState<false | "choose" | "chat" | "code">(false);
  const [title, setTitle] = useState("");
  // Où créer : choix explicite (cloud ou une machine), jamais le cloud « par défaut » quand une machine est sélectionnée.
  const [target, setTarget] = useState(CLOUD);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  // Menu « … » (une seule ligne ouverte) et renommage en place, par clé `origine/id`.
  const [menuKey, setMenuKey] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [autoOpen, setAutoOpen] = useState(() => readAutomatesOpen());
  const [hiddenOpen, setHiddenOpen] = useState(false);
  const longRef = useRef<{ key: string } | null>(null);
  const lp = useLongPress(() => longRef.current && setMenuKey(longRef.current.key));

  return (
    <aside id={id} className="drawer" aria-label={tr("Sessions")} inert={closed || undefined}>
      <div className="drawer-brand">
        {/* Kit de marque (packages/brand/assets, servi sous /brand/) : logo horizontal, emblème seul en rail. */}
        <img className="drawer-lockup only-light" src="/brand/lockup/nokker-horizontal-light-transparent.svg" alt={BRAND.productName} />
        <img className="drawer-lockup only-dark" src="/brand/lockup/nokker-horizontal-dark-transparent.svg" alt={BRAND.productName} />
        <img className="drawer-mark only-light" src="/brand/nokker-emblem-light.svg" alt={BRAND.productName} />
        <img className="drawer-mark only-dark" src="/brand/nokker-emblem-dark.svg" alt="" />
      </div>

      <div className="drawer-head">
        <button
          type="button"
          className="icon-btn drawer-new-btn"
          aria-label={tr("New session")}
          {...anchor("new_session")}
          aria-expanded={!!creating}
          onClick={() => {
            setTarget(filter !== "all" && unified?.origins.some((o) => o.id === filter) ? filter : CLOUD);
            setCreating((c) => (c ? false : roots !== null && onCreateCode ? "choose" : "chat"));
          }}
        >
          <Icon name="plus" size={18} />
          <span>{tr("New session")}</span>
        </button>
      </div>

      {creating === "choose" ? (
        <div className="drawer-new drawer-choose" role="group" aria-label={tr("New session")}>
          <button type="button" className="btn" autoFocus onClick={() => setCreating("chat")}>
            <Icon name="chat" size={16} />
            {tr("New conversation")}
          </button>
          <button type="button" className="btn" onClick={() => setCreating("code")}>
            <Icon name="folder" size={16} />
            {tr("New code session")}
          </button>
        </div>
      ) : null}
      {creating === "code" && onCreateCode ? (
        <NewCodeSession
          roots={roots ?? []}
          onCancel={() => setCreating(false)}
          onOpen={async (cwd) => {
            await onCreateCode(cwd);
            setCreating(false);
          }}
        />
      ) : null}
      {creating === "chat" ? (
        <form
          className="drawer-new drawer-sheet"
          onSubmit={(e) => {
            e.preventDefault();
            // Nom facultatif : sans nom on envoie un titre VIDE (le noyau pose « Nouvelle session », puis un titre généré).
            const t = titleToSend(title);
            if (multi && target !== CLOUD && unified?.onCreateOn) void unified.onCreateOn(target, t);
            else onCreate(t);
            setTitle("");
            setCreating(false);
          }}
        >
          <label htmlFor="nk-new-session" className="sr-only">
            {tr("Name of the new session")}
          </label>
          <input
            id="nk-new-session"
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setCreating(false)}
            placeholder={tr("Name (optional)")}
          />
          {multi ? (
            <div className="origin-filter drawer-new-target" role="radiogroup" aria-label={tr("Create on")} data-new-target={target}>
              {[CLOUD, ...unified!.origins.map((o) => o.id)].map((o) => (
                <button key={o} type="button" role="radio" aria-checked={target === o} className={`origin-chip ${target === o ? "on" : ""}`} onClick={() => setTarget(o)}>
                  {nameOf(o)}
                </button>
              ))}
            </div>
          ) : null}
          <button type="submit" className="btn btn-brass">
            {tr("Create")}
          </button>
        </form>
      ) : null}

      <nav className="drawer-list" aria-label={tr("Session list")} {...anchor("sessions")}>
        {multi ? (
          <div className="origin-tools">
            <input
              type="search"
              className="origin-search"
              aria-label={tr("Search all sessions")}
              placeholder={tr("Search everywhere")}
              value={query}
              onChange={(e) => runSearch(e.target.value)}
            />
            <select className="origin-select" aria-label={tr("Sessions from")} value={filter} onChange={(e) => setFilter(e.target.value)}>
              {["all", CLOUD, ...unified!.origins.map((o) => o.id)].map((o) => (
                <option key={o} value={o}>
                  {o === "all" ? tr("All places") : nameOf(o)}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        {multi && found ? (
          <div className="origin-results" aria-live="polite" data-search-results>
            {found.rows.length === 0 ? <p className="fine">{tr("Nothing found for “{0}”.", found.q)}</p> : null}
            {found.rows.map((r) => (
              <button key={`${r.origin}/${r.thread_id}/${r.turn_index ?? "t"}`} type="button" className="session-row search-hit" onClick={() => (r.origin === CLOUD ? onSelect(r.thread_id) : unified!.onOpenRemote({ origin: r.origin, id: r.thread_id }))}>
                <span className="session-text">
                  <span className="session-name">
                    {r.title || tr("Untitled session")} <span className="origin-pill">{nameOf(r.origin)}</span>
                  </span>
                  {r.snippet ? <span className="session-snippet">{r.snippet}</span> : null}
                </span>
              </button>
            ))}
            {found.silent.map((n) => (
              <p key={n} className="fine origin-silent">{tr("{0} did not answer.", n)}</p>
            ))}
          </div>
        ) : multi ? (
          grouped(
            filterRows(unified!.rows.filter((r) => r.origin !== CLOUD || (r.thread && isSessionThread(r.thread) && !r.thread.hidden)), filter),
            (r) => (r.origin === CLOUD && r.thread ? threadGroup({ ...r.thread, updated_at: r.updated_at }, automates) : dateGroup(r.updated_at)),
            (r) => (r.origin === CLOUD && r.thread ? cloudRow(r.thread) : remoteRow(r)),
          )
        ) : (
          grouped([...threads.filter((t) => isSessionThread(t) && !t.hidden)].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned)), (t) => threadGroup(t, automates), (t) => cloudRow(t))
        )}
      </nav>

      {places.length && onOpenView ? (
        <nav className="drawer-places drawer-places-bottom" aria-label={tr("Views")}>
          {places.map((v) => (
            <button
              key={v.id}
              type="button"
              className={`place ${view === v.id ? "on" : ""} ${v.id === "crew" && crewPulse ? "pulse" : ""} ${v.attention ? "attention" : ""}`}
              aria-current={view === v.id ? "page" : undefined}
              data-view={v.id}
              {...(v.id === "crew" && crewTarget ? { "data-crew-tab": "" } : {})}
              onClick={() => onOpenView(v.id)}
            >
              <Icon name={v.icon} size={18} />
              <span className="place-label">{v.label}</span>
              {v.count ? (
                <span className="nav-count" aria-label={v.countLabel}>
                  {v.count}
                </span>
              ) : null}
            </button>
          ))}
        </nav>
      ) : null}

      <div className="drawer-foot">
        <span>{tr("Sessions are permanent and talk to each other.")}</span>
        <span>{tr("Drag a bubble onto a session to move or copy it.")}</span>
      </div>
    </aside>
  );

  /** Menu « … » + appui long d'une ligne, ou le formulaire de renommage à sa place. */
  function rowMenu(origin: string, id: string, title: string, pinned: boolean, automate = false): { menu: React.ReactElement | null; form: React.ReactElement | null; press: Record<string, unknown> } {
    const key = `${origin}/${id}`;
    if (!onRename) return { menu: null, form: null, press: {} };
    const form =
      renaming === key ? (
        <RenameForm
          value={isPlaceholderTitle(title) ? "" : title}
          onCancel={() => setRenaming(null)}
          onSubmit={(t) => {
            setRenaming(null);
            void onRename(origin, id, t);
          }}
        />
      ) : null;
    const menu = (
      <SessionMenu
        open={menuKey === key}
        onOpen={() => setMenuKey(key)}
        onClose={() => setMenuKey(null)}
        onRename={() => {
          setMenuKey(null);
          setRenaming(key);
        }}
        {...(onPin && origin === CLOUD ? { onPin: () => { setMenuKey(null); void onPin(origin, id, !pinned); } } : {})}
        pinned={pinned}
        {...(onHide && automates && automate && origin === CLOUD ? { onHide: () => { setMenuKey(null); void onHide(id, true); } } : {})}
      />
    );
    return { menu, form, press: { ...lp.handlers, onTouchStart: () => { longRef.current = { key }; lp.handlers.onTouchStart(); } } };
  }

  /** Lignes rangées sous des intertitres de date (groupes vides omis). */
  function grouped<T>(items: T[], groupOf: (x: T) => DateGroup, row: (x: T) => React.ReactElement): React.ReactElement[] {
    const groups = groupItems(items, groupOf);
    // Des fils masqués existent mais aucun automate visible : le groupe reste là, replié, pour les retrouver.
    if (automates && onHide && hiddenThreads.length && !groups.some((g) => g.group === "automates")) groups.push({ group: "automates", items: [] });
    return groups.map(({ group, items: xs }) =>
      group === "automates" ? (
        <section key={group} className="drawer-group drawer-automates" aria-label={groupLabel(group)} data-group={group}>
          <h3 className="drawer-group-title">
            <button
              type="button"
              className="drawer-group-toggle"
              aria-expanded={autoOpen}
              data-automates-toggle
              onClick={() => {
                writeAutomatesOpen(!autoOpen);
                setAutoOpen(!autoOpen);
              }}
            >
              <span aria-hidden="true">{autoOpen ? "▾" : "▸"}</span> {groupLabel(group)} <span className="drawer-group-count">{xs.length}</span>
            </button>
          </h3>
          {autoOpen ? (
            <>
              {xs.map(row)}
              {onHide && hiddenThreads.length ? (
                <div className="drawer-hidden" data-hidden-list>
                  <button type="button" className="drawer-group-toggle" aria-expanded={hiddenOpen} data-hidden-toggle onClick={() => setHiddenOpen((v) => !v)}>
                    <span aria-hidden="true">{hiddenOpen ? "▾" : "▸"}</span> {tr("Hidden")} <span className="drawer-group-count">{hiddenThreads.length}</span>
                  </button>
                  {hiddenOpen
                    ? hiddenThreads.map((t) => (
                        <div key={t.id} className="session-wrap hidden-row" data-thread-id={t.id}>
                          <span className="session-title" title={t.title}>{t.title}</span>
                          <button type="button" className="btn" data-hidden-show onClick={() => void onHide(t.id, false)}>
                            {tr("Show again")}
                          </button>
                        </div>
                      ))
                    : null}
                </div>
              ) : null}
            </>
          ) : null}
        </section>
      ) : (
        <section key={group} className="drawer-group" aria-label={groupLabel(group)} data-group={group}>
          <h3 className="drawer-group-title">{groupLabel(group)}</h3>
          {xs.map(row)}
        </section>
      ),
    );
  }

  function remoteRow(r: UnifiedRow): React.ReactElement {
    const o = unified!.origins.find((x) => x.id === r.origin);
    const mins = o && !o.online ? offlineMinutes(o) : null;
    const title = r.title || tr("Untitled session");
    const tools = r.offline ? { menu: null, form: null, press: {} } : rowMenu(r.origin, r.id, r.title ?? "", false);
    if (tools.form) return <div key={`${r.origin}/${r.id}`} className="session-wrap">{tools.form}</div>;
    return (
      <div key={`${r.origin}/${r.id}`} className="session-wrap">
        {tools.menu}
        <button
          {...tools.press}
          type="button"
          className={`session-row remote ${r.offline ? "offline" : ""} ${r.state === "working" ? "working" : ""} ${unified!.current?.origin === r.origin && unified!.current.id === r.id ? "current" : ""}`}
          aria-current={unified!.current?.origin === r.origin && unified!.current.id === r.id && view === "chat" ? "page" : undefined}
          data-thread-id={r.id}
          data-origin={r.origin}
          aria-label={[tr("Session {0}", title), tr("on {0}", r.originName), r.offline ? tr("offline") : ""].filter(Boolean).join(", ")}
          title={title}
          onClick={() => (lp.wasLong() ? undefined : unified!.onOpenRemote({ origin: r.origin, id: r.id }))}
        >
          <span className="session-initial" aria-hidden="true">
            {title.slice(0, 1).toUpperCase()}
            <span className="session-dot" />
          </span>
          <span className="session-text">
            <span className="session-name">
              <span className={`session-title ${isPlaceholderTitle(r.title) ? "placeholder" : ""}`}>{isPlaceholderTitle(r.title) ? tr("New session") : title}</span> <span className="origin-pill">{r.originName}</span>
              {r.state === "working" ? <span className="session-working">{tr("working")}</span> : null}
              {r.state === "awaiting_approval" ? <span className="session-working">{tr("awaiting approval")}</span> : null}
            </span>
            <span className="session-snippet">
              {r.offline ? (mins ? tr("{0} offline for {1} min", r.originName, String(mins)) : tr("{0} offline", r.originName)) : r.snippet || "—"}
            </span>
          </span>
        </button>
      </div>
    );
  }

  function cloudRow(t: Thread): React.ReactElement {
          const selected = t.id === currentId;
          const current = selected && view === "chat";
          const unread = t.unread || (selected ? 0 : unseen[t.id] ?? 0);
          const cwd = codeSessions[t.id];
          const cls = ["session-row", selected ? "current" : "", selected && !current ? "behind" : "", t.working ? "working" : "", dropTargetId === t.id ? "drop" : "", cwd ? "code" : ""].join(" ");
          const label = [
            cwd ? tr("Code session {0}, folder {1}", t.title, cwd) : tr("Session {0}", t.title),
            toReopen[t.id] ? tr("to reopen") : "",
            current ? tr("current") : "",
            t.working ? tr("working") : "",
            // Zéro bulle n'est pas une information : « Session Général, 0 bulles » faisait croire le fil vide.
            t.bubble_count > 0 ? (t.bubble_count === 1 ? tr("1 bubble") : tr("{0} bubbles", t.bubble_count)) : "",
            unread ? (unread === 1 ? tr("1 unread reply") : tr("{0} unread replies", unread)) : "",
          ]
            .filter(Boolean)
            .join(", ");
          const tools = rowMenu(CLOUD, t.id, t.title, !!t.pinned, t.automate === true);
          if (tools.form) return <div key={t.id} className="session-wrap">{tools.form}</div>;
          return (
            <div key={t.id} className="session-wrap">
            {tools.menu}
            <button
              {...tools.press}
              type="button"
              className={cls}
              data-thread-id={t.id}
              aria-current={current ? "page" : undefined}
              aria-label={label}
              title={t.title}
              onClick={() => (lp.wasLong() ? undefined : onSelect(t.id))}
            >
              <span className="session-initial" aria-hidden="true">
                {cwd ? <Icon name="folder" size={16} /> : t.title.slice(0, 1).toUpperCase()}
                <span className="session-dot" />
              </span>
              <span className="session-text">
                <span className="session-name">
                  {t.pinned ? <span className="session-pin" data-pinned aria-hidden="true">📌 </span> : null}
                  <span className={`session-title ${isPlaceholderTitle(t.title) ? "placeholder" : ""}`}>{isPlaceholderTitle(t.title) ? tr("New session") : t.title}</span>
                  {multi ? <span className="origin-pill">{tr("cloud")}</span> : null}
                  {t.working ? <span className="session-working">{tr("working")}</span> : null}
                  {toReopen[t.id] ? <span className="origin-pill reopen-pill" data-to-reopen>{tr("to reopen")}</span> : null}
                </span>
                <span className={`session-snippet ${cwd ? "mono" : ""}`} title={cwd}>
                  {cwd ?? (t.last_snippet || "—")}
                </span>
              </span>
              <span className="session-meta" aria-hidden="true">
                {unread ? <span className="session-unread">{unread}</span> : null}
                {t.bubble_count ? <span className="session-count">{tr("{0} b.", t.bubble_count)}</span> : null}
              </span>
            </button>
            {confirmId === t.id ? (
              <span className="session-confirm" role="group" aria-label={tr("Delete the session {0}?", t.title)}>
                <button type="button" className="btn btn-danger" autoFocus onClick={() => { setConfirmId(null); onDelete(t.id); }}>
                  {tr("Delete")}
                </button>
                <button type="button" className="btn" onClick={() => setConfirmId(null)}>
                  {tr("Cancel")}
                </button>
              </span>
            ) : t.pinned ? null : (
              <button type="button" className="icon-btn session-del" aria-label={tr("Delete the session {0}", t.title)} title={tr("Delete the session")} onClick={() => setConfirmId(t.id)}>
                <Icon name="close" size={14} />
              </button>
            )}
            </div>
          );
  }
}
