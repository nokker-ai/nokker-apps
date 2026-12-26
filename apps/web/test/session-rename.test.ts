import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isPlaceholderTitle, titleToSend } from "../src/sessions/title.js";

const src = (f: string): string => readFileSync(join(__dirname, "..", "src", f), "utf8");

describe("titres de session", () => {
  it("sans nom : titre vide envoyé, jamais « New session » inventé ici", () => {
    expect(titleToSend("   ")).toBe("");
    expect(titleToSend("  Infra2 ")).toBe("Infra2");
    expect(src("components/Drawer.tsx")).not.toMatch(/titleToSend\(title\) \|\| /);
  });
  it("titre provisoire du noyau reconnu (gris), un vrai nom jamais", () => {
    for (const t of ["Nouvelle session", "New session", " nouvelle session ", "", null]) expect(isPlaceholderTitle(t)).toBe(true);
    for (const t of ["Infra2", "Nouvelle session de code", "Liste uniquement les noms"]) expect(isPlaceholderTitle(t)).toBe(false);
  });
});

describe("renommer / épingler depuis le tiroir", () => {
  it("renomme par PATCH sur le client de l'origine (cloud ou passerelle)", () => {
    const a = src("App.tsx");
    expect(a).toMatch(/origin === CLOUD\) await store\.client\.patchThread\(id, \{ title \}\)/);
    expect(a).toContain("(await origins.clientFor(m)).patchThread(id, { title })");
    expect(a).toContain("onRename={renameSession}");
  });
  it("épingler seulement derrière la capacité thread_pin et pour les fils du cloud", () => {
    expect(src("App.tsx")).toContain('capability("thread_pin") === true ? { onPin: pinSession }');
    expect(src("components/Drawer.tsx")).toContain("onPin && origin === CLOUD");
  });
  it("appui long et clic droit ouvrent le menu ; le clic qui suit n'ouvre pas la session", () => {
    const d = src("components/Drawer.tsx");
    expect(d).toContain("lp.wasLong() ? undefined : onSelect(t.id)");
    expect(src("components/SessionMenu.tsx")).toContain("onContextMenu");
  });
});
