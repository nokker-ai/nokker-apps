/** Utilitaire commun des tests Ink de la CLI : attendre qu'un texte apparaisse dans le dernier cadre. */
import type { render } from "ink-testing-library";

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Tout blanc (espaces, retours à la ligne d'Ink) compte pour une seule espace : un cwd temporaire long (TMPDIR=/work/.tmp) coupe
 * « /help for the commands. » sur deux lignes à 100 colonnes, le texte attendu reste le même. */
export const flat = (x: string): string => x.replace(/\s+/g, " ");

export async function frameHas(r: ReturnType<typeof render>, text: string, ms = 10_000): Promise<void> {
  const t0 = Date.now();
  while (!flat(r.lastFrame() ?? "").includes(flat(text))) {
    if (Date.now() - t0 > ms) throw new Error(`absent : ${text}\n${r.lastFrame()}`);
    await wait(25);
  }
}
