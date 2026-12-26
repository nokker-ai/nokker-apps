/** `html.nk-lite` posé ? (rendu sobre, sans carte graphique — voir lite.ts). Sans import : lisible de partout sans cycle. */
export const LITE_CLASS = "nk-lite";
export function isLite(): boolean {
  return typeof document !== "undefined" && document.documentElement.classList.contains(LITE_CLASS);
}
