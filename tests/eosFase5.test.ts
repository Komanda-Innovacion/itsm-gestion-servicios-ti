import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const { invokeMock } = vi.hoisted(() => ({
  invokeMock: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: { invoke: invokeMock },
  },
}));

import {
  calcularPorcentajeRocksVerdes,
  obtenerMetricasEnRojo,
  seleccionarIssuesPrioritarios,
} from "@/lib/eos";
import { eosIaService } from "@/services/eosIaService";
import {
  construirMensajesResumenL10,
  extraerJson,
  normalizarBorradorVto,
  normalizarCausaRaiz,
  normalizarResumenL10,
  validarPayloadEosIa,
} from "../supabase/functions/_shared/eos-ai.ts";
import type { EosIssue, EosMetrica, EosValorSemana } from "@/types/eos";

function crearIssue(parcial: Partial<EosIssue> & Pick<EosIssue, "id" | "titulo">): EosIssue {
  return {
    descripcion: null,
    prioridad: "media",
    estado: "abierto",
    owner_id: null,
    metrica_id: null,
    acuerdo_id: null,
    ticket_id: null,
    meeting_id: null,
    fecha_identificacion: null,
    fecha_resolucion: null,
    causa_raiz: null,
    resolucion: null,
    created_by: null,
    created_at: "2026-12-28T12:00:00.000Z",
    updated_at: "2026-12-28T12:00:00.000Z",
    ...parcial,
  };
}

function crearMetrica(
  parcial: Partial<EosMetrica> & Pick<EosMetrica, "id" | "nombre">,
): EosMetrica {
  return {
    descripcion: null,
    unidad: null,
    meta: null,
    direccion: "mayor_mejor",
    fuente: "manual",
    clave_automatica: null,
    owner_id: null,
    orden: 0,
    activo: true,
    created_by: null,
    created_at: "2026-12-28T12:00:00.000Z",
    updated_at: "2026-12-28T12:00:00.000Z",
    ...parcial,
  };
}

function crearValor(
  parcial: Partial<EosValorSemana> & Pick<EosValorSemana, "id" | "metrica_id" | "semana_inicio">,
): EosValorSemana {
  return {
    meta: null,
    valor: null,
    nota: null,
    registrado_por: null,
    created_at: "2026-12-28T12:00:00.000Z",
    updated_at: "2026-12-28T12:00:00.000Z",
    ...parcial,
  };
}

describe("Fase 5 EOS — dashboard", () => {
  it("calcula el % de Rocks en verde excluyendo cancelados", () => {
    expect(calcularPorcentajeRocksVerdes([])).toBe(0);
    expect(
      calcularPorcentajeRocksVerdes([
        { estado: "completado" },
        { estado: "en_proceso" },
        { estado: "en_riesgo" },
        { estado: "cancelado" },
      ]),
    ).toBe(33);
    expect(
      calcularPorcentajeRocksVerdes([
        { estado: "completado" },
        { estado: "completado" },
        { estado: "cancelado" },
      ]),
    ).toBe(100);
  });

  it("selecciona el top 5 de Issues abiertos por prioridad y antigüedad", () => {
    const issues = [
      crearIssue({ id: "1", titulo: "Baja", prioridad: "baja", created_at: "2026-12-01T00:00:00Z" }),
      crearIssue({ id: "2", titulo: "Crítica vieja", prioridad: "critica", created_at: "2026-12-01T00:00:00Z" }),
      crearIssue({ id: "3", titulo: "Crítica nueva", prioridad: "critica", created_at: "2026-12-20T00:00:00Z" }),
      crearIssue({ id: "4", titulo: "Resuelta", estado: "resuelto", prioridad: "critica" }),
      crearIssue({ id: "5", titulo: "Alta", prioridad: "alta" }),
      crearIssue({ id: "6", titulo: "Media", prioridad: "media" }),
      crearIssue({ id: "7", titulo: "Descartada", estado: "descartado", prioridad: "critica" }),
      crearIssue({ id: "8", titulo: "Alta 2", prioridad: "alta", created_at: "2026-12-25T00:00:00Z" }),
    ];

    const top = seleccionarIssuesPrioritarios(issues, 5);
    expect(top).toHaveLength(5);
    expect(top.map((issue) => issue.titulo)).toEqual([
      "Crítica nueva",
      "Crítica vieja",
      "Alta",
      "Alta 2",
      "Media",
    ]);
  });

  it("detecta métricas en rojo solo con la semana solicitada", () => {
    const metricas = [
      crearMetrica({ id: "m1", nombre: "Ventas", meta: 100 }),
      crearMetrica({ id: "m2", nombre: "Errores", direccion: "menor_mejor", meta: 5 }),
      crearMetrica({ id: "m3", nombre: "Sin captura", meta: 10 }),
    ];
    const valores = [
      crearValor({ id: "v1", metrica_id: "m1", semana_inicio: "2026-12-28", valor: 90 }),
      crearValor({ id: "v2", metrica_id: "m2", semana_inicio: "2026-12-28", valor: 4 }),
      crearValor({ id: "v3", metrica_id: "m1", semana_inicio: "2026-12-21", valor: 50 }),
    ];

    const enRojo = obtenerMetricasEnRojo(metricas, valores, "2026-12-28");
    expect(enRojo.map((metrica) => metrica.id)).toEqual(["m1"]);
  });
});

