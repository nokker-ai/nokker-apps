import { describe, expect, it } from "vitest";
import { NokkerApiError, type LocalSessionSummary } from "@nokker-apps/sdk";
import { registryAlert, reopenErrorText, toReopenIds } from "../src/lokkal/reopen.js";

const s = (id: string, state?: "open" | "to_reopen"): LocalSessionSummary => ({ thread_id: id, cwd: `/work/${id}`, ...(state ? { state } : {}) });

describe("sessions de code à rouvrir", () => {
  it("seules les sessions to_reopen sont marquées, et seulement avec la capacité", () => {
    const list = [s("a", "to_reopen"), s("b", "open"), s("c")];
    expect(toReopenIds(list, true)).toEqual({ a: true });
    expect(toReopenIds(list, false)).toEqual({});
  });
  it("l'alerte du registre demande la capacité ET au moins un fil à rouvrir", () => {
    expect(registryAlert("unreadable", { a: true }, true)).toBe(true);
    expect(registryAlert("unreadable", {}, true)).toBe(false);
    expect(registryAlert("unreadable", { a: true }, false)).toBe(false);
    expect(registryAlert("ok", { a: true }, true)).toBe(false);
    expect(registryAlert(undefined, { a: true }, true)).toBe(false);
  });
  it("les échecs de réouverture se disent en mots simples", () => {
    expect(reopenErrorText(new NokkerApiError("x", 403, { error: { message: "x" } }))).toMatch(/no longer allowed/);
    expect(reopenErrorText(new NokkerApiError("x", 401, { error: { message: "x" } }))).toMatch(/Session expired/);
    expect(reopenErrorText(new NokkerApiError("x", 500, { error: { message: "x" } }))).toMatch(/could not be reopened/);
  });
});
