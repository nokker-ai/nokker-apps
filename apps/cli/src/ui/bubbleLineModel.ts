/**
 * Modèle pur d'une ligne de bulle compacte (BUBBLES.md §7 : « couleur + icône + libellé par type,
 * glow quand `working` »). Séparé de `BubbleLine.tsx` pour rester testable sans Ink : le terminal
 * n'a pas de `backdrop-filter`/glow réel, on simule par un spinner tournant pendant que la bulle
 * travaille (seul signal dynamique disponible en texte).
 */
import { bubbleLabel, bubbleTheme, type BubbleKindTheme } from "@nokker-apps/brand";
import { lang } from "../i18n/index.js";
import { stepsLine, taskTitleText } from "../atelier.js";
import type { Bubble } from "@nokker-apps/sdk";

/** Taille lisible d'un fichier proposé : « 812 o », « 3,4 Ko », « 1,2 Mo ». */
export function fileSize(n: number): string {
  if (!Number.isFinite(n) || n < 0) return "?";
  if (n < 1024) return `${n} o`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1).replace(".", ",")} Ko`;
  return `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`;
}

export const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"] as const;

/** Un glyphe discret par icône sémantique de `packages/brand` — jamais d'emoji (cohérence avec le
 * reste de la marque, lisible même sans police couleur emoji). */
const ICON_GLYPH: Record<BubbleKindTheme["icon"], string> = {
  disk: "▤",
  search: "○",
  bell: "◆",
  timer: "◷",
  terminal: "▶",
  play: "►",
  page: "▤",
  bot: "✦",
  shield: "◈",
  screen: "▭",
  pointer: "➚",
};

export interface BubbleLineModel {
  id: string;
  glyph: string;
  color: string;
  label: string;
  title: string;
  statusGlyph: string;
  /** `/goto <fil>` pour une bulle `notify` (BUBBLES.md §7) ; sinon `null`. */
  hint: string | null;
  shared: boolean;
}

function statusGlyphFor(status: Bubble["status"], spinnerFrame: number): string {
  switch (status) {
    case "working":
      return SPINNER_FRAMES[((spinnerFrame % SPINNER_FRAMES.length) + SPINNER_FRAMES.length) % SPINNER_FRAMES.length]!;
    case "done":
      return "✓";
    case "failed":
      return "✗";
    default:
      return "·";
  }
}

/** `spinnerFrame` : compteur qui avance tant qu'au moins une bulle `working` existe (voir `App.tsx`). */
export function bubbleLineModel(bubble: Bubble, spinnerFrame: number): BubbleLineModel {
  const theme = bubbleTheme(bubble.kind);
  return {
    id: bubble.id,
    glyph: ICON_GLYPH[theme.icon],
    color: theme.color,
    label: bubbleLabel(bubble.kind, lang()),
    title: bubble.kind === "task" ? taskTitleText(bubble) : bubble.title,
    statusGlyph: statusGlyphFor(bubble.status, spinnerFrame),
    hint:
      bubble.kind === "notify"
        ? `/goto ${bubble.state.from_thread}`
        : bubble.kind === "artifact"
          ? `page ${bubble.state.path}`
          : bubble.kind === "file"
            ? `${bubble.state?.name ?? bubble.title} (${fileSize(Number(bubble.state?.size))})`
            : bubble.kind === "task"
              ? stepsLine(bubble.state)
              : null,
    shared: bubble.shared === true,
  };
}
