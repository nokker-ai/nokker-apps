import { afterEach, describe, expect, it } from "vitest";
import { NokkerApiError, NokkerClient } from "@nokker-apps/sdk";
import { startMockServer, type MockServerHandle } from "../src/index.js";

let mock: MockServerHandle;
afterEach(async () => {
  await mock.close();
});
const code = async (p: Promise<unknown>): Promise<string | number> => {
  try {
    await p;
    return "ok";
  } catch (e) {
    if (!(e instanceof NokkerApiError)) throw e;
    return (e.body as { error?: { code?: string } } | undefined)?.error?.code ?? e.status;
  }
};

/** Une machine liée au compte (flux /link : demande posée par la machine, approuvée par le compte). */
async function linked(c: NokkerClient): Promise<{ machine_id: string; host: string }> {
  const r = await fetch(`${mock.url}/v1/dev/link-mock`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ machine: "Atelier" }) });
  const { user_code } = (await r.json()) as { user_code: string };
  const ok = await c.decideLink(user_code, "approve");
  return { machine_id: ok.machine_id!, host: ok.host! };
}

describe("Ma machine — nom de la passerelle (GATEWAY.md §4.1)", () => {
  it("la liste dit en ligne, l'adresse et si le nom est celui par défaut ; le renommage change l'adresse", async () => {
    mock = await startMockServer({ speed: 0.01 });
    const c = new NokkerClient({ baseUrl: mock.url });
    await c.demoSessionMockExtension();
    const l = await linked(c);
    const m = (await c.listMachines()).machines.find((x) => x.machine_id === l.machine_id)!;
    expect(m.url).toBe(`https://${m.host}`);
    expect(m.name_is_default).toBe(true);
    const r = await c.renameMachine(m.machine_id, "Atelier-Nord");
    expect(r).toMatchObject({ name: "atelier-nord", url: "https://atelier-nord.gw.example.test", previous_host: m.host });
    expect((await c.listMachines()).machines.find((x) => x.machine_id === m.machine_id)).toMatchObject({ name: "atelier-nord", name_is_default: false });
  });

  it("nom invalide, réservé, inconnu : refus clairs ; 6e renommage du jour : 429", async () => {
    mock = await startMockServer({ speed: 0.01 });
    const c = new NokkerClient({ baseUrl: mock.url });
    await c.demoSessionMockExtension();
    const m = await linked(c);
    for (const bad of ["ab", "-abc", "abc-", "a--b", "avec espace", "é-nom", "x".repeat(31)]) expect(await code(c.renameMachine(m.machine_id, bad)), bad).toBe("name_invalid");
    for (const reserved of ["admin", "support", "nokker-home"]) expect(await code(c.renameMachine(m.machine_id, reserved)), reserved).toBe("name_reserved");
    expect(await code(c.renameMachine("mc_inconnue", "valide-ok"))).toBe("not_found");
    for (let i = 0; i < 5; i++) expect(await code(c.renameMachine(m.machine_id, `nom-valide-${i}`))).toBe("ok");
    expect(await code(c.renameMachine(m.machine_id, "nom-valide-9"))).toBe("rate");
  });
});
