/** Libellé de la ligne durable d'un refus d'office (`tool.result` refusé portant `reason_label`) : le texte du noyau, tel quel ; `null` quand rien ne doit s'afficher :
 * pas un refus, pas de libellé (noyau d'avant), ou le mode plan (`reason === "plan_mode"` : la barre de mode de la session le dit déjà, jamais deux fois). Jamais `reason` ni `content`. */
export function refusalLabel(e: { status?: string; reason?: string; reason_label?: string }): string | null {
  if (e.status !== "refused") return null;
  if (e.reason === "plan_mode") return null;
  const label = typeof e.reason_label === "string" ? e.reason_label.trim() : "";
  return label || null;
}
