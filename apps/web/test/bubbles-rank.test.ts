import { describe, expect, it } from "vitest";
import { bubbleRank, bubbleTier } from "../src/bubbles/rank.js";

const b = (id: string, kind: string, created_at: string, extra: Record<string, unknown> = {}) => ({ id, kind, created_at, status: "idle", ...extra });
const order = (list: ReturnType<typeof b>[]): string[] => [...list].sort((x, y) => bubbleRank(y).localeCompare(bubbleRank(x))).map((x) => x.id);

describe("plateau de bulles : qui passe devant (téléphone : plateau court)", () => {
  const notif = b("notif", "notify", "2026-12-23T10:00:12Z");
  const guide = b("guide", "pointer", "2026-12-23T10:00:20Z");
  const accord = b("accord", "approval", "2026-12-23T10:00:05Z", { status: "working" });

  it("un guide en cours passe AU-DESSUS d'une notification, même arrivée avant lui", () => {
    expect(order([notif, guide])).toEqual(["guide", "notif"]);
    expect(order([guide, notif])).toEqual(["guide", "notif"]);
  });
  it("une carte d'ACCORD reste au-dessus de tout : accord, puis guide, puis notification", () => {
    expect(order([notif, guide, accord])).toEqual(["accord", "guide", "notif"]);
    expect(order([accord, notif, guide])).toEqual(["accord", "guide", "notif"]);
  });
  it("un accord déjà décidé (done/failed) n'est plus devant ; un guide terminé, échoué ou fermé redevient une bulle ordinaire", () => {
    expect(bubbleTier({ ...accord, status: "done" })).toBe(0);
    expect(bubbleTier({ ...accord, status: "failed" })).toBe(0);
    for (const g of [{ status: "done" }, { status: "failed" }, { closed_at: "x" }]) expect(bubbleTier({ ...guide, ...g })).toBe(0);
    expect(order([b("old", "pointer", "2026-12-23T10:00:30Z", { status: "done" }), notif])).toEqual(["notif", "old"]);
  });
  it("à rang égal, la plus récente d'abord ; les autres kinds ne bougent pas", () => {
    expect(order([b("n1", "notify", "2026-12-23T10:00:01Z"), b("n2", "notify", "2026-12-23T10:00:09Z")])).toEqual(["n2", "n1"]);
    expect(order([b("t1", "timer", "2026-12-23T10:00:01Z"), b("t2", "monitor", "2026-12-23T10:00:09Z"), notif])).toEqual(["notif", "t2", "t1"]);
  });
});

describe("plateau en ligne : classe has-approval (70 dvh) posée tant qu'une approbation est à décider", () => {
  it("posée avec une approbation à décider, retirée dès qu'aucune n'est en attente", async () => {
    const { inlineStripClass, APPROVAL_STRIP_CLASS } = await import("../src/bubbles/rank.js");
    const pend = { kind: "approval", status: "working" };
    expect(APPROVAL_STRIP_CLASS).toBe("has-approval");
    expect(inlineStripClass([{ kind: "notify" }, pend])).toBe("bubble-inline has-approval");
    expect(inlineStripClass([{ kind: "notify" }, { kind: "pointer", status: "idle" }])).toBe("bubble-inline");
    expect(inlineStripClass([{ ...pend, status: "done" }])).toBe("bubble-inline");
    expect(inlineStripClass([{ ...pend, status: "failed" }])).toBe("bubble-inline");
    expect(inlineStripClass([])).toBe("bubble-inline");
  });
  it("une approbation en train de partir (leaving) ne retient pas la grande hauteur", async () => {
    const { inlineStripClass } = await import("../src/bubbles/rank.js");
    expect(inlineStripClass([{ kind: "approval", status: "working", leaving: true }])).toBe("bubble-inline");
  });
});
