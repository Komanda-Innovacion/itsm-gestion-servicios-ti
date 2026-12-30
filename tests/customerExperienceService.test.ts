import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { endOfDay, startOfDay, subDays } from "date-fns";

const supabaseMocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  invoke: vi.fn(),
  getUser: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: supabaseMocks.rpc,
    from: supabaseMocks.from,
    functions: { invoke: supabaseMocks.invoke },
    auth: { getUser: supabaseMocks.getUser },
  },
}));

import {
  construirRangoExperiencia,
  customerExperienceService,
} from "@/services/customerExperienceService";
import {
  CUSTOMER_EXPERIENCE_FILTROS_INICIALES,
  type CustomerExperienceFilterState,
} from "@/types/customerExperience";

const FILTROS_BASE: CustomerExperienceFilterState = {
  ...CUSTOMER_EXPERIENCE_FILTROS_INICIALES,
  periodDays: 7,
  clientId: "11111111-1111-4111-8111-111111111111",
  branchId: "22222222-2222-4222-8222-222222222222",
  channel: "ticket_comment",
  sentiment: "negative",
  risk: "high",
  agentId: "33333333-3333-4333-8333-333333333333",
};

describe("construirRangoExperiencia", () => {
  it("convierte el periodo en un rango de día completo local", () => {
    const ahora = new Date(2026, 11, 29, 12, 0, 0);
    const rango = construirRangoExperiencia({ periodDays: 7 }, ahora);
    expect(rango.from).toBe(startOfDay(subDays(ahora, 6)).toISOString());
    expect(rango.to).toBe(endOfDay(ahora).toISOString());
  });

  it("normaliza periodos inválidos o fuera de rango", () => {
    const ahora = new Date(2026, 11, 29, 12, 0, 0);
    expect(construirRangoExperiencia({ periodDays: 0 }, ahora).from).toBe(
      startOfDay(subDays(ahora, 29)).toISOString(),
    );
    expect(construirRangoExperiencia({ periodDays: -5 }, ahora).from).toBe(
      startOfDay(ahora).toISOString(),
    );
    expect(construirRangoExperiencia({ periodDays: 500 }, ahora).from).toBe(
      startOfDay(subDays(ahora, 364)).toISOString(),
    );
  });
});

