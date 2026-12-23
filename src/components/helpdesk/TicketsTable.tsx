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
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Ticket, TicketStatus, TicketPriority, CalculatedPriority } from "@/types/helpdesk";
import { getCalculatedPriorityConfig, formatSLADueAt } from "@/types/helpdesk";
import { cn } from "@/lib/utils";
import { ticketService } from "@/services/ticketService";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { supabase } from "@/integrations/supabase/client";
import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { ChevronRight, User, UserPlus, Shield, Info } from "lucide-react";

interface TicketsTableProps {
  tickets: Ticket[];
  isLoading: boolean;
  onTicketUpdated: () => void;
}

const statusConfig: Record<string, { label: string; color: string; bgColor: string }> = {
  sin_asignar: { label: "Sin Asignar", color: "text-gray-700", bgColor: "bg-gray-100" },
  nuevo: { label: "Nuevo", color: "text-blue-700", bgColor: "bg-blue-100" },
  abierto: { label: "Abierto", color: "text-yellow-700", bgColor: "bg-yellow-100" },
  pendiente: { label: "Pendiente", color: "text-orange-700", bgColor: "bg-orange-100" },
  cerrado: { label: "Cerrado", color: "text-green-700", bgColor: "bg-green-100" },
};

const priorityConfig: Record<string, { label: string; color: string; dot: string }> = {
  baja: { label: "Baja", color: "text-gray-600", dot: "bg-gray-400" },
  media: { label: "Media", color: "text-blue-600", dot: "bg-blue-500" },
  alta: { label: "Alta", color: "text-orange-600", dot: "bg-orange-500" },
  critica: { label: "Crítica", color: "text-red-600", dot: "bg-red-500" },
};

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
      <div className="p-4 space-y-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex items-center gap-4">
            <Skeleton className="h-10 w-10 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (tickets.length === 0) {
    return (
      <div className="p-12 text-center">
        <div className="mx-auto w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-4">
          <User className="h-6 w-6 text-muted-foreground" />
        </div>
        <h3 className="text-sm font-medium">No hay tickets</h3>
        <p className="text-muted-foreground text-sm mt-1">
          Los tickets que coincidan con tus filtros aparecerán aquí
        </p>
      </div>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="min-w-[200px] sm:w-[300px]">Ticket</TableHead>
          <TableHead className="hidden md:table-cell">Contacto</TableHead>
          <TableHead>Estado</TableHead>
          <TableHead className="hidden sm:table-cell">Prioridad</TableHead>
          <TableHead className="hidden lg:table-cell">Categoría</TableHead>
          <TableHead className="hidden md:table-cell">Asignado</TableHead>
          <TableHead className="hidden sm:table-cell text-right">Creado</TableHead>
          <TableHead className="w-[40px]"></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {tickets.map((ticket) => {
          const status = statusConfig[ticket.status] || statusConfig.nuevo;
          const priority = priorityConfig[ticket.priority] || priorityConfig.media;

          return (
            <TableRow
              key={ticket.id}
              className="cursor-pointer group"
              onClick={() => navigate(`/helpdesk/tickets/${ticket.id}`)}
            >
              {/* Ticket Info */}
              <TableCell>
                <div className="flex flex-col">
                  <span className="font-medium text-foreground group-hover:text-primary transition-colors">
                    {ticket.title}
                  </span>
                  <span className="text-xs text-muted-foreground font-mono">
                    #{ticket.ticket_number}
                  </span>
                </div>
              </TableCell>

              {/* Client */}
              <TableCell className="hidden md:table-cell">
                <div className="flex items-center gap-2">
                  <Avatar className="h-7 w-7">
                    <AvatarFallback className="text-xs bg-muted">
                      {ticket.contacts?.full_name?.charAt(0) ||
                        ticket.helpdesk_clients?.full_name?.charAt(0) ||
                        ticket.sender_name?.charAt(0) ||
                        ticket.sender_email?.charAt(0) ||
                        "?"}
                    </AvatarFallback>
                  </Avatar>
                  <span
                    className="text-sm truncate max-w-[120px] cursor-help"
                    title={
                      ticket.contacts?.full_name
                        ? [ticket.contacts.email, ticket.contacts.accounts?.commercial_name].filter(Boolean).join(" · ")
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
              <TableCell>
                <Popover
                  open={editingStatus === ticket.id}
                  onOpenChange={(open) => setEditingStatus(open ? ticket.id : null)}
                >
                  <PopoverTrigger asChild onClick={(e) => e.stopPropagation()}>
                    <button type="button" className="focus:outline-none">
                      <Badge
                        variant="secondary"
                        className={`${status.bgColor} ${status.color} border-0 hover:opacity-80 cursor-pointer font-medium`}
                      >
                        {status.label}
                      </Badge>
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    className="w-44 max-w-[calc(100vw-2rem)] p-1.5 z-[100] bg-popover border shadow-lg"
                    align="start"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex flex-col">
                      {statusOptions.map((s) => {
                        const cfg = statusConfig[s];
                        return (
                          <Button
                            key={s}
                            variant={ticket.status === s ? "secondary" : "ghost"}
                            size="sm"
                            className="justify-start h-8"
                            onClick={() => handleStatusChange(ticket.id, s)}
                          >
                            <span className={`h-2 w-2 rounded-full ${cfg.bgColor} mr-2`} />
                            {cfg.label}
                          </Button>
                        );
                      })}
                    </div>
                  </PopoverContent>
                </Popover>
              </TableCell>

              {/* Priority - Legacy + Calculated (B2B) */}
              <TableCell className="hidden sm:table-cell">
                <div className="space-y-1">
                  {/* Legacy Priority (editable) */}
                  <Popover
                    open={editingPriority === ticket.id}
                    onOpenChange={(open) => setEditingPriority(open ? ticket.id : null)}
                  >
                    <PopoverTrigger asChild onClick={(e) => e.stopPropagation()}>
                      <button type="button" className="focus:outline-none">
                        <div className="flex items-center gap-1.5 hover:opacity-80 cursor-pointer">
                          <span className={`h-2 w-2 rounded-full ${priority.dot}`} />
                          <span className={`text-sm font-medium ${priority.color}`}>
                            {priority.label}
                          </span>
                        </div>
                      </button>
                    </PopoverTrigger>
                    <PopoverContent
                      className="w-36 max-w-[calc(100vw-2rem)] p-1.5 z-[100] bg-popover border shadow-lg"
                      align="start"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex flex-col">
                        {priorityOptions.map((p) => {
                          const cfg = priorityConfig[p];
                          return (
                            <Button
                              key={p}
                              variant={ticket.priority === p ? "secondary" : "ghost"}
                              size="sm"
                              className="justify-start h-8"
                              onClick={() => handlePriorityChange(ticket.id, p)}
                            >
                              <span className={`h-2 w-2 rounded-full ${cfg.dot} mr-2`} />
                              {cfg.label}
                            </Button>
                          );
                        })}
                      </div>
                    </PopoverContent>
                  </Popover>

                  {/* Calculated Priority (B2B) - Read-only badge */}
                  {ticket.calculated_priority && (
                    <div className="mt-1">
                      <span className={cn(
                        "inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium border",
                        getCalculatedPriorityConfig(ticket.calculated_priority as CalculatedPriority).bgColor,
                        getCalculatedPriorityConfig(ticket.calculated_priority as CalculatedPriority).color,
                        getCalculatedPriorityConfig(ticket.calculated_priority as CalculatedPriority).borderColor
                      )}>
                        {ticket.calculated_priority.replace("_", " ")}
                        {ticket.requires_admin_clearance && (
                          <span className="ml-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-red-100 text-red-700">
                            <Shield className="h-2.5 w-2.5" />
                            ADMIN
                          </span>
                        )}
                      </span>
                    </div>
                  )}

                  {/* Policy Badge */}
                  {ticket.policy_tier_snapshot && ticket.policy_plans && (
                    <div className="mt-1">
                      <span className={cn(
                        "inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium border",
                        `bg-[${ticket.policy_plans.color_hex}15]`,
                        `text-[${ticket.policy_plans.color_hex}]`,
                        `border-[${ticket.policy_plans.color_hex}]`
                      )}>
                        {ticket.policy_plans.name}
                      </span>
                    </div>
                  )}

                  {/* SLA Due */}
                  {ticket.sla_due_at && (
                    <div className="mt-1">
                      <span className={cn(
                        "inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs",
                        formatSLADueAt(ticket.sla_due_at).isOverdue ? "text-red-600 bg-red-50" :
                        formatSLADueAt(ticket.sla_due_at).isWarning ? "text-amber-600 bg-amber-50" :
                        "text-muted-foreground bg-muted"
                      )}>
                        <Info className="h-3 w-3" />
                        SLA: {formatSLADueAt(ticket.sla_due_at).text}
                      </span>
                    </div>
                  )}
                </div>
              </TableCell>

              {/* Category */}
              <TableCell className="hidden lg:table-cell">
                <Popover
                  open={editingCategory === ticket.id}
                  onOpenChange={(open) => setEditingCategory(open ? ticket.id : null)}
                >
                  <PopoverTrigger asChild onClick={(e) => e.stopPropagation()}>
                    <button type="button" className="focus:outline-none">
                      {ticket.ticket_categories ? (
                        <Badge
                          variant="outline"
                          className="cursor-pointer hover:opacity-80 border-0"
                          style={{
                            backgroundColor: `${ticket.ticket_categories.color}20`,
                            color: ticket.ticket_categories.color,
                          }}
                        >
                          {ticket.ticket_categories.name}
                        </Badge>
                      ) : (
                        <span className="text-sm text-muted-foreground hover:text-foreground cursor-pointer">
                          Sin categoría
                        </span>
                      )}
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    className="w-48 max-w-[calc(100vw-2rem)] p-1.5 z-[100] bg-popover border shadow-lg"
                    align="start"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex flex-col max-h-52 overflow-y-auto">
                      {categories?.map((category) => (
                        <Button
                          key={category.id}
                          variant={ticket.category_id === category.id ? "secondary" : "ghost"}
                          size="sm"
                          className="justify-start h-8"
                          onClick={() => handleCategoryChange(ticket.id, category.id)}
                        >
                          <span
                            className="h-2 w-2 rounded-full mr-2"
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
              <TableCell className="hidden md:table-cell">
                <Popover
                  open={editingAssigned === ticket.id}
                  onOpenChange={(open) => setEditingAssigned(open ? ticket.id : null)}
                >
                  <PopoverTrigger asChild onClick={(e) => e.stopPropagation()}>
                    <button type="button" className="focus:outline-none">
                      {ticket.assigned_to && ticket.assigned_profile ? (
                        <div className="flex items-center gap-1.5 hover:opacity-80 cursor-pointer">
                          <Avatar className="h-6 w-6">
                            <AvatarFallback className="text-xs bg-primary/10 text-primary">
                              {ticket.assigned_profile.full_name?.charAt(0) || "?"}
                            </AvatarFallback>
                          </Avatar>
                          <span className="text-sm truncate max-w-[100px]">
                            {ticket.assigned_profile.full_name}
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 hover:opacity-80 cursor-pointer text-muted-foreground hover:text-foreground">
                          <UserPlus className="h-4 w-4" />
                          <span className="text-sm">Asignar</span>
                        </div>
                      )}
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    className="w-48 max-w-[calc(100vw-2rem)] p-1.5 z-[100] bg-popover border shadow-lg"
                    align="start"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex flex-col max-h-52 overflow-y-auto">
                      <Button
                        variant={!ticket.assigned_to ? "secondary" : "ghost"}
                        size="sm"
                        className="justify-start h-8"
                        onClick={() => handleAssignedChange(ticket.id, null)}
                      >
                        <UserPlus className="h-4 w-4 mr-2" />
                        Sin asignar
                      </Button>
                      {users?.map((user) => (
                        <Button
                          key={user.id}
                          variant={ticket.assigned_to === user.id ? "secondary" : "ghost"}
                          size="sm"
                          className="justify-start h-8"
                          onClick={() => handleAssignedChange(ticket.id, user.id)}
                        >
                          <Avatar className="h-5 w-5 mr-2">
                            <AvatarFallback className="text-xs bg-primary/10 text-primary">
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
              <TableCell className="hidden sm:table-cell text-right">
                <span className="text-sm text-muted-foreground">
                  {formatDistanceToNow(new Date(ticket.created_at!), {
                    addSuffix: true,
                    locale: es,
                  })}
                </span>
              </TableCell>

              {/* Arrow */}
              <TableCell>
                <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground transition-colors" />
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
