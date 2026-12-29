import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const { rpcMock, invokeMock, orderMock, limitMock, selectMock, fromMock } = vi.hoisted(() => {
  const limitMock = vi.fn(() => Promise.resolve({ data: [], error: null }));
  const orderMock = vi.fn(() => ({ limit: limitMock }));
  const selectMock = vi.fn(() => ({ order: orderMock }));
  const fromMock = vi.fn(() => ({ select: selectMock }));
  return {
    rpcMock: vi.fn(() => Promise.resolve({ data: 8, error: null })),
    invokeMock: vi.fn(() =>
      Promise.resolve({
        data: { success: true, sent: 2, failed: 0, skipped: 0, total: 2 },
        error: null,
      }),
    ),
    orderMock,
    limitMock,
    selectMock,
    fromMock,
  };
});

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: rpcMock,
    from: fromMock,
    functions: { invoke: invokeMock },
  },
}));

import { eosScorecardService } from "@/services/eosScorecardService";
import { eosAlertsService } from "@/services/eosAlertsService";

describe("Fase 3 EOS — métricas automáticas y alertas", () => {
  beforeEach(() => {
    rpcMock.mockClear();
    invokeMock.mockClear();
    fromMock.mockClear();
    selectMock.mockClear();
    orderMock.mockClear();
    limitMock.mockClear();
  });

  it("recalcula métricas invocando eos_sync_metricas con la semana normalizada", async () => {
    const actualizadas = await eosScorecardService.recalcularMetricas("2026-12-30");
    expect(rpcMock).toHaveBeenCalledWith("eos_sync_metricas", { p_semana: "2026-12-28" });
    expect(actualizadas).toBe(8);
  });

  it("envía alertas pendientes mediante la Edge Function send-eos-alerts", async () => {
    const resultado = await eosAlertsService.enviarPendientes();
    expect(invokeMock).toHaveBeenCalledWith("send-eos-alerts", {
      body: { trigger: "manual" },
    });
    expect(resultado).toMatchObject({ success: true, sent: 2, failed: 0, total: 2 });
  });

  it("lista alertas recientes ordenadas por fecha", async () => {
    limitMock.mockResolvedValueOnce({
      data: [
        {
          id: "alerta-1",
          tipo: "metrica_en_rojo",
          titulo: "Métrica en rojo: Tickets abiertos",
          mensaje: "Detalle",
          owner_id: "owner-1",
          metrica_id: "metrica-1",
          rock_id: null,
          semana_inicio: "2026-12-28",
          enviada_en: null,
          error_envio: null,
          created_at: "2026-12-28T08:00:00.000Z",
        },
      ],
      error: null,
    });

    const alertas = await eosAlertsService.fetchRecientes(5);
    expect(fromMock).toHaveBeenCalledWith("eos_alertas");
    expect(selectMock).toHaveBeenCalledWith("*");
    expect(orderMock).toHaveBeenCalledWith("created_at", { ascending: false });
    expect(limitMock).toHaveBeenCalledWith(5);
    expect(alertas).toHaveLength(1);
    expect(alertas[0]).toMatchObject({
      id: "alerta-1",
      tipo: "metrica_en_rojo",
      owner_id: "owner-1",
    });
  });
});
