/**
 * Images du tour que le noyau n'a pas lues (`attachment.skipped {count, reason}`) : texte vu de la PERSONNE pour les raisons `too_small`
 * (les deux côtés sous 32 px) et `unreadable` (en-tête illisible). Textes gelés par HPC le 23.12.2026, 4 langues, one/other ; `{count}` = un
 * nombre entier, « one » si count = 1, « other » sinon. `no_vision` (et toute raison inconnue) garde le texte de chaque client (`null` ici).
 */
export type SkippedLang = "fr" | "en" | "de" | "it";
export interface SkippedPlural {
  one: string;
  other: string;
}

export const SKIPPED_TEXTS: Record<"too_small" | "unreadable", Record<SkippedLang, SkippedPlural>> = {
  too_small: {
    fr: { one: "Je ne peux pas lire cette image : elle est trop petite (moins de 32 pixels de large et de haut).", other: "Je ne peux pas lire {count} images : elles sont trop petites (moins de 32 pixels de large et de haut)." },
    en: { one: "I can't read this image: it is too small (under 32 pixels wide and high).", other: "I can't read {count} images: they are too small (under 32 pixels wide and high)." },
    de: { one: "Ich kann dieses Bild nicht lesen: Es ist zu klein (unter 32 Pixel breit und hoch).", other: "Ich kann {count} Bilder nicht lesen: Sie sind zu klein (unter 32 Pixel breit und hoch)." },
    it: { one: "Non riesco a leggere questa immagine: è troppo piccola (meno di 32 pixel di larghezza e di altezza).", other: "Non riesco a leggere {count} immagini: sono troppo piccole (meno di 32 pixel di larghezza e di altezza)." },
  },
  unreadable: {
    fr: { one: "Je ne peux pas lire cette image : le fichier est illisible ou abîmé.", other: "Je ne peux pas lire {count} images : les fichiers sont illisibles ou abîmés." },
    en: { one: "I can't read this image: the file is unreadable or damaged.", other: "I can't read {count} images: the files are unreadable or damaged." },
    de: { one: "Ich kann dieses Bild nicht lesen: Die Datei ist unlesbar oder beschädigt.", other: "Ich kann {count} Bilder nicht lesen: Die Dateien sind unlesbar oder beschädigt." },
    it: { one: "Non riesco a leggere questa immagine: il file è illeggibile o danneggiato.", other: "Non riesco a leggere {count} immagini: i file sono illeggibili o danneggiati." },
  },
};

/** La ligne gelée pour une raison connue, `null` pour `no_vision` ou une raison inconnue (le client garde son texte). */
export function skippedReasonText(reason: string, count: number, lang: SkippedLang): string | null {
  if (reason !== "too_small" && reason !== "unreadable") return null;
  const p = SKIPPED_TEXTS[reason][lang] ?? SKIPPED_TEXTS[reason].fr;
  return (count === 1 ? p.one : p.other).replace("{count}", String(count));
}
