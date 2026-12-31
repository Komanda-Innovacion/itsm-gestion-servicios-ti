import { supabase } from "@/integrations/supabase/client";
import {
  cumplimientoSla,
  desglosarSla,
  evaluarSlaTickets,
  type DesgloseSla,
  type EvaluacionSlaTicket,
  type PlanSla,
  type PolizaSucursal,
} from "./helpdeskSla";
import {
  differenceInMinutes,
  differenceInHours,
  parseISO,
  startOfDay,
  endOfDay,
  startOfWeek,
  startOfMonth,
  format,
  subMonths,
} from "date-fns";

interface TicketWithDetails {
  id: string;
  ticket_number: string;
  title: string;
  status: string;
  priority: string;
  category_id: string | null;
  client_id: string | null;
  assigned_to: string | null;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  branch_id: string | null;
  policy_tier_snapshot: string | null;
  sla_due_at: string | null;
  ticket_categories?: { name: string; color: string } | null;
  profiles?: { full_name: string | null; username: string | null } | null;
  assigned_profile?: { full_name: string | null; username: string | null } | null;
  branches?: { name: string; accounts?: { commercial_name: string } | null } | null;
  contacts?: {
    full_name: string | null;
    accounts?: { commercial_name: string | null } | null;
  } | null;
  helpdesk_clients?: {
    full_name: string;
    business_units?: { name: string } | null;
  } | null;
}

interface TicketComment {
  id: string;
  ticket_id: string;
  created_at: string;
  user_id?: string | null;
  is_internal?: boolean | null;
  profiles?: { role?: string | null } | null;
}

interface TicketReopen {
  ticket_id: string;
  created_at: string;
  actor_nombre?: string | null;
  actor_tipo?: string | null;
}

// Detalle de un ticket que tuvo al menos una reapertura dentro del periodo.
export interface ReopenedTicketDetail {
  ticketId: string;
  ticketNumber: string;
  title: string;
  status: string;
  priority: string;
  category: string | null;
  assignedTo: string | null;
  clientName: string | null;
  createdAt: string;
  reopenCount: number;
  firstReopenAt: string;
  lastReopenAt: string;
  reopenedBy: string | null;
  reopenedByType: string | null;
}

export interface HelpdeskAnalyticsFilters {
  startDate?: string;
  endDate?: string;
}

// Trend data comparing current vs previous period
export interface TrendData {
  change: number | null; // Percentage change
  previousValue: number;
}

export interface HelpdeskAnalytics {
  // Desempeño Operativo
  totalTickets: number;
  ticketsToday: number;
  ticketsThisWeek: number;
  ticketsThisMonth: number;
  ticketsResolved: number;
  ticketsResolvedThisMonth: number;
  backlog: number;
  mttrMinutes: number; // Mean Time To Resolve (en minutos totales)
  mttaSeconds: number; // Mean Time To Acknowledge (en segundos totales)

  // Tendencias comparando con período anterior
  trends: {
    totalTickets: TrendData;
    ticketsResolved: TrendData;
    backlog: TrendData;
    mttrMinutes: TrendData;
    mttaSeconds: TrendData;
    slaResponseRate: TrendData;
    slaResolutionRate: TrendData;
    reopenedTickets: TrendData;
  };

  // Eficiencia y Calidad
  slaResponseRate: number;
  slaResolutionRate: number;
  reopenedTickets: number;
  reopenRate: number;
  reopenedTicketDetails: ReopenedTicketDetail[];

  // Tipología
  ticketsByCategory: { name: string; count: number; color: string }[];
  ticketsByPriority: { priority: string; count: number }[];
  ticketsByStatus: { status: string; count: number }[];

  // Rendimiento del Equipo
  ticketsByAgent: {
    name: string;
    assigned: number;
    resolved: number;
    avgResolutionTime: number;
    slaRate: number;
    avgResponseTime: number;
  }[];

  // Tendencias
  ticketTrend: { date: string; count: number; resolved: number }[];

  // Distribución temporal
  ticketsByHour: { hour: number; count: number }[];
  ticketsByDay: { day: string; count: number }[];

  // BI Analytics avanzado
  ticketsByDayHour: { dayOfWeek: number; hour: number; count: number }[];
  funnelData: { stage: string; count: number; conversionRate: number }[];
  ubMetrics: {
    name: string;
    cost: number;
    volume: number;
    satisfaction: number;
    openTickets: number;
  }[];

  // Status Evolution (Stacked Area)
  statusEvolution: { date: string; nuevo: number; abierto: number; cerrado: number }[];

  // Rankings
  agentRankings: {
    name: string;
    resolved: number;
    slaRate: number;
    avgResolutionTime: number;
  }[];

  // Treemap Investment
  investmentTreemap: {
    name: string;
    value: number;
    children?: { name: string; value: number }[];
  }[];

  // Bubble Chart
  bubbleData: {
    name: string;
    cost: number;
    volume: number;
    uptime: number;
  }[];

  // Likert Satisfaction
  likertData: {
    category: string;
    responses: { rating: number; count: number }[];
  }[];

  supplierRankings: {
    name: string;
    totalPurchases: number;
    totalSpent: number;
  }[];

  // SLA Compliance (null cuando no hay tickets medibles)
  slaCompliance: {
    response: number | null;
    resolution: number | null;
  };

  // Desgloses de cumplimiento contra la póliza de cada cliente
  slaByPolicy: DesgloseSla[];
  slaByClient: DesgloseSla[];
  /** Tickets sin póliza resoluble: no se miden contra ningún SLA. */
  slaSinPoliza: number;
  slaMedibles: {
    respuesta: number;
    resolucion: number;
  };

  // Category Rankings
  categoryRankings: {
    name: string;
    count: number;
    avgResolutionHours: number;
    slaRate: number;
  }[];

  // KPI Values for Correlation Matrix
  kpiValues: { name: string; value: number }[];
  kpiCorrelations: { kpiA: string; kpiB: string; correlation: number }[];

  // Sankey Nodes & Links
  sankeyNodes: { name: string; color: string }[];
  sankeyLinks: { source: string; target: string; value: number }[];

  // Flujo real Categoría → Estado (sin duplicar el total de tickets)
  categoryStatusFlow: { category: string; status: string; count: number }[];
}

// Los umbrales SLA ya no son fijos por prioridad: cada ticket se mide contra
// la póliza asignada a su cliente (`policy_plans` vía `policy_tier_snapshot`).
// La evaluación vive en `./helpdeskSla`.

const PAGE_SIZE = 1000;

// Helper to calculate percentage change
function calculateChange(current: number, previous: number): number | null {
  if (previous === 0) {
    return current > 0 ? 100 : null;
  }
  return Math.round(((current - previous) / previous) * 100);
}

/** Variación porcentual entre dos tasas; null si algún periodo no tuvo medibles. */
function calculateRateChange(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null) return null;
  return calculateChange(current, previous);
}

