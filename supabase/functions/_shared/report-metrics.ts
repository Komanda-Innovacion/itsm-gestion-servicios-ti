// Métricas puras compartidas por los correos de resumen semanal y reporte mensual.
// Sin dependencias de Deno/Supabase para poder probarlas en vitest.

export interface TicketLike {
  id: string;
  ticket_number?: string | null;
  title?: string | null;
  status?: string | null;
  priority?: string | null;
  category_id?: string | null;
  client_id?: string | null;
  branch_id?: string | null;
  contact_id?: string | null;
  asset_id?: string | null;
  created_at?: string | null;
  closed_at?: string | null;
  sla_due_at?: string | null;
  policy_tier_snapshot?: string | null;
  merged_into?: string | null;
  sender_name?: string | null;
  sender_email?: string | null;
}

export interface PlanSla {
  code: string;
  nombre: string;
  colorHex: string | null;
  slaRespuestaMinutos: number;
  slaResolucionHoras: number;
}

export interface PolizaSucursal {
  branchId: string;
  inicio: string;
  fin: string | null;
  plan: PlanSla;
}

export interface SlaMetric {
  medibles: number;
  cumplidos: number;
  rate: number | null;
}

export interface SlaSummary {
  response: SlaMetric;
  resolution: SlaMetric;
  sinPoliza: number;
}

export interface FirstResponseMetrics {
  averageHours: number | null;
  count: number;
}

export interface OverdueTicket {
  ticketNumber: string;
  title: string;
  priority: string;
  daysOverdue: number;
  dueAt: string;
}

export interface OverdueMetrics {
  count: number;
  byPriority: Record<string, number>;
  oldest: OverdueTicket[];
}

export interface AgingBucket {
  label: string;
  count: number;
}

export interface AgingTicket {
  ticketNumber: string;
  title: string;
  priority: string;
  daysOpen: number;
}

export interface AgingMetrics {
  buckets: AgingBucket[];
  averageDays: number | null;
  oldest: AgingTicket[];
}

export interface RecurringGroup {
  kind: "asset" | "title";
  label: string;
  count: number;
  open: number;
}

export interface RecurringMetrics {
  groups: RecurringGroup[];
  totalGroups: number;
}

export interface ClientActivityItem {
  name: string;
  count: number;
}

export interface ClientActivityMetrics {
  top: ClientActivityItem[];
  totalClients: number;
}

export interface ClientLookup {
  branchName: Map<string, string>;
  branchAccountName: Map<string, string>;
  clientName: Map<string, string>;
  contactName: Map<string, string>;
  contactAccountName: Map<string, string>;
}

const MINUTO_MS = 60_000;
const DIA_MS = 86_400_000;

function fechaDia(iso: string): string {
  return iso.slice(0, 10);
}

export function resolverPlanSla(
  ticket: TicketLike,
  planesPorCodigo: ReadonlyMap<string, PlanSla>,
  polizasPorSucursal: readonly PolizaSucursal[] = [],
): PlanSla | null {
  const codigo = ticket.policy_tier_snapshot?.trim();
  if (codigo) {
    const plan = planesPorCodigo.get(codigo);
    if (plan) return plan;
  }
  if (!ticket.branch_id || !ticket.created_at) return null;
  const diaCreacion = fechaDia(ticket.created_at);
  const vigente = polizasPorSucursal
    .filter(
      (poliza) =>
        poliza.branchId === ticket.branch_id &&
        poliza.inicio <= diaCreacion &&
        (poliza.fin === null || poliza.fin >= diaCreacion),
    )
    .sort((a, b) => b.inicio.localeCompare(a.inicio))[0];
  return vigente?.plan ?? null;
}

function cumplimientoDe(
  lista: Array<{ medible: boolean; cumple: boolean | null }>,
): SlaMetric {
  const medibles = lista.filter((item) => item.medible);
  const cumplidos = medibles.filter((item) => item.cumple === true).length;
  return {
    medibles: medibles.length,
    cumplidos,
    rate: medibles.length > 0 ? Math.round((cumplidos / medibles.length) * 100) : null,
  };
}

