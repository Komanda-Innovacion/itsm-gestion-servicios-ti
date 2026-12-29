import { startOfDay, subDays, endOfDay } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import type {
  CustomerExperienceAlert,
  CustomerExperienceCopilotResponse,
  CustomerExperienceFilterOptions,
  CustomerExperienceFilterState,
  CustomerExperienceOverview,
  CustomerExperienceRiskTicket,
  CustomerExperienceTrendPoint,
} from "@/types/customerExperience";

export interface RangoExperiencia {
  from: string;
  to: string;
}

/** Convierte el periodo en días a un rango UTC consistente (día completo local). */
export function construirRangoExperiencia(
  filters: Pick<CustomerExperienceFilterState, "periodDays">,
  ahora: Date = new Date(),
): RangoExperiencia {
  const dias = Math.min(365, Math.max(1, Math.trunc(filters.periodDays || 30)));
  const desde = startOfDay(subDays(ahora, dias - 1));
  const hasta = endOfDay(ahora);
  return { from: desde.toISOString(), to: hasta.toISOString() };
}

function parametrosRpc(filters: CustomerExperienceFilterState) {
  const rango = construirRangoExperiencia(filters);
  return {
    p_from: rango.from,
    p_to: rango.to,
    p_client_id: filters.clientId,
    p_branch_id: filters.branchId,
    p_channel: filters.channel,
    p_sentiment: filters.sentiment,
    p_risk: filters.risk,
    p_agent_id: filters.agentId,
  };
}

async function mensajeDeErrorFuncion(error: unknown): Promise<string> {
  const err = error as {
    message?: string;
    context?: { clone?: () => { json: () => Promise<unknown> } };
  };
  try {
    const cuerpo = (await err?.context?.clone?.().json()) as { error?: unknown } | undefined;
    if (typeof cuerpo?.error === "string" && cuerpo.error.trim()) return cuerpo.error.trim();
  } catch (_error) {
    // sin cuerpo JSON: se usa el mensaje de transporte
  }
  return err?.message?.trim() || "No se pudo completar la consulta al copiloto.";
}