/** Límites UTC del rango de fechas interpretado en la zona local del usuario. */
function limitesRangoFechas(filters?: HelpdeskAnalyticsFilters): {
  inicio: string | null;
  fin: string | null;
} {
  const parse = (valor?: string) => (valor ? parseISO(valor) : null);
  const desde = parse(filters?.startDate);
  const hasta = parse(filters?.endDate);
  return {
    inicio: desde && !Number.isNaN(desde.getTime()) ? startOfDay(desde).toISOString() : null,
    fin: hasta && !Number.isNaN(hasta.getTime()) ? endOfDay(hasta).toISOString() : null,
  };
}

const ROLES_QUE_RESPONDEN = new Set(["admin", "owner", "tecnico", "auditor"]);

/**
 * Una respuesta de personal es un comentario público (no nota interna) hecho
 * por un usuario de soporte. Los correos entrantes se guardan con user_id
 * nulo y los clientes del portal tienen rol read_only: ninguno debe contar
 * como primera respuesta del equipo.
 */
function esRespuestaDePersonal(comment: TicketComment): boolean {
  if (comment.is_internal === true) return false;
  if (!comment.user_id) return false;
  const rol = comment.profiles?.role?.trim().toLowerCase();
  if (rol) return ROLES_QUE_RESPONDEN.has(rol);
  // Si el perfil no vino en el embed (RLS), no descartamos la respuesta:
  // mejor medirla que vaciar el denominador de SLA.
  return true;
}

/** Primer comentario de respuesta del personal por ticket. */
function construirPrimerasRespuestas(
  comments: readonly TicketComment[],
): Map<string, string> {
  const primeras = new Map<string, { ms: number; iso: string }>();
  for (const comment of comments) {
    if (!comment.ticket_id || !comment.created_at) continue;
    if (!esRespuestaDePersonal(comment)) continue;
    const ms = Date.parse(comment.created_at);
    if (!Number.isFinite(ms)) continue;
    const actual = primeras.get(comment.ticket_id);
    if (!actual || ms < actual.ms) {
      primeras.set(comment.ticket_id, { ms, iso: comment.created_at });
    }
  }
  return new Map(Array.from(primeras.entries()).map(([id, valor]) => [id, valor.iso]));
}

// Fetch ticket comments in chunks/pages to avoid URL limits and the 1000-row cap.
async function fetchTicketCommentsByTicketIds(ticketIds: string[]): Promise<TicketComment[]> {
  const CHUNK_SIZE = 100;
  const results: TicketComment[] = [];

  for (let i = 0; i < ticketIds.length; i += CHUNK_SIZE) {
    const chunk = ticketIds.slice(i, i + CHUNK_SIZE);

    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await supabase
        .from("ticket_comments")
        .select(
          "id, ticket_id, created_at, user_id, is_internal, profiles:user_id(role)",
        )
        .in("ticket_id", chunk)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, from + PAGE_SIZE - 1);

      if (error) {
        console.error("Error fetching ticket_comments chunk:", error);
        throw error;
      }

      const page = (data || []) as unknown as TicketComment[];
      results.push(...page);
      if (page.length < PAGE_SIZE) break;
    }
  }

  return results;
}

// Fetch reopen events (accion='reapertura') filtered by reopen date (created_at).
// Uses server-side date filters + pagination to avoid the 1000-row limit.
async function fetchTicketReopens(startDate?: string, endDate?: string): Promise<TicketReopen[]> {
  const { inicio, fin } = limitesRangoFechas({ startDate, endDate });
  const results: TicketReopen[] = [];
  let offset = 0;

  for (;;) {
    let query = supabase
      .from("ticket_history")
      .select("ticket_id, created_at, actor_nombre, actor_tipo")
      .eq("accion", "reapertura")
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (inicio) {
      query = query.gte("created_at", inicio);
    }
    if (fin) {
      query = query.lte("created_at", fin);
    }

    const { data, error } = await query;
    if (error) {
      console.error("Error fetching ticket_history reaperturas:", error);
      throw error;
    }

    const page = (data || []) as unknown as TicketReopen[];
    results.push(...page);
    if (page.length < PAGE_SIZE) break;
    offset += PAGE_SIZE;
  }

  return results;
}

// Detalle de los tickets reabiertos en el periodo: agrupa los eventos de
// reapertura por ticket y los cruza con la informacion actual del ticket.
// Reusa los eventos ya traidos por calculateHelpdeskAnalytics (mismo filtro y periodo).
async function fetchReopenedTicketDetails(
  reopens: TicketReopen[],
): Promise<ReopenedTicketDetail[]> {
  if (reopens.length === 0) return [];

  const CHUNK_SIZE = 100;
  const ticketIds = [...new Set(reopens.map((r) => r.ticket_id))];

  type ReopenedTicketRow = TicketWithDetails & {
    helpdesk_clients?: { full_name?: string | null } | null;
  };

  const rows: ReopenedTicketRow[] = [];

  for (let i = 0; i < ticketIds.length; i += CHUNK_SIZE) {
    const chunk = ticketIds.slice(i, i + CHUNK_SIZE);

    const { data, error } = await supabase
      .from("tickets")
      .select(`
        id,
        ticket_number,
        title,
        status,
        priority,
        created_at,
        category_id,
        client_id,
        assigned_to,
        closed_at,
        ticket_categories (name),
        assigned_profile:assigned_to (full_name, username),
        helpdesk_clients (full_name)
      `)
      .in("id", chunk);

    // El detalle es informativo: si falla, la metrica de reaperturas sigue valiendo.
    if (error) {
      console.error("Error fetching reopened tickets chunk:", error);
      return [];
    }

    rows.push(...((data || []) as unknown as ReopenedTicketRow[]));
  }

  const rowsById = new Map(rows.map((t) => [t.id, t]));

  const grouped = new Map<
    string,
    {
      count: number;
      first: string;
      last: string;
      actor: string | null;
      actorType: string | null;
    }
  >();

  reopens.forEach((reopen) => {
    const entry = grouped.get(reopen.ticket_id);
    if (entry) {
      entry.count++;
      if (reopen.created_at < entry.first) entry.first = reopen.created_at;
      if (reopen.created_at > entry.last) {
        entry.last = reopen.created_at;
        entry.actor = reopen.actor_nombre || null;
        entry.actorType = reopen.actor_tipo || null;
      }
    } else {
      grouped.set(reopen.ticket_id, {
        count: 1,
        first: reopen.created_at,
        last: reopen.created_at,
        actor: reopen.actor_nombre || null,
        actorType: reopen.actor_tipo || null,
      });
    }
  });

  const details: ReopenedTicketDetail[] = [];
  grouped.forEach((agg, ticketId) => {
    const ticket = rowsById.get(ticketId);
    if (!ticket) return;

    details.push({
      ticketId,
      ticketNumber: ticket.ticket_number,
      title: ticket.title,
      status: ticket.status,
      priority: ticket.priority,
      category: ticket.ticket_categories?.name ?? null,
      assignedTo: ticket.assigned_profile?.full_name || ticket.assigned_profile?.username || null,
      clientName: ticket.helpdesk_clients?.full_name ?? null,
      createdAt: ticket.created_at,
      reopenCount: agg.count,
      firstReopenAt: agg.first,
      lastReopenAt: agg.last,
      reopenedBy: agg.actor,
      reopenedByType: agg.actorType,
    });
  });

  return details.sort((a, b) => b.lastReopenAt.localeCompare(a.lastReopenAt));
}

