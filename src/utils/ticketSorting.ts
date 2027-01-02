import type { Ticket } from "@/types/helpdesk";

/** Criterios de orden para la lista de tickets. */
export type TicketSort = "recientes" | "actividad" | "sla" | "antiguos";

export const DEFAULT_TICKET_SORT: TicketSort = "recientes";

export const TICKET_SORT_OPTIONS: ReadonlyArray<{ value: TicketSort; label: string }> = [
  { value: "recientes", label: "Más recientes" },
  { value: "actividad", label: "Última actividad" },
  { value: "sla", label: "SLA más urgente" },
  { value: "antiguos", label: "Más antiguos" },
];

function toTime(value: string | null | undefined): number | null {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
}

function compareNumbers(a: number | null, b: number | null, ascending: boolean): number {
  // Los valores nulos siempre van al final.
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return ascending ? a - b : b - a;
}

function compareStrings(a: string | null | undefined, b: string | null | undefined, ascending: boolean): number {
  const left = a ?? "";
  const right = b ?? "";
  if (left === right) return 0;
  return ascending ? left.localeCompare(right) : right.localeCompare(left);
}

/** Desempate estable: created_at y luego ticket_number / id. */
function compareRecentTieBreak(a: Ticket, b: Ticket, ascending: boolean): number {
  return (
    compareNumbers(toTime(a.created_at), toTime(b.created_at), ascending) ||
    compareStrings(a.ticket_number, b.ticket_number, ascending) ||
    compareStrings(a.id, b.id, ascending)
  );
}

/**
 * Ordena una lista de tickets con el mismo criterio que la consulta de Supabase.
 * Se aplica sobre los tickets ya cargados para garantizar el orden visible.
 */
export function sortTickets(tickets: Ticket[], sort: TicketSort = DEFAULT_TICKET_SORT): Ticket[] {
  const sorted = [...tickets];

  sorted.sort((a, b) => {
    switch (sort) {
      case "antiguos":
        return compareRecentTieBreak(a, b, true);
      case "actividad":
        return (
          compareNumbers(toTime(a.updated_at), toTime(b.updated_at), false) ||
          compareRecentTieBreak(a, b, false)
        );
      case "sla":
        return (
          compareNumbers(toTime(a.sla_due_at), toTime(b.sla_due_at), true) ||
          compareRecentTieBreak(a, b, false)
        );
      case "recientes":
      default:
        return compareRecentTieBreak(a, b, false);
    }
  });

  return sorted;
}
