/**
 * Juge de forme pour contract/core-shapes.json : une valeur JSON contre une spécification (clés exigées, clés permises,
 * types évidents). Strict : une clé que le contrat ne connaît pas est une faute (c'est ainsi que le mock inventait `url`
 * pour `POST /v1/files/{id}/link` alors que le noyau rend `path`, 06.12).
 */

export type Spec = string | { keys?: Record<string, Spec>; optional?: Record<string, Spec>; items?: Spec };
export type Defs = Record<string, Spec>;

export interface Anchor {
  file: string;
  anchor: string;
  span?: number;
  keys: string[];
}

export interface Route {
  id: string;
  method: string;
  path: string;
  sdk: string | null;
  status?: number;
  at?: string;
  env?: Record<string, string>;
  values?: Record<string, unknown>;
  core: Anchor[];
  response: Spec;
}

export interface Contract {
  core_branch: string;
  verified_against: string;
  definitions: Defs;
  anchors: Record<string, Anchor[]>;
  routes: Route[];
}

const kindOf = (v: unknown): string => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);

function resolve(spec: Spec, defs: Defs): Spec {
  if (typeof spec === "string" && spec.startsWith("#")) {
    const d = defs[spec.slice(1)];
    if (d === undefined) throw new Error(`définition inconnue : ${spec}`);
    return resolve(d, defs);
  }
  return spec;
}

/** Fautes de forme de `v` contre `spec` (liste vide : conforme). */
export function checkShape(v: unknown, spec: Spec, defs: Defs, at = "$"): string[] {
  const s = resolve(spec, defs);
  if (typeof s === "string") {
    if (s === "any") return [];
    const allowed = s.split("|");
    return allowed.includes(kindOf(v)) ? [] : [`${at} : ${kindOf(v)} au lieu de ${s}`];
  }
  if (s.items !== undefined) {
    if (!Array.isArray(v)) return [`${at} : ${kindOf(v)} au lieu d'une liste`];
    return v.flatMap((x, i) => checkShape(x, s.items!, defs, `${at}[${i}]`));
  }
  if (kindOf(v) !== "object") return [`${at} : ${kindOf(v)} au lieu d'un objet`];
  const o = v as Record<string, unknown>;
  const req = s.keys ?? {};
  const opt = s.optional ?? {};
  const out: string[] = [];
  for (const k of Object.keys(req)) {
    if (!(k in o)) out.push(`${at}.${k} : absente (le noyau la rend)`);
    else out.push(...checkShape(o[k], req[k]!, defs, `${at}.${k}`));
  }
  for (const k of Object.keys(o)) {
    if (k in req) continue;
    if (k in opt) out.push(...checkShape(o[k], opt[k]!, defs, `${at}.${k}`));
    else out.push(`${at}.${k} : inconnue du noyau (clé inventée par le mock ?)`);
  }
  return out;
}

/** Clés de premier niveau d'une réponse (celles d'un élément pour une liste) et les définitions qu'elle traverse. */
export function topKeys(spec: Spec, defs: Defs): { keys: string[]; via: string[] } {
  const via: string[] = [];
  let s: Spec = spec;
  for (;;) {
    if (typeof s === "string" && s.startsWith("#")) {
      via.push(s.slice(1));
      s = defs[s.slice(1)]!;
      continue;
    }
    if (typeof s === "object" && s.items !== undefined) {
      s = s.items;
      continue;
    }
    break;
  }
  return { keys: typeof s === "object" ? [...Object.keys(s.keys ?? {}), ...Object.keys(s.optional ?? {})] : [], via };
}

/** Fautes d'une ancre contre la source du noyau : ligne introuvable, ou clé annoncée absente de la fenêtre. */
export function checkAnchor(source: string, a: Anchor): string[] {
  const lines = source.split("\n");
  const i = lines.findIndex((l) => l.includes(a.anchor));
  if (i < 0) return [`${a.file} : ancre introuvable « ${a.anchor.trim().slice(0, 90)} » (le noyau a changé : relire et mettre à jour le contrat)`];
  const win = lines.slice(i, i + 1 + (a.span ?? 0)).join("\n");
  return a.keys.filter((k) => !win.includes(`"${k}"`) && !win.includes(`${k}=`)).map((k) => `${a.file}:${i + 1} : clé « ${k} » absente de la fenêtre de l'ancre`);
}

/** Valeur à un chemin pointé (`error.code`). */
export function pick(v: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), v);
}