describe("Fase 5 EOS — validación y normalización de IA", () => {
  it("valida las tres acciones y rechaza entradas inválidas", () => {
    expect(
      validarPayloadEosIa({
        accion: "resumen_l10",
        minutaId: "11111111-1111-4111-8111-111111111111",
      }).ok,
    ).toBe(true);
    expect(validarPayloadEosIa({ accion: "resumen_l10", minutaId: "no-es-uuid" }).ok).toBe(false);
    expect(validarPayloadEosIa({ accion: "causa_raiz", issue: { titulo: "Sin logs" } }).ok).toBe(true);
    expect(
      validarPayloadEosIa({
        accion: "causa_raiz",
        issueId: "22222222-2222-4222-8222-222222222222",
      }).ok,
    ).toBe(true);
    expect(validarPayloadEosIa({ accion: "causa_raiz", issue: {} }).ok).toBe(false);
    expect(validarPayloadEosIa({ accion: "borrador_vto", notas: "   " }).ok).toBe(false);
    expect(validarPayloadEosIa({ accion: "otra" }).ok).toBe(false);
  });

  it("extrae JSON aunque el modelo lo envuelva en un bloque de código o texto", () => {
    expect(extraerJson('```json\n{"resumen":"ok"}\n```')).toEqual({ resumen: "ok" });
    expect(extraerJson('Aquí está: {"resumen":"ok"} fin')).toEqual({ resumen: "ok" });
    expect(extraerJson("sin json")).toBeNull();
  });

  it("normaliza el resumen L10 con listas tolerantes a strings u objetos", () => {
    const resumen = normalizarResumenL10({
      resumen: "Se revisaron Rocks.",
      acuerdos: [{ titulo: "Documentar proceso", responsable: "Ana" }, "Cerrar ticket"],
      issues: [{ titulo: "Falta monitoreo", prioridad: "alta" }],
      to_dos: [{ descripcion: "Actualizar runbook", fecha_limite: "2027-01-04" }],
    });

    expect(resumen.resumen).toBe("Se revisaron Rocks.");
    expect(resumen.acuerdos).toEqual([
      { titulo: "Documentar proceso", responsable: "Ana", estado: null },
      { titulo: "Cerrar ticket", responsable: null, estado: null },
    ]);
    expect(resumen.issues[0]).toMatchObject({ titulo: "Falta monitoreo", prioridad: "alta" });
    expect(resumen.to_dos[0]).toMatchObject({
      descripcion: "Actualizar runbook",
      fecha_limite: "2027-01-04",
    });
  });

  it("normaliza causas raíz y borrador del V/TO con diferenciadores de longitud 3", () => {
    expect(
      normalizarCausaRaiz({ causas_raiz: ["Sin alertas", { descripcion: "Proceso manual" }], pasos: ["Definir alerta"] }),
    ).toEqual({
      causas_raiz: ["Sin alertas", "Proceso manual"],
      siguientes_pasos: ["Definir alerta"],
    });

    const borrador = normalizarBorradorVto({
      valores: "Integridad\nServicio",
      enfoque: "Gestión TI",
      estrategia: { mercado: "Pymes", diferenciadores: ["A", "B"], garantia: "SLA 4 h" },
      imagen_3: "Cobertura regional",
    });
    expect(borrador.valores_centrales).toBe("Integridad\nServicio");
    expect(borrador.estrategia_mercado.diferenciadores).toEqual(["A", "B", ""]);
    expect(borrador.estrategia_mercado.garantia).toBe("SLA 4 h");
    expect(borrador.meta_10_anios).toBe("");
  });

  it("construye mensajes de resumen con el contexto serializado", () => {
    const mensajes = construirMensajesResumenL10({
      minuta: {
        id: "m1",
        titulo: "L10",
        fecha: "2026-12-28T16:00:00Z",
        estado: "borrador",
        resumen: null,
        decisiones: null,
        notas: "Notas",
      },
      asistentes: ["Ana"],
      to_dos: [],
      issues: [],
      acuerdos: [],
    });
    expect(mensajes).toHaveLength(2);
    expect(mensajes[0].role).toBe("system");
    expect(mensajes[1].content).toContain("Notas");
    expect(mensajes[1].content).toContain('"resumen"');
  });
});

