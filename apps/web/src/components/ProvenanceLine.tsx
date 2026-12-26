import React from "react";
import { provenanceKey, provenanceText } from "@nokker-apps/sdk";
import { provenanceState } from "../capabilities.js";
import { shellLang } from "../i18n/index.js";

/** Réglages du Lokkal : l'état RÉEL de la protection de provenance (lecture seule), lu EN DIRECT dans /v1/capabilities. Textes gelés par HPC : titre, phrase « but » (version honnête), état ; éteinte : en évidence, avec
 * « pour la rallumer » (SEULEMENT dans cet état). Sans le champ (cloud, noyau d'avant) : rien. */
export function ProvenanceLine(): React.ReactElement | null {
  const p = provenanceState();
  if (!p) return null;
  const lang = shellLang() as "fr" | "en";
  const key = provenanceKey(p);
  return (
    <div className={`machine-section provenance${p.enabled ? "" : " provenance-off"}`} data-provenance data-provenance-state={key}>
      <h2>{provenanceText("titre", lang)}</h2>
      <p className="fine" data-provenance-purpose>
        {provenanceText("but_repli_a", lang)}
      </p>
      <p className={p.enabled ? "fine" : "error"} role={p.enabled ? undefined : "status"} data-provenance-status>
        {provenanceText(key, lang)}
      </p>
      {p.enabled ? null : (
        <p className="fine" data-provenance-relight>
          {provenanceText("rallumer", lang)}
        </p>
      )}
    </div>
  );
}
