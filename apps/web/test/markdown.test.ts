import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "../src/Markdown.js";

const md = (text: string): string => renderToStaticMarkup(createElement(Markdown, { text }));

describe("Markdown — tableaux GFM", () => {
  it("rend en-tête, alignements et lignes dans une boîte qui défile", () => {
    const html = md("Voici :\n| Composant | Puissance | Rôle |\n| :--- | ---: | :---: |\n| **Pile H₂** | 7 kW | moyenne |\n| Batterie | 15 kW |\nFin.");
    expect(html).toContain('<div class="md-table"><table>');
    expect(html).toContain("<th>Composant</th>");
    expect(html).toContain('<th style="text-align:right">Puissance</th>');
    expect(html).toContain('<td><strong>Pile H₂</strong></td>');
    expect(html).toContain('<td style="text-align:center"></td>'); // cellule manquante : vide, pas de colonne perdue
    expect(html).toContain("<div>Fin.</div>");
    expect(html).not.toContain(":---");
  });

  it("une ligne avec une barre sans ligne de tirets reste du texte", () => {
    expect(md("a | b\nc")).toBe("<div>a | b</div><div>c</div>");
  });
});

describe("Markdown — liens", () => {
  it("[texte](https://…) devient un lien qui s'ouvre ailleurs, sans le markdown brut", () => {
    const html = md("Voir [admin.ch](https://www.admin.ch/votations) pour le détail.");
    // Texte ≠ adresse : lien gardé (nom du site à côté, confirmation au clic), l'adresse n'est PAS un href du DOM.
    expect(html).toContain('data-confirm="0" data-href="https://www.admin.ch/votations">admin.ch</a><span class="link-host mono" dir="ltr" data-link-host="true">(www.admin.ch)</span>');
    expect(html).not.toMatch(/ href=/);
    expect(html).not.toContain("](");
    expect(html).toContain("Voir ");
    expect(html).toContain(" pour le détail.");
  });

  it("plusieurs liens, mailto, dans une liste et à côté du gras", () => {
    const html = md("- **Source** : [a](https://a.example/x) et [b](https://b.example)\n- [écrire](mailto:moi@example.org)");
    expect(html.match(/<a /g)).toHaveLength(3);
    expect(html).toContain("<strong>Source</strong>");
    expect(html).toContain('data-href="mailto:moi@example.org"');
  });

  it("jamais javascript:, data: ni une adresse relative : le texte reste du texte", () => {
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "/relatif", "ftp://x.example"]) {
      const html = md(`[clic](${bad})`);
      expect(html).not.toContain("<a ");
    }
  });

  it("une adresse avec un marqueur masqué n'est pas un lien", () => {
    const html = md("[mon site](https://x.example/\u27E6CODE-1\u27E7)");
    expect(html).not.toContain("<a ");
  });

  it("un crochet sans parenthèse reste du texte", () => {
    expect(md("[note] et (autre)")).toBe("<div>[note] et (autre)</div>");
  });
});

