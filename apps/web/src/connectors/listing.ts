import type { ConnectorsListing, ConnectorsMultiListing, NokkerClient } from "@nokker-apps/sdk";

/**
 * Lecture de `GET /v1/connectors` : une lecture, puis au plus UNE toutes les 30 s tant que rien n'a changé. Un effet
 * qui se relance (rendu de l'app, onglet qui se remonte, composant qui se remonte) relit le résultat gardé au lieu
 * d'interroger le noyau : en prod, 242 lectures en 40 min, jusqu'à 5 par seconde, venaient d'un tel effet. Les deux
 * formes (par nature, multi-boîtes) ont chacune leur entrée ; un échec est gardé aussi, pour ne pas marteler un noyau
 * qui refuse (403 hors compte relié, 5xx). Une action de la personne (ajout, test, retrait, retour OAuth) force la
 * lecture : `force`.
 */
export const CONNECTORS_TTL_MS = 30_000;

type Slot = { at: number; p: Promise<unknown> };
const slots = new WeakMap<NokkerClient, Map<string, Slot>>();

function read<T>(client: NokkerClient, key: string, load: () => Promise<T>, force: boolean): Promise<T> {
  let m = slots.get(client);
  if (!m) slots.set(client, (m = new Map()));
  const cur = m.get(key);
  if (!force && cur && Date.now() - cur.at < CONNECTORS_TTL_MS) return cur.p as Promise<T>;
  const p = load();
  m.set(key, { at: Date.now(), p });
  return p;
}

/** Les deux formes décrivent les mêmes boîtes : une action invalide les deux. */
export function forgetConnectors(client: NokkerClient): void {
  slots.delete(client);
}

export function listConnectorsCached(client: NokkerClient, force = false): Promise<ConnectorsListing> {
  if (force) forgetConnectors(client);
  return read(client, "kinds", () => client.listConnectors(), force);
}

export function listConnectorsMultiCached(client: NokkerClient, force = false): Promise<ConnectorsMultiListing> {
  if (force) forgetConnectors(client);
  return read(client, "multi", () => client.listConnectorsMulti(), force);
}
