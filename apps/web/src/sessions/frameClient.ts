/**
 * Quel client demande les cadres signés d'aperçu (`POST /v1/cast/{id}/frame-url`, `POST /v1/screens/{id}/frame-url`) : ces routes sont
 * celles de l'API LOCALE d'une machine (un noyau cloud répond 404). Fil de machine ouvert dans la page → le client de la passerelle de
 * CETTE machine ; fil du cloud → le client du cloud.
 */
export function bubbleClientOf<T>(cloud: T, remote: { client: T } | null | undefined, remoteThreadOpen: boolean): T {
  return remoteThreadOpen && remote ? remote.client : cloud;
}

/** Le client à utiliser pour un cadre : `bubbleClient` quand le store le donne, sinon le client du cloud. */
export function frameClientOf<T>(store: { client: T; bubbleClient?: T }): T {
  return store.bubbleClient ?? store.client;
}