describe("Fase 5 EOS — servicio de IA", () => {
  beforeEach(() => {
    invokeMock.mockReset();
  });

  it("invoca eos-ai con cada acción y devuelve la respuesta tipada", async () => {
    invokeMock.mockResolvedValueOnce({
      data: {
        accion: "resumen_l10",
        resumen: "Resumen",
        acuerdos: [],
        issues: [],
        to_dos: [],
        modelo: "modelo-prueba",
      },
      error: null,
    });
    const resumen = await eosIaService.resumenL10("11111111-1111-4111-8111-111111111111");
    expect(invokeMock).toHaveBeenCalledWith("eos-ai", {
      body: { accion: "resumen_l10", minutaId: "11111111-1111-4111-8111-111111111111" },
    });
    expect(resumen.resumen).toBe("Resumen");

    invokeMock.mockResolvedValueOnce({
      data: {
        accion: "causa_raiz",
        causas_raiz: ["Falta de monitoreo"],
        siguientes_pasos: ["Configurar alerta"],
      },
      error: null,
    });
    const causa = await eosIaService.causaRaiz(
      crearIssue({ id: "issue-1", titulo: "Caída del servicio" }),
    );
    expect(invokeMock).toHaveBeenLastCalledWith("eos-ai", {
      body: {
        accion: "causa_raiz",
        issue: expect.objectContaining({ id: "issue-1", titulo: "Caída del servicio" }),
      },
    });
    expect(causa.causas_raiz).toEqual(["Falta de monitoreo"]);

    invokeMock.mockResolvedValueOnce({
      data: {
        accion: "borrador_vto",
        borrador: normalizarBorradorVto({ enfoque_central: "TI gestionada" }),
      },
      error: null,
    });
    const borrador = await eosIaService.borradorVto("Notas de la sesión");
    expect(invokeMock).toHaveBeenLastCalledWith("eos-ai", {
      body: { accion: "borrador_vto", notas: "Notas de la sesión" },
    });
    expect(borrador.borrador.enfoque_central).toBe("TI gestionada");
  });

  it("expone el mensaje de error de la Edge Function", async () => {
    invokeMock.mockResolvedValueOnce({
      data: null,
      error: {
        message: "Edge Function returned a non-2xx status code",
        context: {
          clone: () => ({
            json: () => Promise.resolve({ error: "La IA no devolvió un JSON válido." }),
          }),
        },
      },
    });

    await expect(eosIaService.resumenL10("11111111-1111-4111-8111-111111111111")).rejects.toThrow(
      "La IA no devolvió un JSON válido.",
    );
  });
});