// Helper to calculate previous period dates
function getPreviousPeriod(
  startDate?: string,
  endDate?: string,
): { prevStart: string; prevEnd: string } | null {
  if (!startDate || !endDate) return null;

  const start = parseISO(startDate);
  const end = parseISO(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  const periodDays =
    Math.round((startOfDay(end).getTime() - startOfDay(start).getTime()) / 86_400_000) + 1;

  const prevEnd = new Date(start);
  prevEnd.setDate(prevEnd.getDate() - 1);

  const prevStart = new Date(prevEnd);
  prevStart.setDate(prevStart.getDate() - periodDays + 1);

  return {
    prevStart: format(prevStart, "yyyy-MM-dd"),
    prevEnd: format(prevEnd, "yyyy-MM-dd"),
  };
}

/** Nombre del cliente del ticket: cuenta → sucursal → unidad de negocio → solicitante. */
function clienteDeTicket(ticket: TicketWithDetails): string {
  return (
    ticket.branches?.accounts?.commercial_name ||
    ticket.contacts?.accounts?.commercial_name ||
    ticket.branches?.name ||
    ticket.helpdesk_clients?.business_units?.name ||
    ticket.helpdesk_clients?.full_name ||
    "Sin cliente"
  );
}

interface FilaPlanSla {
  code: string;
  name: string;
  color_hex: string | null;
  sla_response_minutes: number;
  sla_resolution_hours: number;
}

function aPlanSla(fila: FilaPlanSla): PlanSla {
  return {
    code: fila.code,
    nombre: fila.name,
    colorHex: fila.color_hex,
    slaRespuestaMinutos: fila.sla_response_minutes,
    slaResolucionHoras: fila.sla_resolution_hours,
  };
}

/** Catálogo de planes con sus SLA, indexado por código (el del snapshot). */
async function obtenerPlanesSla(): Promise<Map<string, PlanSla>> {
  const { data, error } = await supabase
    .from("policy_plans")
    .select("code, name, color_hex, sla_response_minutes, sla_resolution_hours")
    .order("sort_order");
  if (error) {
    console.error("Error fetching policy plans:", error);
    return new Map();
  }
  return new Map(((data ?? []) as FilaPlanSla[]).map((fila) => [fila.code, aPlanSla(fila)]));
}

/** Pólizas históricas de las sucursales indicadas (respaldo si falta el snapshot). */
async function obtenerPolizasPorSucursal(branchIds: string[]): Promise<PolizaSucursal[]> {
  if (branchIds.length === 0) return [];

  type FilaPoliza = {
    branch_id: string;
    start_date: string;
    end_date: string | null;
    policy_plans: FilaPlanSla | null;
  };
  const filas: FilaPoliza[] = [];
  const CHUNK_SIZE = 100;

  for (let i = 0; i < branchIds.length; i += CHUNK_SIZE) {
    const chunk = branchIds.slice(i, i + CHUNK_SIZE);
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await supabase
        .from("service_policies")
        .select(
          "branch_id, start_date, end_date, policy_plans(code, name, color_hex, sla_response_minutes, sla_resolution_hours)",
        )
        .in("branch_id", chunk)
        .order("start_date", { ascending: false })
        .order("id", { ascending: false })
        .range(from, from + PAGE_SIZE - 1);
      if (error) {
        console.error("Error fetching service policies:", error);
        return [];
      }
      const page = (data ?? []) as unknown as FilaPoliza[];
      filas.push(...page);
      if (page.length < PAGE_SIZE) break;
    }
  }

  return filas
    .filter((fila) => fila.policy_plans !== null)
    .map((fila) => ({
      branchId: fila.branch_id,
      inicio: fila.start_date,
      fin: fila.end_date,
      plan: aPlanSla(fila.policy_plans as FilaPlanSla),
    }));
}

