/**
 * Horodatage du noyau → Date. Le noyau émet la plupart de ses dates en SECONDES epoch flottantes (time.time()), d'autres
 * en chaîne ISO 8601 : `new Date(1.79e9)` donne le 21 janvier 1970. Accepte un nombre (secondes, ou millisecondes s'il
 * est déjà au-delà de l'an 5138 en secondes), une chaîne numérique et une chaîne ISO ; `null` si illisible.
 */
export function kernelDate(v: string | number | null | undefined): Date | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : /^\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : NaN;
  const d = Number.isFinite(n) ? new Date(n < 1e11 ? n * 1000 : n) : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}
