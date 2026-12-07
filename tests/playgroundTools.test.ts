/**
 * Pruebas de las herramientas del AI Playground (Fase C + E).
 * Módulo compartido con la Edge Function: mismas reglas, mismos límites.
 */
import { describe, it, expect } from "vite-plus/test";
import {
  herramientaPorNombre,
  herramientasFormatoOpenRouter,
  HERRAMIENTAS_PLAYGROUND,
  DIAS_MAX,
} from "../supabase/functions/_shared/playground-tools.ts";

const resumen = herramientaPorNombre("get_ticket_summary")!;

describe("HERRAMIENTAS_PLAYGROUND (catálogo)", () => {
  it("expondrá todas las herramientas de Fase C y E", () => {
    const nombres = HERRAMIENTAS_PLAYGROUND.map((h) => h.nombre);
    expect(nombres).toContain("get_ticket_summary");
    expect(nombres).toContain("get_ticket_metrics");
    expect(nombres).toContain("get_ticket_trends");
    expect(nombres).toContain("get_branch_ticket_metrics");
    expect(nombres).toContain("get_technician_workload");
    expect(nombres).toContain("get_recurring_incidents");
    expect(nombres).toContain("get_ticket_history");
  });

  it("cada herramienta tiene función RPC asignada", () => {
    for (const h of HERRAMIENTAS_PLAYGROUND) {
      expect(h.funcionRpc).toBeTruthy();
      expect(typeof h.funcionRpc).toBe("string");
    }
  });

  it("el formato OpenRouter lleva herramientas con esquema válido", () => {
    const tools = herramientasFormatoOpenRouter();
    expect(tools.length).toBeGreaterThan(0);
    for (const t of tools) {
      expect(t.type).toBe("function");
      expect(t.function.name).toBeTruthy();
      expect(t.function.parameters.type).toBe("object");
      expect(t.function.parameters.properties).toBeTruthy();
    }
  });
});

describe("validar() de get_ticket_summary", () => {
  it("acepta argumentos válidos y los normaliza", () => {
    const r = resumen.validar({ dias: 30, estado: "abierto" });
    expect(r).toEqual({ ok: true, argumentos: { dias: 30, estado: "abierto" } });
  });

  it("serializa números enteros enviados como texto por el modelo", () => {
    const r = resumen.validar({ dias: "30" });
    expect(r).toEqual({ ok: true, argumentos: { dias: 30 } });
  });

  it("aplica default cuando contexto de estado no existe", () => {
    const r = resumen.validar({ dias: 7 });
    expect(r).toEqual({ ok: true, argumentos: { dias: 7 } });
  });

  it("rechaza ausencia de dias", () => {
    expect(resumen.validar({}).ok).toBe(false);
    expect(resumen.validar({ estado: "abierto" }).ok).toBe(false);
  });

  it("rechaza dias no enteros, negativos, cero o fuera de rango", () => {
    expect(resumen.validar({ dias: -5 }).ok).toBe(false);
    expect(resumen.validar({ dias: 0 }).ok).toBe(false);
    expect(resumen.validar({ dias: 30.5 }).ok).toBe(false);
    expect(resumen.validar({ dias: DIAS_MAX + 1 }).ok).toBe(false);
    expect(resumen.validar({ dias: "treinta" }).ok).toBe(false);
    expect(resumen.validar({ dias: null }).ok).toBe(false);
  });

  it("rechaza estados fuera del enum vigente (sin escalada ni inyección)", () => {
    expect(resumen.validar({ dias: 30, estado: "cerrado" }).ok).toBe(true);
    expect(resumen.validar({ dias: 30, estado: "resuelto" }).ok).toBe(false);
    expect(resumen.validar({ dias: 30, estado: "ADMIN" }).ok).toBe(false);
    expect(resumen.validar({ dias: 30, estado: "cerrado' OR TRUE; SELECT 1" }).ok).toBe(false);
    expect(resumen.validar({ dias: 30, estado: 42 }).ok).toBe(false);
  });

  it("rechaza argumentos que no son objeto", () => {
    expect(resumen.validar(null).ok).toBe(false);
    expect(resumen.validar("dias=30").ok).toBe(false);
    expect(resumen.validar([30]).ok).toBe(false);
  });
});

