// Consultas de apoyo compartidas por los correos semanal y mensual.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import type {
  ClientLookup,
  PlanSla,
  PolizaSucursal,
  TicketLike,
} from "./report-metrics.ts";

export interface SlaContext {
  planes: Map<string, PlanSla>;
  polizas: PolizaSucursal[];
}

const ROLES_QUE_RESPONDEN = new Set(["admin", "owner", "tecnico", "auditor"]);

type FilaPrimeraRespuesta = {
  ticket_id: string | null;
  created_at: string | null;
  user_id?: string | null;
  is_internal?: boolean | null;
  profiles?: { role?: string | null } | null;
};

/**
 * Primera respuesta pública del personal de soporte por ticket.
 * Excluye notas internas, respuestas automáticas y comentarios del cliente
 * (correo entrante con user_id nulo o usuarios del portal con rol read_only).
 */
export async function fetchFirstResponseByTicket(
  supabase: SupabaseClient,
  ticketIds: readonly string[],
): Promise<Map<string, string>> {
  const firstByTicket = new Map<string, string>();
  const ids = [...new Set(ticketIds.filter(Boolean))];
  if (ids.length === 0) return firstByTicket;

  const CHUNK = 100;
  const PAGE = 1000;
  for (let i = 0; i < ids.length; i += CHUNK) {
    const chunk = ids.slice(i, i + CHUNK);
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from("ticket_comments")
        .select(
          "ticket_id, created_at, user_id, is_internal, profiles:user_id(role)",
        )
        .in("ticket_id", chunk)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, from + PAGE - 1);
      if (error) {
        console.warn("[report-data] No se pudieron leer comentarios:", error.message);
        break;
      }
      const page = (data ?? []) as FilaPrimeraRespuesta[];
      for (const row of page) {
        if (!row.ticket_id || !row.created_at) continue;
        if (row.is_internal === true || !row.user_id) continue;
        const rol = row.profiles?.role?.trim().toLowerCase();
        if (rol && !ROLES_QUE_RESPONDEN.has(rol)) continue;
        const previa = firstByTicket.get(row.ticket_id);
        if (!previa || Date.parse(row.created_at) < Date.parse(previa)) {
          firstByTicket.set(row.ticket_id, row.created_at);
        }
      }
      if (page.length < PAGE) break;
    }
  }
  return firstByTicket;
}

export async function fetchSlaContext(supabase: SupabaseClient): Promise<SlaContext> {
  const planes = new Map<string, PlanSla>();
  const polizas: PolizaSucursal[] = [];

  const [{ data: planesData, error: planesError }, { data: polizasData, error: polizasError }] =
    await Promise.all([
      supabase
        .from("policy_plans")
        .select("code, name, color_hex, sla_response_minutes, sla_resolution_hours"),
      supabase
        .from("service_policies")
        .select(
          "branch_id, start_date, end_date, policy_plans(code, name, color_hex, sla_response_minutes, sla_resolution_hours)",
        ),
    ]);

  if (planesError) console.warn("[report-data] policy_plans:", planesError.message);
  if (polizasError) console.warn("[report-data] service_policies:", polizasError.message);

  type PlanRow = {
    code: string;
    name: string;
    color_hex: string | null;
    sla_response_minutes: number;
    sla_resolution_hours: number;
  };
  for (const fila of (planesData ?? []) as PlanRow[]) {
    planes.set(fila.code, {
      code: fila.code,
      nombre: fila.name,
      colorHex: fila.color_hex,
      slaRespuestaMinutos: fila.sla_response_minutes,
      slaResolucionHoras: fila.sla_resolution_hours,
    });
  }

  type PolizaRow = {
    branch_id: string;
    start_date: string;
    end_date: string | null;
    policy_plans: PlanRow | null;
  };
  for (const fila of (polizasData ?? []) as PolizaRow[]) {
    if (!fila.policy_plans) continue;
    polizas.push({
      branchId: fila.branch_id,
      inicio: fila.start_date,
      fin: fila.end_date,
      plan: {
        code: fila.policy_plans.code,
        nombre: fila.policy_plans.name,
        colorHex: fila.policy_plans.color_hex,
        slaRespuestaMinutos: fila.policy_plans.sla_response_minutes,
        slaResolucionHoras: fila.policy_plans.sla_resolution_hours,
      },
    });
  }

  return { planes, polizas };
}

