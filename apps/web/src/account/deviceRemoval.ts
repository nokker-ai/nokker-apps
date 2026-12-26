/**
 * Ce que dit l'écran Mon compte → Appareils sur ce que coupe la suppression d'un appareil. Les deux textes (avant / après) sont gelés par HPC (23.12.2026) et
 * ne s'affichent QUE si le noyau publie `device_removal_cuts_sessions` (correctif de sûreté actif ET coupure effective) : sans elle, l'écran reste muet.
 * « Mes machines » est un vrai lien vers /machines ; le mot vient du dictionnaire de l'écran (mcTitle), jamais d'une copie.
 */
export type DeviceRemovalPhase = "before" | "after";
export const MACHINES_PATH = "/machines";

/** Le texte à montrer, ou `null` (capacité absente ou fausse : rien, comme avant le correctif). */
export function deviceRemovalKey(cap: boolean | null | undefined, phase: DeviceRemovalPhase): "accDevRemoveWill" | "accDevRemoved" | null {
  if (cap !== true) return null;
  return phase === "before" ? "accDevRemoveWill" : "accDevRemoved";
}

/** Coupe `text` autour de `label` (le nom de l'écran Mes machines) pour en faire un lien ; sans le libellé : le texte seul. */
export function splitAtLabel(text: string, label: string): { before: string; label: string; after: string } | null {
  const i = text.indexOf(label);
  return i < 0 ? null : { before: text.slice(0, i), label, after: text.slice(i + label.length) };
}
