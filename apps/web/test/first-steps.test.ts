import { describe, expect, it } from "vitest";
import type { FirstStepsView } from "@nokker-apps/sdk";
import { stepName, captureFirstStepsReturn, firstStepsReturn, gestureOf, knownSteps, progress, takeFirstStepsReturn } from "../src/firststeps/model.js";
import { FIRST_STEP_IDS, FIRST_STEP_TEXTS } from "../src/firststeps/texts.js";
import { readOAuthReturn } from "../src/account/links.js";
import { changesFirstSteps, shouldPoll, POLL_MS, onFirstStepsPoke, pokeFirstSteps } from "../src/firststeps/refresh.js";
import { hideServerSecrets } from "../src/components/redaction.js";
import { toolLabel } from "../src/approvals/toolLabel.js";

const view: FirstStepsView = {
  thread_id: "th_7c1e",
  next: "telegram",
  done: 1,
  total: 6,
  steps: [
    { id: "install_app", status: "to_confirm", confirmable: true },
    { id: "telegram", status: "todo", feature: "telegram", screen: "account", action: "telegram_link" },
    { id: "strong_device", status: "todo", screen: "account" },
    { id: "mail", status: "todo", screen: "connectors", action: "mail_imap" },
    { id: "calendar", status: "todo", screen: "connectors", action: "oauth_microsoft" },
    { id: "household", status: "not_for_you" },
    { id: "first_question", status: "done", screen: "chat" },
    { id: "lokkal_future", status: "todo" },
  ],
};
const served = ["account", "connectors", "household"];

describe("Premiers pas", () => {
  it("chaque id connu a ses textes français ET anglais", () => {
    for (const id of FIRST_STEP_IDS) {
      const t = FIRST_STEP_TEXTS[id]!;
      for (const l of ["fr", "en"] as const) expect(t[l].name && t[l].why && t[l].cta, `${id}/${l}`).toBeTruthy();
    }
  });
  it("ignore un id inconnu (lot 2) et garde l'ordre du noyau", () => {
    expect(knownSteps(view).map((s) => s.id)).toEqual(["install_app", "telegram", "strong_device", "mail", "calendar", "household", "first_question"]);
    expect(knownSteps(null)).toEqual([]);
  });
  it("progression lue du noyau", () => expect(progress(view)).toEqual({ done: 1, total: 6 }));
  it("gestes d'après action, sinon screen ; rien pour une étape finie", () => {
    const g = (id: string): unknown => gestureOf(view.steps.find((s) => s.id === id)!, served);
    expect(g("install_app")).toEqual({ kind: "install" });
    expect(g("telegram")).toEqual({ kind: "telegram" });
    expect(g("strong_device")).toEqual({ kind: "screen", screen: "account" });
    // Boîte et agenda : toujours le CHOIX, quel que soit l'`action` du noyau (jamais un fournisseur imposé).
    expect(g("mail")).toEqual({ kind: "choose", service: "mail" });
    expect(g("calendar")).toEqual({ kind: "choose", service: "calendar" });
    expect(g("household")).toEqual({ kind: "none" });
    expect(g("first_question")).toEqual({ kind: "none" });
  });
  it("actions de choix du noyau : le choix, quel que soit l'id", () => {
    expect(gestureOf({ id: "mail", status: "todo", action: "choose_mail" }, served)).toEqual({ kind: "choose", service: "mail" });
    expect(gestureOf({ id: "calendar", status: "todo", action: "choose_calendar" }, served)).toEqual({ kind: "choose", service: "calendar" });
  });
  it("un écran non servi n'est pas proposé", () => {
    expect(gestureOf({ id: "strong_device", status: "todo", screen: "account" }, [])).toEqual({ kind: "none" });
  });
  it("retour `?return=first_steps` lu une seule fois", () => {
    captureFirstStepsReturn("?oauth=done&provider=google&return=first_steps");
    expect(firstStepsReturn()).toBe(true);
    expect(takeFirstStepsReturn()).toBe(true);
    expect(takeFirstStepsReturn()).toBe(false);
    captureFirstStepsReturn("?oauth=done");
    expect(firstStepsReturn()).toBe(false);
  });
  it("retour d'OAuth : done|error seulement (le noyau n'envoie pas « ok »)", () => {
    expect(readOAuthReturn("?oauth=done&provider=google&return=first_steps")?.status).toBe("done");
    expect(readOAuthReturn("?oauth=ok&provider=google")).toBeNull();
    expect(readOAuthReturn("?oauth=error&code=denied")?.status).toBe("error");
  });
  it("relecture : une écriture sur connecteurs / foyer relit, une lecture non", () => {
    expect(changesFirstSteps("POST", "/v1/household/invitations/in_1/accept")).toBe(true);
    expect(changesFirstSteps("POST", "/v1/connectors")).toBe(true);
    expect(changesFirstSteps("DELETE", "/v1/connectors/mb_1")).toBe(true);
    expect(changesFirstSteps("GET", "/v1/connectors")).toBe(false);
    expect(changesFirstSteps("POST", "/v1/threads/th_1/messages")).toBe(false);
  });
  it("relecture périodique : visible ET une étape à faire ou à confirmer", () => {
    expect(POLL_MS).toBe(15_000);
    expect(shouldPoll(true, [{ status: "done" }, { status: "todo" }])).toBe(true);
    expect(shouldPoll(true, [{ status: "to_confirm" }])).toBe(true);
    expect(shouldPoll(true, [{ status: "done" }, { status: "skipped" }, { status: "not_for_you" }])).toBe(false);
    expect(shouldPoll(false, [{ status: "todo" }])).toBe(false);
    expect(shouldPoll(true, undefined)).toBe(false);
  });
  it("le poke prévient les abonnés, jusqu'au désabonnement", () => {
    let n = 0;
    const off = onFirstStepsPoke(() => n++);
    pokeFirstSteps();
    off();
    pokeFirstSteps();
    expect(n).toBe(1);
  });
  it("marqueur de secret du noyau : jamais montré, remplacé par une phrase courte", () => {
    const out = hideServerSecrets("mon mot de passe [secret:password-9f3a1c] merci [secret:token-ab12]");
    expect(out).not.toMatch(/secret:|9f3a1c|ab12/);
    expect(out).toContain("password hidden");
    expect(out).toContain("secret hidden");
  });
  it("household_invite a un libellé humain", () => expect(toolLabel("household_invite")).toBe("Invitation to your household"));
  it("household faite par adhésion : « Rejoindre ton foyer » ; sans variante ou variante inconnue : le nom ordinaire", () => {
    expect(stepName({ id: "household", status: "done", variant: "member" }, "fr")).toBe("Rejoindre ton foyer");
    expect(stepName({ id: "household", status: "done", variant: "member" }, "en")).toBe("Join your household");
    expect(stepName({ id: "household", status: "done" }, "fr")).toBe("Créer ton foyer et inviter quelqu'un");
    expect(stepName({ id: "household", status: "done", variant: "futur" }, "en")).toBe("Create your household and invite someone");
    expect(stepName({ id: "mail", status: "todo", variant: "member" }, "fr")).toBe("Relier ta boîte mail");
  });
});
