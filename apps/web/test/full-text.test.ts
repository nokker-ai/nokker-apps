import { describe, expect, it } from "vitest";
import { countsAsRead, fullText, needsFullRead, readToEnd, showReadHint } from "../src/approvals/fullText.js";

describe("texte entier d'une carte (full_text)", () => {
  it("fullText lit full_text et RIEN d'autre (jamais arguments)", () => {
    expect(fullText({ full_text: "ls -la" })).toBe("ls -la");
    expect(fullText({ full_text: "  " })).toBeNull();
    expect(fullText({})).toBeNull();
    expect(fullText({ arguments: { command: "rm -rf ~" } } as never)).toBeNull();
  });
  it("lecture entière exigée seulement si la face n'en montre pas tout", () => {
    expect(needsFullRead({ full_text: "ls -la", target: "ls -la" })).toBe(false); // tout est sur la face
    expect(needsFullRead({ full_text: "x".repeat(300), target: "x".repeat(199) + "…" })).toBe(true); // commande plus longue que la face
    expect(needsFullRead({ full_text: "scripts/deploy.sh\necho 1\nrm -rf ~", target: "scripts/deploy.sh" })).toBe(true); // contenu de fichier : la face ne donne que le chemin
    expect(needsFullRead({ target: "x".repeat(200) })).toBe(false); // noyau d'avant : pas de full_text, affichage actuel sans prétendre qu'il est entier
    expect(needsFullRead({})).toBe(false);
  });
  it("le bas : atteint à 2 px près, ou tout tient ; jamais pour une zone sans mise en page (details fermé)", () => {
    expect(readToEnd({ scrollTop: 0, clientHeight: 0, scrollHeight: 0 })).toBe(false);
    expect(readToEnd({ scrollTop: 0, clientHeight: 100, scrollHeight: 100 })).toBe(true);
    expect(readToEnd({ scrollTop: 0, clientHeight: 100, scrollHeight: 400 })).toBe(false);
    expect(readToEnd({ scrollTop: 298, clientHeight: 100, scrollHeight: 400 })).toBe(true);
    expect(readToEnd({ scrollTop: 297, clientHeight: 100, scrollHeight: 400 })).toBe(false);
  });
  it("le garde `details.open` SEUL : Détails fermé + zone simulée au bas (hauteur > 0) = jamais « lu » ; ouvert + bas = lu", () => {
    const atBottom = { scrollTop: 300, clientHeight: 100, scrollHeight: 400 };
    expect(readToEnd(atBottom)).toBe(true); // le garde de hauteur ne le retient pas : seul `details.open` le fait
    expect(countsAsRead(false, atBottom)).toBe(false);
    expect(countsAsRead(true, atBottom)).toBe(true);
    expect(countsAsRead(null, atBottom)).toBe(true);
    expect(countsAsRead(true, { scrollTop: 0, clientHeight: 100, scrollHeight: 400 })).toBe(false);
  });
  it("indice : une carte à lire et pas encore lue l'affiche ; lue ou courte : non ; `remote_approve: false` (command_not_viewable) : JAMAIS cet indice", () => {
    const long = { full_text: "x".repeat(300), target: "x".repeat(199) + "…" };
    expect(showReadHint(long, false)).toBe(true);
    expect(showReadHint(long, true)).toBe(false);
    expect(showReadHint({ full_text: "ls", target: "ls" }, false)).toBe(false);
    expect(showReadHint({ ...long, remote_approve: false }, false)).toBe(false);
    expect(showReadHint({ ...long, remote_approve: true }, false)).toBe(true);
  });
});
