import { describe, expect, it } from "vitest";
import { unavailableHint } from "@nokker-apps/sdk";

describe("Maison : la phrase du noyau à la place d'« indisponible »", () => {
  it("la langue demandée, repli sur l'autre, rien sans phrase", () => {
    const a = { unavailable_hint: { fr: "Relie une boîte mail.", en: "Connect a mailbox." } };
    expect(unavailableHint(a, "fr")).toBe("Relie une boîte mail.");
    expect(unavailableHint(a, "en")).toBe("Connect a mailbox.");
    expect(unavailableHint({ unavailable_hint: { en: "Only English." } }, "fr")).toBe("Only English.");
    expect(unavailableHint({}, "fr")).toBeNull();
    expect(unavailableHint({ unavailable_hint: { fr: "  " } }, "fr")).toBeNull();
  });
});
