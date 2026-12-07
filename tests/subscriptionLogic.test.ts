/**
 * Tests unitarios de la lógica pura del módulo de Gestión de Servicios
 * (src/services/subscriptionLogic.ts — compartida con la Edge Function).
 */
import { describe, it, expect } from "vite-plus/test";
import {
  agregarMeses,
  buildDedupeKey,
  derivarEstado,
  diasEntre,
  formatearMoneda,
  futuroVencimiento,
  gastoMensualEquivalente,
  hoyEnZona,
  mesesPorPeriodicidad,
  reglaAplica,
  renderPlantilla,
  UMBRAL_PROXIMA_VENCER,
} from "@/services/subscriptionLogic";
import type { ReglaNotificacion } from "@/types/subscription";

const regla = (p: Partial<ReglaNotificacion>): ReglaNotificacion => ({
  id: "r1",
  nombre: "Regla de prueba",
  evento: "proxima_vencer",
  dias_anticipacion: 30,
  categorias: [],
  canales: ["email"],
  recipients: [],
  activo: true,
  prioridad: 0,
  ...p,
});

describe("agregarMeses (recorte a fin de mes)", () => {
  it("31 de enero + 1 mes = 28 de febrero (año no bisiesto)", () => {
    expect(agregarMeses("2025-01-31", 1)).toBe("2025-02-28");
  });
  it("31 de enero + 1 mes = 29 de febrero (año bisiesto)", () => {
    expect(agregarMeses("2024-01-31", 1)).toBe("2024-02-29");
  });
  it("mismo día cuando no hay recorte", () => {
    expect(agregarMeses("2025-03-15", 2)).toBe("2025-05-15");
  });
  it("año siguiente con 12 meses", () => {
    expect(agregarMeses("2025-06-10", 12)).toBe("2026-06-10");
  });
});

describe("diasEntre", () => {
  it("calcula días positivos entre fechas", () => {
    expect(diasEntre("2025-01-01", "2025-01-31")).toBe(30);
  });
  it("calcula días negativos (fecha pasada)", () => {
    expect(diasEntre("2025-06-10", "2025-06-05")).toBe(-5);
  });
  it("cero para el mismo día", () => {
    expect(diasEntre("2025-06-10", "2025-06-10")).toBe(0);
  });
  it("respeta el cambio de año", () => {
    expect(diasEntre("2025-12-31", "2026-01-01")).toBe(1);
  });
});

describe("mesesPorPeriodicidad", () => {
  it("mapea periodicidades fijas", () => {
    expect(mesesPorPeriodicidad("mensual")).toBe(1);
    expect(mesesPorPeriodicidad("trimestral")).toBe(3);
    expect(mesesPorPeriodicidad("semestral")).toBe(6);
    expect(mesesPorPeriodicidad("anual")).toBe(12);
    expect(mesesPorPeriodicidad("bienal")).toBe(24);
  });
  it("personalizada usa los días indicados (30 → 1 mes)", () => {
    expect(mesesPorPeriodicidad("personalizada", 30)).toBe(1);
  });
  it("personalizada sin días devuelve null", () => {
    expect(mesesPorPeriodicidad("personalizada", null)).toBeNull();
  });
});

describe("gastoMensualEquivalente", () => {
  it("anual dividido entre 12 con impuestos", () => {
    // 1200 + 16% = 1392 / 12 = 116
    expect(
      gastoMensualEquivalente({ importe: 1200, impuestos_pct: 16, periodicidad: "anual" }),
    ).toBeCloseTo(116, 2);
  });
  it("mensual se usa tal cual más impuestos", () => {
    expect(
      gastoMensualEquivalente({ importe: 100, impuestos_pct: 0, periodicidad: "mensual" }),
    ).toBe(100);
  });
  it("custom de 45 días equivale a 1.5 meses", () => {
    expect(
      gastoMensualEquivalente({
        importe: 150,
        impuestos_pct: 0,
        periodicidad: "personalizada",
        dias_periodicidad: 45,
      }),
    ).toBeCloseTo(100, 2);
  });
});

describe("futuroVencimiento", () => {
  it("anual suma 12 meses", () => {
    expect(futuroVencimiento("2025-03-15", "anual")).toBe("2026-03-15");
  });
  it("personalizada suma los días indicados", () => {
    expect(futuroVencimiento("2025-01-20", "personalizada", 45)).toBe("2025-03-06");
  });
});

