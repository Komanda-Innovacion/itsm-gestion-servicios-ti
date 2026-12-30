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
import {
  CANALES_OFICIALES,
  esCanalOficial,
  type CanalOficial,
} from "@/types/channels";

/** Valida el filtro de canal antes de consultar RPC o copiloto. */
export function validarCanalFiltro(canal: unknown): CanalOficial | null {
  if (canal === null || canal === undefined || canal === "") return null;
  if (!esCanalOficial(canal)) {
    throw new Error(
      `Canal inválido. Valores permitidos: ${CANALES_OFICIALES.join(", ")}.`,
    );
  }
  return canal;
}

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
    p_channel: validarCanalFiltro(filters.channel),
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

  async fetchAlerts(filters: CustomerExperienceFilterState): Promise<CustomerExperienceAlert[]> {
    const rango = construirRangoExperiencia(filters);
    const canal = validarCanalFiltro(filters.channel);
    const { data, error } = await supabase.rpc(
      "customer_experience_alerts_feed" as never,
      {
        p_from: rango.from,
        p_to: rango.to,
        p_client_id: filters.clientId,
        p_branch_id: filters.branchId,
        p_channel: canal,
        p_sentiment: filters.sentiment,
        p_risk: filters.risk,
        p_agent_id: filters.agentId,
        p_limit: 100,
      } as never,
    );
    if (error) throw error;
    type FilaFeed = CustomerExperienceAlert & {
      ticket_number?: string | null;
      ticket_title?: string | null;
      ticket_client_id?: string | null;
      ticket_branch_id?: string | null;
      client_name?: string | null;
      contact_name?: string | null;
    };
    const filas = (data ?? []) as unknown as FilaFeed[];
    return filas.map((fila) => ({
      id: fila.id,
      ticket_id: fila.ticket_id,
      interaction_id: fila.interaction_id,
      analysis_id: fila.analysis_id,
      alert_type: fila.alert_type,
      severity: fila.severity,
      title: fila.title,
      description: fila.description,
      evidence: fila.evidence,
      recommendation: fila.recommendation,
      status: fila.status,
      assigned_to: fila.assigned_to,
      acknowledged_by: fila.acknowledged_by,
      acknowledged_at: fila.acknowledged_at,
      resolved_at: fila.resolved_at,
      created_at: fila.created_at,
      updated_at: fila.updated_at,
      tickets: {
        ticket_number: fila.ticket_number ?? null,
        title: fila.ticket_title ?? null,
        client_id: fila.ticket_client_id ?? null,
        branch_id: fila.ticket_branch_id ?? null,
        helpdesk_clients: fila.client_name ? { full_name: fila.client_name } : null,
        contacts: fila.contact_name ? { full_name: fila.contact_name } : null,
      },
    }));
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
    const canal = validarCanalFiltro(filters.channel);
    const { data, error } = await supabase.functions.invoke("intelligence-copilot", {
      body: {
        question,
        from: rango.from,
        to: rango.to,
        client_id: filters.clientId,
        branch_id: filters.branchId,
        channel: canal,
        sentiment: filters.sentiment,
        risk: filters.risk,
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