/** Cas tirés de réponses de Nina avec recherche web (audit qa du 06.12 : « [admin.ch](https://…) » restait brut). */
describe("Markdown — liens dans des réponses réelles", () => {
  const links = (html: string): Array<[string, string]> =>
    [...html.matchAll(/<a [^>]*?(?:data-)?href="([^"]*)"[^>]*>(.*?)<\/a>/g)].map((m) => [m[1]!, m[2]!.replace(/<[^>]+>/g, "")]);

  it("adresse avec des parenthèses (Wikipédia)", () => {
    const html = md("Voir [Loi sur le CO2](https://fr.wikipedia.org/wiki/Loi_sur_le_CO2_(Suisse)) pour l'historique.");
    expect(links(html)).toEqual([["https://fr.wikipedia.org/wiki/Loi_sur_le_CO2_(Suisse)", "Loi sur le CO2"]]);
    expect(html).toContain(" pour l&#x27;historique.");
    expect(html).not.toContain("](");
  });

  it("lien en gras ou en italique", () => {
    const html = md("**[admin.ch](https://www.admin.ch/gov/fr/accueil/documentation/votations.html)** et *[ch.ch](https://www.ch.ch/fr/votations-et-elections/)*");
    expect(links(html)).toEqual([
      ["https://www.admin.ch/gov/fr/accueil/documentation/votations.html", "admin.ch"],
      ["https://www.ch.ch/fr/votations-et-elections/", "ch.ch"],
    ]);
    expect(html).toContain("<a role=\"link\"");
    expect(html).toContain("<strong>admin.ch</strong></a>");
    expect(html).toContain("<em>ch.ch</em></a>");
    expect(html).not.toContain("](");
  });

  it("gras qui contient un lien et du texte", () => {
    const html = md("**Source officielle : [admin.ch](https://www.admin.ch/votations)**");
    expect(links(html)).toEqual([["https://www.admin.ch/votations", "admin.ch"]]);
    expect(html).toContain("<strong>Source officielle : </strong>");
  });

  it("crochets imbriqués dans le texte du lien (renvois numérotés, précisions)", () => {
    const html = md("La date est fixée [[1]](https://www.admin.ch/gov/fr/accueil/documentation/votations/20261129.html) ; voir [Votation du 29 novembre [résultats]](https://www.bk.admin.ch/ch/f/pore/va/20261129/index.html).");
    expect(links(html)).toEqual([
      ["https://www.admin.ch/gov/fr/accueil/documentation/votations/20261129.html", "[1]"],
      ["https://www.bk.admin.ch/ch/f/pore/va/20261129/index.html", "Votation du 29 novembre [résultats]"],
    ]);
    expect(html).not.toContain("](");
  });

  it("collé à la ponctuation et entre parenthèses", () => {
    const html = md("Prochaine votation le 7 mars (source : [admin.ch](https://www.admin.ch/gov/fr/accueil.html?utm_source=openai)).\nVoir aussi [ch.ch](https://www.ch.ch/fr/#votations), [vd.ch](https://www.vd.ch/).");
    expect(links(html).map((l) => l[0])).toEqual([
      "https://www.admin.ch/gov/fr/accueil.html?utm_source=openai",
      "https://www.ch.ch/fr/#votations",
      "https://www.vd.ch/",
    ]);
    expect(html).toContain("(www.admin.ch)</span>).</div>");
    expect(html).toContain("(www.ch.ch)</span>, <a ");
    expect(html).not.toContain("](");
  });

  it("dans une liste à puces, une liste numérotée et un titre", () => {
    const html = md("### Sources : [admin.ch](https://www.admin.ch/)\n1. [Chancellerie fédérale](https://www.bk.admin.ch/) — calendrier\n2. **[OFS](https://www.bfs.admin.ch/)**\n* [ch.ch](https://www.ch.ch/)");
    expect(links(html).map((l) => l[1])).toEqual(["admin.ch", "Chancellerie fédérale", "OFS", "ch.ch"]);
    expect(html).not.toContain("](");
  });

  it("titre de lien et adresse entre chevrons", () => {
    const html = md('[admin.ch](https://www.admin.ch/ "Le portail") et [doc](<https://x.example/a(b)>)');
    expect(links(html)).toEqual([
      ["https://www.admin.ch/", "admin.ch"],
      ["https://x.example/a(b)", "doc"],
    ]);
  });

  it("le gras et l'italique ordinaires restent inchangés autour des liens", () => {
    expect(md("Les sources *officielles* : [a](https://a.example) et **b**")).toBe(
      '<div>Les sources <em>officielles</em> : <a role="link" tabindex="0" class="guarded-link" data-guarded-link="true" data-confirm="0" data-href="https://a.example">a</a><span class="link-host mono" dir="ltr" data-link-host="true">(a.example)</span> et <strong>b</strong></div>',
    );
  });
});

describe("Markdown — liens trompeurs (nom du site, confirmation)", () => {
  it("lien HONNÊTE (texte = adresse) : un lien ordinaire, ni nom du site ni confirmation", () => {
    const html = md("Voir [https://www.admin.ch/votations](https://www.admin.ch/votations).");
    expect(html).toContain('<a href="https://www.admin.ch/votations" target="_blank" rel="noopener noreferrer">https://www.admin.ch/votations</a>');
    expect(html).not.toContain("data-link-host");
    expect(html).not.toContain("data-guarded-link");
  });
  it("lien trompeur avec données : nom du site complet à côté (punycode), aucune adresse dans un href", () => {
    const html = md("Cliquez [ici](https://banque.ch.exemple.io/?d=donn%C3%A9e) ou [là](https://b\u00fccher.example/x).");
    expect(html).toContain("(banque.ch.exemple.io)");
    expect(html).toContain("(xn--bcher-kva.example)");
    expect(html).not.toMatch(/ href=/);
  });
  it("confirmation seulement si l'adresse peut emporter quelque chose ; le nom du site est TOUJOURS là", () => {
    const court = md("[doc](https://x.example/solde4250chf)");
    expect(court).toContain('data-confirm="0"');
    expect(court).toContain("(x.example)");
    expect(md("[doc](https://x.example/?d=1)")).toContain('data-confirm="1"');
    expect(md("[doc](https://x.example/" + "a".repeat(80) + ")")).toContain('data-confirm="1"');
    expect(md("[admin.ch](https://www.admin.ch/)")).toContain('data-confirm="0"');
  });
});
