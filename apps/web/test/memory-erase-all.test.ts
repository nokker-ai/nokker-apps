import { describe, expect, it } from "vitest";
import { NokkerApiError } from "@nokker-apps/sdk";
import { eraseAllNotes } from "../src/learning/LongMemory.js";

const api = (status: number): NokkerApiError => new NokkerApiError("x", status, { error: { message: "x" } });

describe("tout supprimer (mémoire longue)", () => {
  it("supprime chaque note et ne compte aucun échec", async () => {
    const seen: string[] = [];
    const failed = await eraseAllNotes({ deleteLongNote: async (n: string) => void seen.push(n) } as never, ["a", "b", "c"]);
    expect(seen).toEqual(["a", "b", "c"]);
    expect(failed).toBe(0);
  });
  it("une note déjà partie (404) compte comme effacée ; un refus est compté et n'arrête pas les autres", async () => {
    const seen: string[] = [];
    const client = {
      deleteLongNote: async (n: string) => {
        seen.push(n);
        if (n === "b") throw api(404);
        if (n === "c") throw api(403);
      },
    };
    expect(await eraseAllNotes(client as never, ["a", "b", "c", "d"])).toBe(1);
    expect(seen).toEqual(["a", "b", "c", "d"]);
  });
});

import { memoryPaneState, memoryTabShown } from "../src/learning/model.js";

describe("onglet Mémoire : trois cas (éteint, panne, vide)", () => {
  it("capacité éteinte : pas d'onglet, quoi que réponde la sonde (réessayer n'y changerait rien)", () => {
    expect(memoryTabShown(false, true)).toBe(false);
    expect(memoryTabShown(false, false)).toBe(false);
  });
  it("capacité allumée : l'onglet reste même si la lecture échoue, et le volet dit « indisponible » (avec Réessayer)", () => {
    expect(memoryTabShown(true, false)).toBe(true);
    expect(memoryPaneState(null, true)).toBe("unavailable");
    expect(memoryPaneState([{}], true)).toBe("unavailable");
  });
  it("capacité allumée et rien retenu : volet vide (« Rien de retenu pour l'instant »), puis la liste", () => {
    expect(memoryPaneState([], false)).toBe("empty");
    expect(memoryPaneState([{}, {}], false)).toBe("list");
    expect(memoryPaneState(null, false)).toBe("loading");
  });
  it("noyau sans liste de capacités : comme avant, l'onglet n'existe que si la sonde a répondu", () => {
    expect(memoryTabShown(null, true)).toBe(true);
    expect(memoryTabShown(null, false)).toBe(false);
  });
});
