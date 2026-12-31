import { describe, expect, it } from "vite-plus/test";
import { repairBrokenSpanishEncoding } from "../src/utils/repairSpanishEncoding.ts";

describe("repairBrokenSpanishEncoding", () => {
  it("no altera textos limpios y devuelve la misma referencia", () => {
    const limpio = "Buenos días, revisaremos la solicitud.";
    expect(repairBrokenSpanishEncoding(limpio)).toBe(limpio);
  });

  it("repara palabras frecuentes y conserva mayúscula inicial", () => {
    const roto =
      "Buenos d\uFFFDas, podr\uFFFDan confirmar el env\uFFFDo? Tambi\uFFFDn necesito el a\uFFFDo y as\uFFFD lo damos por terminado. D\uFFFDas.";
    expect(repairBrokenSpanishEncoding(roto)).toBe(
      "Buenos días, podrían confirmar el envío? También necesito el año y así lo damos por terminado. Días.",
    );
  });

  it("repara variantes, plurales y sufijos -ción / -sión", () => {
    const roto =
      "D\uFFFDa uno y a\uFFFDos: informaci\uFFFDn de facturaci\uFFFDn, atenci\uFFFDn, soluci\uFFFDn, cancelaci\uFFFDn y discusi\uFFFDn. Aqu\uFFFD.";
    const reparado = repairBrokenSpanishEncoding(roto);
    expect(reparado).toContain("Día uno y años:");
    expect(reparado).toContain("información de facturación");
    expect(reparado).toContain("atención");
    expect(reparado).toContain("solución");
    expect(reparado).toContain("discusión");
    expect(reparado).toContain("Aquí");
  });

  it("conserva mayúscula en sufijos dentro de palabras capitalizadas", () => {
    expect(repairBrokenSpanishEncoding("Informaci\uFFFDn")).toBe("Información");
    expect(repairBrokenSpanishEncoding("Soluci\uFFFDn")).toBe("Solución");
  });
});
