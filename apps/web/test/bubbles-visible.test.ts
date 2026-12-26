import { describe, expect, it } from "vitest";
import { visibleBubbles } from "../src/bubbles/visible.js";

describe("bulles masquées (maison connectée)", () => {
  it("écarte home et home_watch, garde le reste dans le même ordre", () => {
    const list = [{ id: "a", kind: "notify" }, { id: "b", kind: "home" }, { id: "c", kind: "timer" }, { id: "d", kind: "home_watch" }, { id: "e", kind: "browser" }];
    expect(visibleBubbles(list).map((b) => b.id)).toEqual(["a", "c", "e"]);
  });
  it("une liste sans bulle de maison est rendue à l'identique, une liste vide reste vide", () => {
    const list = [{ kind: "monitor" }, { kind: "search" }];
    expect(visibleBubbles(list)).toEqual(list);
    expect(visibleBubbles([])).toEqual([]);
  });
});

describe("tâches fermées : la pile reste sobre (5 plus récentes par fil)", () => {
  it("au-delà de 5 tâches fermées d'un fil, les plus anciennes quittent la pile ; les vivantes et les autres kinds ne bougent pas", async () => {
    const { capClosedTasks, CLOSED_TASKS_MAX } = await import("../src/bubbles/visible.js");
    expect(CLOSED_TASKS_MAX).toBe(5);
    const closed = (i: number, th = "a") => ({ id: `c${th}${i}`, kind: "task", thread_id: th, closed_at: "x", updated_at: `2026-12-16T10:0${i}:00Z` });
    const list = [...[0, 1, 2, 3, 4, 5, 6].map((i) => closed(i)), { id: "live", kind: "task", thread_id: "a", closed_at: null, updated_at: "2026-12-16T09:00:00Z" }, { id: "n", kind: "notify", thread_id: "a", closed_at: null }, closed(0, "b")];
    const ids = capClosedTasks(list).map((b) => b.id);
    expect(ids).toEqual(["ca2", "ca3", "ca4", "ca5", "ca6", "live", "n", "cb0"].sort((x, y) => list.findIndex((b) => b.id === x) - list.findIndex((b) => b.id === y)));
    expect(ids).not.toContain("ca0");
    expect(ids).not.toContain("ca1");
    expect(capClosedTasks(list.slice(0, 5))).toHaveLength(5);
  });
});
