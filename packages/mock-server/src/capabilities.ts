/**
 * `GET /v1/capabilities` (core docs/CLIENT-API.md §Capacités, 6aaccb4), mock : `MOCK_CAPABILITIES=1`, sinon 404 (le
 * web garde alors ses sondes d'avant, comme face à un noyau plus ancien). Les drapeaux suivent ceux du mock ; contrat
 * b33c304 : 32 drapeaux, ceux d'un compte us_ (packs, code, presence…) faux pour le propriétaire Lokkal ; r37 :
 * `pay` vrai pour lui aussi quand le service de paiement est monté (own_card), `pay_agent` suit son drapeau.
 */
import { cloudByokOn } from "./cloud-byok.js";
import { connectorsMultiOn, connectorsOAuthOn } from "./connectors-multi.js";
import { atelierOn } from "./atelier.js";
import type { MockState } from "./state.js";
import { reopenOn } from "./local-reopen.js";
import { localFilesOn } from "./local-files.js";

export function capabilitiesOn(): boolean {
  return process.env.MOCK_CAPABILITIES === "1";
}

export function mockCapabilities(state: MockState, local: boolean): { version: 1; mode: "cloud" | "lokkal"; features: Record<string, boolean>; provenance?: { enabled: boolean; strict: boolean; allowlist_launders: boolean; workspace_trusted: boolean } } {
  const cloud = !local;
  const household = state.household !== "off";
  const f: Record<string, boolean> = {
    account: cloud,
    agents: true,
    approvals: true,
    billing: cloud,
    // Narration vocale des points désignés : MOCK_NARRATION=404|off = noyau sans la route (off : le dit aussi par la capacité).
    browser_narration: process.env.MOCK_NARRATION !== "404" && process.env.MOCK_NARRATION !== "off",
    cloud_byok: cloud && cloudByokOn(),
    code: cloud && state.code,
    connectors_multi: cloud && connectorsMultiOn(),
    connectors_oauth: cloud && connectorsOAuthOn(),
    consolidation: cloud && state.consolidation,
    // Mode dossier et ACCORD : listés par le noyau (le web n'a plus à sonder leur route et à voir un 404 en console).
    accord: local && state.accordEnabled,
    folder: local && state.folder,
    family_calendar: false,
    glance: true,
    guide: state.guide,
    house: cloud && state.houseRoom && household,
    household: cloud && household,
    household_paper: false,
    learning: cloud,
    local,
    local_cost: local,
    local_sessions_restore: local && reopenOn(),
    device_removal_cuts_sessions: process.env.MOCK_DEVICE_CUTS === "1",
    local_files: localFilesOn(),
    long_memory: cloud,
    operate: true,
    packs: cloud && state.packsWeb,
    pay: state.payments,
    pay_agent: state.payAgent !== "off",
    plan: true,
    presence: cloud && state.whoDoesWhat,
    share: true,
    show_me: state.showMe,
    speech: state.tts,
    sso: cloud && state.sso,
    steer: true,
    team: cloud,
    // Fils d'automates et masquage (MOCK_AUTOMATES=1) : listés seulement quand le mock les joue.
    thread_automate: process.env.MOCK_AUTOMATES === "1",
    thread_hidden: process.env.MOCK_AUTOMATES === "1",
    threads: true,
    turn_cost: true,
    who_does_what: cloud && state.whoDoesWhat,
  };
  // Atelier : annoncé SEULEMENT quand il est allumé (éteint, la clé est absente, comme le noyau).
  if (local && atelierOn(state)) f.atelier = true;
  const features = Object.fromEntries(Object.keys(f).sort().map((k) => [k, f[k]!]));
  // Provenance (noyau 9.48.2, Lokkal seulement) : absente par défaut ; MOCK_PROVENANCE=off|on|strict.
  const pv = process.env.MOCK_PROVENANCE;
  const provenance = local && pv ? { enabled: pv !== "off", strict: pv === "strict", allowlist_launders: true, workspace_trusted: true } : undefined;
  return { version: 1, mode: local ? "lokkal" : "cloud", features, ...(provenance ? { provenance } : {}) };
}
