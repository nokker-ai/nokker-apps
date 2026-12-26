/**
 * Capacités du noyau pour l'appelant (`GET /v1/capabilities`, core docs/CLIENT-API.md §Capacités) : lues une fois
 * après connexion, AVANT que la coque ne soit prête, pour ne plus sonder les routes une à une (404 en série). Un noyau
 * d'avant (404, erreur) ne donne rien : `known()` est faux et chaque écran garde sa sonde d'avant.
 */
import type { Capabilities, CapabilityName, NokkerClient, ProvenanceState } from "@nokker-apps/sdk";

let caps: Capabilities | null = null;

export async function loadCapabilities(client: NokkerClient): Promise<Capabilities | null> {
  try {
    caps = await client.getCapabilities();
  } catch {
    caps = null;
  }
  return caps;
}

/** Tests, déconnexion : oublie les capacités lues. */
export function setCapabilities(c: Capabilities | null): void {
  caps = c;
}

/** Les capacités ont été lues (noyau ≥ 6aaccb4). */
export function known(): boolean {
  return caps !== null;
}

/** `true`/`false` quand le noyau l'a dit, `null` quand il faut encore sonder (noyau plus ancien). Une clé absente d'une
 * réponse lue vaut `false` (contrat additif). */
export function capability(name: CapabilityName): boolean | null {
  return caps ? caps.features[name] === true : null;
}

/** `true`/`false` SEULEMENT si le noyau LISTE cette fonction (une clé absente ne dit rien : un noyau plus ancien ne la
 * connaît pas encore, la sonde d'avant reste nécessaire) ; `null` sinon. Pour les fonctions que les noyaux déjà posés ne
 * listent pas (`folder`, `accord`) : on ne les éteint jamais sur une absence. */
export function listedCapability(name: CapabilityName): boolean | null {
  return caps && Object.prototype.hasOwnProperty.call(caps.features, name) ? caps.features[name] === true : null;
}

/** Le noyau a dit que la fonction est éteinte pour cet appelant : ne pas appeler ses routes. */
export function off(name: CapabilityName): boolean {
  return capability(name) === false;
}

/** État de la protection de provenance (Lokkal, noyau 9.48.2) ; `null` : cloud, noyau d'avant, ou capacités non lues : on n'affiche rien. */
export function provenanceState(): ProvenanceState | null {
  const p = caps?.provenance;
  return p && typeof p.enabled === "boolean" && typeof p.strict === "boolean" ? p : null;
}
