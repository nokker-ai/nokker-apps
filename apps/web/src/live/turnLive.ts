/**
 * Texte d'un tour lancé AILLEURS (autre client, CLI, action de bulle → 202), reçu par `/v1/events` (CLIENT-API.md « Morceaux en direct »).
 * Fonctions pures : le store les appelle, les tests les jouent sans navigateur.
 *  - `turn.chunk` s'AJOUTE au texte du tour ; `seq` croissant, un `seq` déjà vu (rejeu `Last-Event-ID`) est ignoré ; `reset` vide le texte ;
 *  - `turn.thinking start|end` allume et éteint « réfléchit… » (jamais de contenu) ;
 *  - `turn.delta` REMPLACE tout (c'est la réponse qui fait foi) et ferme la porte aux morceaux rejoués du même tour ;
 *  - un autre `turn_id` remplace le tour courant.
 * Un fil où CE web envoie lui-même est filtré par l'appelant (`shouldIgnoreLive`) : son flux SSE fait déjà foi.
 */
export interface LiveTurn {
  turn_id: string;
  text: string;
  lastSeq: number;
  thinking: boolean;
}

export type LiveEvent =
  | { type: "turn.chunk"; turn_id: string; seq: number; text: string; reset?: boolean }
  | { type: "turn.thinking"; turn_id: string; state: "start" | "end" }
  | { type: "turn.delta"; turn_id: string; text: string };

const fresh = (turn_id: string): LiveTurn => ({ turn_id, text: "", lastSeq: 0, thinking: false });

export function applyLiveEvent(cur: LiveTurn | null, e: LiveEvent): LiveTurn {
  const base = cur && cur.turn_id === e.turn_id ? cur : fresh(e.turn_id);
  switch (e.type) {
    case "turn.chunk":
      if (e.seq <= base.lastSeq) return base; // rejeu : déjà vu
      return { ...base, text: e.reset ? (e.text ?? "") : base.text + e.text, lastSeq: e.seq };
    case "turn.thinking":
      return { ...base, thinking: e.state === "start" };
    case "turn.delta":
      return { turn_id: e.turn_id, text: e.text, lastSeq: Number.MAX_SAFE_INTEGER, thinking: false };
  }
}

/** Ce web envoie lui-même sur ce fil : ses morceaux et son « réfléchit » viennent déjà de son propre SSE. */
export function shouldIgnoreLive(sendingThreads: ReadonlySet<string>, threadId: string): boolean {
  return sendingThreads.has(threadId);
}

/**
 * « Réfléchit… » d'un tour lancé PAR CE WEB : le signal `nokker.thinking` du SSE quand le noyau en envoie (`start` allume, `end` éteint) ;
 * sans signal (noyau plus ancien) : le comportement d'avant, allumé tant qu'aucun jeton n'est arrivé.
 */
export function ownThinking(sending: boolean, streaming: string | null, signal: "start" | "end" | null): boolean {
  if (!sending) return false;
  return signal === null ? !streaming : signal === "start";
}
