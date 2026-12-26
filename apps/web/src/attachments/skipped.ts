/**
 * Images du tour que le noyau n'a pas lues (`attachment.skipped {count, reason}`) : un événement PAR raison (un tour mixte en émet deux : les
 * deux lignes s'affichent). Les textes gelés (HPC, 23.12.2026) vivent dans le SDK (une seule table pour le web, VS Code, ACP) ; `no_vision` et
 * toute raison inconnue gardent le texte du catalogue de la coque.
 */
import { SKIPPED_TEXTS, skippedReasonText, type SkippedLang } from "@nokker-apps/sdk";
import { tr } from "../i18n/index.js";

export { SKIPPED_TEXTS };
export type { SkippedLang };

/** Ligne affichée pour un événement `attachment.skipped`. `lang` : langue de l'interface (fr ou en aujourd'hui). */
export function skippedText(reason: string, count: number, lang: SkippedLang): string {
  return (
    skippedReasonText(reason, count, lang) ??
    (count === 1
      ? tr("This turn's model cannot read images: yours was replaced by a note.")
      : tr("This turn's model cannot read images: the {0} images were replaced by a note.", count))
  );
}
