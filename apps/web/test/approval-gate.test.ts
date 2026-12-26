import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FR_COMPONENTS } from "../src/i18n/fr-components.js";
import { guideMayScroll } from "../src/bubbles/rank.js";
import { STEP_FRACTION, approveAllowed, approveLocked, cardFits, refuseLocked, requestKey, scrolledToEnd, stepScrollTop, type Geometry } from "../src/approvals/reach.js";

/** Règle FINALE de MASTER (23.12.2026) pour la carte d'accord dans le plateau du téléphone : aucun IntersectionObserver dans la décision, tout est géométrique. */
const strip = { top: 57, bottom: 524 }; // 375×667 : plateau de 467 px
const geo = (over: Partial<Geometry> = {}): Geometry => ({ inStrip: true, card: { top: 57, bottom: 547 }, strip, scrollTop: 0, clientHeight: 467, scrollHeight: 900, ...over });

describe("1. « Refuser » : TOUJOURS actif", () => {
  it("la visibilité ne verrouille jamais un refus, quelle que soit la géométrie", () => {
    expect(refuseLocked()).toBe(false);
    expect(approveLocked(geo(), "A", null)).toBe(true); // Approuver verrouillé…
    expect(refuseLocked()).toBe(false); // …Refuser jamais
  });
});

describe("2. « Approuver » : carte entière dans le plateau OU bas atteint (mesure géométrique, SANS observateur)", () => {
  it("carte qui tient : actif", () => {
    expect(cardFits({ top: 57, bottom: 520 }, strip)).toBe(true);
    expect(approveLocked(geo({ card: { top: 57, bottom: 520 } }), "A", null)).toBe(false);
  });
  it("carte qui dépasse, bas NON atteint : Approuver INACTIF (Rejeter reste actif)", () => {
    const g = geo({ scrollTop: 100 });
    expect(scrolledToEnd(g.scrollTop, g.clientHeight, g.scrollHeight)).toBe(false);
    expect(approveLocked(g, "A", "A")).toBe(true);
    expect(refuseLocked()).toBe(false);
  });
  it("carte qui dépasse, bas ATTEINT (à 2 px près) pour CETTE demande : Approuver ACTIF", () => {
    const g = geo({ scrollTop: 433 }); // 433 + 467 = 900
    expect(scrolledToEnd(433, 467, 900)).toBe(true);
    expect(scrolledToEnd(431, 467, 900)).toBe(true); // 2 px de tolérance
    expect(scrolledToEnd(430, 467, 900)).toBe(false);
    expect(approveLocked(g, "A", "A")).toBe(false);
  });
  it("hors plateau (grand écran, calque flottant) : jamais de verrou", () => {
    expect(approveLocked(geo({ inStrip: false }), "A", null)).toBe(false);
    expect(approveAllowed(true, null, "A")).toBe(true);
  });
});

describe("3. « Voir la suite » : un toucher descend d'environ 80 %, jamais d'un coup jusqu'en bas", () => {
  it("sur une carte plus haute que deux écrans, UN toucher n'active PAS Approuver", () => {
    const client = 467;
    const scrollHeight = client * 3; // plus de deux écrans
    const after = stepScrollTop(0, client, scrollHeight);
    expect(STEP_FRACTION).toBe(0.8);
    expect(after).toBe(Math.round(client * 0.8));
    expect(after).toBeLessThan(scrollHeight - client);
    expect(approveLocked(geo({ card: { top: 57, bottom: 57 + scrollHeight }, scrollTop: after, scrollHeight }), "A", "A")).toBe(true);
  });
  it("la dernière marche s'arrête au bas, sans le dépasser", () => {
    expect(stepScrollTop(400, 467, 900)).toBe(433);
    expect(stepScrollTop(0, 467, 300)).toBe(0); // plateau qui ne déborde pas
  });
});

describe("4. Réarmement : tout changement de contenu remet Approuver à inactif ; le droit est accordé POUR UNE demande", () => {
  const a = { id: "appr_1", args_sha256: "x", target: "a@b.c — sujet", reason: "r", advice: "c", rule: "effect:send_external", strength: "standard", status: "pending", effect: "send_external" };
  it("activer sur A, remplacer par B : Approuver inactif dès le rendu de B (aucun délai)", () => {
    const keyA = requestKey(a);
    const keyB = requestKey({ ...a, id: "appr_2" });
    expect(approveAllowed(false, keyA, keyA)).toBe(true); // actif sur A
    expect(approveAllowed(false, keyA, keyB)).toBe(false); // B rendu : inactif
  });
  it("cible, raison, conseil, empreinte des arguments, règle ou niveau modifiés : autre clé", () => {
    const k = requestKey(a);
    for (const change of [{ target: "z@b.c — autre" }, { reason: "r2" }, { advice: "c2" }, { args_sha256: "y" }, { rule: "autre" }, { strength: "strong" }, { effect: "destructive" }]) expect(requestKey({ ...a, ...change })).not.toBe(k);
    expect(requestKey({ ...a })).toBe(k);
  });
  it("le bas atteint pour A ne vaut pas pour B", () => {
    const g = geo({ scrollTop: 433 });
    expect(approveLocked(g, "A", "A")).toBe(false);
    expect(approveLocked(g, "B", "A")).toBe(true);
  });
});

describe("la décision porte l'identifiant de la carte RENDUE (jamais une autre demande arrivée entre-temps)", () => {
  const read = (f: string): string => readFileSync(new URL(f, import.meta.url), "utf8");
  it("ApprovalCard décide avec l'objet `a` rendu ; le store signe et envoie `approval.id` de CET objet", () => {
    const card = read("../src/bubbles/kinds.tsx");
    expect(card).toContain('await store.decide(a, decision, withTotp ? totp : undefined);');
    expect(card).toContain('await store.decideLocal(a, decision, scope);');
    const store = read("../src/store.ts");
    expect(store).toContain("const { challenge } = await client.requestChallenge(approval.id);");
    expect(store).toContain("await client.decideApproval(approval.id,");
  });
});

describe("le guide « montre-moi » ne fait pas défiler le plateau tant qu'une carte d'accord est en attente", () => {
  it("accord en attente (classe has-approval) : aucun défilement automatique, même quand le guide change d'étape ; sans accord : il défile comme avant", () => {
    expect(guideMayScroll("bubble-inline has-approval")).toBe(false);
    expect(guideMayScroll("bubble-inline")).toBe(true);
    expect(guideMayScroll("bubble-inline folded")).toBe(true);
  });
  it("PointerBody consulte guideMayScroll avant scrollIntoView", () => {
    const src = readFileSync(new URL("../src/showme/PointerBody.tsx", import.meta.url), "utf8");
    expect(src).toContain("guideMayScroll(strip.className)");
    expect(src).toContain("scrollIntoView");
  });
});

describe("texte gelé par HPC (v2, 23.12.2026) : « voir la suite »", () => {
  it("empreinte {en, fr} identique à celle de HPC, le français vient du catalogue", () => {
    const en = "Scroll down to the buttons to approve.";
    const fr = FR_COMPONENTS[en]!;
    expect(fr).toBe("Fais défiler jusqu'aux boutons pour approuver.");
    const h = createHash("sha256").update(`{"en":${JSON.stringify(en)},"fr":${JSON.stringify(fr)}}`, "utf8").digest("hex");
    expect(h).toBe("0aec5c3f250fb62362179d2cc1ad23f0594ff3bbf9dc84503e94165a3cae3559");
  });
});
