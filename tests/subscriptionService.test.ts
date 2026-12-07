/**
 * Tests unitarios del servicio de Gestión de Servicios
 * (mocks del cliente Supabase y del helper de auditoría).
 */
import { describe, it, expect, vi, beforeEach } from "vite-plus/test";
import {
  createSuscripcion,
  fetchSuscripciones,
  marcarPagoRealizado,
  registrarPago,
  renovarSuscripcion,
} from "@/services/subscriptionService";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getUser: vi.fn(() =>
        Promise.resolve({ data: { user: { id: "u1", email: "a@b.c" } }, error: null }),
      ),
    },
    from: vi.fn(),
    functions: {
      invoke: vi.fn(() => Promise.resolve({ data: { ok: true }, error: null })),
    },
  },
}));

vi.mock("@/utils/auditHelper", () => ({
  auditLog: {
    log: vi.fn(() => Promise.resolve({ data: null, error: null })),
    create: vi.fn(() => Promise.resolve({ data: null, error: null })),
    update: vi.fn(() => Promise.resolve({ data: null, error: null })),
    delete: vi.fn(() => Promise.resolve({ data: null, error: null })),
  },
}));

import { supabase } from "@/integrations/supabase/client";
import { auditLog } from "@/utils/auditHelper";

/**
 * Cadena encadenable similar a la de transferService.test.ts: todos los métodos
 * devuelven la propia cadena y la espera final resuelve { data, error }.
 */
function buildChain(data: unknown, count?: number) {
  const chain: any = {};
  const base = Promise.resolve({ data, error: null, count });
  const methods = [
    "select",
    "eq",
    "neq",
    "in",
    "or",
    "not",
    "order",
    "range",
    "limit",
    "gte",
    "lte",
    "lt",
    "ilike",
    "maybeSingle",
    "single",
    "ignoreDuplicates",
    "insert",
    "update",
    "upsert",
    "delete",
  ];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = base.then.bind(base);
  chain.catch = base.catch.bind(base);
  chain.finally = base.finally.bind(base);
  return chain;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(supabase.from).mockImplementation(() => buildChain([]) as never);
});

describe("createSuscripcion", () => {
  it("inserta con created_by, audita en módulo servicios y notifica el evento", async () => {
    const creada = { id: "s1", nombre: "Dominio web", impuestos_pct: 16 };
    vi.mocked(supabase.from).mockImplementation(() => buildChain(creada) as never);

    const resultado = await createSuscripcion(
      { nombre: "Dominio web", importe: 500, periodicidad: "anual" } as never,
      "u1",
    );

    expect(supabase.from).toHaveBeenCalledWith("subscriptions");
    expect(resultado.id).toBe("s1");
    expect(auditLog.create).toHaveBeenCalledWith(
      "servicios",
      "subscription",
      "s1",
      expect.stringContaining("Nueva suscripción"),
      expect.anything(),
    );
    expect(supabase.functions.invoke).toHaveBeenCalledWith(
      "subscription-notifications",
      expect.objectContaining({
        body: expect.objectContaining({ trigger: "event", evento: "suscripcion_creada" }),
      }),
    );
  });

  it("no interrumpe el flujo si la notificación falla", async () => {
    vi.mocked(supabase.from).mockImplementation(
      () => buildChain({ id: "s2", nombre: "X" }) as never,
    );
    vi.mocked(supabase.functions.invoke).mockRejectedValueOnce(new Error("red"));

    const resultado = await createSuscripcion(
      { nombre: "X", importe: 1, periodicidad: "mensual" } as never,
      "u1",
    );
    expect(resultado.id).toBe("s2");
    expect(auditLog.create).toHaveBeenCalled();
  });
});

