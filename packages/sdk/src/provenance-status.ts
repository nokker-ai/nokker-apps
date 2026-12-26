/**
 * Section « Protection de provenance » des réglages du Lokkal (`provenance` de `GET /v1/capabilities`, lecture seule). Textes GELÉS par HPC le 25.12.2026 (empreinte sha256 du JSON compact trié, TESTÉE par texte ; globale
 * {titre, but, strict, non_strict, eteinte} : 063efd35…, vérifiée dans le test). `but_repli_a` : la phrase « but » en version honnête (« cette vérification ne couvre pas encore tous les cas ») ; la version d'origine (b301bdad…)
 * N'EST PAS posée (elle la remplacera quand le correctif du noyau aura passé le test des trois actions). `rallumer` : affiché SEULEMENT avec l'état ÉTEINTE.
 */
export type ProvenanceLang = "fr" | "en" | "de" | "it";
export type ProvenanceKey = "titre" | "strict" | "non_strict" | "eteinte" | "but_repli_a" | "rallumer";
export const PROVENANCE_TEXTS: Record<ProvenanceKey, Record<ProvenanceLang, string>> = {
  titre: {
    fr: "Protection de provenance",
    en: "Provenance protection",
    de: "Herkunftsschutz",
    it: "Protezione della provenienza",
  },
  strict: {
    fr: "Activée, mode strict : une origine inconnue est traitée comme non fiable.",
    en: "On, strict mode: an unknown origin is treated as untrusted.",
    de: "Aktiv, strenger Modus: Eine unbekannte Herkunft gilt als nicht vertrauenswürdig.",
    it: "Attiva, modalità rigorosa: un'origine sconosciuta è considerata non affidabile.",
  },
  non_strict: {
    fr: "Activée, mode non strict : une origine inconnue n'est pas comptée comme non fiable.",
    en: "On, non-strict mode: an unknown origin is not counted as untrusted.",
    de: "Aktiv, nicht strenger Modus: Eine unbekannte Herkunft gilt nicht als nicht vertrauenswürdig.",
    it: "Attiva, modalità non rigorosa: un'origine sconosciuta non è considerata non affidabile.",
  },
  eteinte: {
    fr: "ÉTEINTE : Nokker ne vérifie pas d'où viennent les adresses, liens et commandes ; seules les cartes d'accord habituelles protègent.",
    en: "OFF: Nokker does not check where addresses, links and commands came from; only the usual approval cards protect you.",
    de: "AUS: Nokker prüft nicht, woher Adressen, Links und Befehle stammen; nur die üblichen Freigabekarten schützen dich.",
    it: "SPENTA: Nokker non verifica da dove provengono indirizzi, link e comandi; ti proteggono solo le solite schede di approvazione.",
  },
  but_repli_a: {
    fr: "Avant d'envoyer, d'ouvrir un lien ou d'exécuter, Nokker vérifie d'où viennent l'adresse, le lien ou la commande, pour éviter qu'un mail, une page ou un fichier déclenche une action à ta place. Cette vérification ne couvre pas encore tous les cas : les cartes d'accord restent ta protection principale.",
    en: "Before sending, opening a link or running something, Nokker checks where the address, link or command came from, to prevent an email, a page or a file from triggering an action in your place. This check does not cover every case yet: approval cards remain your main protection.",
    de: "Bevor Nokker etwas sendet, einen Link öffnet oder etwas ausführt, prüft es, woher Adresse, Link oder Befehl stammen, damit eine E-Mail, eine Seite oder eine Datei keine Aktion an deiner Stelle auslöst. Diese Prüfung deckt noch nicht alle Fälle ab: Die Freigabekarten bleiben dein wichtigster Schutz.",
    it: "Prima di inviare, aprire un link o eseguire qualcosa, Nokker verifica da dove provengono l'indirizzo, il link o il comando, per evitare che un'email, una pagina o un file avvii un'azione al posto tuo. Questa verifica non copre ancora tutti i casi: le schede di approvazione restano la tua protezione principale.",
  },
  rallumer: {
    fr: "Pour la rallumer, retire de la configuration du Lokkal la ligne qui l'éteint (provenance, enabled: false), ou demande de l'aide à la personne qui a installé ton Lokkal.",
    en: "To turn it back on, remove from the Lokkal configuration the line that turns it off (provenance, enabled: false), or ask the person who installed your Lokkal for help.",
    de: "Um ihn wieder einzuschalten, entferne aus der Lokkal-Konfiguration die Zeile, die ihn ausschaltet (provenance, enabled: false), oder bitte die Person, die deinen Lokkal installiert hat, um Hilfe.",
    it: "Per riattivarla, togli dalla configurazione del Lokkal la riga che la spegne (provenance, enabled: false), oppure chiedi aiuto alla persona che ha installato il tuo Lokkal.",
  },
};
export const provenanceText = (key: ProvenanceKey, lang: ProvenanceLang): string => PROVENANCE_TEXTS[key][lang] ?? PROVENANCE_TEXTS[key].fr;

/** La clé du texte d'état d'une protection de provenance. */
export const provenanceKey = (p: { enabled: boolean; strict: boolean }): "eteinte" | "strict" | "non_strict" => (!p.enabled ? "eteinte" : p.strict ? "strict" : "non_strict");
