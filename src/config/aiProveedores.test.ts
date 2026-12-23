import { describe, expect, it } from "vite-plus/test";
import {
  esProveedorIA,
  PROVEEDORES_EMBEDDING,
  PROVEEDORES_IA,
  PROVEEDOR_POR_ID,
} from "./aiProveedores";

describe("catálogo de proveedores IA", () => {
  it("incluye OpenAI, Anthropic y OpenRouter con modelo por defecto", () => {
    expect(PROVEEDORES_IA.map((p) => p.id)).toEqual(["openai", "anthropic", "openrouter"]);
    for (const proveedor of PROVEEDORES_IA) {
      expect(proveedor.modeloDefault.trim().length).toBeGreaterThan(0);
      expect(proveedor.modelos.length).toBeGreaterThan(0);
      expect(PROVEEDOR_POR_ID[proveedor.id]).toBe(proveedor);
    }
  });

  it("valida ids y excluye a Anthropic de embeddings", () => {
    expect(esProveedorIA("anthropic")).toBe(true);
    expect(esProveedorIA("otro")).toBe(false);
    expect(PROVEEDORES_EMBEDDING.map((p) => p.id)).toEqual(["openai", "openrouter"]);
  });
});
