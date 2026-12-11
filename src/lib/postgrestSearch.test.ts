import { describe, it, expect } from "vite-plus/test";
import { sanitizeSearchTerm, buildIlikeOrFilter } from "./postgrestSearch";

describe("sanitizeSearchTerm", () => {
  it("recorta espacios y colapsa espacios internos", () => {
    expect(sanitizeSearchTerm("  hola   mundo  ")).toBe("hola mundo");
  });

  it("elimina caracteres especiales de PostgREST", () => {
    expect(sanitizeSearchTerm("a,b(c)d*e%f\\g")).toBe("a b c d e f g");
  });

  it("conserva correo y teléfono", () => {
    expect(sanitizeSearchTerm("maria@empresa.com")).toBe("maria@empresa.com");
    expect(sanitizeSearchTerm("+52 55 1234 5678")).toBe("+52 55 1234 5678");
  });
});

describe("buildIlikeOrFilter", () => {
  it("construye una condición ilike por columna", () => {
    expect(buildIlikeOrFilter("5512", ["full_name", "phone"])).toBe(
      "full_name.ilike.%5512%,phone.ilike.%5512%"
    );
  });

  it("devuelve cadena vacía si el término queda vacío tras sanear", () => {
    expect(buildIlikeOrFilter("%%%", ["full_name"])).toBe("");
    expect(buildIlikeOrFilter("   ", ["full_name"])).toBe("");
  });
});