describe("validar() de get_ticket_history", () => {
  const historial = herramientaPorNombre("get_ticket_history")!;

  it("acepta ticket_number válido", () => {
    const r = historial.validar({ ticket_number: "TCK-000123" });
    expect(r.ok).toBe(true);
  });

  it("acepta ticket_id UUID válido", () => {
    const r = historial.validar({ ticket_id: "61ee02e2-767c-4fc0-9ce8-3c4e48566e31" });
    expect(r.ok).toBe(true);
  });

  it("rechaza ticket_number malformado", () => {
    expect(historial.validar({ ticket_number: "123456" }).ok).toBe(false);
    expect(historial.validar({ ticket_number: "TCK-abc" }).ok).toBe(false);
    expect(historial.validar({ ticket_number: "TCK-12" }).ok).toBe(false);
  });

  it("rechaza ticket_id UUID inválido", () => {
    expect(historial.validar({ ticket_id: "not-a-uuid" }).ok).toBe(false);
  });

  it("requiere al menos un identificador", () => {
    expect(historial.validar({}).ok).toBe(false);
  });

  it("valida incluir_comentarios como booleano", () => {
    expect(historial.validar({ ticket_number: "TCK-000001", incluir_comentarios: "sí" }).ok).toBe(
      false,
    );
    expect(historial.validar({ ticket_number: "TCK-000001", incluir_comentarios: true }).ok).toBe(
      true,
    );
    expect(historial.validar({ ticket_number: "TCK-000001", incluir_comentarios: false }).ok).toBe(
      true,
    );
  });
});

describe("validar() de get_branch_ticket_metrics", () => {
  const ramas = herramientaPorNombre("get_branch_ticket_metrics")!;

  it("acepta UUID de unidad válido", () => {
    const r = ramas.validar({
      dias: 30,
      unidad_negocio_id: "61ee02e2-767c-4fc0-9ce8-3c4e48566e31",
    });
    expect(r.ok).toBe(true);
  });

  it("rechaza UUID inválido", () => {
    expect(ramas.validar({ dias: 30, unidad_negocio_id: "invalid-uuid" }).ok).toBe(false);
  });
});

describe("validar() de get_ticket_trends", () => {
  const trends = herramientaPorNombre("get_ticket_trends")!;

  it("requiere mínimo 7 días", () => {
    expect(trends.validar({ dias: 30 }).ok).toBe(true);
    expect(trends.validar({ dias: 7 }).ok).toBe(true);
    expect(trends.validar({ dias: 3 }).ok).toBe(false);
    expect(trends.validar({ dias: 400 }).ok).toBe(false);
  });

  it("valida granularidad", () => {
    expect(trends.validar({ dias: 30, granularidad: "month" }).ok).toBe(true);
    expect(trends.validar({ dias: 30, granularidad: "invalid" }).ok).toBe(false);
  });

  it("valida prioridad en get_ticket_metrics", () => {
    const metrics = herramientaPorNombre("get_ticket_metrics")!;
    expect(metrics.validar({ dias: 30, prioridad: "critica" }).ok).toBe(true);
    expect(metrics.validar({ dias: 30, prioridad: "urgente" }).ok).toBe(false);
  });
});

describe("validar() de get_recurring_incidents", () => {
  const recurrentes = herramientaPorNombre("get_recurring_incidents")!;

  it("requiere mínimo 30 días", () => {
    expect(recurrentes.validar({ dias: 30 }).ok).toBe(true);
    expect(recurrentes.validar({ dias: 90 }).ok).toBe(true);
    expect(recurrentes.validar({ dias: 15 }).ok).toBe(false);
  });

  it("valida min_ocurrencias en rango 2-50", () => {
    expect(recurrentes.validar({ dias: 30, min_ocurrencias: 2 }).ok).toBe(true);
    expect(recurrentes.validar({ dias: 30, min_ocurrencias: 5 }).ok).toBe(true);
    expect(recurrentes.validar({ dias: 30, min_ocurrencias: 1 }).ok).toBe(false);
    expect(recurrentes.validar({ dias: 30, min_ocurrencias: 100 }).ok).toBe(false);
  });
});
