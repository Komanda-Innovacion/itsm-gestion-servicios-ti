import { describe, expect, it } from "vite-plus/test";
import {
  THEME,
  attentionBox,
  barRow,
  ctaButton,
  panel,
  reportHeader,
  sentenceCaseTicketTitle,
} from "../supabase/functions/_shared/report-email";

describe("report-email", () => {
  it("normaliza títulos de tickets a formato oración", () => {
    expect(sentenceCaseTicketTitle("Re: FORMA DE PAGO CON TECLADO")).toBe(
      "Forma de pago con teclado",
    );
    expect(sentenceCaseTicketTitle("RE: RE: IMPRESORA SIN TÓNER")).toBe(
      "Impresora sin tóner",
    );
    expect(sentenceCaseTicketTitle("VPN no responde en sucursal norte")).toBe(
      "VPN no responde en sucursal norte",
    );
    expect(sentenceCaseTicketTitle("")).toBe("Sin título");
  });

  it("usa la paleta Índigo Komanda en los constructores del correo", () => {
    expect(THEME.INDIGO).toBe("#4F46E5");
    expect(ctaButton("https://ejemplo.com/estadisticas", "Ver estadísticas")).toContain(
      "#4F46E5",
    );
    expect(reportHeader("KOMANDA · ITSM", "Reporte mensual", "Resumen")).toContain(
      "#4F46E5",
    );
    expect(panel("Título", "5", "Subtítulo", "Contenido")).toContain("#4F46E5");
    expect(barRow("Categoría", 3, 5, THEME.INDIGO)).toContain("#4F46E5");
    expect(attentionBox(["Algo requiere atención"])).toContain("Requiere atención");
    expect(attentionBox([])).toBe("");
  });

  it("no incluye cian ni azul genérico en la plantilla", () => {
    const html = [
      ctaButton("https://ejemplo.com", "Ver"),
      reportHeader("KOMANDA · ITSM", "Reporte", "Veredicto"),
      panel("Título", "1", "Sub", barRow("A", 1, 2, THEME.INDIGO)),
    ].join("\n");
    expect(html).not.toContain("36c5f0");
    expect(html).not.toContain("#2563EB");
    expect(html).not.toContain("#3b82f6");
    expect(html).not.toContain("cian");
  });
});
