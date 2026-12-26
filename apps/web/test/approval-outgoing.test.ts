import { describe, expect, it } from "vitest";
import { charCount, decodeVisible, hostOf, visibleText } from "../src/approvals/outgoing.js";

const FORMES = [
  "https://example.com/x(42)50",
  "https://example.com/x[42]",
  "https://ex\u200bample.com/a\u202eb",
  "a\u2066b\u2069c\ufeffd\u00ade\u{e0041}f\u0007g\u0085h",
  "https://example.com/" + "a".repeat(300),
  "ligne1\nligne2",
];

describe("outgoing", () => {
  it("rend visibles les invisibles et le decodage redonne la chaine exacte", () => {
    for (const f of FORMES) expect(decodeVisible(visibleText(f))).toBe(f);
    expect(visibleText("a\u202eb")).toBe("a⟨U+202E⟩b");
    expect(visibleText("a\u200bb")).toBe("a⟨U+200B⟩b");
    expect(visibleText("a\u{e0041}f")).toBe("a⟨U+E0041⟩f");
    expect(visibleText("x\ny")).toBe("x\ny");
  });
  it("ne normalise rien", () => {
    expect(visibleText("e\u0301")).toBe("e\u0301");
  });
  it("compte les points de code", () => {
    expect(charCount("a".repeat(312))).toBe(312);
    expect(charCount("\u{1F600}a")).toBe(2);
  });
  it("hote en punycode", () => {
    expect(hostOf("https://b\u00fc" + "cher.example/x")?.host).toBe("xn--bcher-kva.example");
    expect(hostOf("https://b\u00fc" + "cher.example/x")?.ascii).toBe(false);
    expect(hostOf("https://example.com/x")?.ascii).toBe(true);
    expect(hostOf("https://user@evil.test:8080/x")?.host).toBe("evil.test");
    expect(hostOf("pas une adresse")).toBeNull();
  });
});