export async function fetchClientLookup(
  supabase: SupabaseClient,
  tickets: readonly TicketLike[],
): Promise<ClientLookup> {
  const branchIds = [...new Set(tickets.map((t) => t.branch_id).filter((id): id is string => Boolean(id)))];
  const clientIds = [...new Set(tickets.map((t) => t.client_id).filter((id): id is string => Boolean(id)))];
  const contactIds = [...new Set(tickets.map((t) => t.contact_id).filter((id): id is string => Boolean(id)))];

  const branchName = new Map<string, string>();
  const branchAccountName = new Map<string, string>();
  const clientName = new Map<string, string>();
  const contactName = new Map<string, string>();
  const contactAccountName = new Map<string, string>();
  const accountName = new Map<string, string>();

  const [branchesRes, clientsRes, contactsRes, accountsRes] = await Promise.all([
    branchIds.length > 0
      ? supabase.from("branches").select("id, name, account_id").in("id", branchIds)
      : Promise.resolve({ data: [], error: null }),
    clientIds.length > 0
      ? supabase.from("helpdesk_clients").select("id, full_name").in("id", clientIds)
      : Promise.resolve({ data: [], error: null }),
    contactIds.length > 0
      ? supabase.from("contacts").select("id, full_name, account_id").in("id", contactIds)
      : Promise.resolve({ data: [], error: null }),
    supabase.from("accounts").select("id, commercial_name"),
  ]);

  for (const row of (accountsRes.data ?? []) as Array<{ id: string; commercial_name: string | null }>) {
    if (row.commercial_name) accountName.set(row.id, row.commercial_name);
  }
  for (const row of (branchesRes.data ?? []) as Array<{ id: string; name: string | null; account_id: string | null }>) {
    if (row.name) branchName.set(row.id, row.name);
    const cuenta = row.account_id ? accountName.get(row.account_id) : null;
    if (cuenta) branchAccountName.set(row.id, cuenta);
  }
  for (const row of (clientsRes.data ?? []) as Array<{ id: string; full_name: string | null }>) {
    if (row.full_name) clientName.set(row.id, row.full_name);
  }
  for (const row of (contactsRes.data ?? []) as Array<{ id: string; full_name: string | null; account_id: string | null }>) {
    const nombre = row.full_name?.trim();
    if (nombre) contactName.set(row.id, nombre);
    const cuenta = row.account_id ? accountName.get(row.account_id) : null;
    if (cuenta) contactAccountName.set(row.id, cuenta);
  }

  return { branchName, branchAccountName, clientName, contactName, contactAccountName };
}

export async function fetchAssetLabels(
  supabase: SupabaseClient,
  tickets: readonly TicketLike[],
): Promise<Map<string, string>> {
  const labels = new Map<string, string>();
  const ids = [...new Set(tickets.map((t) => t.asset_id).filter((id): id is string => Boolean(id)))];
  if (ids.length === 0) return labels;
  const { data, error } = await supabase
    .from("assets")
    .select("id, serial_number, brand, model")
    .in("id", ids);
  if (error) {
    console.warn("[report-data] assets:", error.message);
    return labels;
  }
  for (const row of (data ?? []) as Array<{
    id: string;
    serial_number: string | null;
    brand: string | null;
    model: string | null;
  }>) {
    const nombre = [row.brand, row.model].filter(Boolean).join(" ");
    labels.set(row.id, row.serial_number || nombre || `Activo ${row.id.slice(0, 8)}`);
  }
  return labels;
}
