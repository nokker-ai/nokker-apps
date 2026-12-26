import { describe, expect, it } from "vitest";
import { onlyHidden, AUTOMATES_OPEN_KEY, GROUP_ORDER, groupItems, isAutomateThread, readAutomatesOpen, threadGroup, writeAutomatesOpen } from "../src/sessions/groups.js";

const now = new Date(2026, 11, 22, 12, 0, 0);
const t = (o: Record<string, unknown> = {}) => ({ updated_at: new Date(2026, 11, 22, 9).toISOString(), ...o });

class Mem {
  m = new Map<string, string>();
  getItem(k: string): string | null { return this.m.get(k) ?? null; }
  setItem(k: string, v: string): void { this.m.set(k, v); }
  removeItem(k: string): void { this.m.delete(k); }
}

describe("groupe « Automates » du tiroir", () => {
  it("sans la capacité thread_automate, un fil `automate` reste dans son groupe de date (comportement d'avant)", () => {
    expect(isAutomateThread({ automate: true }, false)).toBe(false);
    expect(threadGroup(t({ automate: true }), false, now)).toBe("today");
  });
  it("avec la capacité, un fil `automate: true` va dans « Automates », même épinglé ; un fil sans champ reste humain", () => {
    expect(threadGroup(t({ automate: true }), true, now)).toBe("automates");
    expect(threadGroup(t({ automate: true, pinned: true }), true, now)).toBe("automates");
    expect(threadGroup(t({ automate: false }), true, now)).toBe("today");
    expect(threadGroup(t(), true, now)).toBe("today");
    expect(threadGroup(t({ pinned: true }), true, now)).toBe("pinned");
  });
  it("« Automates » ferme la liste et les groupes vides sont omis", () => {
    expect(GROUP_ORDER[GROUP_ORDER.length - 1]).toBe("automates");
    const rows = [
      { id: "a", g: "automates" as const },
      { id: "b", g: "today" as const },
      { id: "c", g: "automates" as const },
    ];
    expect(groupItems(rows, (r) => r.g).map((g) => [g.group, g.items.map((x) => x.id)])).toEqual([["today", ["b"]], ["automates", ["a", "c"]]]);
  });
  it("replié par défaut ; le choix est gardé ; un stockage absent ou qui jette ne casse rien", () => {
    const s = new Mem();
    expect(readAutomatesOpen(s)).toBe(false);
    writeAutomatesOpen(true, s);
    expect(s.getItem(AUTOMATES_OPEN_KEY)).toBe("1");
    expect(readAutomatesOpen(s)).toBe(true);
    writeAutomatesOpen(false, s);
    expect(readAutomatesOpen(s)).toBe(false);
    const boom = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); }, removeItem: () => { throw new Error("denied"); } };
    expect(readAutomatesOpen(boom)).toBe(false);
    expect(() => writeAutomatesOpen(true, boom)).not.toThrow();
    expect(readAutomatesOpen(null)).toBe(false);
  });
});

describe("« Masqués » : seul `hidden === true` compte", () => {
  it("`?hidden=1` rend aussi les fils non masqués : ils sont exclus (absent, false, null aussi)", () => {
    const rows = [{ id: "a", hidden: true }, { id: "b", hidden: false }, { id: "c" }, { id: "d", hidden: null }, { id: "e", hidden: true }];
    expect(onlyHidden(rows).map((r) => r.id)).toEqual(["a", "e"]);
  });
});
