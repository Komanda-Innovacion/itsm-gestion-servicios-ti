import { describe, expect, it } from "vite-plus/test";
import { construirRespuestaCopilotoSinIA } from "../supabase/functions/_shared/customer-experience.ts";

const PERIODO = {
  from: "2026-12-01T00:00:00.000Z",
  to: "2026-12-29T23:59:59.999Z",
};

const OVERVIEW_SINTETICO = {
  coverage: {
    customer: { eligible: 10, analyzed: 8, coverage_pct: 80 },
    agent: { eligible: 4, analyzed: 4, coverage_pct: 100 },
  },
  customer_sentiment: {
    analyzed: 8,
    distribution: {
      positive: 2,
      neutral: 3,
      negative: 2,
      mixed: 1,
      undetermined: 0,
    },
    avg_sentiment_score: 58.5,
    high_frustration: 2,
  },
  experience: {
    risky_tickets: 3,
    clients_at_risk: 2,
    closed_without_confirmation: 1,
    unanswered_conversations: 2,
    tickets_with_evolution: 2,
    tickets_improving: 1,
    tickets_deteriorating: 1,
    alerts_new: 2,
    alerts_open: 3,
  },
};

describe("construirRespuestaCopilotoSinIA", () => {
  it("resume métricas deterministas sin marcar la respuesta como generada por IA", () => {
    const respuesta = construirRespuestaCopilotoSinIA({
      periodo: PERIODO,
      overview: OVERVIEW_SINTETICO,
      ticketsRiesgo: [
        {
          ticket_id: "t1",
          ticket_number: "TCK-000001",
          risk_level: "critical",
          ticket_status: "abierto",
          risk_reasons: ["Frustración alta"],
        },
        {
          ticket_id: "t2",
          ticket_number: "TCK-000002",
          risk_level: "high",
          ticket_status: "abierto",
          risk_reasons: ["Sentimiento negativo"],
        },
      ],
      alertas: [
        { id: "a1", ticket_id: "t1", status: "new", severity: "critical" },
        { id: "a2", ticket_id: "t2", status: "resolved", severity: "medium" },
      ],
      evidencia: [
        {
          tipo: "ticket",
          id: "t1",
          referencia: "TCK-000001",
          detalle: "Frustración alta",
        },
      ],
    });

    expect(respuesta.respondido_por_ia).toBe(false);
    expect(respuesta.periodo).toEqual(PERIODO);
    expect(respuesta.registros_utilizados).toEqual({
      interacciones_elegibles: 14,
      interacciones_analizadas: 12,
      cobertura_cliente_pct: 80,
      cobertura_agente_pct: 100,
      tickets_riesgo_mostrados: 2,
      alertas_mostradas: 2,
    });
    expect(respuesta.respuesta).toContain("12 de 14 interacciones elegibles analizadas");
    expect(respuesta.respuesta).toContain("cliente 8/10");
    expect(respuesta.respuesta).toContain("agente 4/4");
    expect(respuesta.respuesta).toContain("Tickets en riesgo mostrados: TCK-000001, TCK-000002.");
    expect(respuesta.respuesta).toContain("Alertas mostradas: 2; abiertas en el feed: 1.");
    expect(respuesta.evidencia).toHaveLength(1);
    expect(respuesta.limitaciones[0]).toContain("IA de experiencia deshabilitada");
    expect(respuesta.limitaciones.some((l) => l.includes("Cobertura parcial"))).toBe(true);
  });

  it("no reporta cobertura parcial cuando ambos roles tienen 100% y no hay datos en riesgo", () => {
    const respuesta = construirRespuestaCopilotoSinIA({
      periodo: PERIODO,
      overview: {
        coverage: {
          customer: { eligible: 1, analyzed: 1, coverage_pct: 100 },
          agent: { eligible: 1, analyzed: 1, coverage_pct: 100 },
        },
        customer_sentiment: {
          analyzed: 1,
          distribution: { positive: 1, neutral: 0, negative: 0, mixed: 0, undetermined: 0 },
          high_frustration: 0,
        },
        experience: {
          risky_tickets: 0,
          clients_at_risk: 0,
          tickets_deteriorating: 0,
          unanswered_conversations: 0,
        },
      },
      ticketsRiesgo: [],
      alertas: [],
      evidencia: [],
    });

    expect(respuesta.respuesta).toContain("2 de 2 interacciones elegibles analizadas");
    expect(respuesta.respuesta).not.toContain("Tickets en riesgo mostrados");
    expect(respuesta.limitaciones.filter((l) => l.includes("Cobertura parcial"))).toHaveLength(0);
    expect(respuesta.evidencia).toEqual([]);
  });

  it("tolera métricas ausentes o no numéricas sin inventar valores", () => {
    const respuesta = construirRespuestaCopilotoSinIA({
      periodo: PERIODO,
      overview: {},
      ticketsRiesgo: [],
      alertas: [],
      evidencia: [],
    });

    expect(respuesta.registros_utilizados.interacciones_elegibles).toBe(0);
    expect(respuesta.registros_utilizados.interacciones_analizadas).toBe(0);
    expect(respuesta.registros_utilizados.cobertura_cliente_pct).toBeNull();
    expect(respuesta.respuesta).toContain("0 de 0 interacciones elegibles analizadas");
    expect(respuesta.respuesta).not.toContain("NaN");
    expect(respuesta.respuesta).not.toContain("undefined");
  });
});
