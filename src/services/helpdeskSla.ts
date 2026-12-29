/**
 * Evaluación de SLA de Help Desk contra la póliza de cada cliente.
 *
 * Antes las estadísticas comparaban respuesta/resolución contra umbrales
 * fijos por prioridad. Ahora cada ticket se mide contra los SLA del plan de
 * póliza asignado a su sucursal al momento de crearse
 * (`tickets.policy_tier_snapshot` = código del plan, y `tickets.sla_due_at` =
 * límite de primera respuesta ya calculado por la RPC
 * `calculate_ticket_priority`). Un ticket sin póliza resoluble no se mide:
 * no cuenta ni como cumplimiento ni como incumplimiento.
 */

export interface PlanSla {
  code: string;
  nombre: string;
  colorHex: string | null;
  slaRespuestaMinutos: number;
  slaResolucionHoras: number;
}

/** Póliza asignada a una sucursal durante un rango de fechas (service_policies). */
export interface PolizaSucursal {
  branchId: string;
  inicio: string; // fecha YYYY-MM-DD
  fin: string | null; // fecha YYYY-MM-DD o null si sigue vigente
  plan: PlanSla;
}

export interface TicketParaSla {
  id: string;
  status: string;
  created_at: string;
  closed_at: string | null;
  policy_tier_snapshot?: string | null;
  sla_due_at?: string | null;
  branch_id?: string | null;
  /** Etiqueta del cliente (cuenta/sucursal) para desgloses. */
  cliente?: string | null;
}

export interface EvaluacionSlaTicket {
  ticketId: string;
  cliente: string;
  codigoPoliza: string | null;
  nombrePoliza: string | null;
  colorHex: string | null;
  slaRespuestaMinutos: number | null;
  slaResolucionMinutos: number | null;
  medibleRespuesta: boolean;
  cumpleRespuesta: boolean | null;
  medibleResolucion: boolean;
  cumpleResolucion: boolean | null;
  sinPoliza: boolean;
}

export interface CumplimientoSla {
  medibles: number;
  cumplidos: number;
  /** Porcentaje 0–100 redondeado; null si no hubo tickets medibles. */
  rate: number | null;
}

export interface DesgloseSla {
  clave: string;
  etiqueta: string;
  codigoPoliza: string | null;
  nombrePoliza: string | null;
  colorHex: string | null;
  slaRespuestaMinutos: number | null;
  slaResolucionHoras: number | null;
  total: number;
  respuesta: CumplimientoSla;
  resolucion: CumplimientoSla;
}

const MINUTO_MS = 60_000;

function fechaDia(iso: string): string {
  return iso.slice(0, 10);
}

/**
 * Plan de póliza aplicable a un ticket:
 * 1) el snapshot guardado al crear el ticket (`policy_tier_snapshot`);
 * 2) si no hay snapshot, la póliza de su sucursal vigente en la fecha de
 *    creación (inicio ≤ creación ≤ fin, la más reciente).
 */
