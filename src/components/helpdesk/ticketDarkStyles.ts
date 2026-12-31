import type { CalculatedPriority, TicketPriority, TicketStatus } from "@/types/helpdesk";

/** Superficies y pills del lenguaje oscuro del Dashboard (estilo Linear). */
export const TICKET_CARD = "border border-white/[0.06] bg-[#131722] text-slate-100 shadow-none";
export const TICKET_PANEL = "border border-white/[0.08] bg-[#131722] text-slate-100 shadow-none";
export const TICKET_POPOVER =
  "ki-portal rounded-xl border border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60";
export const TICKET_SELECT_TRIGGER =
  "h-9 rounded-lg border-white/[0.08] bg-white/[0.03] text-xs text-slate-100 focus:ring-indigo-500/60 focus:ring-offset-[#171C2A]";
export const TICKET_SELECT_ITEM =
  "rounded-lg py-2 pl-8 pr-2 text-xs text-slate-200 focus:bg-white/[0.07] focus:text-slate-50";

export const DARK_NEUTRAL_PILL = "border border-white/10 bg-white/[0.06] text-slate-300";
export const DARK_OVERDUE_PILL = "border border-red-500/20 bg-red-500/10 text-red-400";
export const DARK_WARNING_PILL = "border border-amber-500/20 bg-amber-500/10 text-amber-300";

export const statusDarkConfig: Record<
  TicketStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  sin_asignar: {
    label: "Sin Asignar",
    badgeClass: DARK_NEUTRAL_PILL,
    dotClass: "bg-slate-400",
  },
  nuevo: {
    label: "Nuevo",
    badgeClass: "border border-sky-500/20 bg-sky-500/10 text-sky-300",
    dotClass: "bg-sky-400",
  },
  abierto: {
    label: "Abierto",
    badgeClass: "border border-amber-500/20 bg-amber-500/10 text-amber-300",
    dotClass: "bg-amber-400",
  },
  pendiente: {
    label: "Pendiente",
    badgeClass: "border border-orange-500/20 bg-orange-500/10 text-orange-300",
    dotClass: "bg-orange-400",
  },
  cerrado: {
    label: "Cerrado",
    badgeClass: "border border-emerald-500/20 bg-emerald-500/10 text-emerald-300",
    dotClass: "bg-emerald-400",
  },
};

export const priorityDarkConfig: Record<
  TicketPriority,
  { label: string; textClass: string; dotClass: string; pillClass: string }
> = {
  baja: {
    label: "Baja",
    textClass: "text-slate-300",
    dotClass: "bg-slate-400",
    pillClass: DARK_NEUTRAL_PILL,
  },
  media: {
    label: "Media",
    textClass: "text-sky-300",
    dotClass: "bg-sky-400",
    pillClass: "border border-sky-500/20 bg-sky-500/10 text-sky-300",
  },
  alta: {
    label: "Alta",
    textClass: "text-orange-300",
    dotClass: "bg-orange-400",
    pillClass: "border border-orange-500/20 bg-orange-500/10 text-orange-300",
  },
  critica: {
    label: "Crítica",
    textClass: "text-red-300",
    dotClass: "bg-red-400",
    pillClass: "border border-red-500/20 bg-red-500/10 text-red-400",
  },
};

export const calculatedPriorityDarkClass: Record<CalculatedPriority, string> = {
  P1_CRITICAL: "border border-red-500/20 bg-red-500/10 text-red-300",
  P2_HIGH: "border border-orange-500/20 bg-orange-500/10 text-orange-300",
  P3_MEDIUM: "border border-sky-500/20 bg-sky-500/10 text-sky-300",
  P4_LOW: "border border-white/10 bg-white/[0.06] text-slate-300",
};
