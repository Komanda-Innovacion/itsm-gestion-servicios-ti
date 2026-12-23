import { describe, expect, it, vi, beforeEach, afterEach } from "vite-plus/test";

/**
 * Regresión del bug "la póliza desaparece al recargar la página".
 *
 * Causa: `service_policies` se consultaba con el join `policy_plans!inner(*)`.
 * Un INNER JOIN descarta la fila cuando el plan no es visible (plan con
 * `is_active = false` o filtrado por RLS), así que la póliza se guardaba en la
 * BD pero no aparecía en la tabla al recargar.
 *
 * Estos tests fijan el contrato: las consultas de listado/creación/actualización
 * deben usar LEFT JOIN (`policy_plans(*)`), nunca `!inner`.
 */

const select = vi.fn();
const insert = vi.fn();
const update = vi.fn();
const delete_ = vi.fn();
const eq = vi.fn();
const order = vi.fn();
const single = vi.fn();
const limit = vi.fn();
const from = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from },
}));

const { servicePolicyService } = await import("./servicePolicyService");

/** Captura el `select()` de la consulta más reciente. */
function selectDe(llamada: number): string {
  return select.mock.calls[llamada]?.[0] ?? "";
}

beforeEach(() => {
  vi.clearAllMocks();
  from.mockReturnValue({ select, insert, update, delete: delete_ });
  select.mockReturnValue({ eq, order, limit, single });
  insert.mockReturnValue({ select });
  update.mockReturnValue({ eq, select });
  // Cadena encadenable: .eq().eq().order().limit().single()
  eq.mockReturnValue({ eq, order, limit, single, select });
  order.mockReturnValue({ order, limit, single, select });
  limit.mockReturnValue({ limit, single, select });
  single.mockResolvedValue({ data: [], error: null });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("servicePolicyService: consulta de pólizas", () => {
  it("fetchByBranch usa LEFT JOIN con policy_plans (no inner)", async () => {
    await servicePolicyService.fetchByBranch("sucursal-1");

    const consulta = selectDe(0);
    expect(consulta).toContain("policy_plans(*)");
    expect(consulta).not.toContain("!inner");
  });

  it("fetchByBranch no filtra por is_active del plan", async () => {
    await servicePolicyService.fetchByBranch("sucursal-1");

    // Un filtro por `policy_plans.is_active` volvería a esconder las pólizas
    // con plan inactivo: el listado debe traerlas todas.
    expect(selectDe(0)).not.toContain("policy_plans.is_active");
  });

  it("fetchAll lista todas las pólizas en una sola consulta", async () => {
    await servicePolicyService.fetchAll();

    expect(from).toHaveBeenCalledWith("service_policies");
    expect(selectDe(0)).toContain("policy_plans(*)");
    expect(selectDe(0)).not.toContain("!inner");
    // Una sola consulta: el listado no debe iterar sucursal por sucursal.
    expect(from).toHaveBeenCalledTimes(1);
  });

  it("create devuelve la póliza aunque el plan no venga en el join", async () => {
    single.mockResolvedValue({
      data: { id: "p1", branch_id: "s1", policy_plan_id: "pl1", policy_plans: null },
      error: null,
    });

    const resultado = await servicePolicyService.create({
      branch_id: "s1",
      policy_plan_id: "pl1",
      start_date: "2026-01-01",
    } as any);

    expect(resultado.id).toBe("p1");
    expect(selectDe(0)).not.toContain("!inner");
  });

  it("update devuelve la póliza aunque el plan no venga en el join", async () => {
    single.mockResolvedValue({
      data: { id: "p1", branch_id: "s1", policy_plan_id: "pl1", policy_plans: null },
      error: null,
    });

    const resultado = await servicePolicyService.update("p1", { status: "active" } as any);

    expect(resultado.id).toBe("p1");
    expect(selectDe(0)).not.toContain("!inner");
  });

  it("fetchActiveByBranch sí exige plan activo (cobertura vigente)", async () => {
    await servicePolicyService.fetchActiveByBranch("sucursal-1");

    // Inner join + filtro por is_active: aquí SÍ se quiere excluir la póliza
    // si su plan está inactivo (no hay cobertura vigente).
    expect(selectDe(0)).toContain("policy_plans!inner(*)");
    expect(eq).toHaveBeenCalledWith("policy_plans.is_active", true);
  });
});
