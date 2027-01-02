import { describe, expect, it } from "vite-plus/test";
import {
  THEME,
  agingSection,
  attentionBox,
  barRow,
  buildPulseCells,
  ctaButton,
  executiveSummaryBlock,
  overdueSection,
  panel,
  periodComparisonPanel,
  pulseGrid,
  renderExecutiveReport,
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

  it("arma el pulso operativo 2x2 con las métricas ejecutivas", () => {
    const cells = buildPulseCells({
      ticketsCreated: 12,
      ticketsResolved: 9,
      prevTicketsCreated: 10,
      prevTicketsResolved: 8,
      backlog: 4,
      backlogDelta: -2,
      slaResp: "91%",
      slaRes: "88%",
      mtta: "25 min",
      mttr: "4 h",
      firstResponseCount: 10,
    });
    expect(cells.map((cell) => cell.label)).toEqual([
      "Tickets",
      "Backlog al cierre",
      "Cumplimiento SLA",
      "Tiempos promedio",
    ]);
    expect(cells[0].value).toBe("12 creados · 9 resueltos");
    expect(cells[1].value).toBe("4");
    expect(cells[1].meta).toContain("vs periodo anterior");
    expect(cells[2].value).toBe("91% resp · 88% res");
    expect(cells[3].value).toBe("MTTA 25 min · MTTR 4 h");
    const html = pulseGrid(cells);
    expect(html).toContain("Pulso operativo");
    expect(html).toContain("#4F46E5");
  });

  it("oculta listas vacías de ceros en backlog y vencidos", () => {
    const agingCero = agingSection(0, "—", "<table>filas</table>");
    expect(agingCero).toContain("Operación al corriente: 0 tickets pendientes ✓");
    expect(agingCero).not.toContain("filas");

    const vencidosCero = overdueSection(0, "<table>filas</table>");
    expect(vencidosCero).toContain("0 tickets vencidos por SLA");
    expect(vencidosCero).not.toContain("filas");
    expect(vencidosCero).not.toContain("Top 5");

    expect(agingSection(3, "2 d", "<table>filas</table>")).toContain("Antigüedad de pendientes");
    expect(overdueSection(2, "<table>filas</table>")).toContain("Tickets vencidos por SLA");
  });

  it("compara creados y resueltos por concepto sin sumar movimientos", () => {
    const html = periodComparisonPanel("Semana actual vs pasada", "Comparativa", [
      { label: "Tickets creados", current: 12, previous: 10, unit: "creados" },
      { label: "Tickets resueltos", current: 9, previous: 8, unit: "resueltos" },
    ]);
    expect(html).toContain("12 creados vs 10 periodo anterior");
    expect(html).toContain("9 resueltos vs 8 periodo anterior");
    expect(html).not.toContain("movimientos");
    expect(html).toContain("#4F46E5");
  });

  it("genera un documento ejecutivo único con resumen, alerta y CTA índigo", () => {
    const html = renderExecutiveReport({
      title: "Resumen semanal · 5 oct 2026 al 11 oct 2026",
      verdict: "Veredicto",
      preheader: "Preheader",
      summaryHtml: executiveSummaryBlock("80%", "Resumen del periodo"),
      attention: ["1 ticket vencido"],
      pulse: buildPulseCells({
        ticketsCreated: 1,
        ticketsResolved: 1,
        backlog: 0,
        backlogDelta: 0,
        slaResp: "100%",
        slaRes: "100%",
        mtta: "10 min",
        mttr: "1 h",
      }),
      sectionsHtml: agingSection(0, "—"),
      ctaHref: "https://ejemplo.com/estadisticas",
      footer: "Correo automático",
    });
    expect(html).toContain("KOMANDA · ITSM");
    expect(html).toContain("#4F46E5");
    expect(html).toContain("Requiere atención");
    expect(html).toContain("Operación al corriente: 0 tickets pendientes ✓");
    expect(html).toContain("Ver estadísticas");
    expect(html).not.toContain("#2563EB");
    expect(html).not.toContain("#3b82f6");
    expect(html).not.toContain("36c5f0");

    const sinAlertas = renderExecutiveReport({
      title: "Reporte mensual · octubre 2026",
      verdict: "Veredicto",
      preheader: "Preheader",
      attention: [],
      pulse: [],
      ctaHref: "https://ejemplo.com/estadisticas",
      footer: "Correo automático",
    });
    expect(sinAlertas).not.toContain("Requiere atención");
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
