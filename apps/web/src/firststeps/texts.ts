/**
 * Textes de « Premiers pas » par id d'étape (core docs/GUIDE.md §10) ; le noyau n'envoie que des codes. Écran du test i18n :
 * le français est permis dans ce dictionnaire. TEXTES À FAIRE VALIDER par dev avant fusion.
 */
export const FIRST_STEP_IDS: readonly string[] = ["install_app", "telegram", "strong_device", "mail", "calendar", "household", "first_question"];

export interface StepText {
  name: string;
  /** Une phrase : à quoi ça sert. */
  why: string;
  /** Le bouton du geste. */
  cta: string;
}

export const FIRST_STEP_TEXTS: Record<string, { fr: StepText; en: StepText }> = {
  install_app: {
    fr: { name: "Mettre l'app sur l'écran d'accueil", why: "Nokker s'ouvre comme une app, en plein écran.", cta: "Comment faire" },
    en: { name: "Put the app on your home screen", why: "Nokker opens like an app, full screen.", cta: "How to" },
  },
  telegram: {
    fr: { name: "Relier Telegram", why: "Pour que Nina te réponde et te demande ton accord là où tu es.", cta: "Relier Telegram" },
    en: { name: "Link Telegram", why: "So Nina can answer you and ask for your approval wherever you are.", cta: "Link Telegram" },
  },
  strong_device: {
    fr: { name: "Approuver avec ton téléphone", why: "Face ID ou clé d'accès : toi seul peux approuver une action sensible.", cta: "Configurer" },
    en: { name: "Approve with your phone", why: "Face ID or a passkey: only you can approve a sensitive action.", cta: "Set up" },
  },
  mail: {
    fr: { name: "Relier ta boîte mail", why: "Nina lit et prépare tes mails, tu valides avant tout envoi.", cta: "Relier ma boîte" },
    en: { name: "Connect your mailbox", why: "Nina reads and drafts your mail; you approve before anything is sent.", cta: "Connect my mailbox" },
  },
  calendar: {
    fr: { name: "Relier ton agenda", why: "Nina voit tes rendez-vous et trouve des créneaux.", cta: "Relier mon agenda" },
    en: { name: "Connect your calendar", why: "Nina sees your appointments and finds free slots.", cta: "Connect my calendar" },
  },
  household: {
    fr: { name: "Créer ton foyer et inviter quelqu'un", why: "Partager des listes et des agendas avec les tiens.", cta: "Créer mon foyer" },
    en: { name: "Create your household and invite someone", why: "Share lists and calendars with your people.", cta: "Create my household" },
  },
  first_question: {
    fr: { name: "Poser ta première question", why: "Dans une autre session : demande quelque chose à Nina.", cta: "Poser une question" },
    en: { name: "Ask your first question", why: "In another session: ask Nina something.", cta: "Ask a question" },
  },
};

/** Nom de l'étape selon sa variante (`household` + `member` : la personne a REJOINT un foyer, elle ne l'a pas créé). */
export const FIRST_STEP_VARIANT_NAMES: Record<string, Record<string, { fr: string; en: string }>> = {
  household: { member: { fr: "Rejoindre ton foyer", en: "Join your household" } },
};

export const FS_UI = {
  fr: {
    title: "Premiers pas",
    progress: "{0} sur {1} étapes",
    done: "Fait",
    todo: "À faire",
    confirm: "À confirmer",
    skipped: "Passée",
    notForYou: "Pas pour toi",
    alreadyDone: "Déjà fait",
    skip: "Passer",
    skipOne: "Passer cette étape",
    iosHow: "Dans Safari : touche Partager, puis « Sur l'écran d'accueil ».",
    androidHow: "Dans le menu du navigateur : « Installer l'application ».",
    allDone: "Tout est en place.",
    otherMailbox: "Une autre boîte (mot de passe d'application)",
    otherCalendar: "Un lien iCal ou CalDAV",
    calendarLinkNote: "L'adresse du calendrier va directement au connecteur, jamais dans la conversation.",
    mailSecretNote: "Le mot de passe d'application va directement au connecteur, jamais dans la conversation.",
    error: "Ça n'a pas marché. Réessaie.",
    ask: "Écris ta question dans le champ en bas.",
    opening: "Ouverture…",
    refresh: "Mettre à jour",
  },
  en: {
    title: "First steps",
    progress: "{0} of {1} steps",
    done: "Done",
    todo: "To do",
    confirm: "To confirm",
    skipped: "Skipped",
    notForYou: "Not for you",
    alreadyDone: "Already done",
    skip: "Skip",
    skipOne: "Skip this step",
    iosHow: "In Safari: Share, then “Add to Home Screen”.",
    androidHow: "In the browser menu: “Install app”.",
    allDone: "Everything is set up.",
    otherMailbox: "Another mailbox (app password)",
    otherCalendar: "An iCal or CalDAV link",
    calendarLinkNote: "The calendar address goes straight to the connector, never into the conversation.",
    mailSecretNote: "The app password goes straight to the connector, never into the conversation.",
    error: "That didn't work. Try again.",
    ask: "Type your question in the field below.",
    opening: "Opening…",
    refresh: "Refresh",
  },
} as const;
export type FsKey = keyof (typeof FS_UI)["fr"];
