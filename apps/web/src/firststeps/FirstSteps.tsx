/** « Premiers pas » : la liste d'étapes en tête du fil épinglé. Les états viennent du noyau (calculés sur l'état réel) ; ici seulement
 * l'affichage et les gestes. Aucun secret dans le fil : le mot de passe d'application passe par le formulaire des connecteurs. */
import React, { useEffect, useState } from "react";
import type { ConnectorsMultiListing, FirstStep, FirstStepsView, NokkerClient } from "@nokker-apps/sdk";
import type { Lang } from "../onboarding/i18n.js";
import { AddForm } from "../connectors/ConnectorsMulti.js";
import { oauthProviderName } from "../connectors/ConnectorsMulti.js";
import { forgetConnectors, listConnectorsMultiCached } from "../connectors/listing.js";
import { Icon } from "../icons.js";
import { gestureOf, knownSteps, progress, stepName, type StepGesture } from "./model.js";
import { FIRST_STEP_TEXTS, FS_UI, type FsKey } from "./texts.js";
import "./firststeps.css";

const fmt = (s: string, ...a: Array<string | number>): string => s.replace(/\{(\d+)\}/g, (_, i) => String(a[Number(i)] ?? ""));

export function FirstStepsPanel(props: {
  client: NokkerClient;
  lang: Lang;
  view: FirstStepsView;
  /** Vues servies par la coque (ViewId). */
  served: readonly string[];
  onChanged: () => void;
  onOpenView: (screen: string) => void;
}): React.ReactElement {
  const { client, view, served } = props;
  const L = props.lang === "fr" ? "fr" : "en";
  const u = (k: FsKey): string => FS_UI[L][k];
  const steps = knownSteps(view);
  const { done, total } = progress(view);
  const [open, setOpen] = useState<string | null>(null);
  // Le catalogue des connecteurs est lu une fois pour tout le panneau (le choix s'ouvre alors tout de suite, sans attendre le réseau).
  const [catalog, setCatalog] = useState<ConnectorsMultiListing | null>(null);
  const [catalogFailed, setCatalogFailed] = useState(false);
  const wantsCatalog = steps.some((x) => (x.id === "mail" || x.id === "calendar") && x.status === "todo");
  useEffect(() => {
    if (!wantsCatalog || catalog) return;
    let live = true;
    void listConnectorsMultiCached(client, false).then((d) => live && setCatalog(d), () => live && setCatalogFailed(true));
    return () => {
      live = false;
    };
  }, [wantsCatalog, catalog, client]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (s: FirstStep, g: StepGesture): Promise<void> => {
    setError(null);
    try {
      if (g.kind === "screen") return props.onOpenView(g.screen);
      if (g.kind === "choose" || g.kind === "install") return setOpen(open === s.id ? null : s.id);
      if (g.kind === "ask") {
        document.getElementById("nk-composer")?.focus();
        return setOpen(open === s.id ? null : s.id);
      }
      setBusy(s.id);
      if (g.kind === "telegram") {
        // Le lien sort de l'app : au retour, la liste est relue (visibilitychange, côté coque).
        const p = await client.createTelegramPairing();
        window.location.assign(p.link);
        return;
      }
    } catch {
      setError(s.id);
    } finally {
      setBusy(null);
    }
  };
  const confirm = async (s: FirstStep): Promise<void> => {
    setBusy(s.id);
    try {
      await client.confirmFirstStep(s.id);
      props.onChanged();
    } catch {
      setError(s.id);
    } finally {
      setBusy(null);
    }
  };
  const skip = async (s: FirstStep): Promise<void> => {
    setBusy(s.id);
    try {
      await client.skipFirstStep(s.id);
      props.onChanged();
    } catch {
      setError(s.id);
    } finally {
      setBusy(null);
    }
  };
  const statusWord = (s: FirstStep): string => (s.status === "done" ? u("done") : s.status === "to_confirm" ? u("confirm") : s.status === "skipped" ? u("skipped") : s.status === "not_for_you" ? u("notForYou") : u("todo"));
  const ios = typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent);

  return (
    <section className="fs" aria-labelledby="fs-title" data-first-steps>
      <header className="fs-head">
        <h2 id="fs-title">{u("title")}</h2>
        <p className="fs-count" data-fs-count>{total > 0 && done >= total ? u("allDone") : fmt(u("progress"), done, total)}</p>
      </header>
      <div className="fs-bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={u("title")}>
        <span style={{ width: total ? `${Math.round((done / total) * 100)}%` : "0%" }} />
      </div>
      <ol className="fs-list">
        {steps.map((s) => {
          const tx = { ...FIRST_STEP_TEXTS[s.id]![L], name: stepName(s, L) };
          const g = gestureOf(s, served);
          const dim = s.status === "skipped" || s.status === "not_for_you";
          return (
            <li key={s.id} className={`fs-step fs-${s.status}`} data-step={s.id} data-status={s.status}>
              <span className="fs-mark" aria-hidden="true">{s.status === "done" ? <Icon name="check" size={16} /> : null}</span>
              <div className="fs-body">
                <p className="fs-name">
                  {tx.name} <span className="fs-word">{statusWord(s)}</span>
                </p>
                {!dim && s.status !== "done" ? <p className="fs-why">{tx.why}</p> : null}
                {!dim && s.status !== "done" ? (
                  <div className="fs-actions">
                    {g.kind !== "none" ? (
                      <button type="button" className="btn btn-brass" disabled={busy === s.id} aria-expanded={g.kind === "choose" || g.kind === "install" || g.kind === "ask" ? open === s.id : undefined} data-fs-go={s.id} onClick={() => void run(s, g)}>
                        {busy === s.id ? u("opening") : tx.cta}
                      </button>
                    ) : null}
                    {s.confirmable ? (
                      <button type="button" className="btn" disabled={busy === s.id} data-fs-confirm={s.id} onClick={() => void confirm(s)}>{u("alreadyDone")}</button>
                    ) : null}
                    {s.id !== "install_app" ? (
                      <button type="button" className="btn btn-ghost btn-sm" disabled={busy === s.id} aria-label={`${u("skipOne")} : ${tx.name}`} data-fs-skip={s.id} onClick={() => void skip(s)}>{u("skip")}</button>
                    ) : null}
                  </div>
                ) : null}
                {error === s.id ? <p className="fs-error" role="alert">{u("error")}</p> : null}
                {open === s.id && g.kind === "install" ? <p className="fs-how" data-fs-how>{ios ? u("iosHow") : u("androidHow")}</p> : null}
                {open === s.id && g.kind === "ask" ? <p className="fs-how">{u("ask")}</p> : null}
                {open === s.id && g.kind === "choose" ? <Choose client={client} lang={props.lang} service={g.service} data={catalog} failed={catalogFailed} onDone={() => { setOpen(null); props.onChanged(); }} /> : null}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Boîte mail / agenda : le choix d'abord (Google, Outlook / Microsoft, autre), jamais un fournisseur imposé. Google et Microsoft = OAuth dans la
 * MÊME fenêtre, retour sur ce fil ; « autre » = le formulaire des connecteurs (champ mot de passe, ou lien iCal / CalDAV), jamais le fil. */
function Choose(props: { client: NokkerClient; lang: Lang; service: "mail" | "calendar"; data: ConnectorsMultiListing | null; failed: boolean; onDone: () => void }): React.ReactElement | null {
  const L = props.lang === "fr" ? "fr" : "en";
  const u = (k: FsKey): string => FS_UI[L][k];
  const data = props.data;
  const [form, setForm] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  // La zone s'ouvre dans une liste à défilement : on l'amène à l'écran (téléphone : sinon le champ reste hors de vue).
  useEffect(() => {
    const box = ref.current;
    if (!data || !box) return;
    // Formulaire ouvert : le champ du secret ; sinon la zone de choix.
    (form ? box.querySelector<HTMLElement>("input[name=secret]") : null)?.scrollIntoView?.({ block: "nearest" }) ?? box.scrollIntoView?.({ block: "nearest" });
  }, [data, form]);
  if (failed || props.failed) return <p className="fs-error" role="alert">{u("error")}</p>;
  // Le catalogue arrive : un retour tout de suite (jamais une zone vide qui donne l'impression que le clic n'a rien fait).
  if (!data) return <p className="fs-note" role="status" data-fs-loading>{u("opening")}</p>;
  const entries = (data.presets.oauth ?? []).filter((e) => e.enabled && e.services.includes(props.service));
  const go = (provider: string): void => {
    setBusy(provider);
    setFailed(false);
    props.client.startOAuth(provider, { services: [props.service], return: "first_steps" }).then(
      (r) => window.location.assign(r.url), // même fenêtre ; le retour revient ici (`?return=first_steps`)
      () => { setBusy(null); setFailed(true); },
    );
  };
  const name = (p: string): string => (p === "microsoft" ? "Outlook / Microsoft 365" : oauthProviderName(p));
  return (
    <div className="fs-form" data-fs-choose={props.service} ref={ref}>
      <div className="fs-actions">
        {entries.map((e) => (
          <button key={e.provider} type="button" className="btn" disabled={busy !== null} data-fs-provider={e.provider} onClick={() => go(e.provider)}>
            {busy === e.provider ? u("opening") : name(e.provider)}
          </button>
        ))}
        <button type="button" className="btn" aria-expanded={form} data-fs-other={props.service} onClick={() => setForm(!form)}>
          {props.service === "mail" ? u("otherMailbox") : u("otherCalendar")}
        </button>
      </div>
      {form ? (
        <>
          <p className="fs-note">{props.service === "mail" ? u("mailSecretNote") : u("calendarLinkNote")}</p>
          <AddForm kind={props.service} client={props.client} lang={props.lang} data={data} onDone={async (ok) => { if (ok) { forgetConnectors(props.client); props.onDone(); } }} />
        </>
      ) : null}
    </div>
  );
}