describe("renovarSuscripcion", () => {
  it("recalcula vencimiento según la periodicidad y notifica renovación", async () => {
    const chain = buildChain([]);
    vi.mocked(supabase.from).mockImplementation(() => chain as never);

    await renovarSuscripcion("s1", "2025-03-15", "anual");

    // Un update por la renovación y otro por recalcular el estado a "activa"
    const updateCalls = chain.update.mock.calls as unknown[][];
    expect(updateCalls.length).toBeGreaterThanOrEqual(2);
    const payloadRenovacion = updateCalls[0][0] as Record<string, unknown>;
    expect(payloadRenovacion.fecha_proxima_renovacion).toBe("2025-03-15");
    expect(payloadRenovacion.fecha_vencimiento).toBe("2026-03-15");
    expect(payloadRenovacion.proximo_cargo).toBe("2026-03-15");
    expect(supabase.functions.invoke).toHaveBeenCalledWith(
      "subscription-notifications",
      expect.objectContaining({
        body: expect.objectContaining({ evento: "renovacion_confirmada" }),
      }),
    );
  });

  it("periodicidad personalizada usa los días configurados", async () => {
    const chain = buildChain([]);
    vi.mocked(supabase.from).mockImplementation(() => chain as never);

    await renovarSuscripcion("s1", "2025-01-20", "personalizada", 45);

    const updateCalls = chain.update.mock.calls as unknown[][];
    const payload = updateCalls[0][0] as Record<string, unknown>;
    expect(payload.fecha_vencimiento).toBe("2025-03-06");
  });
});

describe("fetchSuscripciones", () => {
  it("aplica filtros de estado y búsqueda", async () => {
    const chain = buildChain([]);
    vi.mocked(supabase.from).mockImplementation(() => chain as never);

    await fetchSuscripciones({ estado: "activa", busqueda: "office" });

    expect(chain.eq).toHaveBeenCalledWith("estado", "activa");
    expect(chain.ilike).toHaveBeenCalledWith("nombre", "%office%");
  });

  it("no filtra cuando los filtros vienen vacíos", async () => {
    const chain = buildChain([]);
    vi.mocked(supabase.from).mockImplementation(() => chain as never);

    await fetchSuscripciones({});

    expect(chain.eq).not.toHaveBeenCalledWith("estado", expect.anything());
    expect(chain.ilike).not.toHaveBeenCalled();
  });
});

describe("registrarPago", () => {
  it("audita el pago y notifica cuando se realizó", async () => {
    vi.mocked(supabase.from).mockImplementation(() => buildChain({ id: "p1" }) as never);

    await registrarPago("s1", { pago_status: "realizado", importe: 100, moneda: "MXN" }, "u1");

    expect(auditLog.create).toHaveBeenCalledWith(
      "servicios",
      "payment",
      "p1",
      expect.stringContaining("Pago registrado"),
      expect.anything(),
    );
    expect(supabase.functions.invoke).toHaveBeenCalledWith(
      "subscription-notifications",
      expect.objectContaining({
        body: expect.objectContaining({ evento: "pago_registrado" }),
      }),
    );
  });

  it("un pago pendiente dispara el evento pago_pendiente (no pago_registrado)", async () => {
    vi.mocked(supabase.from).mockImplementation(() => buildChain({ id: "p2" }) as never);

    await registrarPago("s1", { pago_status: "pendiente", importe: 100, moneda: "MXN" }, "u1");

    expect(supabase.functions.invoke).toHaveBeenCalledWith(
      "subscription-notifications",
      expect.objectContaining({
        body: expect.objectContaining({ evento: "pago_pendiente" }),
      }),
    );
  });
});

describe("marcarPagoRealizado", () => {
  it("marca con fecha y audita el cambio de estado", async () => {
    const chain = buildChain([]);
    vi.mocked(supabase.from).mockImplementation(() => chain as never);

    await marcarPagoRealizado("p1", "s1", "2025-06-01");

    expect(chain.update).toHaveBeenCalledWith(
      expect.objectContaining({ pago_status: "realizado", fecha_pago: "2025-06-01" }),
    );
    expect(auditLog.update).toHaveBeenCalledWith(
      "servicios",
      "payment",
      "p1",
      expect.objectContaining({ pago_status: "pendiente" }),
      expect.objectContaining({ pago_status: "realizado" }),
    );
  });
});
