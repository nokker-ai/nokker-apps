import { describe, expect, it } from "vitest";
import { dateGroup, groupItems } from "../src/sessions/groups.js";

const now = new Date(2026, 11, 21, 15, 0, 0); // 21.12.2026 15:00 local
const at = (d: number, h = 12): string => new Date(2026, 11, d, h).toISOString();

describe("groupes de date du tiroir", () => {
  it("aujourd'hui, hier, 7 derniers jours, plus ancien (jours civils)", () => {
    expect(dateGroup(at(21, 0), now)).toBe("today");
    expect(dateGroup(at(20, 23), now)).toBe("yesterday");
    expect(dateGroup(at(14, 12), now)).toBe("week");
    expect(dateGroup(at(13, 23), now)).toBe("older");
    expect(dateGroup(at(21, 23), now)).toBe("today"); // horloge en avance
  });
  it("date absente ou illisible : plus ancien", () => {
    expect(dateGroup(null, now)).toBe("older");
    expect(dateGroup("n'importe quoi", now)).toBe("older");
  });
  it("garde l'ordre des lignes, omet les groupes vides, épinglées d'abord", () => {
    const rows = [
      { id: "a", g: "today" as const },
      { id: "b", g: "pinned" as const },
      { id: "c", g: "older" as const },
      { id: "d", g: "today" as const },
    ];
    const out = groupItems(rows, (r) => r.g);
    expect(out.map((x) => x.group)).toEqual(["pinned", "today", "older"]);
    expect(out[1]!.items.map((r) => r.id)).toEqual(["a", "d"]);
  });
});