/** Evalúa respuesta (primera respuesta contra SLA) y resolución (cierre contra SLA) del periodo. */
export function evaluarSlaPeriodo(
  tickets: readonly TicketLike[],
  primeraRespuestaPorTicket: ReadonlyMap<string, string>,
  planesPorCodigo: ReadonlyMap<string, PlanSla>,
  polizasPorSucursal: readonly PolizaSucursal[] = [],
): SlaSummary {
  const respuesta: Array<{ medible: boolean; cumple: boolean | null }> = [];
  const resolucion: Array<{ medible: boolean; cumple: boolean | null }> = [];
  let sinPoliza = 0;

  for (const ticket of tickets) {
    const plan = resolverPlanSla(ticket, planesPorCodigo, polizasPorSucursal);
    if (!plan) {
      sinPoliza++;
      continue;
    }
    if (!ticket.created_at) continue;
    const creadaMs = Date.parse(ticket.created_at);
    if (!Number.isFinite(creadaMs)) continue;
    const slaRespuestaMinutos = plan.slaRespuestaMinutos > 0 ? plan.slaRespuestaMinutos : null;
    const slaResolucionMinutos = plan.slaResolucionHoras > 0 ? plan.slaResolucionHoras * 60 : null;

    const limiteRespuestaBruto = ticket.sla_due_at
      ? Date.parse(ticket.sla_due_at)
      : slaRespuestaMinutos !== null
        ? creadaMs + slaRespuestaMinutos * MINUTO_MS
        : null;
    const limiteRespuestaMs =
      limiteRespuestaBruto !== null && Number.isFinite(limiteRespuestaBruto)
        ? limiteRespuestaBruto
        : null;
    const primeraRespuesta = primeraRespuestaPorTicket.get(ticket.id);
    const primeraRespuestaMs = primeraRespuesta ? Date.parse(primeraRespuesta) : NaN;
    const medibleRespuesta =
      Boolean(primeraRespuesta) && limiteRespuestaMs !== null && Number.isFinite(primeraRespuestaMs);
    respuesta.push({
      medible: medibleRespuesta,
      cumple: medibleRespuesta ? primeraRespuestaMs <= (limiteRespuestaMs as number) : null,
    });

    const cerradoMs = ticket.closed_at ? Date.parse(ticket.closed_at) : NaN;
    const medibleResolucion =
      (!ticket.status || ticket.status === "cerrado") &&
      Number.isFinite(cerradoMs) &&
      slaResolucionMinutos !== null;
    resolucion.push({
      medible: medibleResolucion,
      cumple:
        medibleResolucion && Number.isFinite(cerradoMs)
          ? cerradoMs - creadaMs <= (slaResolucionMinutos as number) * MINUTO_MS
          : null,
    });
  }

  return {
    response: cumplimientoDe(respuesta),
    resolution: cumplimientoDe(resolucion),
    sinPoliza,
  };
}

/** Tiempo promedio de primera respuesta (comentario más antiguo posterior a la creación). */
export function calcularPrimeraRespuesta(
  tickets: readonly TicketLike[],
  primeraRespuestaPorTicket: ReadonlyMap<string, string>,
): FirstResponseMetrics {
  let totalMs = 0;
  let count = 0;
  for (const ticket of tickets) {
    const primera = primeraRespuestaPorTicket.get(ticket.id);
    if (!ticket.created_at || !primera) continue;
    const creada = Date.parse(ticket.created_at);
    const respondida = Date.parse(primera);
    if (!Number.isFinite(creada) || !Number.isFinite(respondida) || respondida < creada) continue;
    totalMs += respondida - creada;
    count++;
  }
  return {
    averageHours: count > 0 ? Math.round((totalMs / count / 3_600_000) * 10) / 10 : null,
    count,
  };
}

function ticketEtiqueta(ticket: TicketLike): { ticketNumber: string; title: string; priority: string } {
  return {
    ticketNumber: String(ticket.ticket_number ?? ticket.id.slice(0, 8)),
    title: String(ticket.title ?? "Sin título"),
    priority: String(ticket.priority ?? "sin_prioridad"),
  };
}

/** Calcula tickets abiertos vencidos (SLA vencido) y antigüedad de pendientes. */
export function calcularVencidosYAntiguedad(
  openTickets: readonly TicketLike[],
  nowMs = Date.now(),
): { overdue: OverdueMetrics; aging: AgingMetrics } {
  const byPriority: Record<string, number> = {};
  const overdueTickets: OverdueTicket[] = [];
  const agingTickets: AgingTicket[] = [];
  const bucketLabels = ["0–1 día", "2–3 días", "4–7 días", "8–14 días", "15–30 días", "31+ días"];
  const buckets = bucketLabels.map((label) => ({ label, count: 0 }));
  let totalDays = 0;
  let conFecha = 0;

  for (const ticket of openTickets) {
    const etiqueta = ticketEtiqueta(ticket);
    if (ticket.sla_due_at) {
      const dueMs = Date.parse(ticket.sla_due_at);
      if (Number.isFinite(dueMs) && dueMs < nowMs) {
        const diffDias = Math.max(1, Math.ceil((nowMs - dueMs) / DIA_MS));
        overdueTickets.push({
          ...etiqueta,
          daysOverdue: diffDias,
          dueAt: ticket.sla_due_at,
        });
        byPriority[etiqueta.priority] = (byPriority[etiqueta.priority] ?? 0) + 1;
      }
    }
    if (ticket.created_at) {
      const createdMs = Date.parse(ticket.created_at);
      if (Number.isFinite(createdMs)) {
        const daysOpen = Math.max(0, Math.floor((nowMs - createdMs) / DIA_MS));
        agingTickets.push({ ...etiqueta, daysOpen });
        totalDays += Math.max(0, (nowMs - createdMs) / DIA_MS);
        conFecha++;
        const idx =
          daysOpen < 2 ? 0 : daysOpen < 4 ? 1 : daysOpen < 8 ? 2 : daysOpen < 15 ? 3 : daysOpen < 31 ? 4 : 5;
        buckets[idx].count++;
      }
    }
  }

  overdueTickets.sort((a, b) => b.daysOverdue - a.daysOverdue || a.ticketNumber.localeCompare(b.ticketNumber));
  agingTickets.sort((a, b) => b.daysOpen - a.daysOpen || a.ticketNumber.localeCompare(b.ticketNumber));

  return {
    overdue: {
      count: overdueTickets.length,
      byPriority,
      oldest: overdueTickets.slice(0, 5),
    },
    aging: {
      buckets,
      averageDays: conFecha > 0 ? Math.round((totalDays / conFecha) * 10) / 10 : null,
      oldest: agingTickets.slice(0, 5),
    },
  };
}

