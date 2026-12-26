import { describe, expect, it } from "vitest";
import { LITE_STORAGE_KEY, applyLiteUrlSwitch, isSoftwareRenderer, liteStart, webglRenderer } from "../src/visual/lite.js";

describe("rendu sobre (sans carte graphique)", () => {
  it("reconnaît un rendu logiciel par le nom du rendu WebGL", () => {
    for (const r of [
      "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)",
      "llvmpipe (LLVM 15.0.7, 256 bits)",
      "Mesa Offscreen",
      "Microsoft Basic Render Driver",
      "Google SwiftShader",
    ])
      expect(isSoftwareRenderer(r), r).toBe(true);
    for (const r of ["ANGLE (NVIDIA, NVIDIA GeForce RTX 3090 Direct3D11 vs_5_0 ps_5_0)", "Apple M2", "Adreno (TM) 740", "Intel(R) Iris(R) Xe Graphics", "", null, undefined])
      expect(isSoftwareRenderer(r as string), String(r)).toBe(false);
  });

  it("décision de départ : demandé > logiciel > rien", () => {
    expect(liteStart("0", "llvmpipe")).toBe("off"); // jamais, même sur un rendu logiciel
    expect(liteStart("1", "Apple M2")).toBe("forced");
    expect(liteStart(null, "llvmpipe (LLVM 15)")).toBe("software");
    expect(liteStart(null, "Apple M2")).toBeNull();
    expect(liteStart(null, null)).toBeNull(); // pas de WebGL : la mesure de cadence départage
  });

  it("interrupteur d'adresse ?lite=", () => {
    const m = new Map<string, string>();
    const store = { setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
    applyLiteUrlSwitch("?lite=1", store);
    expect(m.get(LITE_STORAGE_KEY)).toBe("1");
    applyLiteUrlSwitch("?lite=0", store);
    expect(m.get(LITE_STORAGE_KEY)).toBe("0");
    applyLiteUrlSwitch("?lite=reset", store);
    expect(m.has(LITE_STORAGE_KEY)).toBe(false);
    applyLiteUrlSwitch("?autre=1", store);
    expect(m.size).toBe(0);
  });

  it("webglRenderer : nom lu, absence de WebGL, erreur", () => {
    const doc = (gl: unknown) => ({ createElement: () => ({ getContext: () => gl }) }) as never;
    const ctx = { getExtension: (n: string) => (n === "WEBGL_debug_renderer_info" ? { UNMASKED_RENDERER_WEBGL: 37446 } : null), getParameter: () => "llvmpipe (LLVM 15)", RENDERER: 7937 };
    expect(webglRenderer(doc(ctx))).toBe("llvmpipe (LLVM 15)");
    expect(webglRenderer(doc(null))).toBeNull();
    expect(webglRenderer({ createElement: () => { throw new Error("x"); } } as never)).toBeNull();
    expect(webglRenderer(undefined)).toBeNull();
  });
});
