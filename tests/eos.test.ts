import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const { upsertMock, getUserMock } = vi.hoisted(() => ({
  upsertMock: vi.fn(() => Promise.resolve({ error: null })),
  getUserMock: vi.fn(() =>
    Promise.resolve({ data: { user: { id: "usuario-prueba" } } }),
  ),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: getUserMock },
    from: vi.fn(() => ({ upsert: upsertMock })),
  },
}));

import {
  calcularTendencia,
  lunesDeSemana,
  trimestreActual,
  trimestreDeFecha,
  evaluarEstado,
} from "@/lib/eos";
import { upsertValoresSemana } from "@/services/eosScorecardService";
import { rockSchema, vtoSchema, semanaInicioSchema } from "@/schemas/eosSchema";

describe("utilidades de fechas EOS", () => {
  it("normaliza cualquier día de la semana a su lunes UTC", () => {
    expect(lunesDeSemana("2026-12-28")).toBe("2026-12-28"); // lunes
    expect(lunesDeSemana("2026-12-30")).toBe("2026-12-28"); // miércoles
    expect(lunesDeSemana("2027-01-03")).toBe("2026-12-28"); // domingo
    expect(lunesDeSemana(new Date("2026-12-31T18:00:00.000Z"))).toBe("2026-12-28");
  });

  it("calcula el trimestre calendario", () => {
    expect(trimestreDeFecha("2026-01-15")).toBe("2026-Q1");
    expect(trimestreDeFecha("2026-04-01")).toBe("2026-Q2");
    expect(trimestreDeFecha("2026-09-30")).toBe("2026-Q3");
    expect(trimestreDeFecha("2026-12-31")).toBe("2026-Q4");
    expect(trimestreActual("2026-12-28")).toBe("2026-Q4");
  });

  it("valida que la semana sea lunes", () => {
    expect(semanaInicioSchema.safeParse("2026-12-28").success).toBe(true);
    expect(semanaInicioSchema.safeParse("2026-12-29").success).toBe(false);
  });
});

describe("evaluarEstado y tendencia", () => {
  it("evalúa métricas mayor es mejor", () => {
    expect(evaluarEstado("mayor_mejor", 100, 100)).toBe("verde");
    expect(evaluarEstado("mayor_mejor", 100, 99)).toBe("rojo");
    expect(evaluarEstado("mayor_mejor", 100, null)).toBe("sin_datos");
  });

  it("evalúa métricas menor es mejor", () => {
    expect(evaluarEstado("menor_mejor", 5, 4)).toBe("verde");
    expect(evaluarEstado("menor_mejor", 5, 6)).toBe("rojo");
    expect(evaluarEstado("menor_mejor", null, 6)).toBe("sin_datos");
  });

  it("calcula tendencia considerando la dirección", () => {
    const subeMayor = calcularTendencia("mayor_mejor", 120, 100);
    expect(subeMayor.sentido).toBe("sube");
    expect(subeMayor.favorable).toBe(true);
    expect(subeMayor.diferencia).toBe(20);

    const subeMenor = calcularTendencia("menor_mejor", 6, 4);
    expect(subeMenor.favorable).toBe(false);

    expect(calcularTendencia("mayor_mejor", 10, null).sentido).toBe("sin_datos");
    expect(calcularTendencia("mayor_mejor", 10, 10).sentido).toBe("igual");
  });
});

describe("esquemas Zod EOS", () => {
  it("valida Rocks y rechaza porcentajes fuera de rango", () => {
    const base = {
      titulo: "Implementar Scorecard",
      descripcion: "Meta trimestral",
      owner_id: "uuid-owner",
      fecha_limite: "2026-12-31",
      estado: "en_proceso" as const,
      porcentaje_avance: 50,
    };
    expect(rockSchema.safeParse(base).success).toBe(true);
    expect(rockSchema.safeParse({ ...base, porcentaje_avance: 120 }).success).toBe(false);
    expect(rockSchema.safeParse({ ...base, titulo: "   " }).success).toBe(false);
    expect(rockSchema.safeParse({ ...base, fecha_limite: "31/12/2026" }).success).toBe(false);
  });

  it("valida V/TO con tres diferenciadores", () => {
    const valido = {
      valores_centrales: "Integridad",
      enfoque_central: "Servicios gestionados",
      meta_10_anios: "Ser referente",
      estrategia_mercado: {
        mercado_objetivo: "Pymes",
        diferenciadores: ["A", "B", "C"],
        proceso_probado: "Onboarding",
        garantia: "SLA",
      },
      imagen_3_anios: "Cobertura nacional",
      plan_1_anio: "Crecer 20%",
      rocks_trimestre: "R1",
      issues_lista: "I1",
    };
    expect(vtoSchema.safeParse(valido).success).toBe(true);
    expect(
      vtoSchema.safeParse({
        ...valido,
        estrategia_mercado: { ...valido.estrategia_mercado, diferenciadores: ["A", "B"] },
      }).success,
    ).toBe(false);
  });
});

describe("upsertValoresSemana", () => {
  beforeEach(() => {
    upsertMock.mockClear();
    getUserMock.mockClear();
  });

  it("normaliza la semana al lunes y hace upsert por métrica y semana", async () => {
    await upsertValoresSemana("2026-12-30", [
      { metrica_id: "metrica-1", meta: 100, real: 95 },
      { metrica_id: "metrica-2", meta: 10, real: null },
    ]);

    expect(upsertMock).toHaveBeenCalledTimes(1);
    const [filas, opciones] = upsertMock.mock.calls[0] as unknown as [
      Array<Record<string, unknown>>,
      Record<string, unknown>,
    ];
    expect(opciones).toEqual({ onConflict: "metrica_id,semana_inicio" });
    expect(filas).toHaveLength(2);
    expect(filas[0]).toMatchObject({
      metrica_id: "metrica-1",
      semana_inicio: "2026-12-28",
      meta: 100,
      valor: 95,
      registrado_por: "usuario-prueba",
    });
    expect(filas[1]).toMatchObject({
      metrica_id: "metrica-2",
      semana_inicio: "2026-12-28",
      meta: 10,
      valor: null,
    });
  });

  it("no llama a Supabase cuando no hay filas", async () => {
    await upsertValoresSemana("2026-12-28", []);
    expect(upsertMock).not.toHaveBeenCalled();
  });
});