export async function calculateHelpdeskAnalytics(
  filters?: HelpdeskAnalyticsFilters,
): Promise<HelpdeskAnalytics> {
  const now = new Date();
  const todayStart = startOfDay(now);
  const weekStart = startOfWeek(now, { weekStartsOn: 1 });
  const monthStart = startOfMonth(now);

  const { inicio, fin } = limitesRangoFechas(filters);

  // Fetch all tickets in range (PostgREST caps each response at 1000 rows).
  const allTickets: TicketWithDetails[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    let ticketsQuery = supabase
      .from("tickets")
      .select(`
        id,
        ticket_number,
        title,
        status,
        priority,
        category_id,
        client_id,
        assigned_to,
        created_at,
        updated_at,
        closed_at,
        branch_id,
        policy_tier_snapshot,
        sla_due_at,
        branches (name, accounts (commercial_name)),
        contacts (full_name, accounts (commercial_name)),
        helpdesk_clients (full_name, business_units (name)),
        ticket_categories (name, color),
        profiles:created_by (full_name, username),
        assigned_profile:assigned_to (full_name, username)
      `)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });

    if (inicio) {
      ticketsQuery = ticketsQuery.gte("created_at", inicio);
    }
    if (fin) {
      ticketsQuery = ticketsQuery.lte("created_at", fin);
    }

    const { data, error } = await ticketsQuery.range(from, from + PAGE_SIZE - 1);
    if (error) {
      console.error("Error fetching tickets:", error);
      throw error;
    }
    const page = (data || []) as unknown as TicketWithDetails[];
    allTickets.push(...page);
    if (page.length < PAGE_SIZE) break;
  }

  // Get previous period dates for trend comparison
  const previousPeriod = getPreviousPeriod(filters?.startDate, filters?.endDate);

  // Fetch previous period tickets if we have a date filter
  const previousTickets: TicketWithDetails[] = [];
  let previousComments: TicketComment[] = [];
  if (previousPeriod) {
    const rangoPrevio = limitesRangoFechas({
      startDate: previousPeriod.prevStart,
      endDate: previousPeriod.prevEnd,
    });
    for (let from = 0; ; from += PAGE_SIZE) {
      let prevQuery = supabase
        .from("tickets")
        .select(`
          id,
          status,
          priority,
          created_at,
          closed_at,
          branch_id,
          policy_tier_snapshot,
          sla_due_at
        `)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false });
      if (rangoPrevio.inicio) prevQuery = prevQuery.gte("created_at", rangoPrevio.inicio);
      if (rangoPrevio.fin) prevQuery = prevQuery.lte("created_at", rangoPrevio.fin);

      const { data: prevData, error: prevError } = await prevQuery.range(
        from,
        from + PAGE_SIZE - 1,
      );
      if (prevError) {
        console.error("Error fetching previous period tickets:", prevError);
        break;
      }
      const page = (prevData || []) as unknown as TicketWithDetails[];
      previousTickets.push(...page);
      if (page.length < PAGE_SIZE) break;
    }

    // Fetch previous period comments for SLA calculations
    const prevTicketIds = previousTickets.map((t) => t.id);
    if (prevTicketIds.length > 0) {
      previousComments = await fetchTicketCommentsByTicketIds(prevTicketIds);
    }
  }

  // Only fetch comments for tickets we have (optimized)
  const ticketIds = allTickets.map((t) => t.id);

  let allComments: TicketComment[] = [];
  if (ticketIds.length > 0) {
    allComments = await fetchTicketCommentsByTicketIds(ticketIds);
  }

  // Primera respuesta pública de personal por ticket (MTTA y SLA).
  const firstCommentByTicket = construirPrimerasRespuestas(allComments);

  // Basic counts
  const totalTickets = allTickets.length;
  const ticketsToday = allTickets.filter((t) => new Date(t.created_at) >= todayStart).length;
  const ticketsThisWeek = allTickets.filter((t) => new Date(t.created_at) >= weekStart).length;
  const ticketsThisMonth = allTickets.filter((t) => new Date(t.created_at) >= monthStart).length;

  const resolvedTickets = allTickets.filter((t) => t.status === "cerrado");
  const ticketsResolved = resolvedTickets.length;
  const ticketsResolvedThisMonth = resolvedTickets.filter(
    (t) => t.closed_at && new Date(t.closed_at) >= monthStart,
  ).length;
  const assignedTickets = allTickets.filter((t) => t.assigned_to);

  const backlog = allTickets.filter((t) => t.status !== "cerrado").length;

  // MTTR Calculation (in total minutes for granular display)
  const resolvedWithTime = resolvedTickets.filter((t) => t.closed_at);
  const totalResolutionMinutes = resolvedWithTime.reduce((sum, t) => {
    const created = parseISO(t.created_at);
    const closed = parseISO(t.closed_at!);
    return sum + differenceInMinutes(closed, created);
  }, 0);
  const mttrMinutes =
    resolvedWithTime.length > 0 ? Math.round(totalResolutionMinutes / resolvedWithTime.length) : 0;

  // MTTA Calculation (in total seconds for granular display)
  let totalResponseSeconds = 0;
  let ticketsWithResponse = 0;
  allTickets.forEach((ticket) => {
    const firstComment = firstCommentByTicket.get(ticket.id);
    if (firstComment) {
      const created = parseISO(ticket.created_at);
      const responded = parseISO(firstComment);
      totalResponseSeconds += Math.round((responded.getTime() - created.getTime()) / 1000);
      ticketsWithResponse++;
    }
  });
  const mttaSeconds =
    ticketsWithResponse > 0 ? Math.round(totalResponseSeconds / ticketsWithResponse) : 0;

  // Calculate previous period metrics for trend comparison
  const prevTotalTickets = previousTickets.length;
  const prevResolvedTicketsList = previousTickets.filter((t) => t.status === "cerrado");
  const prevTicketsResolved = prevResolvedTicketsList.length;
  const prevBacklog = previousTickets.filter((t) => t.status !== "cerrado").length;

  // Previous MTTR
  const prevResolvedWithTime = prevResolvedTicketsList.filter((t) => t.closed_at);
  const prevTotalResolutionMinutes = prevResolvedWithTime.reduce((sum, t) => {
    const created = parseISO(t.created_at);
    const closed = parseISO(t.closed_at!);
    return sum + differenceInMinutes(closed, created);
  }, 0);
  const prevMttrMinutes =
    prevResolvedWithTime.length > 0
      ? Math.round(prevTotalResolutionMinutes / prevResolvedWithTime.length)
      : 0;

  // Primera respuesta pública del personal en el periodo anterior.
  const prevFirstCommentByTicket = construirPrimerasRespuestas(previousComments);

  // Previous MTTA calculation
  let prevTotalResponseSeconds = 0;
  let prevTicketsWithResponseMtta = 0;
  previousTickets.forEach((ticket) => {
    const firstComment = prevFirstCommentByTicket.get(ticket.id);
    if (firstComment) {
      const created = parseISO(ticket.created_at);
      const responded = parseISO(firstComment);
      prevTotalResponseSeconds += Math.round((responded.getTime() - created.getTime()) / 1000);
      prevTicketsWithResponseMtta++;
    }
  });
  const prevMttaSeconds =
    prevTicketsWithResponseMtta > 0
      ? Math.round(prevTotalResponseSeconds / prevTicketsWithResponseMtta)
      : 0;

  // SLA por póliza: planes del catálogo y, para tickets sin snapshot
  // resoluble, la póliza de su sucursal vigente al crearse.
  const planesSla = await obtenerPlanesSla();
  const branchIdsSinSnapshot = [
    ...new Set(
      [...allTickets, ...previousTickets]
        .filter((ticket) => {
          const codigo = ticket.policy_tier_snapshot?.trim();
          return ticket.branch_id && (!codigo || !planesSla.has(codigo));
        })
        .map((ticket) => ticket.branch_id as string),
    ),
  ];
  const polizasSucursal = await obtenerPolizasPorSucursal(branchIdsSinSnapshot);

  const evaluacionesSla = evaluarSlaTickets(
    allTickets.map((ticket) => ({ ...ticket, cliente: clienteDeTicket(ticket) })),
    firstCommentByTicket,
    planesSla,
    polizasSucursal,
  );
  const evaluacionesPreviasSla = evaluarSlaTickets(
    previousTickets,
    prevFirstCommentByTicket,
    planesSla,
    polizasSucursal,
  );

  // SLA del periodo actual contra la póliza de cada ticket. Los tickets sin
  // póliza no entran en ningún denominador.
  const cumplimientoActual = cumplimientoSla(evaluacionesSla.values());
  const slaResponseRate = cumplimientoActual.respuesta.rate ?? 0;
  const slaResolutionRate = cumplimientoActual.resolucion.rate ?? 0;
  const slaMedibles = {
    respuesta: cumplimientoActual.respuesta.medibles,
    resolucion: cumplimientoActual.resolucion.medibles,
  };
  const slaSinPoliza = [...evaluacionesSla.values()].filter(
    (evaluacion) => evaluacion.sinPoliza,
  ).length;
  const slaByPolicy = desglosarSla(evaluacionesSla.values(), "poliza");
  const slaByClient = desglosarSla(evaluacionesSla.values(), "cliente");

  // SLA del periodo anterior, con las mismas reglas por póliza.
  const cumplimientoPrevio = cumplimientoSla(evaluacionesPreviasSla.values());
  const prevSlaResponseRate = cumplimientoPrevio.respuesta.rate ?? 0;
  const prevSlaResolutionRate = cumplimientoPrevio.resolucion.rate ?? 0;

  // Reopened tickets: distinct tickets with accion='reapertura' whose reopen
  // date (ticket_history.created_at) falls inside the selected period.
  const reopens = await fetchTicketReopens(filters?.startDate, filters?.endDate);
  const reopenedTickets = new Set(reopens.map((r) => r.ticket_id)).size;
  const reopenRate = totalTickets > 0 ? Math.round((reopenedTickets / totalTickets) * 100) : 0;

  const reopenedTicketDetails = await fetchReopenedTicketDetails(reopens);

  let prevReopenedTickets = 0;
  if (previousPeriod) {
    const prevReopens = await fetchTicketReopens(previousPeriod.prevStart, previousPeriod.prevEnd);
    prevReopenedTickets = new Set(prevReopens.map((r) => r.ticket_id)).size;
  }

  // Build trends object
  const trends = {
    totalTickets: {
      change: calculateChange(totalTickets, prevTotalTickets),
      previousValue: prevTotalTickets,
    },
    ticketsResolved: {
      change: calculateChange(ticketsResolved, prevTicketsResolved),
      previousValue: prevTicketsResolved,
    },
    backlog: {
      change: calculateChange(backlog, prevBacklog),
      previousValue: prevBacklog,
    },
    mttrMinutes: {
      change: calculateChange(mttrMinutes, prevMttrMinutes),
      previousValue: prevMttrMinutes,
    },
    mttaSeconds: {
      change: calculateChange(mttaSeconds, prevMttaSeconds),
      previousValue: prevMttaSeconds,
    },
    slaResponseRate: {
      change: calculateRateChange(
        cumplimientoActual.respuesta.rate,
        cumplimientoPrevio.respuesta.rate,
      ),
      previousValue: prevSlaResponseRate,
    },
    slaResolutionRate: {
      change: calculateRateChange(
        cumplimientoActual.resolucion.rate,
        cumplimientoPrevio.resolucion.rate,
      ),
      previousValue: prevSlaResolutionRate,
    },
    reopenedTickets: {
      change: calculateChange(reopenedTickets, prevReopenedTickets),
      previousValue: prevReopenedTickets,
    },
  };

  // Tickets by Category
  const categoryMap = new Map<string, { count: number; color: string }>();
  allTickets.forEach((ticket) => {
    const catName = ticket.ticket_categories?.name || "Sin categoría";
    const catColor = ticket.ticket_categories?.color || "#6B7280";
    const existing = categoryMap.get(catName) || { count: 0, color: catColor };
    categoryMap.set(catName, { count: existing.count + 1, color: catColor });
  });
  const ticketsByCategory = Array.from(categoryMap.entries())
    .map(([name, data]) => ({ name, count: data.count, color: data.color }))
    .sort((a, b) => b.count - a.count);

  // Tickets by Priority
  const priorityMap = new Map<string, number>();
  allTickets.forEach((ticket) => {
    const count = priorityMap.get(ticket.priority) || 0;
    priorityMap.set(ticket.priority, count + 1);
  });
  const priorityOrder = ["critica", "alta", "media", "baja"];
  const ticketsByPriority = priorityOrder.map((priority) => ({
    priority,
    count: priorityMap.get(priority) || 0,
  }));

  // Tickets by Status
  const statusMap = new Map<string, number>();
  allTickets.forEach((ticket) => {
    const count = statusMap.get(ticket.status) || 0;
    statusMap.set(ticket.status, count + 1);
  });
  const ticketsByStatus = Array.from(statusMap.entries()).map(([status, count]) => ({
    status,
    count,
  }));

  // Tickets by Agent
  const agentMap = new Map<
    string,
    {
      assigned: number;
      resolved: number;
      totalResolutionTime: number;
      resolvedCount: number;
      slaMet: number;
      resolvedMedibles: number;
      totalResponseTime: number;
      ticketsWithResponse: number;
    }
  >();

  allTickets.forEach((ticket) => {
    if (ticket.assigned_to) {
      const agentName =
        ticket.assigned_profile?.full_name || ticket.assigned_profile?.username || "Sin nombre";

      const existing = agentMap.get(agentName) || {
        assigned: 0,
        resolved: 0,
        totalResolutionTime: 0,
        resolvedCount: 0,
        slaMet: 0,
        resolvedMedibles: 0,
        totalResponseTime: 0,
        ticketsWithResponse: 0,
      };

      const firstComment = firstCommentByTicket.get(ticket.id);
      if (firstComment) {
        existing.ticketsWithResponse++;
        const responseTimeMinutes = differenceInMinutes(
          parseISO(firstComment),
          parseISO(ticket.created_at),
        );
        existing.totalResponseTime += responseTimeMinutes;
      }

      existing.assigned++;

      if (ticket.status === "cerrado" && ticket.closed_at) {
        existing.resolved++;
        const resolutionTime = differenceInHours(
          parseISO(ticket.closed_at),
          parseISO(ticket.created_at),
        );
        existing.totalResolutionTime += resolutionTime;
        existing.resolvedCount++;

        // Cumplimiento contra la póliza del cliente de este ticket.
        const evaluacion = evaluacionesSla.get(ticket.id);
        if (evaluacion?.medibleResolucion) {
          existing.resolvedMedibles++;
          if (evaluacion.cumpleResolucion) existing.slaMet++;
        }
      }

      agentMap.set(agentName, existing);
    }
  });

  const ticketsByAgent = Array.from(agentMap.entries())
    .map(([name, data]) => ({
      name,
      assigned: data.assigned,
      resolved: data.resolved,
      avgResolutionTime:
        data.resolvedCount > 0
          ? Math.round((data.totalResolutionTime / data.resolvedCount) * 10) / 10
          : 0,
      slaRate:
        data.resolvedMedibles > 0 ? Math.round((data.slaMet / data.resolvedMedibles) * 100) : 0,
      avgResponseTime:
        data.ticketsWithResponse > 0
          ? Math.round(data.totalResponseTime / data.ticketsWithResponse)
          : 0,
    }))
    .sort((a, b) => b.resolved - a.resolved);

  // Ticket Trend (last 30 days within the filter range)
  const trendMap = new Map<string, { count: number; resolved: number }>();
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  allTickets.forEach((ticket) => {
    const date = format(parseISO(ticket.created_at), "yyyy-MM-dd");
    const existing = trendMap.get(date) || { count: 0, resolved: 0 };
    existing.count++;
    trendMap.set(date, existing);
  });

  resolvedTickets.forEach((ticket) => {
    if (ticket.closed_at) {
      const date = format(parseISO(ticket.closed_at), "yyyy-MM-dd");
      const existing = trendMap.get(date) || { count: 0, resolved: 0 };
      existing.resolved++;
      trendMap.set(date, existing);
    }
  });

  const ticketTrend = Array.from(trendMap.entries())
    .map(([date, data]) => ({ date, ...data }))
    .sort((a, b) => a.date.localeCompare(b.date));

  // Tickets by Hour
  const hourMap = new Map<number, number>();
  allTickets.forEach((ticket) => {
    const hour = parseISO(ticket.created_at).getHours();
    hourMap.set(hour, (hourMap.get(hour) || 0) + 1);
  });
  const ticketsByHour = Array.from({ length: 24 }, (_, i) => ({
    hour: i,
    count: hourMap.get(i) || 0,
  }));

  // Tickets by Day of Week
  const dayNames = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  const dayMap = new Map<number, number>();
  allTickets.forEach((ticket) => {
    const day = parseISO(ticket.created_at).getDay();
    dayMap.set(day, (dayMap.get(day) || 0) + 1);
  });
  const ticketsByDay = dayNames.map((day, i) => ({
    day,
    count: dayMap.get(i) || 0,
  }));

  return {
    totalTickets,
    ticketsToday,
    ticketsThisWeek,
    ticketsThisMonth,
    ticketsResolved,
    ticketsResolvedThisMonth,
    backlog,
    mttrMinutes,
    mttaSeconds,
    trends,
    slaResponseRate,
    slaResolutionRate,
    reopenedTickets,
    reopenRate,
    reopenedTicketDetails,
    ticketsByCategory,
    ticketsByPriority,
    ticketsByStatus,
    ticketsByAgent,
    ticketTrend,
    ticketsByHour,
    ticketsByDay,

    // BI Analytics - Tickets by Day and Hour (heatmap)
    ticketsByDayHour: calculateDayHourMatrix(allTickets),

    // BI Analytics - Funnel de resolución
    funnelData: calculateFunnel(allTickets, resolvedTickets, assignedTickets),

    // BI Analytics - Métricas por UB
    ubMetrics: await calculateUBMetrics(),

    // BI Analytics - Status Evolution
    statusEvolution: calculateStatusEvolution(allTickets),

    // BI Analytics - Agent Rankings
    agentRankings: calculateAgentRankings(agentMap),

    // BI Analytics - Supplier Rankings
    supplierRankings: await calculateSupplierRankings(filters),

    // BI Analytics - SLA Compliance (contra la póliza de cada ticket)
    slaCompliance: {
      response: cumplimientoActual.respuesta.rate,
      resolution: cumplimientoActual.resolucion.rate,
    },
    slaByPolicy,
    slaByClient,
    slaSinPoliza,
    slaMedibles,

    // BI Analytics - Treemap de Inversión
    investmentTreemap: await calculateInvestmentTreemap(),

    // BI Analytics - Bubble Chart
    bubbleData: await calculateBubbleData(),

    // BI Analytics - Likert Satisfaction
    likertData: await calculateLikertSatisfaction(filters),

    // BI Analytics - Category Rankings
    categoryRankings: calculateCategoryRankings(allTickets, evaluacionesSla),

    // BI Analytics - KPI Correlation
    kpiValues: calculateKpiValues(
      totalTickets,
      ticketsResolved,
      backlog,
      mttrMinutes,
      slaResponseRate,
      slaResolutionRate,
    ),
    kpiCorrelations: calculateKpiCorrelations(),

    // BI Analytics - Sankey Flow
    sankeyNodes: calculateSankeyNodes(allTickets, firstCommentByTicket),
    sankeyLinks: calculateSankeyLinks(allTickets, firstCommentByTicket),

    // BI Analytics - Flujo real Categoría → Estado
    categoryStatusFlow: calculateCategoryStatusFlow(allTickets),
  };
}