export function resolverPlanSla(
  ticket: TicketParaSla,
  planesPorCodigo: ReadonlyMap<string, PlanSla>,
  polizasPorSucursal: readonly PolizaSucursal[] = [],
): PlanSla | null {
  const codigo = ticket.policy_tier_snapshot?.trim();
  if (codigo) {
    const plan = planesPorCodigo.get(codigo);
    if (plan) return plan;
  }

  if (!ticket.branch_id) return null;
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

/** Evalúa respuesta y resolución de cada ticket contra su póliza. */
export function evaluarSlaTickets(
  tickets: readonly TicketParaSla[],
  primeraRespuestaPorTicket: ReadonlyMap<string, string>,
  planesPorCodigo: ReadonlyMap<string, PlanSla>,
  polizasPorSucursal: readonly PolizaSucursal[] = [],
): Map<string, EvaluacionSlaTicket> {
  const evaluaciones = new Map<string, EvaluacionSlaTicket>();

  for (const ticket of tickets) {
    const plan = resolverPlanSla(ticket, planesPorCodigo, polizasPorSucursal);
    const cliente = ticket.cliente?.trim() || "Sin cliente";

    if (!plan) {
      evaluaciones.set(ticket.id, {
        ticketId: ticket.id,
        cliente,
        codigoPoliza: null,
        nombrePoliza: null,
        colorHex: null,
        slaRespuestaMinutos: null,
        slaResolucionMinutos: null,
        medibleRespuesta: false,
        cumpleRespuesta: null,
        medibleResolucion: false,
        cumpleResolucion: null,
        sinPoliza: true,
      });
      continue;
    }

    const creadaMs = Date.parse(ticket.created_at);
    const creadaValida = Number.isFinite(creadaMs);
    const slaRespuestaMinutos = plan.slaRespuestaMinutos > 0 ? plan.slaRespuestaMinutos : null;
    const slaResolucionMinutos = plan.slaResolucionHoras > 0 ? plan.slaResolucionHoras * 60 : null;

    // Límite de respuesta: el ya persistido (`sla_due_at`, incluye casos
    // especiales de la RPC) o created_at + SLA del plan.
    const limiteRespuestaBruto = ticket.sla_due_at
      ? Date.parse(ticket.sla_due_at)
      : creadaValida && slaRespuestaMinutos !== null
        ? creadaMs + slaRespuestaMinutos * MINUTO_MS
        : null;
    const limiteRespuestaMs =
      limiteRespuestaBruto !== null && Number.isFinite(limiteRespuestaBruto)
        ? limiteRespuestaBruto
        : null;

    const primeraRespuesta = primeraRespuestaPorTicket.get(ticket.id);
    const primeraRespuestaMs = primeraRespuesta ? Date.parse(primeraRespuesta) : NaN;
    const medibleRespuesta =
      Boolean(primeraRespuesta) &&
      limiteRespuestaMs !== null &&
      Number.isFinite(primeraRespuestaMs);
    const cumpleRespuesta = medibleRespuesta
      ? primeraRespuestaMs <= limiteRespuestaMs!
      : null;

    // Solo un ticket cerrado con fecha de cierre válida permite medir
    // resolución; un ticket reabierto (status distinto de cerrado) no.
    const cerradoMs = ticket.closed_at ? Date.parse(ticket.closed_at) : NaN;
    const medibleResolucion =
      ticket.status === "cerrado" &&
      Number.isFinite(cerradoMs) &&
      creadaValida &&
      slaResolucionMinutos !== null;
    const cumpleResolucion = medibleResolucion
      ? cerradoMs - creadaMs <= slaResolucionMinutos! * MINUTO_MS
      : null;

    evaluaciones.set(ticket.id, {
      ticketId: ticket.id,
      cliente,
      codigoPoliza: plan.code,
      nombrePoliza: plan.nombre,
      colorHex: plan.colorHex,
      slaRespuestaMinutos,
      slaResolucionMinutos,
      medibleRespuesta,
      cumpleRespuesta,
      medibleResolucion,
      cumpleResolucion,
      sinPoliza: false,
    });
  }

  return evaluaciones;
}

function cumplimientoDe(
  evaluaciones: EvaluacionSlaTicket[],
  dimension: "respuesta" | "resolucion",
): CumplimientoSla {
  let medibles = 0;
  let cumplidos = 0;
  for (const evaluacion of evaluaciones) {
    const medible =
      dimension === "respuesta" ? evaluacion.medibleRespuesta : evaluacion.medibleResolucion;
    const cumple =
      dimension === "respuesta" ? evaluacion.cumpleRespuesta : evaluacion.cumpleResolucion;
    if (medible) {
      medibles++;
      if (cumple) cumplidos++;
    }
  }
  return {
    medibles,
    cumplidos,
    rate: medibles > 0 ? Math.round((cumplidos / medibles) * 100) : null,
  };
}

/** Cumplimiento global (respuesta y resolución) de un conjunto de evaluaciones. */
export function cumplimientoSla(evaluaciones: Iterable<EvaluacionSlaTicket>): {
  respuesta: CumplimientoSla;
  resolucion: CumplimientoSla;
} {
  const lista = [...evaluaciones];
  return {
    respuesta: cumplimientoDe(lista, "respuesta"),
    resolucion: cumplimientoDe(lista, "resolucion"),
  };
}

/**
 * Desglose de cumplimiento por póliza o por cliente (+ póliza).
 * Por póliza se omiten los tickets sin póliza (se cuentan aparte);
 * por cliente se incluyen para no perderlos.
 */
export function desglosarSla(
  evaluaciones: Iterable<EvaluacionSlaTicket>,
  criterio: "poliza" | "cliente",
): DesgloseSla[] {
  const grupos = new Map<string, EvaluacionSlaTicket[]>();

  for (const evaluacion of evaluaciones) {
    if (criterio === "poliza" && evaluacion.sinPoliza) continue;
    const clave =
      criterio === "poliza"
        ? (evaluacion.codigoPoliza ?? "sin-poliza")
        : `${evaluacion.cliente}::${evaluacion.codigoPoliza ?? "sin-poliza"}`;
    const grupo = grupos.get(clave) ?? [];
    grupo.push(evaluacion);
    grupos.set(clave, grupo);
  }

  return Array.from(grupos.entries())
    .map(([clave, grupo]) => {
      const primero = grupo[0];
      return {
        clave,
        etiqueta:
          criterio === "poliza"
            ? (primero.nombrePoliza ?? primero.codigoPoliza ?? "Sin póliza")
            : primero.cliente,
        codigoPoliza: primero.codigoPoliza,
        nombrePoliza: primero.nombrePoliza,
        colorHex: primero.colorHex,
        slaRespuestaMinutos: primero.slaRespuestaMinutos,
        slaResolucionHoras:
          primero.slaResolucionMinutos !== null ? primero.slaResolucionMinutos / 60 : null,
        total: grupo.length,
        respuesta: cumplimientoDe(grupo, "respuesta"),
        resolucion: cumplimientoDe(grupo, "resolucion"),
      };
    })
    .sort((a, b) => b.total - a.total || a.etiqueta.localeCompare(b.etiqueta));
}