export const customerExperienceService = {
  async fetchOverview(filters: CustomerExperienceFilterState): Promise<CustomerExperienceOverview> {
    const { data, error } = await supabase.rpc(
      "customer_experience_overview" as never,
      parametrosRpc(filters) as never,
    );
    if (error) throw error;
    return (data ?? {}) as unknown as CustomerExperienceOverview;
  },

  async fetchTrends(
    filters: CustomerExperienceFilterState,
  ): Promise<CustomerExperienceTrendPoint[]> {
    const { data, error } = await supabase.rpc(
      "customer_experience_trends" as never,
      parametrosRpc(filters) as never,
    );
    if (error) throw error;
    return ((data ?? []) as unknown as CustomerExperienceTrendPoint[]).map((fila) => ({
      ...fila,
      eligible_customer: Number(fila.eligible_customer ?? 0),
      analyzed_customer: Number(fila.analyzed_customer ?? 0),
      positive: Number(fila.positive ?? 0),
      neutral: Number(fila.neutral ?? 0),
      negative: Number(fila.negative ?? 0),
      mixed: Number(fila.mixed ?? 0),
      undetermined: Number(fila.undetermined ?? 0),
      high_frustration: Number(fila.high_frustration ?? 0),
      eligible_agent: Number(fila.eligible_agent ?? 0),
      analyzed_agent: Number(fila.analyzed_agent ?? 0),
    }));
  },

  async fetchRiskTickets(
    filters: CustomerExperienceFilterState,
    limit = 50,
  ): Promise<CustomerExperienceRiskTicket[]> {
    const { data, error } = await supabase.rpc(
      "customer_experience_risk_tickets" as never,
      { ...parametrosRpc(filters), p_limit: limit } as never,
    );
    if (error) throw error;
    return (data ?? []) as unknown as CustomerExperienceRiskTicket[];
  },

  async fetchAlerts(
    filters: Pick<CustomerExperienceFilterState, "periodDays" | "clientId" | "branchId">,
  ): Promise<CustomerExperienceAlert[]> {
    const rango = construirRangoExperiencia(filters);
    const { data, error } = await supabase
      .from("customer_experience_alerts" as never)
      .select(
        `
        *,
        tickets(
          ticket_number,
          title,
          client_id,
          branch_id,
          helpdesk_clients(full_name),
          contacts(full_name)
        )
      `,
      )
      .gte("created_at", rango.from)
      .lte("created_at", rango.to)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    const filas = ((data ?? []) as unknown as CustomerExperienceAlert[]).filter((alerta) => {
      if (filters.clientId && alerta.tickets?.client_id !== filters.clientId) return false;
      if (filters.branchId && alerta.tickets?.branch_id !== filters.branchId) return false;
      return true;
    });
    return filas;
  },

  async updateAlertStatus(
    alertId: string,
    status: CustomerExperienceAlert["status"],
  ): Promise<CustomerExperienceAlert> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const ahora = new Date().toISOString();
    const cambios: Record<string, unknown> = { status };
    if (status === "acknowledged") {
      cambios.acknowledged_by = user?.id ?? null;
      cambios.acknowledged_at = ahora;
    }
    if (status === "resolved" || status === "dismissed") {
      cambios.resolved_at = ahora;
    }
    if (status === "new" || status === "in_progress") {
      cambios.resolved_at = null;
    }
    const { data, error } = await supabase
      .from("customer_experience_alerts" as never)
      .update(cambios as never)
      .eq("id", alertId)
      .select()
      .single();
    if (error) throw error;
    return data as unknown as CustomerExperienceAlert;
  },

  async fetchFilterOptions(): Promise<CustomerExperienceFilterOptions> {
    const [clientesRes, sucursalesRes, agentesRes] = await Promise.all([
      supabase.from("helpdesk_clients" as never).select("id, full_name").order("full_name").limit(500),
      supabase.from("branches" as never).select("id, name").order("name").limit(500),
      supabase
        .from("profiles" as never)
        .select("id, full_name, username, role")
        .in("role", ["admin", "owner", "tecnico"])
        .order("full_name")
        .limit(200),
    ]);

    return {
      clientes: ((clientesRes.data ?? []) as Array<{ id: string; full_name?: string | null }>).map(
        (c) => ({ id: c.id, nombre: c.full_name?.trim() || "Cliente sin nombre" }),
      ),
      sucursales: ((sucursalesRes.data ?? []) as Array<{ id: string; name?: string | null }>).map(
        (s) => ({ id: s.id, nombre: s.name?.trim() || "Sucursal sin nombre" }),
      ),
      agentes: (
        (agentesRes.data ?? []) as Array<{
          id: string;
          full_name?: string | null;
          username?: string | null;
        }>
      ).map((a) => ({ id: a.id, nombre: a.full_name?.trim() || a.username?.trim() || "Agente" })),
    };
  },

  async askCopilot(
    question: string,
    filters: CustomerExperienceFilterState,
  ): Promise<CustomerExperienceCopilotResponse> {
    const rango = construirRangoExperiencia(filters);
    const { data, error } = await supabase.functions.invoke("intelligence-copilot", {
      body: {
        question,
        from: rango.from,
        to: rango.to,
        client_id: filters.clientId,
        branch_id: filters.branchId,
        channel: filters.channel,
        agent_id: filters.agentId,
      },
    });
    if (error) throw new Error(await mensajeDeErrorFuncion(error));
    const respuesta = data as CustomerExperienceCopilotResponse & { error?: string };
    if (respuesta?.error) throw new Error(respuesta.error);
    if (!respuesta?.respuesta) throw new Error("El copiloto no devolvió una respuesta.");
    return respuesta;
  },
};