describe("derivarEstado", () => {
  const sinHistorial = { estado: "activa" as const };

  it("activa cuando falta >30 días", () => {
    expect(derivarEstado({ ...sinHistorial, fecha_vencimiento: "2025-06-30" }, "2025-05-01")).toBe(
      "activa",
    );
  });
  it("próxima a vencer dentro del umbral", () => {
    const dias = diasEntre("2025-06-01", "2025-06-30");
    expect(dias).toBeLessThanOrEqual(UMBRAL_PROXIMA_VENCER);
    expect(derivarEstado({ ...sinHistorial, fecha_vencimiento: "2025-06-30" }, "2025-06-01")).toBe(
      "proxima_vencer",
    );
  });
  it("vencida cuando la fecha ya pasó", () => {
    expect(derivarEstado({ ...sinHistorial, fecha_vencimiento: "2025-05-31" }, "2025-06-01")).toBe(
      "vencida",
    );
  });
  it("preserva estados manuales (suspendida/cancelada/pendiente de renovación)", () => {
    expect(
      derivarEstado({ estado: "suspendida", fecha_vencimiento: "2020-01-01" }, "2025-01-01"),
    ).toBe("suspendida");
    expect(
      derivarEstado({ estado: "cancelada", fecha_vencimiento: "2020-01-01" }, "2025-01-01"),
    ).toBe("cancelada");
    expect(
      derivarEstado(
        { estado: "pendiente_renovacion", fecha_vencimiento: "2020-01-01" },
        "2025-01-01",
      ),
    ).toBe("pendiente_renovacion");
  });
  it("sin fecha de vencimiento queda activa", () => {
    expect(derivarEstado({ ...sinHistorial, fecha_vencimiento: null }, "2025-01-01")).toBe(
      "activa",
    );
  });
});

describe("buildDedupeKey", () => {
  it("compone evento:suscripcion:fecha:canal", () => {
    expect(buildDedupeKey("proxima_vencer", "email", "sub1", "2025-06-01")).toBe(
      "proxima_vencer:sub1:2025-06-01:email",
    );
  });
  it("distingue canales", () => {
    expect(buildDedupeKey("vencida", "slack", "sub1", "2025-06-01")).not.toBe(
      buildDedupeKey("vencida", "email", "sub1", "2025-06-01"),
    );
  });
});

describe("reglaAplica", () => {
  it("la anticipación debe coincidir exactamente", () => {
    const r = regla({ dias_anticipacion: 30 });
    expect(reglaAplica(r, "proxima_vencer", { categoria_id: null }, 30)).toBe(true);
    expect(reglaAplica(r, "proxima_vencer", { categoria_id: null }, 29)).toBe(false);
  });
  it("la regla de vencida sin días aplica mientras siga vencida", () => {
    const r = regla({ evento: "vencida", dias_anticipacion: null, nombre: "Diario vencida" });
    expect(reglaAplica(r, "vencida", { categoria_id: null }, -1)).toBe(true);
    expect(reglaAplica(r, "vencida", { categoria_id: null }, 0)).toBe(false);
    expect(reglaAplica(r, "vencida", { categoria_id: null }, 10)).toBe(false);
  });
  it("filtra por categoría cuando la regla la define", () => {
    const r = regla({ categorias: ["cat-dom"] });
    expect(reglaAplica(r, "proxima_vencer", { categoria_id: "cat-dom" }, 30)).toBe(true);
    expect(reglaAplica(r, "proxima_vencer", { categoria_id: "cat-otra" }, 30)).toBe(false);
    expect(reglaAplica(r, "proxima_vencer", { categoria_id: null }, 30)).toBe(false);
  });
  it("regla inactiva nunca aplica", () => {
    expect(
      reglaAplica(regla({ activo: false }), "proxima_vencer", { categoria_id: null }, 30),
    ).toBe(false);
  });
  it("ignora otra regla cuando el evento no coincide", () => {
    expect(
      reglaAplica(regla({ evento: "vencida" }), "proxima_vencer", { categoria_id: null }, 30),
    ).toBe(false);
  });
});

describe("renderPlantilla", () => {
  it("sustituye variables conocidas", () => {
    expect(
      renderPlantilla("Servicio {{nombre}} vence en {{dias_restantes}} días", {
        nombre: "Office",
        dias_restantes: "7",
      }),
    ).toBe("Servicio Office vence en 7 días");
  });
  it("deja vacías las variables faltantes", () => {
    expect(renderPlantilla("Hola {{nombre}}{{inexistente}}", { nombre: "A" })).toBe("Hola A");
  });
  it("escapa HTML para prevenir inyección", () => {
    expect(renderPlantilla("Hola {{nombre}}", { nombre: '<script>alert("x")</script>' })).toBe(
      "Hola &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;",
    );
  });
  it("permite desactivar el escape", () => {
    expect(renderPlantilla("{{v}}", { v: "<b>x</b>" }, false)).toBe("<b>x</b>");
  });
});

describe("formatearMoneda", () => {
  it("formatea MXN con Intl (miles y decimales)", () => {
    const txt = formatearMoneda(1234.5, "MXN");
    expect(txt).toContain("1,234.50");
    expect(txt.startsWith("$")).toBe(true);
  });
  it("retorna fallback para moneda inválida", () => {
    expect(formatearMoneda(10, "MONEDA_INVALIDA")).toContain("10");
  });
});

describe("hoyEnZona", () => {
  it("devuelve formato ISO YYYY-MM-DD", () => {
    expect(hoyEnZona("America/Mexico_City")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it("cae a la zona por defecto ante zona inválida", () => {
    expect(hoyEnZona("Zona/Inexistente")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
