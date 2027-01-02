import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Ticket, TicketStatus, TicketPriority, CalculatedPriority } from "@/types/helpdesk";
import {
  getCalculatedPriorityConfig,
  formatSLADueAt,
  formatCompactSLADueAt,
} from "@/types/helpdesk";
import { cn } from "@/lib/utils";
import { ticketService } from "@/services/ticketService";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { supabase } from "@/integrations/supabase/client";
import { formatShortRelativeTime } from "@/utils/formatters";
import { getPortalTicketTitle, normalizeTicketTitle } from "@/lib/portalScope";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { AlertCircle, ChevronRight, User, UserPlus, Shield } from "lucide-react";
import {
  DARK_NEUTRAL_PILL,
  DARK_OVERDUE_PILL,
  DARK_WARNING_PILL,
  TICKET_POPOVER,
  calculatedPriorityDarkClass,
  priorityDarkConfig,
  statusDarkConfig,
} from "./ticketDarkStyles";

interface TicketsTableProps {
  tickets: Ticket[];
  isLoading: boolean;
  onTicketUpdated: () => void;
}

const statusOptions: TicketStatus[] = ["sin_asignar", "nuevo", "abierto", "pendiente", "cerrado"];
const priorityOptions: TicketPriority[] = ["baja", "media", "alta", "critica"];

