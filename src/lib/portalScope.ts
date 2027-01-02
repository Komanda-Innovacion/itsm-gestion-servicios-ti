import type {
  PortalBranch,
  PortalBranchBreakdown,
  PortalContactRole,
  PortalIdentity,
  PortalTicketItem,
  PortalTicketStats,
} from "@/types/portal";
import type { TicketComment } from "@/types/helpdesk";

export const PORTAL_ROLE_LABELS: Record<PortalContactRole, string> = {
  operator: "Operador",
  manager: "Gerente",
  corporate: "Corporativo",
  billing_approver: "Aprobador Facturación",
};

export const PORTAL_PERIOD_DAYS = 30;

export function isPortalCorporate(identity: PortalIdentity | null | undefined): boolean {
  return identity?.role === "corporate";
}

export function isPortalManager(identity: PortalIdentity | null | undefined): boolean {
  return identity?.role === "manager";
}

export function getPortalRoleLabel(role: PortalContactRole | null | undefined): string {
  return role ? (PORTAL_ROLE_LABELS[role] ?? role) : "Cliente";
}

export function getPortalScopeLabel(
  identity: PortalIdentity | null | undefined,
  options: { isPreview?: boolean } = {},
): string {
  if (options.isPreview) {
    if (!identity) return "Vista previa interna";
    const roleLabel = getPortalRoleLabel(identity.role);
    if (identity.role === "corporate") {
      return `Vista previa · Corporativo · Todas las sucursales`;
    }
    const previewBranchNames = identity.branches.map((branch) => branch.name).filter(Boolean);
    if (previewBranchNames.length > 0) {
      return `Vista previa · Sucursal: ${previewBranchNames.join(", ")} · ${roleLabel}`;
    }
    return `Vista previa · ${roleLabel}`;
  }
  if (!identity) return "Sin contacto de soporte";

  const roleLabel = getPortalRoleLabel(identity.role);
  if (identity.role === "corporate") {
    return `Corporativo · Todas las sucursales`;
  }

  const branchNames = identity.branches.map((branch) => branch.name).filter(Boolean);
  if (branchNames.length > 0) {
    const branchLabel =
      branchNames.length === 1
        ? branchNames[0]
        : `${branchNames[0]} +${branchNames.length - 1}`;
    return `Sucursal: ${branchLabel} · ${roleLabel}`;
  }

  return `Sin sucursal asignada · ${roleLabel}`;
}

export function isOpenTicketStatus(status: string | null | undefined): boolean {
  return status !== "cerrado";
}

export function isResolvedTicketStatus(status: string | null | undefined): boolean {
  return status === "cerrado";
}

const TITLE_PREFIX_RE = /^\s*(?:(?:re|fwd|fw)\s*:\s*)+/i;

function applySentenceCase(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return trimmed;
  const letters = trimmed.match(/\p{L}/gu) ?? [];
  if (letters.length === 0) return trimmed;

  const upper = trimmed.toLocaleUpperCase("es");
  const lower = trimmed.toLocaleLowerCase("es");
  const uppercaseCount = letters.filter(
    (letter) =>
      letter === letter.toLocaleUpperCase("es") && letter !== letter.toLocaleLowerCase("es"),
  ).length;
  const needsNormalization =
    trimmed === upper || (trimmed !== lower && uppercaseCount / letters.length >= 0.8);
  if (!needsNormalization) return trimmed;

  return lower.charAt(0).toLocaleUpperCase("es") + lower.slice(1);
}

/**
 * Limpia el título de un ticket:
 * - quita prefijos Re: / Fwd: (incluso repetidos),
 * - normaliza títulos en mayúsculas sostenidas a formato oración.
 */
export function normalizeTicketTitle(title: string | null | undefined): string {
  const withoutPrefix = (title ?? "")
    .replace(TITLE_PREFIX_RE, "")
    .replace(/\s+/g, " ")
    .trim();
  return applySentenceCase(withoutPrefix);
}

/**
 * Título limpio para la vista de cliente:
 * - quita prefijos Re: / Fwd: (incluso repetidos),
 * - normaliza títulos en mayúsculas a formato oración,
 * - si no hay título útil ("Sin asunto"), usa los primeros ~55 caracteres
 *   de la descripción como respaldo.
 */
