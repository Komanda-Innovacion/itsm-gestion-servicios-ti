import { describe, expect, it } from "vite-plus/test";
import {
  CUSTOMER_EXPERIENCE_FILTROS_INICIALES,
  type CustomerExperienceFilterState,
  type CustomerExperienceTrendPoint,
} from "@/types/customerExperience";
import {
  contarCriticos,
  contarDiasConDatos,
  contarFiltrosActivos,
  formatearMoneda,
  formatearMTTR,
  formatearPorcentaje,
  formatearRangoCompacto,
  formatearScore,
  formatearTituloOracion,
} from "@/components/intelligence-dashboard/intelligenceFormat";
import type { CustomerExperienceRiskTicket } from "@/types/customerExperience";

function filtros(parcial: Partial<CustomerExperienceFilterState>): CustomerExperienceFilterState {
  return { ...CUSTOMER_EXPERIENCE_FILTROS_INICIALES, ...parcial };
}

function punto(
  parcial: Partial<CustomerExperienceTrendPoint> = {},
): CustomerExperienceTrendPoint {
  return {
    bucket: "2026-12-01",
    eligible_customer: 10,
    analyzed_customer: 5,
    positive: 2,
    neutral: 1,
    negative: 1,
    mixed: 1,
    undetermined: 0,
    avg_sentiment_score: 60,
    high_frustration: 1,
    eligible_agent: 5,
    analyzed_agent: 4,
    avg_clarity: 70,
    avg_empathy: 70,
    avg_professionalism: 70,
    avg_resolution_orientation: 70,
    avg_next_steps_clarity: 60,
    ...parcial,
  };
}

describe("formateadores de Komanda Intelligence", () => {
  it("cuenta solo filtros de experiencia activos y excluye el periodo", () => {
    expect(contarFiltrosActivos(filtros({ periodDays: 90 }))).toBe(0);
    expect(
      contarFiltrosActivos(
        filtros({ clientId: "c-1", channel: "whatsapp", sentiment: "negative", periodDays: 7 }),
      ),
    ).toBe(3);
  });

  it("formatea el rango del periodo como 1 dic – 31 dic 2026", () => {
    const desde = new Date(2026, 11, 1, 0, 0, 0).toISOString();
    const hasta = new Date(2026, 11, 31, 23, 59, 59).toISOString();
    expect(formatearRangoCompacto(desde, hasta)).toBe("1 dic – 31 dic 2026");
  });

  it("formatea porcentajes, score y MTTR sin valores inventados", () => {
    expect(formatearPorcentaje(59.14)).toBe("59.1%");
    expect(formatearPorcentaje(100)).toBe("100%");
    expect(formatearPorcentaje(null)).toBe("—");
    expect(formatearScore(48.3)).toBe("48.3");
    expect(formatearScore(undefined)).toBe("—");
    expect(formatearMTTR(537)).toBe("8h 57m");
    expect(formatearMTTR(45)).toBe("45m");
    expect(formatearMTTR(null)).toBe("—");
    expect(formatearMoneda(486420)).toContain("486,420");
    expect(formatearMoneda(null)).toBe("—");
  });

  it("cuenta días con análisis y score válido para decidir si hay serie", () => {
    const trends = [
      punto({ bucket: "2026-12-01" }),
      punto({ bucket: "2026-12-02", analyzed_customer: 0, avg_sentiment_score: null }),
      punto({ bucket: "2026-12-03" }),
      punto({ bucket: "2026-12-04", avg_sentiment_score: null }),
    ];
    expect(contarDiasConDatos(trends)).toBe(2);
  });

  it("normaliza títulos de ticket a formato oración sin destruir acrónimos", () => {
    expect(formatearTituloOracion("SIN ACCESO AL VPN DE LA SUCURSAL")).toBe(
      "Sin acceso al VPN de la sucursal",
    );
    expect(formatearTituloOracion("Error Al Timbrar Nómina Del Periodo")).toBe(
      "Error al timbrar nómina del periodo",
    );
    expect(formatearTituloOracion("Sin acceso al sistema de facturación desde sucursal Rey Nayar")).toBe(
      "Sin acceso al sistema de facturación desde sucursal Rey Nayar",
    );
    expect(formatearTituloOracion("error al conectar impresora")).toBe(
      "Error al conectar impresora",
    );
  });

  it("cuenta tickets críticos de la lista de riesgo", () => {
    const tickets = [
      { risk_level: "critical" },
      { risk_level: "high" },
      { risk_level: "critical" },
    ] as CustomerExperienceRiskTicket[];
    expect(contarCriticos(tickets)).toBe(2);
  });
});