describe("customerExperienceService — integración con RPC", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 29, 12, 0, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("fetchOverview envía los filtros esperados a customer_experience_overview", async () => {
    const overview = { period: { from: "a", to: "b" }, coverage: {} };
    supabaseMocks.rpc.mockResolvedValue({ data: overview, error: null });

    const resultado = await customerExperienceService.fetchOverview(FILTROS_BASE);

    expect(resultado).toEqual(overview);
    const rango = construirRangoExperiencia(FILTROS_BASE);
    expect(supabaseMocks.rpc).toHaveBeenCalledWith("customer_experience_overview", {
      p_from: rango.from,
      p_to: rango.to,
      p_client_id: FILTROS_BASE.clientId,
      p_branch_id: FILTROS_BASE.branchId,
      p_channel: FILTROS_BASE.channel,
      p_sentiment: FILTROS_BASE.sentiment,
      p_risk: FILTROS_BASE.risk,
      p_agent_id: FILTROS_BASE.agentId,
    });
  });

  it("fetchOverview propaga errores de la RPC", async () => {
    supabaseMocks.rpc.mockResolvedValue({ data: null, error: new Error("RPC caída") });
    await expect(customerExperienceService.fetchOverview(FILTROS_BASE)).rejects.toThrow("RPC caída");
  });

  it("fetchTrends normaliza contadores numéricos devueltos como texto por PostgREST", async () => {
    supabaseMocks.rpc.mockResolvedValue({
      data: [
        {
          bucket: "2026-12-28",
          eligible_customer: "4",
          analyzed_customer: "3",
          positive: "1",
          neutral: "1",
          negative: "1",
          mixed: null,
          undetermined: "0",
          avg_sentiment_score: "45.5",
          high_frustration: "1",
          eligible_agent: "2",
          analyzed_agent: "2",
          avg_clarity: "80",
          avg_empathy: "75",
          avg_professionalism: "90",
          avg_resolution_orientation: "70",
          avg_next_steps_clarity: "65",
        },
      ],
      error: null,
    });

    const filas = await customerExperienceService.fetchTrends(FILTROS_BASE);

    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      bucket: "2026-12-28",
      eligible_customer: 4,
      analyzed_customer: 3,
      positive: 1,
      neutral: 1,
      negative: 1,
      mixed: 0,
      undetermined: 0,
      high_frustration: 1,
      eligible_agent: 2,
      analyzed_agent: 2,
    });
  });

  it("fetchRiskTickets envía p_limit y devuelve las filas autorizadas", async () => {
    const fila = {
      ticket_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      ticket_number: "TCK-000001",
      risk_level: "high",
      risk_reasons: ["Sentimiento negativo"],
    };
    supabaseMocks.rpc.mockResolvedValue({ data: [fila], error: null });

    const resultado = await customerExperienceService.fetchRiskTickets(FILTROS_BASE, 25);

    expect(resultado).toEqual([fila]);
    expect(supabaseMocks.rpc).toHaveBeenCalledWith(
      "customer_experience_risk_tickets",
      expect.objectContaining({
        p_limit: 25,
        p_client_id: FILTROS_BASE.clientId,
        p_sentiment: "negative",
        p_risk: "high",
      }),
    );
  });

  it("fetchAlerts aplana los datos del ticket/contacto del feed de alertas", async () => {
    supabaseMocks.rpc.mockResolvedValue({
      data: [
        {
          id: "alerta-1",
          ticket_id: "ticket-1",
          interaction_id: "interaccion-1",
          analysis_id: "analisis-1",
          alert_type: "negative_sentiment",
          severity: "high",
          title: "Sentimiento negativo",
          description: "Revisar seguimiento",
          evidence: [{ excerpt: "Extracto", category: "tono", explanation: "Negativo" }],
          recommendation: "Dar seguimiento",
          status: "new",
          assigned_to: null,
          acknowledged_by: null,
          acknowledged_at: null,
          resolved_at: null,
          created_at: "2026-12-29T10:00:00.000Z",
          updated_at: "2026-12-29T10:00:00.000Z",
          ticket_number: "TCK-000001",
          ticket_title: "Sin acceso",
          ticket_client_id: "cliente-1",
          ticket_branch_id: "sucursal-1",
          client_name: "Cliente Sintético",
          contact_name: "Contacto Sintético",
        },
      ],
      error: null,
    });

    const alertas = await customerExperienceService.fetchAlerts(FILTROS_BASE);

    expect(alertas).toHaveLength(1);
    expect(alertas[0].id).toBe("alerta-1");
    expect(alertas[0].tickets).toEqual({
      ticket_number: "TCK-000001",
      title: "Sin acceso",
      client_id: "cliente-1",
      branch_id: "sucursal-1",
      helpdesk_clients: { full_name: "Cliente Sintético" },
      contacts: { full_name: "Contacto Sintético" },
    });
    expect(supabaseMocks.rpc).toHaveBeenCalledWith(
      "customer_experience_alerts_feed",
      expect.objectContaining({ p_limit: 100, p_channel: "ticket_comment" }),
    );
  });

  it("updateAlertStatus registra quién reconoce y la fecha de resolución", async () => {
    const single = vi.fn().mockResolvedValue({
      data: { id: "alerta-1", status: "acknowledged" },
      error: null,
    });
    const select = vi.fn(() => ({ single }));
    const eq = vi.fn(() => ({ select }));
    const update = vi.fn(() => ({ eq }));
    supabaseMocks.from.mockReturnValue({ update });
    supabaseMocks.getUser.mockResolvedValue({ data: { user: { id: "usuario-staff" } } });

    const resultada = await customerExperienceService.updateAlertStatus(
      "alerta-1",
      "acknowledged",
    );

    expect(resultada).toEqual({ id: "alerta-1", status: "acknowledged" });
    expect(supabaseMocks.from).toHaveBeenCalledWith("customer_experience_alerts");
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "acknowledged",
        acknowledged_by: "usuario-staff",
      }),
    );
    expect(eq).toHaveBeenCalledWith("id", "alerta-1");

    vi.clearAllMocks();
    const singleResuelto = vi.fn().mockResolvedValue({
      data: { id: "alerta-1", status: "resolved" },
      error: null,
    });
    const selectResuelto = vi.fn(() => ({ single: singleResuelto }));
    const eqResuelto = vi.fn(() => ({ select: selectResuelto }));
    const updateResuelto = vi.fn(() => ({ eq: eqResuelto }));
    supabaseMocks.from.mockReturnValue({ update: updateResuelto });
    supabaseMocks.getUser.mockResolvedValue({ data: { user: { id: "usuario-staff" } } });

    await customerExperienceService.updateAlertStatus("alerta-1", "resolved");
    expect(updateResuelto).toHaveBeenCalledWith(
      expect.objectContaining({ status: "resolved", resolved_at: expect.any(String) }),
    );
  });

  it("fetchFilterOptions normaliza las opciones de filtros", async () => {
    supabaseMocks.from.mockImplementation((tabla: string) => {
      if (tabla === "profiles") {
        return {
          select: () => ({
            in: () => ({
              order: () => ({
                limit: () =>
                  Promise.resolve({
                    data: [
                      { id: "agente-1", full_name: "", username: "agente@ejemplo.test", role: "tecnico" },
                    ],
                    error: null,
                  }),
              }),
            }),
          }),
        };
      }
      if (tabla === "branches") {
        return {
          select: () => ({
            order: () => ({
              limit: () =>
                Promise.resolve({
                  data: [{ id: "sucursal-1", name: "Sucursal Centro" }],
                  error: null,
                }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          order: () => ({
            limit: () =>
              Promise.resolve({
                data: [{ id: "cliente-1", full_name: "Cliente Sintético" }],
                error: null,
              }),
          }),
        }),
      };
    });

    const opciones = await customerExperienceService.fetchFilterOptions();

    expect(opciones).toEqual({
      clientes: [{ id: "cliente-1", nombre: "Cliente Sintético" }],
      sucursales: [{ id: "sucursal-1", nombre: "Sucursal Centro" }],
      agentes: [{ id: "agente-1", nombre: "agente@ejemplo.test" }],
    });
  });

  it("askCopilot invoca la Edge Function con la pregunta y los filtros serializados", async () => {
    const respuesta = {
      respuesta: "Resumen del periodo.",
      respondido_por_ia: true,
      periodo: { from: "2026-12-23T00:00:00.000Z", to: "2026-12-29T23:59:59.999Z" },
      registros_utilizados: {
        interacciones_elegibles: 1,
        interacciones_analizadas: 1,
        cobertura_cliente_pct: 100,
        cobertura_agente_pct: null,
        tickets_riesgo_mostrados: 0,
        alertas_mostradas: 0,
      },
      evidencia: [],
      limitaciones: [],
    };
    supabaseMocks.invoke.mockResolvedValue({ data: respuesta, error: null });

    const resultado = await customerExperienceService.askCopilot("¿Qué pasó?", FILTROS_BASE);

    expect(resultado).toEqual(respuesta);
    const rango = construirRangoExperiencia(FILTROS_BASE);
    expect(supabaseMocks.invoke).toHaveBeenCalledWith("intelligence-copilot", {
      body: {
        question: "¿Qué pasó?",
        from: rango.from,
        to: rango.to,
        client_id: FILTROS_BASE.clientId,
        branch_id: FILTROS_BASE.branchId,
        channel: FILTROS_BASE.channel,
        sentiment: FILTROS_BASE.sentiment,
        risk: FILTROS_BASE.risk,
        agent_id: FILTROS_BASE.agentId,
      },
    });
  });

  it("askCopilot propaga el error legible del cuerpo JSON de la función", async () => {
    supabaseMocks.invoke.mockResolvedValue({
      data: null,
      error: {
        message: "Edge Function returned a non-2xx status code",
        context: {
          clone: () => ({
            json: async () => ({ error: "No autorizado para consultar inteligencia" }),
          }),
        },
      },
    });

    await expect(customerExperienceService.askCopilot("Pregunta", FILTROS_BASE)).rejects.toThrow(
      "No autorizado para consultar inteligencia",
    );
  });

  it("askCopilot rechaza respuestas vacías o con campo error", async () => {
    supabaseMocks.invoke.mockResolvedValue({
      data: { error: "La consulta no pudo prepararse de forma segura." },
      error: null,
    });
    await expect(customerExperienceService.askCopilot("Pregunta", FILTROS_BASE)).rejects.toThrow(
      "La consulta no pudo prepararse de forma segura.",
    );

    supabaseMocks.invoke.mockResolvedValue({
      data: { respondido_por_ia: false },
      error: null,
    });
    await expect(customerExperienceService.askCopilot("Pregunta", FILTROS_BASE)).rejects.toThrow(
      "El copiloto no devolvió una respuesta.",
    );
  });
});