export function getPortalTicketTitle(
  ticket: Pick<PortalTicketItem, "title" | "description">,
): string {
  const rawTitle = (ticket.title ?? "")
    .replace(TITLE_PREFIX_RE, "")
    .replace(/\s+/g, " ")
    .trim();
  const normalizedTitle = rawTitle.toLocaleLowerCase("es");
  const isPlaceholder =
    !rawTitle ||
    normalizedTitle === "sin asunto" ||
    normalizedTitle === "sin titulo" ||
    normalizedTitle === "sin título";

  if (isPlaceholder) {
    const fallback = (ticket.description ?? "")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/[#*_>`]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!fallback) return "Sin asunto";
    const excerpt = fallback.length > 55 ? `${fallback.slice(0, 55).trimEnd()}…` : fallback;
    return applySentenceCase(excerpt);
  }

  return normalizeTicketTitle(rawTitle);
}

export function getTicketRequesterName(ticket: PortalTicketItem): string {
  return (
    ticket.contacts?.full_name ||
    ticket.sender_name ||
    ticket.sender_email ||
    ticket.profiles?.full_name ||
    "Sin solicitante"
  );
}

export function getTicketRequesterKey(ticket: PortalTicketItem): string {
  return (
    ticket.contact_id ||
    ticket.created_by ||
    ticket.sender_email ||
    ticket.contacts?.full_name ||
    ticket.sender_name ||
    "sin-solicitante"
  );
}

export function getTicketBranchName(ticket: PortalTicketItem): string {
  return ticket.branches?.name || "Sin sucursal";
}

export function getTicketBranchKey(ticket: PortalTicketItem): string {
  return ticket.branch_id || "sin-sucursal";
}

/**
 * Un ticket abierto queda pendiente de respuesta del solicitante cuando el
 * último comentario público no es del solicitante (o está en estado
 * `pendiente` sin comentarios todavía y TI ya pidió información).
 *
 * Para quien levanta el ticket coincide con la lógica histórica: si el último
 * comentario no es suyo, le toca responder.
 */
export function isWaitingForResponse(
  ticket: PortalTicketItem,
  lastComment: Pick<TicketComment, "user_id"> | null | undefined,
  currentUserId: string | null | undefined,
): boolean {
  if (ticket.status === "cerrado") return false;
  if (!lastComment) return ticket.status === "pendiente";

  const requesterId = ticket.created_by ?? null;
  if (requesterId) {
    // Si el último comentario es del solicitante, el turno es de TI.
    // Si es de TI, el ticket espera respuesta del solicitante.
    return lastComment.user_id !== requesterId;
  }

  if (!currentUserId || !lastComment.user_id) return true;
  return lastComment.user_id !== currentUserId;
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function isWithinPeriod(
  value: string | null | undefined,
  periodStart: Date,
  now: Date,
): boolean {
  const date = parseDate(value);
  if (!date) return false;
  return date >= periodStart && date <= now;
}

export function calculatePortalStats(
  tickets: PortalTicketItem[],
  lastComments: Record<string, Pick<TicketComment, "user_id">> | undefined,
  currentUserId: string | null | undefined,
  options: {
    branches?: PortalBranch[];
    now?: Date;
    periodDays?: number;
  } = {},
): PortalTicketStats {
  const now = options.now ?? new Date();
  const periodDays = options.periodDays ?? PORTAL_PERIOD_DAYS;
  const periodStart = new Date(now.getTime() - periodDays * 24 * 60 * 60 * 1000);

  let open = 0;
  let waiting = 0;
  let resolvedInPeriod = 0;
  let attentionMsTotal = 0;
  let attentionCount = 0;

  const branchMap = new Map<string, PortalBranchBreakdown>();

  const ensureBranch = (key: string, branchName: string): PortalBranchBreakdown => {
    const existing = branchMap.get(key);
    if (existing) return existing;
    const created: PortalBranchBreakdown = {
      branchId: key === "sin-sucursal" ? null : key,
      branchName,
      open: 0,
      waiting: 0,
      resolved: 0,
    };
    branchMap.set(key, created);
    return created;
  };

  for (const branch of options.branches ?? []) {
    ensureBranch(branch.id, branch.name);
  }

  for (const ticket of tickets) {
    const branchKey = getTicketBranchKey(ticket);
    const branch = ensureBranch(branchKey, getTicketBranchName(ticket));
    const lastComment = lastComments?.[ticket.id];

    if (isOpenTicketStatus(ticket.status)) {
      open += 1;
      branch.open += 1;
      if (isWaitingForResponse(ticket, lastComment, currentUserId)) {
        waiting += 1;
        branch.waiting += 1;
      }
    }

    if (isResolvedTicketStatus(ticket.status)) {
      const closedDate = parseDate(ticket.closed_at) ?? parseDate(ticket.updated_at);
      const createdDate = parseDate(ticket.created_at);
      if (closedDate && isWithinPeriod(closedDate.toISOString(), periodStart, now)) {
        resolvedInPeriod += 1;
        branch.resolved += 1;
        if (createdDate) {
          const diff = closedDate.getTime() - createdDate.getTime();
          if (diff >= 0) {
            attentionMsTotal += diff;
            attentionCount += 1;
          }
        }
      }
    }
  }

  return {
    open,
    waiting,
    resolvedInPeriod,
    avgAttentionHours: attentionCount > 0 ? attentionMsTotal / attentionCount / 3_600_000 : null,
    byBranch: Array.from(branchMap.values()).sort((a, b) =>
      a.branchName.localeCompare(b.branchName, "es"),
    ),
  };
}

export function formatAverageAttention(hours: number | null | undefined): string {
  if (hours === null || hours === undefined || !Number.isFinite(hours)) return "—";
  if (hours < 1) {
    const minutes = Math.max(1, Math.round(hours * 60));
    return `${minutes} min`;
  }
  if (hours < 48) {
    return `${new Intl.NumberFormat("es-MX", { maximumFractionDigits: 1 }).format(hours)} h`;
  }
  const days = hours / 24;
  return `${new Intl.NumberFormat("es-MX", { maximumFractionDigits: 1 }).format(days)} días`;
}
