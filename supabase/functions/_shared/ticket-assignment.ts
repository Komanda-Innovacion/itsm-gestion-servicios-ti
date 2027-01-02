/**
 * Helpers puros del flujo de notificación de asignación de tickets.
 *
 * Sin dependencias de Deno a nivel de módulo para poder probarlos con Vitest.
 */

const PRIORITY_EMOJI: Record<string, string> = {
  baja: "🟢",
  media: "🟡",
  alta: "🟠",
  critica: "🔴",
  urgente: "🔴",
};

const PRIORITY_LABEL: Record<string, string> = {
  baja: "Baja",
  media: "Media",
  alta: "Alta",
  critica: "Crítica",
  urgente: "Urgente",
};

/**
 * Resuelve el correo de un perfil: primero el email de Auth (fuente real,
 * porque `public.profiles` no tiene columna email) y como respaldo un
 * `username` que tenga formato de correo.
 */
export function resolveProfileEmail(
  authEmail: string | null | undefined,
  profileUsername?: string | null,
): string {
  const fromAuth = String(authEmail ?? "").trim();
  if (fromAuth) return fromAuth;
  const username = String(profileUsername ?? "").trim();
  return username.includes("@") ? username : "";
}

export function cleanTicketNumber(value: unknown): string {
  return String(value ?? "")
    .trim()
    .replace(/^#/, "");
}

export function ticketAssignmentNotificationTitle(ticketNumber: unknown): string {
  return `Ticket asignado · #${cleanTicketNumber(ticketNumber)}`;
}

export function ticketAssignmentNotificationMessage(
  ticketTitle: string | null | undefined,
  actorName: string | null | undefined,
): string {
  const title = String(ticketTitle ?? "").trim() || "Sin título";
  const actor = String(actorName ?? "").trim() || "Sistema";
  return `${title} · Asignado por ${actor}`;
}

export interface SlackAssignmentInput {
  ticketNumber: string;
  ticketTitle: string;
  clientName?: string | null;
  branchName?: string | null;
  priority?: string | null;
  assignedToName?: string | null;
  assignedToEmail?: string | null;
  assignedByName?: string | null;
  ticketUrl: string;
}

/**
 * Mensaje limpio de Slack para asignación/transferencia de ticket.
 * Incluye folio, título, cliente/sucursal, prioridad, agente Y, actor X y
 * botón con enlace directo al ticket.
 */
export function buildSlackAssignmentMessage(input: SlackAssignmentInput) {
  const folio = `#${cleanTicketNumber(input.ticketNumber)}`;
  const priorityKey = String(input.priority ?? "media")
    .trim()
    .toLowerCase();
  const priorityText = `${PRIORITY_EMOJI[priorityKey] || "⚪"} ${
    PRIORITY_LABEL[priorityKey] || (input.priority ? String(input.priority) : "Media")
  }`;
  const client =
    [input.clientName, input.branchName].filter((v) => String(v ?? "").trim()).join(" · ") ||
    "Sin cliente / sucursal";
  const assignedTo = String(input.assignedToName ?? "").trim() || "Agente sin nombre";
  const assignedToEmail = String(input.assignedToEmail ?? "").trim();
  const assignedBy = String(input.assignedByName ?? "").trim() || "Sistema";
  const title = String(input.ticketTitle ?? "").trim() || "Sin título";

  return {
    text: `🎫 Ticket asignado ${folio}: ${title} · Agente asignado: ${assignedTo}`,
    blocks: [
      {
        type: "header",
        text: {
          type: "plain_text",
          text: `🎫 Ticket asignado · ${folio}`,
          emoji: true,
        },
      },
      {
        type: "section",
        fields: [
          { type: "mrkdwn", text: `*Título:*\n${title}` },
          { type: "mrkdwn", text: `*Prioridad:*\n${priorityText}` },
          { type: "mrkdwn", text: `*Cliente / Sucursal:*\n${client}` },
          {
            type: "mrkdwn",
            text: `*Agente asignado:*\n${assignedTo}${assignedToEmail ? ` (${assignedToEmail})` : ""}`,
          },
          { type: "mrkdwn", text: `*Asignado por:*\n${assignedBy}` },
        ],
      },
      {
        type: "actions",
        elements: [
          {
            type: "button",
            text: {
              type: "plain_text",
              text: "Abrir ticket en Komanda",
              emoji: true,
            },
            url: input.ticketUrl,
            style: "primary",
          },
        ],
      },
    ],
  };
}