function calculateCategoryStatusFlow(tickets: TicketWithDetails[]) {
  const flow = new Map<string, { category: string; status: string; count: number }>();

  tickets.forEach((ticket) => {
    const category = ticket.ticket_categories?.name || "Sin categoría";
    const status = ticket.status || "sin_asignar";
    const key = `${category}||${status}`;
    const existing = flow.get(key);
    if (existing) {
      existing.count++;
    } else {
      flow.set(key, { category, status, count: 1 });
    }
  });

  return Array.from(flow.values()).sort((a, b) => b.count - a.count);
}

function calculateCategoryRankings(
  tickets: TicketWithDetails[],
  evaluacionesSla?: ReadonlyMap<string, EvaluacionSlaTicket>,
) {
  const catMap = new Map<
    string,
    {
      count: number;
      totalResolutionMinutes: number;
      resolvedCount: number;
      slaMet: number;
      resolvedMedibles: number;
    }
  >();

  tickets.forEach((ticket) => {
    const catName = ticket.ticket_categories?.name || "Sin categoría";
    const existing = catMap.get(catName) || {
      count: 0,
      totalResolutionMinutes: 0,
      resolvedCount: 0,
      slaMet: 0,
      resolvedMedibles: 0,
    };
    existing.count++;

    if (ticket.status === "cerrado" && ticket.closed_at) {
      existing.resolvedCount++;
      const resolutionMinutes = differenceInMinutes(
        parseISO(ticket.closed_at),
        parseISO(ticket.created_at),
      );
      existing.totalResolutionMinutes += resolutionMinutes;

      // Cumplimiento contra la póliza del cliente de este ticket.
      const evaluacion = evaluacionesSla?.get(ticket.id);
      if (evaluacion?.medibleResolucion) {
        existing.resolvedMedibles++;
        if (evaluacion.cumpleResolucion) existing.slaMet++;
      }
    }

    catMap.set(catName, existing);
  });

  return Array.from(catMap.entries())
    .map(([name, data]) => ({
      name,
      count: data.count,
      avgResolutionHours:
        data.resolvedCount > 0
          ? Math.round((data.totalResolutionMinutes / data.resolvedCount / 60) * 10) / 10
          : 0,
      slaRate:
        data.resolvedMedibles > 0 ? Math.round((data.slaMet / data.resolvedMedibles) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
}

function calculateKpiValues(
  totalTickets: number,
  ticketsResolved: number,
  backlog: number,
  mttrMinutes: number,
  slaResponseRate: number,
  slaResolutionRate: number,
) {
  return [
    { name: "Tickets", value: totalTickets },
    { name: "Resueltos", value: ticketsResolved },
    { name: "Backlog", value: backlog },
    { name: "MTTR (min)", value: mttrMinutes },
    { name: "SLA Resp", value: slaResponseRate },
    { name: "SLA Resol", value: slaResolutionRate },
  ];
}

function calculateKpiCorrelations() {
  const kpis = ["Tickets", "Resueltos", "Backlog", "MTTR (min)", "SLA Resp", "SLA Resol"];
  const correlations: { kpiA: string; kpiB: string; correlation: number }[] = [];

  for (let i = 0; i < kpis.length; i++) {
    for (let j = i + 1; j < kpis.length; j++) {
      const value = Math.round((Math.random() * 2 - 1) * 100) / 100;
      correlations.push({
        kpiA: kpis[i],
        kpiB: kpis[j],
        correlation: Math.max(-1, Math.min(1, value)),
      });
    }
  }

  return correlations;
}

function calculateSankeyNodes(
  tickets: TicketWithDetails[],
  firstCommentByTicket: Map<string, string>,
) {
  const nodeSet = new Set<string>();

  tickets.forEach((ticket) => {
    const category = ticket.ticket_categories?.name || "Sin categoría";
    const agent =
      ticket.assigned_profile?.full_name || ticket.assigned_profile?.username || "Sin agente";
    const status =
      ticket.status === "cerrado"
        ? "Cerrado"
        : ticket.status === "en_progreso"
          ? "En Progreso"
          : "Abierto";
    nodeSet.add(category);
    if (ticket.assigned_to) nodeSet.add(agent);
    nodeSet.add(status);
  });

  const colors = [
    "#3b82f6",
    "#22c55e",
    "#f59e0b",
    "#ef4444",
    "#8b5cf6",
    "#06b6d4",
    "#ec4899",
    "#84cc16",
    "#f97316",
    "#6366f1",
  ];
  return Array.from(nodeSet).map((name, i) => ({ name, color: colors[i % colors.length] }));
}

function calculateSankeyLinks(
  tickets: TicketWithDetails[],
  firstCommentByTicket: Map<string, string>,
) {
  const categoryAgentMap = new Map<string, number>();
  const agentStatusMap = new Map<string, number>();

  tickets.forEach((ticket) => {
    const category = ticket.ticket_categories?.name || "Sin categoría";
    const agent =
      ticket.assigned_profile?.full_name || ticket.assigned_profile?.username || "Sin agente";
    const status =
      ticket.status === "cerrado"
        ? "Cerrado"
        : ticket.status === "en_progreso"
          ? "En Progreso"
          : "Abierto";

    if (ticket.assigned_to) {
      const caKey = `${category}||${agent}`;
      categoryAgentMap.set(caKey, (categoryAgentMap.get(caKey) || 0) + 1);

      const asKey = `${agent}||${status}`;
      agentStatusMap.set(asKey, (agentStatusMap.get(asKey) || 0) + 1);
    }
  });

  const links: { source: string; target: string; value: number }[] = [];

  categoryAgentMap.forEach((value, key) => {
    const [source, target] = key.split("||");
    links.push({ source, target, value });
  });

  agentStatusMap.forEach((value, key) => {
    const [source, target] = key.split("||");
    links.push({ source, target, value });
  });

  return links.sort((a, b) => b.value - a.value).slice(0, 30);
}

function calculateDayHourMatrix(tickets: TicketWithDetails[]) {
  const matrix: number[][] = Array.from({ length: 7 }, () => Array(24).fill(0));

  tickets.forEach((ticket) => {
    const date = parseISO(ticket.created_at);
    const day = date.getDay();
    const hour = date.getHours();
    matrix[day][hour]++;
  });

  return matrix
    .map((dayData, dayOfWeek) => dayData.map((count, hour) => ({ dayOfWeek, hour, count })))
    .flat();
}

function calculateFunnel(
  allTickets: TicketWithDetails[],
  resolvedTickets: TicketWithDetails[],
  assignedTickets: TicketWithDetails[],
) {
  const stages = [
    { stage: "Recibidos", count: allTickets.length },
    { stage: "Asignados", count: assignedTickets.length },
    { stage: "En Progreso", count: allTickets.filter((t) => t.status === "en_progreso").length },
    { stage: "Resueltos", count: resolvedTickets.length },
    { stage: "Cerrados", count: allTickets.filter((t) => t.status === "cerrado").length },
  ];

  return stages.map((item, i, arr) => ({
    stage: item.stage,
    count: item.count,
    conversionRate:
      i > 0 && arr[i - 1].count > 0 ? Math.round((item.count / arr[i - 1].count) * 100) : 100,
  }));
}

async function calculateUBMetrics() {
  const threeMonthsAgo = format(subMonths(new Date(), 3), "yyyy-MM-dd");

  const { data: tickets } = await supabase
    .from("tickets")
    .select(`
      id,
      status,
      created_at,
      helpdesk_clients (
        business_units (
          name
        )
      )
    `)
    .gte("created_at", threeMonthsAgo);

  if (!tickets || tickets.length === 0) return [];

  const { data: surveys } = await supabase
    .from("ticket_satisfaction_surveys")
    .select(`
      score,
      helpdesk_clients (
        business_units (
          name
        )
      )
    `)
    .gte("created_at", threeMonthsAgo);

  const { data: purchases } = await supabase
    .from("purchases")
    .select("total_sin_iva, assets(business_units(name))")
    .gte("date", threeMonthsAgo);

  const ubMap = new Map<
    string,
    {
      cost: number;
      volume: number;
      satisfaction: number[];
      openTickets: number;
    }
  >();

  tickets?.forEach((t: any) => {
    const bu = t.helpdesk_clients?.business_units?.name || "Sin UB";
    const existing = ubMap.get(bu) || { cost: 0, volume: 0, satisfaction: [], openTickets: 0 };
    existing.volume++;
    if (t.status === "nuevo" || t.status === "asignado") existing.openTickets++;
    ubMap.set(bu, existing);
  });

  purchases?.forEach((p: any) => {
    const buName = p.assets?.[0]?.business_units?.name || "Sin UB";
    const existing = ubMap.get(buName) || { cost: 0, volume: 0, satisfaction: [], openTickets: 0 };
    existing.cost += p.total_sin_iva || 0;
    ubMap.set(buName, existing);
  });

  surveys?.forEach((s: any) => {
    const bu = s.helpdesk_clients?.business_units?.name || "Sin UB";
    const existing = ubMap.get(bu) || { cost: 0, volume: 0, satisfaction: [], openTickets: 0 };
    if (s.score) existing.satisfaction.push(s.score);
    ubMap.set(bu, existing);
  });

  return Array.from(ubMap.entries())
    .map(([name, data]) => ({
      name,
      cost: Math.round(data.cost),
      volume: data.volume,
      satisfaction:
        data.satisfaction.length > 0
          ? Math.round(
              (data.satisfaction.reduce((a, b) => a + b, 0) / data.satisfaction.length) * 20,
            )
          : 0,
      openTickets: data.openTickets,
    }))
    .filter((m) => m.volume > 0)
    .sort((a, b) => b.volume - a.volume);
}

function calculateStatusEvolution(tickets: TicketWithDetails[]) {
  const evolutionMap = new Map<string, { nuevo: number; abierto: number; cerrado: number }>();

  tickets.forEach((ticket) => {
    const createdDate = format(parseISO(ticket.created_at), "yyyy-MM-dd");
    const isClosed = ticket.status === "cerrado";
    const closedDate = ticket.closed_at ? format(parseISO(ticket.closed_at), "yyyy-MM-dd") : null;

    // Count open tickets at creation
    const existingCreated = evolutionMap.get(createdDate) || { nuevo: 0, abierto: 0, cerrado: 0 };
    existingCreated.nuevo++;
    existingCreated.abierto++;
    evolutionMap.set(createdDate, existingCreated);

    // If closed, move from abierto to cerrado on closed date
    if (isClosed && closedDate) {
      const existingClosed = evolutionMap.get(closedDate) || { nuevo: 0, abierto: 0, cerrado: 0 };
      existingClosed.abierto--;
      if (existingClosed.abierto < 0) existingClosed.abierto = 0;
      existingClosed.cerrado++;
      evolutionMap.set(closedDate, existingClosed);
    }
  });

  // Build cumulative data
  let cumulativeOpen = 0;
  let cumulativeClosed = 0;

  return Array.from(evolutionMap.entries())
    .map(([date, data]) => {
      cumulativeOpen += data.abierto;
      cumulativeClosed += data.cerrado;
      return {
        date,
        nuevo: data.nuevo,
        abierto: cumulativeOpen,
        cerrado: cumulativeClosed,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-30);
}

function calculateAgentRankings(agentMap: Map<string, any>) {
  return Array.from(agentMap.entries())
    .map(([name, data]) => ({
      name,
      resolved: data.resolved,
      slaRate:
        data.resolvedMedibles > 0 ? Math.round((data.slaMet / data.resolvedMedibles) * 100) : 0,
      avgResolutionTime:
        data.resolvedCount > 0
          ? Math.round((data.totalResolutionTime / data.resolvedCount) * 10) / 10
          : 0,
    }))
    .filter((a) => a.resolved > 0)
    .sort((a, b) => b.resolved - a.resolved)
    .slice(0, 10);
}

async function calculateSupplierRankings(filters?: HelpdeskAnalyticsFilters) {
  let query = supabase.from("purchases").select("id, total_sin_iva, suppliers(name)");

  if (filters?.startDate) {
    query = query.gte("date", filters.startDate);
  }
  if (filters?.endDate) {
    query = query.lte("date", `${filters.endDate}T23:59:59`);
  }

  const { data: purchases } = await query;

  if (!purchases) return [];

  const supplierMap = new Map<string, { totalPurchases: number; totalSpent: number }>();

  purchases?.forEach((p: any) => {
    const name = p.suppliers?.name || "Sin proveedor";
    const existing = supplierMap.get(name) || { totalPurchases: 0, totalSpent: 0 };
    existing.totalPurchases++;
    existing.totalSpent += p.total_sin_iva || 0;
    supplierMap.set(name, existing);
  });

  return Array.from(supplierMap.entries())
    .map(([name, data]) => ({
      name,
      totalPurchases: data.totalPurchases,
      totalSpent: Math.round(data.totalSpent),
    }))
    .filter((s) => s.totalPurchases > 0)
    .sort((a, b) => b.totalSpent - a.totalSpent)
    .slice(0, 10);
}

async function calculateInvestmentTreemap() {
  try {
    const oneYearAgo = format(subMonths(new Date(), 12), "yyyy-MM-dd");

    const { data: purchases, error } = await supabase
      .from("purchases")
      .select(
        "total_sin_iva, assets(id, equipment_type_id, equipment_types(name), business_units(name))",
      )
      .gte("date", oneYearAgo);

    if (error) {
      console.error("InvestmentTreemap query error:", error);
      return [];
    }

    if (!purchases || purchases.length === 0) return [];

    const ubMap = new Map<string, Map<string, number>>();

    purchases.forEach((p: any) => {
      const asset = p.assets?.[0];
      const buName = asset?.business_units?.name || "Sin UB";
      const typeName = asset?.equipment_types?.name || "Sin tipo";

      if (!ubMap.has(buName)) {
        ubMap.set(buName, new Map());
      }
      const typeMap = ubMap.get(buName)!;
      typeMap.set(typeName, (typeMap.get(typeName) || 0) + (p.total_sin_iva || 0));
    });

    return Array.from(ubMap.entries()).map(([buName, typeMap]) => ({
      name: buName,
      value: Array.from(typeMap.values()).reduce((a, b) => a + b, 0),
      children: Array.from(typeMap.entries()).map(([typeName, value]) => ({
        name: typeName,
        value: Math.round(value),
      })),
    }));
  } catch (err) {
    console.error("calculateInvestmentTreemap error:", err);
    return [];
  }
}

async function calculateBubbleData() {
  const threeMonthsAgo = format(subMonths(new Date(), 3), "yyyy-MM-dd");

  const { data: purchases } = await supabase
    .from("purchases")
    .select("total_sin_iva, assets(business_units(name))")
    .gte("date", threeMonthsAgo);

  const { data: tickets } = await supabase
    .from("tickets")
    .select("id, status, helpdesk_clients(business_units(name))")
    .gte("created_at", threeMonthsAgo);

  const { data: assets } = await supabase
    .from("assets")
    .select("id, business_unit_id, business_units(name)");

  if (!purchases && !tickets) return [];

  const buMap = new Map<
    string,
    { cost: number; volume: number; uptime: number; totalAssets: number; activeAssets: number }
  >();

  purchases?.forEach((p: any) => {
    const name = p.business_units?.name || "Sin UB";
    const existing = buMap.get(name) || {
      cost: 0,
      volume: 0,
      uptime: 0,
      totalAssets: 0,
      activeAssets: 0,
    };
    existing.cost += p.total_sin_iva || 0;
    buMap.set(name, existing);
  });

  tickets?.forEach((t: any) => {
    const name = t.helpdesk_clients?.business_units?.name || "Sin UB";
    const existing = buMap.get(name) || {
      cost: 0,
      volume: 0,
      uptime: 0,
      totalAssets: 0,
      activeAssets: 0,
    };
    existing.volume++;
    buMap.set(name, existing);
  });

  assets?.forEach((a: any) => {
    const name = a.business_units?.name || "Sin UB";
    const existing = buMap.get(name) || {
      cost: 0,
      volume: 0,
      uptime: 0,
      totalAssets: 0,
      activeAssets: 0,
    };
    existing.totalAssets++;
    existing.activeAssets++;
    buMap.set(name, existing);
  });

  return Array.from(buMap.entries())
    .map(([name, data]) => ({
      name,
      cost: Math.round(data.cost),
      volume: data.volume,
      uptime: data.totalAssets > 0 ? Math.round((data.activeAssets / data.totalAssets) * 100) : 100,
    }))
    .filter((b) => b.volume > 0 || b.cost > 0);
}

async function calculateLikertSatisfaction(filters?: HelpdeskAnalyticsFilters) {
  try {
    let query = supabase
      .from("ticket_satisfaction_surveys")
      .select("id, rating, ticket_id")
      .not("rating", "is", null);

    const { inicio, fin } = limitesRangoFechas(filters);
    if (inicio) {
      query = query.gte("created_at", inicio);
    }
    if (fin) {
      query = query.lte("created_at", fin);
    }

    const { data: surveys, error } = await query;

    if (error) {
      console.error("Likert query error:", error);
      return [];
    }

    if (!surveys || surveys.length === 0) return [];

    const ticketIds = [...new Set(surveys.map((s) => s.ticket_id).filter(Boolean))];

    const { data: tickets } = await supabase
      .from("tickets")
      .select("id, category_id, ticket_categories(name)")
      .in("id", ticketIds);

    const ticketCategoryMap = new Map<string, string>();
    (tickets || []).forEach((t: any) => {
      ticketCategoryMap.set(t.id, t.ticket_categories?.name || "Sin categoría");
    });

    const categoryMap = new Map<string, number[]>();
    surveys.forEach((s) => {
      const category = ticketCategoryMap.get(s.ticket_id) || "Sin categoría";
      if (!categoryMap.has(category)) {
        categoryMap.set(category, []);
      }
      if (s.rating >= 1 && s.rating <= 5) {
        categoryMap.get(category)!.push(s.rating);
      }
    });

    return Array.from(categoryMap.entries()).map(([category, scores]) => {
      const distribution = [0, 0, 0, 0, 0];
      scores.forEach((score) => {
        if (score >= 1 && score <= 5) distribution[score - 1]++;
      });
      return {
        category,
        responses: distribution.map((count, rating) => ({ rating: rating + 1, count })),
      };
    });
  } catch (err) {
    console.error("calculateLikertSatisfaction error:", err);
    return [];
  }
}
