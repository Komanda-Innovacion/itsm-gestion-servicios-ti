import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { calcularEvolucion } from "../src/components/intelligence-dashboard/TicketSentimentTimeline";
import {
  EVOLUTION_LABEL,
  type CustomerExperienceTimelineItem,
} from "../src/types/customerExperience";

const RAIZ = process.cwd();
const MIGRACION = readFileSync(
  join(RAIZ, "supabase/migrations/20261231225000_customer_experience_baseline_evolution.sql"),
  "utf-8",
);
const TIMELINE = readFileSync(
  join(RAIZ, "src/components/intelligence-dashboard/TicketSentimentTimeline.tsx"),
  "utf-8",
);

function interaccion(
  overrides: Partial<CustomerExperienceTimelineItem>,
): CustomerExperienceTimelineItem {
  return {
    interaction_id: "int-1",
    ticket_id: "ticket-1",
    channel: "manual",
    source_type: "ticket_comment",
    source_id: "src-1",
    speaker_role: "customer",
    occurred_at: "2026-12-31T10:00:00.000Z",
    processing_status: "completed",
    analysis_id: "analysis-1",
    sentiment: "neutral",
    sentiment_score: 50,
    frustration_level: null,
    urgency_level: null,
    experience_risk: null,
    intent: null,
    customer_effort: null,
    clarity_score: null,
    empathy_score: null,
    professionalism_score: null,
    resolution_orientation_score: null,
    next_steps_clarity_score: null,
    follow_up_commitment: null,
    solution_perception: null,
    topics: null,
    evidence: null,
    recommendation: null,
    confidence: null,
    insufficient_evidence: null,
    provider: null,
    model: null,
    prompt_version: null,
    schema_version: null,
    analyzed_at: null,
    ...overrides,
  };
}

describe("Evolución Línea base — tickets con una sola interacción de cliente", () => {
  it("clasifica 0 scores como indeterminate y 1 score como baseline", () => {
    expect(calcularEvolucion([])).toBe("indeterminate");
    expect(
      calcularEvolucion([
        interaccion({ analysis_id: null, sentiment_score: null }),
      ]),
    ).toBe("indeterminate");
    expect(
      calcularEvolucion([
        interaccion({ analysis_id: null, sentiment_score: null }),
        interaccion({
          interaction_id: "int-2",
          analysis_id: "analysis-2",
          speaker_role: "agent",
          sentiment_score: 80,
          occurred_at: "2026-12-31T11:00:00.000Z",
        }),
      ]),
    ).toBe("indeterminate");
    expect(calcularEvolucion([interaccion({})])).toBe("baseline");
  });

  it("conserva mejora, estabilidad y deterioro con 2 o más scores", () => {
    const primero = interaccion({ occurred_at: "2026-12-31T10:00:00.000Z", sentiment_score: 40 });
    const segundo = interaccion({
      interaction_id: "int-2",
      analysis_id: "analysis-2",
      occurred_at: "2026-12-31T11:00:00.000Z",
      sentiment_score: 58,
    });
    expect(calcularEvolucion([primero, segundo])).toBe("improving");
    expect(calcularEvolucion([primero, { ...segundo, sentiment_score: 20 }])).toBe(
      "deteriorating",
    );
    expect(calcularEvolucion([primero, { ...segundo, sentiment_score: 45 }])).toBe("stable");
  });

  it("expone etiquetas en español para baseline e indeterminate", () => {
    expect(EVOLUTION_LABEL.baseline).toBe("Línea base");
    expect(EVOLUTION_LABEL.indeterminate).toBe("Sin datos suficientes");
  });

  it("la UI muestra sentimiento inicial y explicación cuando es línea base", () => {
    expect(TIMELINE).toContain("Sentimiento inicial:");
    expect(TIMELINE).toContain("Solo hay una interacción del cliente analizada");
  });

  it("la RPC devuelve baseline solo con exactamente 1 score de cliente", () => {
    expect(MIGRACION).toMatch(
      /WHEN COALESCE\(sc\.total, 0\) = 1\s+AND sc\.first_score IS NOT NULL\s+THEN 'baseline'/,
    );
    expect(MIGRACION).toContain("WHEN COALESCE(sc.total, 0) < 2");
    expect(MIGRACION).toContain("THEN 'indeterminate'");
    expect(MIGRACION).not.toContain("20261229180000");
    expect(MIGRACION).toContain("SECURITY INVOKER");
    expect(MIGRACION).toContain("SET search_path = pg_catalog, public");
    expect(MIGRACION).toContain("NOTIFY pgrst, 'reload schema';");
  });
});
