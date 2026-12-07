import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import {
  RefreshCcw,
  Search,
  Filter,
  X,
  RotateCcw,
  User,
  Building2,
  Tag,
  ChevronRight,
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ReopenedTicketDetail } from "@/services/helpdeskAnalyticsService";

interface ReopenedTicketsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tickets: ReopenedTicketDetail[];
  dateRange?: { startDate: string; endDate: string };
}

type StatusFilter = "all" | "cerrado" | "activo";

const statusConfig: Record<string, { label: string; className: string }> = {
  sin_asignar: {
    label: "Sin Asignar",
    className: "bg-gray-100 text-gray-700 dark:bg-gray-900 dark:text-gray-300",
  },
  nuevo: {
    label: "Nuevo",
    className: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  },
  abierto: {
    label: "Abierto",
    className: "bg-yellow-100 text-yellow-700 dark:bg-yellow-950 dark:text-yellow-300",
  },
  pendiente: {
    label: "Pendiente",
    className: "bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300",
  },
  cerrado: {
    label: "Cerrado",
    className: "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300",
  },
};

const priorityConfig: Record<string, { label: string; dot: string }> = {
  baja: { label: "Baja", dot: "bg-gray-400" },
  media: { label: "Media", dot: "bg-blue-500" },
  alta: { label: "Alta", dot: "bg-orange-500" },
  critica: { label: "Crítica", dot: "bg-red-500" },
};

const actorTypeLabels: Record<string, string> = {
  usuario: "Usuario",
  sistema: "Sistema",
  email: "Correo",
};

