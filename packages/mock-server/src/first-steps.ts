/**
 * Premiers pas — mock PROVISOIRE de `GET /v1/first-steps` (+ confirm / skip) d'après le message de dev, en attendant le contrat
 * figé. Éteint par défaut (404, comme le noyau drapeau `first_steps` éteint) ; `MOCK_FIRST_STEPS=1` l'allume. Le fil est créé à
 * la demande (id stable), marqué `pinned` / `kind: "first_steps"`. `X-Nokker-Surface: pwa` coche install_app.
 */
import { hasMineConnector } from "./connectors-multi.js";
import type { MockState } from "./state.js";

type Send = (status: number, payload: unknown) => void;
export const FIRST_STEPS_THREAD = "th_7c1efirst01";
type Status = "done" | "todo" | "to_confirm" | "skipped" | "not_for_you";
interface Step { id: string; status: Status; feature: string; screen?: string; action?: string; confirmable?: boolean; variant?: string }

const INITIAL: Step[] = [
  { id: "install_app", status: "to_confirm", feature: "pwa", confirmable: true },
  { id: "telegram", status: "done", feature: "telegram", screen: "account", action: "telegram_link" },
  { id: "strong_device", status: "done", feature: "strong_device", screen: "account", action: "open_screen" },
  { id: "mail", status: "todo", feature: "connectors", screen: "connectors", action: "choose_mail" },
  { id: "calendar", status: "todo", feature: "connectors", screen: "connectors", action: "choose_calendar" },
  { id: "household", status: "todo", feature: "household", screen: "household", action: "open_screen" },
  { id: "first_question", status: "todo", feature: "chat" },
];
const steps = new WeakMap<MockState, Step[]>();

function view(state: MockState, surface: string): unknown {
  const list = steps.get(state)!;
  // Calculé sur l'état réel du compte, comme le noyau : une boîte / un agenda relié ailleurs coche l'étape.
  for (const s of list) {
    if (s.id === "mail" && s.status === "todo" && hasMineConnector(state, "mail")) s.status = "done";
    if (s.id === "calendar" && s.status === "todo" && hasMineConnector(state, "calendar")) s.status = "done";
  }
  // Membre non payeur qui a rejoint un foyer : étape faite par adhésion (`variant: "member"`), comme le noyau (MOCK_FIRST_STEPS_MEMBER=1).
  for (const s of list) {
    if (s.id === "household" && process.env.MOCK_FIRST_STEPS_MEMBER === "1") {
      s.status = "done";
      s.variant = "member";
    }
  }
  if (surface === "pwa") for (const s of list) if (s.id === "install_app" && s.status !== "skipped") s.status = "done";
  const open = list.filter((s) => s.status !== "not_for_you");
  return {
    steps: list.map((s) => ({ ...s })),
    next: open.find((s) => s.status === "todo" || s.status === "to_confirm")?.id ?? null,
    done: open.filter((s) => s.status === "done").length,
    total: open.length,
    thread_id: FIRST_STEPS_THREAD,
  };
}

export function handleFirstSteps(state: MockState, method: string, path: string, surface: string, send: Send): boolean {
  const m = /^\/v1\/first-steps(?:\/([a-z_]+)\/(confirm|skip))?$/.exec(path);
  if (!m) return false;
  if (process.env.MOCK_FIRST_STEPS !== "1") return send(404, { error: { code: "not_found", message: "not found" } }), true;
  if (!steps.has(state)) steps.set(state, INITIAL.map((s) => ({ ...s })));
  state.sortedThreads(); // crée le fil épinglé s'il manque
  if (!m[1]) return method === "GET" ? (send(200, view(state, surface)), true) : (send(405, { error: { code: "method_not_allowed", message: "GET only" } }), true);
  if (method !== "POST") return send(405, { error: { code: "method_not_allowed", message: "POST only" } }), true;
  const s = steps.get(state)!.find((x) => x.id === m[1]);
  if (!s) return send(404, { error: { code: "not_found", message: "unknown step" } }), true;
  if (m[2] === "confirm") {
    if (!s.confirmable) return send(409, { error: { code: "verifiable", message: "verifiable" } }), true;
    s.status = "done";
  } else if (s.status !== "done") s.status = "skipped";
  return send(200, { id: s.id, status: s.status }), true;
}
