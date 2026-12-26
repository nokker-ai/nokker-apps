/**
 * Carte d'accord dont le texte entier (`full_text`) n'est pas montré sur la face : « Approuver » reste inactif tant que « Détails » n'a pas été ouvert ET lu jusqu'en bas ; « Refuser » reste possible sans lire.
 * Texte GELÉ par HPC le 24.12.2026 (empreinte sha256 de l'objet {fr,en,de,it} en JSON compact trié : 008124c8…de9f, testée). Jamais montré avec `command_not_viewable` (page à distance : `remote_approve: false`).
 */
export type FullReadLang = "fr" | "en" | "de" | "it";
export const FULL_READ_HINT_TEXTS: Record<FullReadLang, string> = {
  fr: "Ouvre « Détails » et lis jusqu'en bas pour pouvoir approuver. Tu peux refuser sans lire.",
  en: "Open “Details” and read to the end to be able to approve. You can reject without reading.",
  de: "Öffne „Details“ und lies bis zum Ende, um freigeben zu können. Ablehnen kannst du, ohne zu lesen.",
  it: "Apri «Dettagli» e leggi fino in fondo per poter approvare. Puoi rifiutare senza leggere.",
};
export const fullReadHint = (lang: FullReadLang): string => FULL_READ_HINT_TEXTS[lang] ?? FULL_READ_HINT_TEXTS.fr;