export function ReopenedTicketsDialog({
  open,
  onOpenChange,
  tickets,
  dateRange,
}: ReopenedTicketsDialogProps) {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const filteredTickets = useMemo(() => {
    let filtered = [...tickets];

    if (search) {
      const needle = search.toLowerCase();
      filtered = filtered.filter(
        (t) =>
          t.ticketNumber.toLowerCase().includes(needle) ||
          t.title.toLowerCase().includes(needle) ||
          (t.assignedTo && t.assignedTo.toLowerCase().includes(needle)) ||
          (t.clientName && t.clientName.toLowerCase().includes(needle)) ||
          (t.category && t.category.toLowerCase().includes(needle)),
      );
    }

    if (statusFilter === "cerrado") {
      filtered = filtered.filter((t) => t.status === "cerrado");
    } else if (statusFilter === "activo") {
      filtered = filtered.filter((t) => t.status !== "cerrado");
    }

    return filtered.sort((a, b) => b.lastReopenAt.localeCompare(a.lastReopenAt));
  }, [tickets, search, statusFilter]);

  const summary = useMemo(() => {
    const total = tickets.length;
    const totalEvents = tickets.reduce((sum, t) => sum + t.reopenCount, 0);
    const repeated = tickets.filter((t) => t.reopenCount > 1).length;
    const stillOpen = tickets.filter((t) => t.status !== "cerrado").length;
    return { total, totalEvents, repeated, stillOpen };
  }, [tickets]);

  const handleSelect = (ticketId: string) => {
    onOpenChange(false);
    navigate(`/helpdesk/tickets/${ticketId}`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RefreshCcw className="h-5 w-5 text-orange-500" />
            Detalle de Reaperturas
          </DialogTitle>
          {dateRange && (
            <p className="text-sm text-muted-foreground">
              Período: {format(new Date(dateRange.startDate), "dd/MM/yyyy", { locale: es })} -{" "}
              {format(new Date(dateRange.endDate), "dd/MM/yyyy", { locale: es })}
            </p>
          )}
        </DialogHeader>

        <div className="flex flex-wrap gap-2 py-2">
          <Badge variant="outline" className="gap-1">
            Tickets reabiertos: {summary.total}
          </Badge>
          <Badge variant="outline" className="gap-1">
            <RotateCcw className="h-3 w-3" />
            Reaperturas totales: {summary.totalEvents}
          </Badge>
          {summary.repeated > 0 && (
            <Badge variant="outline" className="gap-1">
              Reabiertos +1 vez: {summary.repeated}
            </Badge>
          )}
          {summary.stillOpen > 0 && (
            <Badge variant="destructive" className="gap-1">
              Aún abiertos: {summary.stillOpen}
            </Badge>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por ticket, título, asignado o cliente..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
            {search && (
              <Button
                variant="ghost"
                size="icon"
                className="absolute right-1 top-1/2 -translate-y-1/2 h-6 w-6"
                onClick={() => setSearch("")}
              >
                <X className="h-3 w-3" />
              </Button>
            )}
          </div>
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
            <SelectTrigger className="w-full sm:w-[180px]">
              <Filter className="h-4 w-4 mr-2" />
              <SelectValue placeholder="Filtrar por..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="activo">Abiertos</SelectItem>
              <SelectItem value="cerrado">Cerrados</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto -mx-6 px-6">
          {filteredTickets.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
              <RefreshCcw className="h-12 w-12 mb-4 opacity-20" />
              <p className="font-medium">No se encontraron reaperturas</p>
              <p className="text-sm">
                {tickets.length === 0
                  ? "No hay tickets reabiertos en el período seleccionado"
                  : "Intenta ajustar los filtros de búsqueda"}
              </p>
            </div>
          ) : (
            <div className="space-y-3 pb-4">
              {filteredTickets.map((ticket) => {
                const status = statusConfig[ticket.status] || {
                  label: ticket.status,
                  className: "bg-muted text-muted-foreground",
                };
                const priority = priorityConfig[ticket.priority];

                return (
                  <button
                    key={ticket.ticketId}
                    type="button"
                    onClick={() => handleSelect(ticket.ticketId)}
                    className="w-full text-left p-4 rounded-lg border border-border bg-card transition-colors hover:border-orange-300 hover:bg-muted/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge variant="secondary" className="text-xs font-mono">
                            {ticket.ticketNumber}
                          </Badge>
                          {priority && (
                            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                              <span className={`h-2 w-2 rounded-full ${priority.dot}`} />
                              {priority.label}
                            </span>
                          )}
                          <span className={`text-xs px-2 py-0.5 rounded-full ${status.className}`}>
                            {status.label}
                          </span>
                          {ticket.reopenCount > 1 && (
                            <Badge
                              variant="outline"
                              className="text-xs gap-1 border-orange-300 text-orange-600 dark:text-orange-400"
                            >
                              <RotateCcw className="h-3 w-3" />
                              {ticket.reopenCount}×
                            </Badge>
                          )}
                        </div>

                        <p className="text-sm font-medium mt-1.5 truncate">{ticket.title}</p>

                        <div className="flex items-center gap-3 mt-2 flex-wrap text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <RotateCcw className="h-3 w-3 text-orange-500" />
                            Reabierto:{" "}
                            {format(new Date(ticket.lastReopenAt), "dd/MM/yyyy HH:mm", {
                              locale: es,
                            })}
                          </span>
                          {ticket.reopenCount > 1 && (
                            <span>
                              Desde:{" "}
                              {format(new Date(ticket.firstReopenAt), "dd/MM/yyyy", { locale: es })}
                            </span>
                          )}
                          {ticket.assignedTo && (
                            <span className="inline-flex items-center gap-1">
                              <User className="h-3 w-3" />
                              {ticket.assignedTo}
                            </span>
                          )}
                          {ticket.clientName && (
                            <span className="inline-flex items-center gap-1">
                              <Building2 className="h-3 w-3" />
                              {ticket.clientName}
                            </span>
                          )}
                          {ticket.category && (
                            <span className="inline-flex items-center gap-1">
                              <Tag className="h-3 w-3" />
                              {ticket.category}
                            </span>
                          )}
                          {ticket.reopenedBy && (
                            <span className="italic">
                              Por: {ticket.reopenedBy}
                              {ticket.reopenedByType && actorTypeLabels[ticket.reopenedByType]
                                ? ` (${actorTypeLabels[ticket.reopenedByType]})`
                                : ""}
                            </span>
                          )}
                        </div>
                      </div>

                      <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0 mt-1" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
