import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const { upsertMock, selectMock, singleMock, getUserMock, fromMock } = vi.hoisted(() => {
  const singleMock = vi.fn(() =>
    Promise.resolve({
      data: {
        id: "cal-1",
        persona_id: "perfil-1",
        valor_index: 0,
        calificacion: "+",
        actualizado_por: "usuario-prueba",
        created_at: "2026-12-28T12:00:00.000Z",
      },
      error: null,
    }),
  );
  const selectMock = vi.fn(() => ({ single: singleMock }));
  const upsertMock = vi.fn(() => ({ select: selectMock }));
  const getUserMock = vi.fn(() =>
    Promise.resolve({ data: { user: { id: "usuario-prueba" } } }),
  );
  const fromMock = vi.fn(() => ({ upsert: upsertMock }));
  return { upsertMock, selectMock, singleMock, getUserMock, fromMock };
});

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: getUserMock },
    from: fromMock,
  },
}));

import {
  asientoGeneraCiclo,
  calcularResumenPeopleAnalyzer,
  construirArbolAsientos,
  extraerValoresCentrales,
} from "@/lib/eos";
import { asientoSchema, calificacionPeopleAnalyzerSchema } from "@/schemas/eosSchema";
import { eosAsientoService } from "@/services/eosAsientoService";
import type { EosAsiento } from "@/types/eos";

function crearAsiento(parcial: Partial<EosAsiento> & Pick<EosAsiento, "id" | "nombre_asiento">): EosAsiento {
  return {
    persona_id: null,
    reporta_a: null,
    responsabilidad: null,
    orden: 0,
    activo: true,
    created_at: "2026-12-28T12:00:00.000Z",
    ...parcial,
  };
}

describe("Fase 4 EOS — Asientos y People Analyzer", () => {
  beforeEach(() => {
    upsertMock.mockClear();
    selectMock.mockClear();
    singleMock.mockClear();
    getUserMock.mockClear();
    fromMock.mockClear();
  });

  it("extrae valores centrales del V/TO ignorando viñetas y líneas vacías", () => {
    expect(
      extraerValoresCentrales("- Integridad\n\n• Compromiso\n1. Excelencia\n  \n* Servicio"),
    ).toEqual(["Integridad", "Compromiso", "Excelencia", "Servicio"]);
    expect(extraerValoresCentrales("")).toEqual([]);
    expect(extraerValoresCentrales(null)).toEqual([]);
  });

  it("calcula el resumen por persona y la regla gente correcta", () => {
    expect(calcularResumenPeopleAnalyzer(3, ["+", "+/-", "+"])).toEqual({
      totalValores: 3,
      evaluados: 3,
      pendientes: 0,
      positivos: 2,
      masMenos: 1,
      negativos: 0,
      cumpleGenteCorrecta: true,
    });

    expect(calcularResumenPeopleAnalyzer(3, ["+", "-", "+/-"])).toMatchObject({
      positivos: 1,
      negativos: 1,
      cumpleGenteCorrecta: false,
    });

    expect(calcularResumenPeopleAnalyzer(3, ["+", "+", null])).toMatchObject({
      evaluados: 2,
      pendientes: 1,
      cumpleGenteCorrecta: false,
    });
  });

  it("detecta ciclos al asignar jefe y arma el árbol jerárquico", () => {
    const asientos = [
      crearAsiento({ id: "dir", nombre_asiento: "Dirección", orden: 0 }),
      crearAsiento({ id: "ops", nombre_asiento: "Operaciones", reporta_a: "dir", orden: 1 }),
      crearAsiento({ id: "soporte", nombre_asiento: "Soporte", reporta_a: "ops", orden: 2 }),
    ];

    expect(asientoGeneraCiclo(asientos, "dir", "soporte")).toBe(true);
    expect(asientoGeneraCiclo(asientos, "dir", "dir")).toBe(true);
    expect(asientoGeneraCiclo(asientos, "ops", "dir")).toBe(false);

    const arbol = construirArbolAsientos(asientos);
    expect(arbol).toHaveLength(1);
    expect(arbol[0].nombre_asiento).toBe("Dirección");
    expect(arbol[0].hijos[0].nombre_asiento).toBe("Operaciones");
    expect(arbol[0].hijos[0].hijos[0].nombre_asiento).toBe("Soporte");
  });

  it("muestra asientos huérfanos o en ciclo sin perderlos ni colgarse", () => {
    const asientos = [
      crearAsiento({ id: "huerfano", nombre_asiento: "Huérfano", reporta_a: "inexistente" }),
      crearAsiento({ id: "a", nombre_asiento: "A", reporta_a: "b" }),
      crearAsiento({ id: "b", nombre_asiento: "B", reporta_a: "a" }),
    ];

    const arbol = construirArbolAsientos(asientos);
    const nombres = arbol.map((nodo) => nodo.nombre_asiento);
    expect(nombres).toContain("Huérfano");
    expect(nombres).toContain("A");
    expect(arbol.flatMap(function recorrer(nodo) {
      return [nodo.id, ...nodo.hijos.flatMap(recorrer)];
    })).toEqual(expect.arrayContaining(["huerfano", "a", "b"]));
  });

  it("valida asientos y calificaciones del People Analyzer", () => {
    expect(
      asientoSchema.safeParse({
        nombre_asiento: "Dirección",
        persona_id: null,
        reporta_a: null,
        responsabilidad: "",
        orden: 0,
        activo: true,
      }).success,
    ).toBe(true);

    expect(
      asientoSchema.safeParse({
        nombre_asiento: "   ",
        orden: 0,
        activo: true,
      }).success,
    ).toBe(false);

    expect(
      calificacionPeopleAnalyzerSchema.safeParse({
        persona_id: "perfil-1",
        valor_index: 2,
        calificacion: "+/-",
      }).success,
    ).toBe(true);

    expect(
      calificacionPeopleAnalyzerSchema.safeParse({
        persona_id: "perfil-1",
        valor_index: 0,
        calificacion: "excelente",
      }).success,
    ).toBe(false);
  });

  it("guarda la calificación con upsert por persona y valor", async () => {
    const resultado = await eosAsientoService.guardarCalificacion({
      persona_id: "perfil-1",
      valor_index: 0,
      calificacion: "+",
    });

    expect(fromMock).toHaveBeenCalledWith("eos_people_analyzer");
    expect(upsertMock).toHaveBeenCalledWith(
      expect.objectContaining({
        persona_id: "perfil-1",
        valor_index: 0,
        calificacion: "+",
        actualizado_por: "usuario-prueba",
      }),
      { onConflict: "persona_id,valor_index" },
    );
    expect(resultado).toMatchObject({
      persona_id: "perfil-1",
      valor_index: 0,
      calificacion: "+",
    });
  });
});
