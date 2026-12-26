import { describe, expect, it } from "vitest";
import { isSessionThread, isSubagentThread } from "@nokker-apps/sdk";

describe("fils listés dans la barre latérale", () => {
  it("un fil de sous-agent n'est jamais une ligne", () => {
    expect(isSubagentThread("cs_1d95aabbccdd0011/sa-d2f49bc2")).toBe(true);
    expect(isSubagentThread("th_f62745a56087")).toBe(false);
    expect(isSessionThread({ id: "cs_1d95aabbccdd0011/sa-d2f49bc2" })).toBe(false);
  });
  it("le marquage du noyau (kind, parent) prime, le motif de l'identifiant reste le repli", () => {
    expect(isSessionThread({ id: "th_x", kind: "subagent", parent: "cs_1d95aabbccdd0011" })).toBe(false);
    expect(isSessionThread({ id: "th_x", parent: "cs_1d95aabbccdd0011" })).toBe(false);
    expect(isSubagentThread({ id: "th_x", kind: "subagent" })).toBe(true);
    expect(isSessionThread({ id: "th_x", kind: "session" })).toBe(true);
    expect(isSessionThread({ id: "th_x", parent: "" })).toBe(true);
  });
  it("une session ordinaire, de code ou de machine reste une ligne ; un passage d'agent non", () => {
    for (const id of ["th_f62745a56087", "cs_301a1b25a74553f1", "lokkal-mc_ab12-th_1"]) expect(isSessionThread({ id }), id).toBe(true);
    expect(isSessionThread({ id: "th_9", origin: { kind: "agent", agent_id: "a", run_id: "r" } })).toBe(false);
    expect(isSessionThread({})).toBe(true); // sans id (ancienne forme) : comme avant
  });
});