export function TicketsTable({ tickets, isLoading, onTicketUpdated }: TicketsTableProps) {
  const navigate = useNavigate();
  const [editingStatus, setEditingStatus] = useState<string | null>(null);
  const [editingPriority, setEditingPriority] = useState<string | null>(null);
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [editingAssigned, setEditingAssigned] = useState<string | null>(null);

  const { data: categories } = useQuery({
    queryKey: ["ticket-categories"],
    queryFn: ticketCategoryService.fetchCategories,
  });

  const { data: users } = useQuery({
    queryKey: ["admin-users"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, username")
        .in("role", ["admin", "tecnico", "owner"])
        .eq("is_active", true)
        .order("full_name");
      if (error) throw error;
      return data || [];
    },
  });

  const handleStatusChange = async (ticketId: string, newStatus: TicketStatus) => {
    try {
      await ticketService.updateTicket(ticketId, { status: newStatus });
      toast.success("Estado actualizado");
      onTicketUpdated();
      setEditingStatus(null);
    } catch (error) {
      toast.error("Error al actualizar el estado");
    }
  };

  const handlePriorityChange = async (ticketId: string, newPriority: TicketPriority) => {
    try {
      await ticketService.updateTicket(ticketId, { priority: newPriority });
      toast.success("Prioridad actualizada");
      onTicketUpdated();
      setEditingPriority(null);
    } catch (error) {
      toast.error("Error al actualizar la prioridad");
    }
  };

  const handleCategoryChange = async (ticketId: string, newCategoryId: string) => {
    try {
      await ticketService.updateTicket(ticketId, { category_id: newCategoryId });
      toast.success("Categoría actualizada");
      onTicketUpdated();
      setEditingCategory(null);
    } catch (error) {
      toast.error("Error al actualizar la categoría");
    }
  };

  const handleAssignedChange = async (ticketId: string, userId: string | null) => {
    try {
      await ticketService.updateTicket(ticketId, { assigned_to: userId });
      toast.success(userId ? "Ticket asignado" : "Asignación removida");
      onTicketUpdated();
      setEditingAssigned(null);
    } catch (error) {
      toast.error("Error al asignar el ticket");
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-3 p-4">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex items-center gap-4">
            <Skeleton className="h-10 w-10 rounded-full bg-white/[0.06]" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-3/4 bg-white/[0.06]" />
              <Skeleton className="h-3 w-1/2 bg-white/[0.04]" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (tickets.length === 0) {
    return (
      <div className="p-12 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-white/[0.04]">
          <User className="h-6 w-6 text-slate-500" />
        </div>
        <h3 className="text-sm font-medium text-slate-200">No hay tickets</h3>
        <p className="mt-1 text-xs text-slate-400">
          Los tickets que coincidan con tus filtros aparecerán aquí
        </p>
      </div>
    );
  }

  return (
    <>
      {/* Móvil: tarjetas táctiles */}
      <div className="space-y-2.5 md:hidden">
        {tickets.map((ticket) => {
          const status = statusDarkConfig[ticket.status] || statusDarkConfig.nuevo;
          const sla = ticket.sla_due_at ? formatCompactSLADueAt(ticket.sla_due_at) : null;
          const slaFull = ticket.sla_due_at ? formatSLADueAt(ticket.sla_due_at) : null;
          const contactName =
            ticket.contacts?.full_name ||
            ticket.helpdesk_clients?.full_name ||
            ticket.sender_name ||
            ticket.sender_email ||
            "Sin contacto";
          const categoryName = ticket.ticket_categories?.name;

          return (
            <button
              key={ticket.id}
              type="button"
              onClick={() => navigate(`/helpdesk/tickets/${ticket.id}`)}
              className="block w-full rounded-xl border border-white/[0.06] bg-[#131722] p-3.5 text-left transition-transform active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="font-mono text-xs text-slate-400">
                    #{ticket.ticket_number}
                  </span>
                  <span className="shrink-0 text-[11px] tabular-nums text-slate-500">
                    · {formatShortRelativeTime(ticket.created_at)}
                  </span>
                </div>
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium",
                    status.badgeClass,
                  )}
                >
                  <span className={cn("h-1.5 w-1.5 rounded-full", status.dotClass)} />
                  {status.label}
                </span>
              </div>

              <p className="mt-2 line-clamp-2 text-sm font-medium leading-snug text-slate-100">
                {getPortalTicketTitle(ticket)}
              </p>

              <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                <span className="max-w-[55%] truncate font-medium text-slate-300">
                  {contactName}
                </span>
                <span className="min-w-0 truncate text-slate-500">
                  {categoryName || "Sin categoría"}
                </span>
                {sla?.isOverdue && (
                  <span
                    title={slaFull?.text}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[10px] font-medium tabular-nums",
                      DARK_OVERDUE_PILL,
                    )}
                  >
                    <AlertCircle className="h-3 w-3" />
                    {sla.text}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Escritorio: tabla completa */}
      <div className="hidden md:block">
      <Table>
      <TableHeader>
        <TableRow className="border-white/[0.06] bg-white/[0.02] hover:bg-transparent">
          <TableHead className="h-10 min-w-[220px] px-4 text-[11px] font-medium uppercase tracking-wider text-slate-400 sm:w-[300px]">
            Ticket
          </TableHead>
          <TableHead className="hidden h-10 px-4 text-[11px] font-medium uppercase tracking-wider text-slate-400 md:table-cell">
            Contacto
          </TableHead>
          <TableHead className="h-10 px-4 text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Estado
          </TableHead>
          <TableHead className="hidden h-10 px-4 text-[11px] font-medium uppercase tracking-wider text-slate-400 sm:table-cell">
            Prioridad / SLA
          </TableHead>
          <TableHead className="hidden h-10 px-4 text-[11px] font-medium uppercase tracking-wider text-slate-400 lg:table-cell">
            Categoría
          </TableHead>
          <TableHead className="hidden h-10 px-4 text-[11px] font-medium uppercase tracking-wider text-slate-400 md:table-cell">
            Asignado
          </TableHead>
          <TableHead className="hidden h-10 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-slate-400 sm:table-cell">
            Creado
          </TableHead>
          <TableHead className="h-10 w-[40px] px-4"></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {tickets.map((ticket) => {
          const status = statusDarkConfig[ticket.status] || statusDarkConfig.nuevo;
          const priority = priorityDarkConfig[ticket.priority] || priorityDarkConfig.media;
          const calculated = ticket.calculated_priority
            ? getCalculatedPriorityConfig(ticket.calculated_priority as CalculatedPriority)
            : null;
          const calculatedClass = ticket.calculated_priority
            ? calculatedPriorityDarkClass[ticket.calculated_priority as CalculatedPriority] ||
              DARK_NEUTRAL_PILL
            : DARK_NEUTRAL_PILL;
          const sla = ticket.sla_due_at ? formatCompactSLADueAt(ticket.sla_due_at) : null;
          const slaFull = ticket.sla_due_at ? formatSLADueAt(ticket.sla_due_at) : null;
          const policyTitle = ticket.policy_plans?.name
            ? `Póliza: ${ticket.policy_plans.name}`
            : undefined;

          return (
            <TableRow
              key={ticket.id}
              className="group cursor-pointer border-white/[0.06] transition-colors hover:bg-white/[0.03]"
              onClick={() => navigate(`/helpdesk/tickets/${ticket.id}`)}
            >
              {/* Ticket Info */}
              <TableCell className="py-3">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="line-clamp-2 font-medium text-slate-100 transition-colors group-hover:text-indigo-300">
                    {normalizeTicketTitle(ticket.title)}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    #{ticket.ticket_number}
                  </span>
                </div>
              </TableCell>

              {/* Client */}
              <TableCell className="hidden py-3 md:table-cell">
                <div className="flex items-center gap-2">
                  <Avatar className="h-7 w-7">
                    <AvatarFallback className="bg-white/[0.06] text-xs text-slate-300">
                      {ticket.contacts?.full_name?.charAt(0) ||
                        ticket.helpdesk_clients?.full_name?.charAt(0) ||
                        ticket.sender_name?.charAt(0) ||
                        ticket.sender_email?.charAt(0) ||
                        "?"}
                    </AvatarFallback>
                  </Avatar>
                  <span
                    className="max-w-[120px] cursor-help truncate text-sm text-slate-300"
                    title={
                      ticket.contacts?.full_name
                        ? [ticket.contacts.email, ticket.contacts.accounts?.commercial_name]
                            .filter(Boolean)
                            .join(" · ")
                        : ticket.helpdesk_clients?.full_name
                          ? ticket.helpdesk_clients.email
                          : ticket.sender_email || "Sin contacto"
                    }
                  >
                    {ticket.contacts?.full_name ||
                      ticket.helpdesk_clients?.full_name ||
                      ticket.sender_name ||
                      ticket.sender_email ||
                      "Sin contacto"}
                  </span>
                </div>
              </TableCell>

              {/* Status */}
              <TableCell className="py-3">
                <Popover
                  open={editingStatus === ticket.id}
                  onOpenChange={(open) => setEditingStatus(open ? ticket.id : null)}
                >
                  <PopoverTrigger asChild onClick={(e) => e.stopPropagation()}>
                    <button type="button" className="focus:outline-none">
                      <span
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium transition-opacity hover:opacity-80",
                          status.badgeClass,
                        )}
                      >
                        <span className={cn("h-1.5 w-1.5 rounded-full", status.dotClass)} />
                        {status.label}
                      </span>
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    className={cn(TICKET_POPOVER, "z-[100] w-44 p-1.5")}
                    align="start"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex flex-col">
                      {statusOptions.map((s) => {
                        const cfg = statusDarkConfig[s];
                        return (
                          <Button
                            key={s}
                            variant={ticket.status === s ? "secondary" : "ghost"}
                            size="sm"
                            className="h-8 justify-start text-xs text-slate-200"
                            onClick={() => handleStatusChange(ticket.id, s)}
                          >
                            <span className={cn("mr-2 h-2 w-2 rounded-full", cfg.dotClass)} />
                            {cfg.label}
                          </Button>
                        );
                      })}
                    </div>
                  </PopoverContent>
                </Popover>
              </TableCell>

              {/* Priority / SLA compacto en una línea */}
              <TableCell className="hidden py-3 sm:table-cell">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Popover
                    open={editingPriority === ticket.id}
                    onOpenChange={(open) => setEditingPriority(open ? ticket.id : null)}
                  >
                    <PopoverTrigger asChild onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        title={policyTitle}
                        className="focus:outline-none"
                      >
                        <span className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap hover:opacity-80">
                          <span className={cn("h-2 w-2 rounded-full", priority.dotClass)} />
                          <span className={cn("text-xs font-medium", priority.textClass)}>
                            {priority.label}
                          </span>
                        </span>
                      </button>
                    </PopoverTrigger>
                    <PopoverContent
                      className={cn(TICKET_POPOVER, "z-[100] w-36 p-1.5")}
                      align="start"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex flex-col">
                        {priorityOptions.map((p) => {
                          const cfg = priorityDarkConfig[p];
                          return (
                            <Button
                              key={p}
                              variant={ticket.priority === p ? "secondary" : "ghost"}
                              size="sm"
                              className="h-8 justify-start text-xs text-slate-200"
                              onClick={() => handlePriorityChange(ticket.id, p)}
                            >
                              <span className={cn("mr-2 h-2 w-2 rounded-full", cfg.dotClass)} />
                              {cfg.label}
                            </Button>
                          );
                        })}
                      </div>
                    </PopoverContent>
                  </Popover>

                  {calculated && (
                    <span
                      title={policyTitle}
                      className={cn(
                        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium",
                        calculatedClass,
                      )}
                    >
                      {calculated.label}
                      {ticket.requires_admin_clearance && (
                        <span className="ml-0.5 inline-flex items-center gap-0.5 rounded-full border border-red-500/20 bg-red-500/10 px-1 py-0 text-[9px] font-semibold text-red-300">
                          <Shield className="h-2.5 w-2.5" />
                          ADMIN
                        </span>
                      )}
                    </span>
                  )}

                  {sla?.isOverdue && (
                    <span
                      title={slaFull?.text}
                      className={cn(
                        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium",
                        DARK_OVERDUE_PILL,
                      )}
                    >
                      <AlertCircle className="h-3 w-3" />
                      {sla.text}
                    </span>
                  )}
                  {sla?.isWarning && !sla.isOverdue && (
                    <span
                      title={slaFull?.text}
                      className={cn(
                        "inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium",
                        DARK_WARNING_PILL,
                      )}
                    >
                      {sla.text}
                    </span>
                  )}
                </div>
              </TableCell>

              {/* Category */}
              <TableCell className="hidden py-3 lg:table-cell">
                <Popover
                  open={editingCategory === ticket.id}
                  onOpenChange={(open) => setEditingCategory(open ? ticket.id : null)}
                >
                  <PopoverTrigger asChild onClick={(e) => e.stopPropagation()}>
                    <button type="button" className="focus:outline-none">
                      {ticket.ticket_categories ? (
                        <span
                          className="inline-flex cursor-pointer items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium hover:opacity-80"
                          style={{
                            backgroundColor: `${ticket.ticket_categories.color}1f`,
                            color: ticket.ticket_categories.color,
                            borderColor: `${ticket.ticket_categories.color}40`,
                          }}
                        >
                          {ticket.ticket_categories.name}
                        </span>
                      ) : (
                        <span className="cursor-pointer text-xs text-slate-500 hover:text-slate-300">
                          Sin categoría
                        </span>
                      )}
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    className={cn(TICKET_POPOVER, "z-[100] w-48 p-1.5")}
                    align="start"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex max-h-52 flex-col overflow-y-auto">
                      {categories?.map((category) => (
                        <Button
                          key={category.id}
                          variant={ticket.category_id === category.id ? "secondary" : "ghost"}
                          size="sm"
                          className="h-8 justify-start text-xs text-slate-200"
                          onClick={() => handleCategoryChange(ticket.id, category.id)}
                        >
                          <span
                            className="mr-2 h-2 w-2 rounded-full"
                            style={{ backgroundColor: category.color || "#888" }}
                          />
                          {category.name}
                        </Button>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>
              </TableCell>

              {/* Assigned */}
              <TableCell className="hidden py-3 md:table-cell">
                <Popover
                  open={editingAssigned === ticket.id}
                  onOpenChange={(open) => setEditingAssigned(open ? ticket.id : null)}
                >
                  <PopoverTrigger asChild onClick={(e) => e.stopPropagation()}>
                    <button type="button" className="focus:outline-none">
                      {ticket.assigned_to && ticket.assigned_profile ? (
                        <div className="flex cursor-pointer items-center gap-1.5 hover:opacity-80">
                          <Avatar className="h-6 w-6">
                            <AvatarFallback className="bg-indigo-500/15 text-xs text-indigo-300">
                              {ticket.assigned_profile.full_name?.charAt(0) || "?"}
                            </AvatarFallback>
                          </Avatar>
                          <span className="max-w-[100px] truncate text-sm text-slate-300">
                            {ticket.assigned_profile.full_name}
                          </span>
                        </div>
                      ) : (
                        <div className="flex cursor-pointer items-center gap-1.5 text-slate-500 hover:text-slate-200">
                          <UserPlus className="h-4 w-4" />
                          <span className="text-sm">Asignar</span>
                        </div>
                      )}
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    className={cn(TICKET_POPOVER, "z-[100] w-48 p-1.5")}
                    align="start"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex max-h-52 flex-col overflow-y-auto">
                      <Button
                        variant={!ticket.assigned_to ? "secondary" : "ghost"}
                        size="sm"
                        className="h-8 justify-start text-xs text-slate-200"
                        onClick={() => handleAssignedChange(ticket.id, null)}
                      >
                        <UserPlus className="mr-2 h-4 w-4" />
                        Sin asignar
                      </Button>
                      {users?.map((user) => (
                        <Button
                          key={user.id}
                          variant={ticket.assigned_to === user.id ? "secondary" : "ghost"}
                          size="sm"
                          className="h-8 justify-start text-xs text-slate-200"
                          onClick={() => handleAssignedChange(ticket.id, user.id)}
                        >
                          <Avatar className="mr-2 h-5 w-5">
                            <AvatarFallback className="bg-indigo-500/15 text-xs text-indigo-300">
                              {user.full_name?.charAt(0) || "?"}
                            </AvatarFallback>
                          </Avatar>
                          {user.full_name || user.username}
                        </Button>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>
              </TableCell>

              {/* Created */}
              <TableCell className="hidden py-3 text-right sm:table-cell">
                <span
                  className="whitespace-nowrap text-xs text-slate-400"
                  title={
                    ticket.created_at
                      ? new Date(ticket.created_at).toLocaleString("es-MX", {
                          dateStyle: "long",
                          timeStyle: "short",
                        })
                      : undefined
                  }
                >
                  {formatShortRelativeTime(ticket.created_at)}
                </span>
              </TableCell>

              {/* Arrow */}
              <TableCell className="py-3 pr-4">
                <ChevronRight className="h-4 w-4 text-slate-600 transition-colors group-hover:text-slate-300" />
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
      </Table>
      </div>
    </>
  );
}