/**
 * Etiqueta de cliente para reportes: persona solicitante y, entre paréntesis,
 * cuenta / sucursal cuando existen. Si no hay persona, usa cuenta / sucursal.
 */
export function nombreClienteDeTicket(ticket: TicketLike, lookup: ClientLookup): string {
  const persona =
    (ticket.contact_id ? lookup.contactName.get(ticket.contact_id) : undefined) ||
    (ticket.client_id ? lookup.clientName.get(ticket.client_id) : undefined) ||
    ticket.sender_name?.trim() ||
    ticket.sender_email?.trim() ||
    "";

  const sucursal = ticket.branch_id ? lookup.branchName.get(ticket.branch_id) : undefined;
  const cuenta =
    (ticket.branch_id ? lookup.branchAccountName.get(ticket.branch_id) : undefined) ||
    (ticket.contact_id ? lookup.contactAccountName.get(ticket.contact_id) : undefined);
  const detalle = [cuenta, sucursal].filter(Boolean).join(" / ");

  if (persona) return detalle ? `${persona} (${detalle})` : persona;
  if (detalle) return detalle;
  return "Sin cliente";
}

export function calcularActividadClientes(
  tickets: readonly TicketLike[],
  lookup: ClientLookup,
): ClientActivityMetrics {
  const conteo = new Map<string, number>();
  for (const ticket of tickets) {
    const nombre = nombreClienteDeTicket(ticket, lookup);
    conteo.set(nombre, (conteo.get(nombre) ?? 0) + 1);
  }
  const top = [...conteo.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 5);
  return { top, totalClients: conteo.size };
}

function normalizarTitulo(title: string): string {
  return title
    .toLowerCase()
    .replace(/\d+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Incidencias recurrentes: mismo activo o mismo patrón de título (sin dígitos), con ≥2 ocurrencias. */
export function calcularIncidenciasRecurrentes(
  tickets: readonly TicketLike[],
  assetLabels: ReadonlyMap<string, string> = new Map(),
): RecurringMetrics {
  const porActivo = new Map<string, { count: number; open: number }>();
  const porTitulo = new Map<string, { count: number; open: number }>();

  for (const ticket of tickets) {
    if (ticket.merged_into) continue;
    const abierto = ticket.status !== "cerrado" ? 1 : 0;
    if (ticket.asset_id) {
      const actual = porActivo.get(ticket.asset_id) ?? { count: 0, open: 0 };
      actual.count++;
      actual.open += abierto;
      porActivo.set(ticket.asset_id, actual);
    }
    const patron = normalizarTitulo(String(ticket.title ?? ""));
    if (patron.length >= 4) {
      const actual = porTitulo.get(patron) ?? { count: 0, open: 0 };
      actual.count++;
      actual.open += abierto;
      porTitulo.set(patron, actual);
    }
  }

  const groups: RecurringGroup[] = [];
  for (const [assetId, value] of porActivo) {
    if (value.count < 2) continue;
    groups.push({
      kind: "asset",
      label: assetLabels.get(assetId) ?? `Activo ${assetId.slice(0, 8)}`,
      count: value.count,
      open: value.open,
    });
  }
  for (const [patron, value] of porTitulo) {
    if (value.count < 2) continue;
    groups.push({ kind: "title", label: patron, count: value.count, open: value.open });
  }
  groups.sort((a, b) => b.count - a.count || b.open - a.open || a.label.localeCompare(b.label));
  return { groups, totalGroups: groups.length };
}

export function fmtHoras(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  if (value < 1) return `${Math.round(value * 60)} min`;
  return `${value} h`;
}
