import React from "react";
import { localized, parseAtelierCard, type Approval } from "@nokker-apps/sdk";
import { useStore } from "../context.js";
import { shellLang, tr } from "../i18n/index.js";
import { cronToText } from "./cron.js";
import { CodeToggle } from "./CodeView.js";

/** Quand et par où le script prévient. */
function notifyText(channel: string, when: string): string {
  const where = channel === "telegram" ? tr("on Telegram") : tr("in the app");
  const w = when === "always" ? tr("after every run") : when === "error" ? tr("only when it fails") : tr("when something changes");
  return `${w}, ${where}`;
}

const mb = (n: number | undefined): string | null => (n === undefined ? null : n >= 1024 ? `${Math.round((n / 1024) * 10) / 10} Go` : `${n} Mo`);

/**
 * Carte d'installation d'un script planifié (`atelier_install`, docs/ATELIER.md §3) : ce que fait le script, l'horaire en clair, les
 * domaines autorisés, les dossiers touchés, quand il prévient, le budget, « Voir le code ». Tout vient du modèle : texte brut.
 */
export function InstallCard({ a }: { a: Approval }): React.ReactElement | null {
  const store = useStore();
  const c = parseAtelierCard(a.arguments);
  if (!c) return null;
  // Rien d'autre que `arguments.card` n'est lu : le noyau la construit depuis le manifeste validé (normalize_args) ; l'id du
  // brouillon doit donc y figurer (`card.draft_id`).
  const draftId = c.draft_id ?? "";
  const when = cronToText(c.schedule.cron);
  const b = c.budget;
  return (
    <div className="atelier-card" data-atelier-card>
      {c.repair_of ? <p className="eyebrow" data-atelier-repair>{tr("Repair of {0}", c.name)}</p> : null}
      <p className="atelier-purpose"><strong>{c.name}</strong></p>
      <dl className="kv atelier-kv">
        {/* Le but est écrit par le modèle : on le dit (ce n'est pas un constat) ; horaire, sites, limites viennent du manifeste contrôlé par le noyau. */}
        {c.purpose ? (<><dt>{tr("What the script does (described by Nokker)")}</dt><dd data-atelier-purpose>{c.purpose}</dd></>) : null}
        <dt>{tr("When")}</dt>
        <dd data-atelier-when>
          {when ?? tr("Schedule: {0}", c.schedule.cron)}
          {when && c.schedule.tz ? ` (${c.schedule.tz})` : ""}
        </dd>
        <dt>{tr("Allowed sites")}</dt>
        <dd data-atelier-domains>{c.domains.length ? c.domains.join(", ") : tr("none")}</dd>
        {/* Aucun dossier n'est demandable pour l'instant : rien tant que la liste est vide ; sinon lecture seule, dite. */}
        {c.folders.length ? (<><dt>{tr("Folders it reads (read-only)")}</dt><dd data-atelier-folders>{c.folders.join(", ")}</dd></>) : null}
        <dt>{tr("It tells you")}</dt>
        <dd>{notifyText(c.notify.channel, c.notify.when)}</dd>
        <dt>{tr("Limits")}</dt>
        <dd data-atelier-budget>
          {[
            b.runs_per_day !== undefined ? (b.runs_per_day === 1 ? tr("1 run a day") : tr("{0} runs a day", b.runs_per_day)) : null,
            b.seconds_per_run !== undefined ? tr("{0} s per run", b.seconds_per_run) : null,
            mb(b.memory_mb) ? tr("{0} of memory", mb(b.memory_mb) as string) : null,
            mb(b.bytes_out_mb) ? tr("{0} sent out at most", mb(b.bytes_out_mb) as string) : null,
            b.model_calls_per_day !== undefined ? tr("{0} model calls a day", b.model_calls_per_day) : null,
          ].filter(Boolean).join(" · ")}
        </dd>
      </dl>
      {/* Limite à dire (connexions vers ces NOMS, CDN/fronting) : texte à geler par HPC, emplacement réservé. */}
      <p className="fine atelier-limit" data-atelier-limit>{c.folders.length ? tr("It can only connect to the sites above, identified by name. On your machine, it can only read the folders above.") : tr("It can only connect to the sites above, identified by name. It cannot read anything else on your machine.")}</p>
      {c.notice ? <p className="fine atelier-notice" data-atelier-notice>{localized(shellLang(), c.notice, c.notice_en)}</p> : null}
      {draftId ? <CodeToggle load={() => store.client.getAtelierDraftCode(draftId)} /> : null}
    </div>
  );
}
