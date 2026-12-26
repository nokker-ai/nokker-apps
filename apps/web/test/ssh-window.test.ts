import { describe, expect, it } from "vitest";
import type { SshSessionEvent } from "@nokker-apps/sdk";
import { NokkerApiError } from "@nokker-apps/sdk";
import { createHash } from "node:crypto";
import { applySshEvent, applySshRead, formatUntil, readSshSession, sshCloseErrorText, sshWindowOf, type SshWindows } from "../src/ssh/window.js";
import { FR } from "../src/i18n/fr.js";

const ev = (over: Partial<SshSessionEvent>): SshSessionEvent => ({ type: "ssh.session", thread_id: "th_1", state: "opened", hosts: ["prod-1"], until: "2026-12-24T10:30:00.000Z", used: 3, max: 100, ...over });
const T0 = Date.parse("2026-12-24T10:00:00.000Z");

describe("fenêtre de diagnostic ssh : état par fil", () => {
  it("opened pose la fenêtre du fil, sans toucher les autres", () => {
    let w: SshWindows = {};
    w = applySshEvent(w, ev({ thread_id: "th_2", hosts: ["db-1"] }));
    w = applySshEvent(w, ev({}));
    expect(Object.keys(w).sort()).toEqual(["th_1", "th_2"]);
    expect(w.th_1).toEqual({ hosts: ["prod-1"], until: Date.parse("2026-12-24T10:30:00.000Z"), used: 3, max: 100 });
  });
  it("opened à nouveau met à jour le décompte (used) du même fil", () => {
    const w = applySshEvent(applySshEvent({}, ev({})), ev({ used: 9 }));
    expect(w.th_1!.used).toBe(9);
  });
  it("closed, expired, exhausted retirent la fenêtre de CE fil seulement", () => {
    for (const state of ["closed", "expired", "exhausted"] as const) {
      const w = applySshEvent(applySshEvent(applySshEvent({}, ev({})), ev({ thread_id: "th_2" })), ev({ state }));
      expect(Object.keys(w)).toEqual(["th_2"]);
    }
    const same: SshWindows = {};
    expect(applySshEvent(same, ev({ state: "closed" }))).toBe(same); // rien à retirer : même objet, pas de rendu inutile
  });
  it("une échéance illisible n'invente pas de fenêtre", () => {
    expect(applySshEvent({}, ev({ until: "pas une date" }))).toEqual({});
  });
  it("sshWindowOf : la fenêtre du fil tant que l'échéance n'est pas passée, sinon rien", () => {
    const w = applySshEvent({}, ev({}));
    expect(sshWindowOf(w, "th_1", T0)?.max).toBe(100);
    expect(sshWindowOf(w, "th_1", Date.parse("2026-12-24T10:30:00.000Z"))).toBeNull(); // à l'échéance : fermée
    expect(sshWindowOf(w, "th_1", Date.parse("2026-12-24T11:00:00.000Z"))).toBeNull();
    expect(sshWindowOf(w, "th_autre", T0)).toBeNull();
    expect(sshWindowOf(w, null, T0)).toBeNull();
  });
});

describe("« Fermer » : erreurs et relecture", () => {
  it("401/403 : seul le propriétaire ; le reste : réessayer", () => {
    // Le texte « seul le propriétaire » est RÉSERVÉ au 401 « jeton local requis » du noyau (pas propriétaire / jeton de délégation).
    expect(sshCloseErrorText(new NokkerApiError("x", 401, { error: { message: "jeton local requis" } }))).toBe("Only the machine's owner can close this session.");
    // Tout autre échec dit que la session n'a pas pu être fermée : 401 d'un jeton périmé, 403, 5xx, réseau.
    expect(sshCloseErrorText(new NokkerApiError("x", 401, { error: { message: "token expired" } }))).toBe("The session could not be closed. Try again.");
    expect(sshCloseErrorText(new NokkerApiError("x", 401, undefined))).toBe("The session could not be closed. Try again.");
    expect(sshCloseErrorText(new NokkerApiError("x", 403, undefined))).toBe("The session could not be closed. Try again.");
    expect(sshCloseErrorText(new NokkerApiError("x", 500, undefined))).toBe("The session could not be closed. Try again.");
    expect(sshCloseErrorText(new TypeError("fetch failed"))).toBe("The session could not be closed. Try again.");
  });
  it("relecture : open true → la fenêtre ; open false, 404 ou 401 (null côté SDK) → rien ; erreur réseau → inchangé (undefined)", async () => {
    const open = { open: true as const, thread_id: "th_1", hosts: ["prod-1"], until: "2026-12-24T10:30:00.000Z", used: 5, max: 100 };
    expect(await readSshSession({ getSshSession: async () => open } as never, "th_1")).toEqual({ hosts: ["prod-1"], until: Date.parse(open.until), used: 5, max: 100 });
    expect(await readSshSession({ getSshSession: async () => ({ open: false }) } as never, "th_1")).toBeNull();
    expect(await readSshSession({ getSshSession: async () => null } as never, "th_1")).toBeNull();
    expect(await readSshSession({ getSshSession: async () => ({ ...open, until: "?" }) } as never, "th_1")).toBeNull();
    expect(await readSshSession({ getSshSession: async () => { throw new TypeError("fetch failed"); } } as never, "th_1")).toBeUndefined();
  });
  it("applySshRead : pose ou retire la fenêtre du fil lu ; undefined ne change rien ; un autre fil n'est jamais touché", () => {
    const w1 = { hosts: ["a"], until: T0 + 60_000, used: 1, max: 9 };
    let w: SshWindows = applySshRead({}, "th_1", w1);
    w = applySshRead(w, "th_2", { ...w1, hosts: ["b"] });
    expect(Object.keys(w).sort()).toEqual(["th_1", "th_2"]);
    expect(applySshRead(w, "th_1", undefined)).toBe(w);
    const gone = applySshRead(w, "th_1", null);
    expect(Object.keys(gone)).toEqual(["th_2"]);
    const empty: SshWindows = {};
    expect(applySshRead(empty, "th_9", null)).toBe(empty);
  });

});

describe("textes gelés par HPC (23.12.2026) et heure d'échéance", () => {
  const sha = (en: string, fr: string): string => createHash("sha256").update(`{"en":${JSON.stringify(en)},"fr":${JSON.stringify(fr)}}`, "utf8").digest("hex");
  it("les trois textes de la session ssh : empreintes {en, fr}", () => {
    const en1 = "Diagnostic session on {0} until {1} — commands: {2} of {3}.";
    const en2 = "Only the machine's owner can close this session.";
    const en3 = "The session could not be closed. Try again.";
    expect(sha(en1, FR[en1]!)).toBe("00dacb43acb1da427fd2a3dd4b08e1a2f6531158b77e310c78e4673da2988969");
    expect(sha(en2, FR[en2]!)).toBe("9db3165d6cf94232f5719595cb66c78a4392668fc8b532894545bc75766a9fd6");
    expect(sha(en3, FR[en3]!)).toBe("b2c927cc7e0cb34f7835f2699019aecf2ddae3096216c8c4512ffda9f75dc630");
  });
  it("l'échéance s'affiche dans le fuseau demandé (celui du navigateur), pas en UTC : 14:00 UTC = 15:00 à Genève en hiver", () => {
    const ms = Date.parse("2026-12-23T14:00:00Z");
    expect(formatUntil(ms, "fr", "UTC")).toMatch(/^14[:h]00$/);
    expect(formatUntil(ms, "fr", "Europe/Zurich")).toMatch(/^15[:h]00$/);
  });
});
