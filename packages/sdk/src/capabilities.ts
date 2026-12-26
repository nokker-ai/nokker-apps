/**
 * `GET /v1/capabilities` (core docs/CLIENT-API.md §Capacités, p2/kernel-cloud-polish 6aaccb4) : fonctions actives POUR
 * L'APPELANT, lues une fois après connexion au lieu de sonder les routes (404 en série). Contrat additif : une clé
 * inconnue s'ignore, une clé absente vaut `false` ; `version` ne monte que si un sens change. `operate`, `plan`, `code`,
 * `glance`, `presence` : ajoutés en b33c304 (un noyau qui ne les a pas encore → le web sonde encore ces cinq-là).
 * Les fonctions d'un compte `us_` (packs, code, presence, team, learning…) sont fausses pour une identité interne,
 * dont le propriétaire Lokkal : leurs routes `/v1/…` lui répondraient 403 (ses routes `/v1/local/…` sont à part).
 */
export type CapabilityName =
  | "account"
  | "agents"
  | "approvals"
  | "atelier"
  | "billing"
  | "browser_narration"
  | "cloud_byok"
  | "code"
  | "connectors_multi"
  | "connectors_oauth"
  | "consolidation"
  | "desktop"
  | "accord"
  | "family_calendar"
  | "folder"
  | "glance"
  | "guide"
  | "house"
  | "household"
  | "household_paper"
  | "device_removal_cuts_sessions"
  | "learning"
  | "local_files"
  | "local"
  | "local_cost"
  | "local_sessions_restore"
  | "long_memory"
  | "operate"
  | "packs"
  | "pay"
  | "pay_agent"
  | "plan"
  | "presence"
  | "share"
  | "show_me"
  | "speech"
  | "sso"
  | "steer"
  | "team"
  | "thread_automate"
  | "thread_hidden"
  | "thread_pin"
  | "thread_tier"
  | "threads"
  | "turn_cost"
  | "who_does_what";

/** État RÉEL de la protection de provenance, en lecture seule (noyau 9.48.2 : `GET /v1/capabilities`, LOKKAL seulement ; absent du cloud et d'un noyau d'avant). */
export interface ProvenanceState {
  enabled: boolean;
  strict: boolean;
  allowlist_launders: boolean;
  workspace_trusted: boolean;
}

export interface Capabilities {
  version: number;
  mode: "cloud" | "lokkal";
  features: Partial<Record<CapabilityName, boolean>> & Record<string, boolean>;
  /** Lokkal seulement. */
  provenance?: ProvenanceState;
}
