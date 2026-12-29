import { describe, expect, it } from "vite-plus/test";
import {
  ORDEN_PRIORIDAD_ISSUE,
  SIGUIENTE_ESTADO_IDS,
  proximaFechaISO,
} from "@/lib/eos";
import {
  issueEdicionSchema,
  resolucionIssueSchema,
} from "@/schemas/eosSchema";

describe("Fase 2 EOS — L10", () => {
  it("calcula la próxima L10: hoy si es lunes, si no el lunes siguiente", () => {
    expect(proximaFechaISO("2026-12-28")).toBe("2026-12-28"); // lunes
    expect(proximaFechaISO("2026-12-29")).toBe("2027-01-04"); // martes
    expect(proximaFechaISO("2027-01-03")).toBe("2027-01-04"); // domingo -> mañana lunes
  });
});

describe("Fase 2 EOS — Issues IDS", () => {
  it("define el flujo abierto -> en_analisis -> en_resolucion -> resuelto", () => {
    expect(SIGUIENTE_ESTADO_IDS.abierto).toBe("en_analisis");
    expect(SIGUIENTE_ESTADO_IDS.en_analisis).toBe("en_resolucion");
    expect(SIGUIENTE_ESTADO_IDS.en_resolucion).toBe("resuelto");
    expect(SIGUIENTE_ESTADO_IDS.resuelto).toBeUndefined();
  });

  it("ordena prioridades de mayor a menor urgencia", () => {
    expect(ORDEN_PRIORIDAD_ISSUE.critica).toBeLessThan(ORDEN_PRIORIDAD_ISSUE.alta);
    expect(ORDEN_PRIORIDAD_ISSUE.alta).toBeLessThan(ORDEN_PRIORIDAD_ISSUE.media);
    expect(ORDEN_PRIORIDAD_ISSUE.media).toBeLessThan(ORDEN_PRIORIDAD_ISSUE.baja);
  });

  it("valida edición y resolución de Issue", () => {
    expect(
      issueEdicionSchema.safeParse({
        titulo: "Issue de prueba",
        descripcion: "Detalle",
        prioridad: "alta",
        owner_id: null,
      }).success,
    ).toBe(true);
    expect(issueEdicionSchema.safeParse({ titulo: "   ", prioridad: "alta" }).success).toBe(false);
    expect(
      resolucionIssueSchema.safeParse({ causa_raiz: "", resolucion: "Acción" }).success,
    ).toBe(false);
    expect(
      resolucionIssueSchema.safeParse({
        causa_raiz: "Falta de seguimiento",
        resolucion: "Asignar responsable semanal",
      }).success,
    ).toBe(true);
  });
});
