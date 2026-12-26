/**
 * Rendu sobre (« lite ») : sans carte graphique (VM, vieux portable, Chromebook, Chrome sans GPU) le navigateur dessine tout
 * au processeur, et les animations de fond (verre liquide, lueurs) re-rastérisent de grands calques à chaque image : 1 à
 * 2 images par seconde, des clics qui mettent des dizaines de secondes. `html.nk-lite` éteint ce qui coûte (animations,
 * flou de fond, will-change) sans toucher à la mise en page ; l'interface reste la même, immobile.
 *
 * Déclenché par : le rendu logiciel détecté (WebGL « SwiftShader », « llvmpipe »… ou pas de WebGL du tout) ; ou une
 * cadence mesurée au démarrage sous `LITE_FPS`. Interrupteur sans rebuild : `?lite=1` (forcé) / `?lite=0` (jamais) /
 * `?lite=reset`, mémorisé dans ce navigateur (localStorage).
 */
import { measureFps } from "../glass/glass.js";
import { LITE_CLASS } from "./liteState.js";

export { LITE_CLASS, isLite } from "./liteState.js";
export const LITE_STORAGE_KEY = "nokker.web.lite";
/** Sous cette cadence médiane (images/s) mesurée au démarrage, on passe en rendu sobre. */
export const LITE_FPS = 30;
const SOFTWARE = /swiftshader|llvmpipe|softpipe|lavapipe|mesa offscreen|microsoft basic render|software/i;

export type LiteReason = "forced" | "software" | "slow";

/** Le nom du rendu graphique est-il celui d'un rendu logiciel ? */
export function isSoftwareRenderer(renderer: string | null | undefined): boolean {
  return !!renderer && SOFTWARE.test(renderer);
}

/** Nom du rendu WebGL (« ANGLE (Google, Vulkan … SwiftShader …) »), `""` si WebGL répond sans le dire, `null` sans WebGL. */
export function webglRenderer(doc: Pick<Document, "createElement"> | undefined = typeof document === "undefined" ? undefined : document): string | null {
  if (!doc) return null;
  try {
    const gl = (doc.createElement("canvas") as HTMLCanvasElement).getContext("webgl", { failIfMajorPerformanceCaveat: false }) as WebGLRenderingContext | null;
    if (!gl) return null;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? "") : String(gl.getParameter(gl.RENDERER) ?? "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return name;
  } catch {
    return null;
  }
}

/** `?lite=1|0|reset` : mémorisé, comme `?glass=`. */
export function applyLiteUrlSwitch(search: string, store: Pick<Storage, "setItem" | "removeItem">): void {
  const v = new URLSearchParams(search).get("lite");
  if (v === "1" || v === "on") store.setItem(LITE_STORAGE_KEY, "1");
  else if (v === "0" || v === "off") store.setItem(LITE_STORAGE_KEY, "0");
  else if (v === "reset") store.removeItem(LITE_STORAGE_KEY);
}

/** Décision de DÉPART (avant toute mesure) : `"forced"` / `"software"` / `null` (pas lite) / `"off"` (jamais, demandé). */
export function liteStart(stored: string | null | undefined, renderer: string | null): LiteReason | "off" | null {
  if (stored === "0") return "off";
  if (stored === "1") return "forced";
  // Pas de WebGL du tout : même famille de machines (pas d'accélération) ; mais un navigateur sans WebGL sur un vrai GPU est
  // rare, et la mesure de cadence départage : on ne conclut que sur un nom de rendu logiciel.
  return isSoftwareRenderer(renderer) ? "software" : null;
}

function apply(root: HTMLElement, reason: LiteReason): void {
  root.classList.add(LITE_CLASS);
  root.setAttribute("data-lite", reason);
}

/** Pose `nk-lite` sur <html> si besoin ; la partie logicielle est immédiate, la mesure de cadence vient ensuite. */
export async function installLite(root: HTMLElement = document.documentElement): Promise<LiteReason | null> {
  let stored: string | null = null;
  try {
    applyLiteUrlSwitch(location.search, localStorage);
    stored = localStorage.getItem(LITE_STORAGE_KEY);
  } catch {
    /* stockage indisponible : on décide sans */
  }
  const start = liteStart(stored, webglRenderer());
  if (start === "off") return null;
  if (start) {
    apply(root, start);
    return start;
  }
  const q = new URLSearchParams(location.search).get("litefps");
  const fps = await measureFps(45, 400, q === null ? undefined : Number(q));
  if (fps > 0 && fps < LITE_FPS) {
    apply(root, "slow");
    return "slow";
  }
  return null;
}
