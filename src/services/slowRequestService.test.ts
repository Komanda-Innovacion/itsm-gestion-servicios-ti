import { describe, it, expect } from "vite-plus/test";
import { calcularEstadisticasLatencias, type FilaPeticionLenta } from "./slowRequestService";

function fila(parcial: Partial<FilaPeticionLenta>): FilaPeticionLenta {
  return {
    id: parcial.id ?? "1",
    trace_id: null,
    span_id: null,
    operation: parcial.operation ?? "tickets",
    source: parcial.source ?? "frontend",
    http_method: "GET",
    http_url: parcial.http_url ?? null,
    http_status_code: parcial.http_status_code ?? 200,
    duration_ms: parcial.duration_ms ?? 2000,
    threshold_ms: 1500,
    user_id: null,
    route: "/tickets",
    user_agent: null,
    attributes: null,
    created_at: parcial.created_at ?? "2026-01-01T10:15:00.000Z",
    ...parcial,
  };
}

describe("calcularEstadisticasLatencias", () => {
  it("devuelve ceros sin filas", () => {
    const stats = calcularEstadisticasLatencias([]);
    expect(stats.total).toBe(0);
    expect(stats.por_operacion).toEqual([]);
    expect(stats.por_hora).toEqual([]);
  });

  it("calcula KPIs, operaciones y serie por hora", () => {
    const stats = calcularEstadisticasLatencias([
      fila({ id: "1", operation: "tickets", duration_ms: 2000 }),
      fila({ id: "2", operation: "tickets", duration_ms: 4000, http_status_code: 500 }),
      fila({
        id: "3",
        operation: "rpc:stats",
        duration_ms: 6000,
        created_at: "2026-01-01T11:05:00.000Z",
      }),
    ]);

    expect(stats.total).toBe(3);
    expect(stats.avg_ms).toBe(4000);
    expect(stats.p50_ms).toBe(4000);
    expect(stats.p95_ms).toBe(5800);
    expect(stats.max_ms).toBe(6000);
    expect(stats.errores).toBe(1);
    expect(stats.por_operacion[0]).toMatchObject({ operation: "tickets", total: 2 });
    expect(stats.por_hora).toHaveLength(2);
    expect(stats.por_hora[0]).toMatchObject({
      hora: "2026-01-01T10:00:00.000Z",
      total: 2,
      avg_ms: 3000,
      max_ms: 4000,
    });
  });
});
