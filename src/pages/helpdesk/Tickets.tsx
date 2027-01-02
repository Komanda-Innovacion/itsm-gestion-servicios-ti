import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import {
  Plus,
  Ticket,
  Clock,
  AlertCircle,
  CheckCircle2,
  Users,
  Phone,
  MoreHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ticketService, TicketFilters, TicketStats } from "@/services/ticketService";
import "@/components/intelligence-dashboard/intelligence.css";
import { TicketsTable } from "@/components/helpdesk/TicketsTable";
import { CreateTicketDialog } from "@/components/helpdesk/CreateTicketDialog";
import { CreateMassTicketsDialog } from "@/components/helpdesk/CreateMassTicketsDialog";
import { PhoneAttentionDialog } from "@/components/helpdesk/PhoneAttentionDialog";
import { TicketsFilters } from "@/components/helpdesk/TicketsFilters";
import { TicketsPagination } from "@/components/helpdesk/TicketsPagination";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import type { CanalOficial } from "@/types/channels";
import { DEFAULT_TICKET_SORT, sortTickets, type TicketSort } from "@/utils/ticketSorting";

const TICKETS_PAGE_SIZE_KEY = "tickets_page_size";

function getStoredPageSize(): number {
  try {
    const stored = localStorage.getItem(TICKETS_PAGE_SIZE_KEY);
    if (stored) {
      const parsed = parseInt(stored, 10);
      if ([10, 20, 50, 100].includes(parsed)) {
        return parsed;
      }
    }
  } catch (e) {
    // localStorage might not be available
  }
  return 20;
}

export default function Tickets() {
  const { user, isAdmin, canEdit } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isMassCreateDialogOpen, setIsMassCreateDialogOpen] = useState(false);
  const [isPhoneAttentionDialogOpen, setIsPhoneAttentionDialogOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(getStoredPageSize);
  const [sort, setSort] = useState<TicketSort>(DEFAULT_TICKET_SORT);
  const refreshTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const filters = {
    status: searchParams.get("status") || "",
    priority: searchParams.get("priority") || "",
    calculated_priority: searchParams.get("calculated_priority") || "",
    category: searchParams.get("category") || "",
    search: searchParams.get("search") || "",
    assigneeId: searchParams.get("assigneeId") || "",
    clientId: searchParams.get("clientId") || "",
    branchId: searchParams.get("branchId") || "",
    policyTier: searchParams.get("policyTier") || "",
    slaStatus: searchParams.get("slaStatus") || "",
    channel: (searchParams.get("channel") || "") as CanalOficial | "",
  };

  const setFilters = useCallback(
    (newFilters: typeof filters) => {
      setCurrentPage(1);
      const params = new URLSearchParams();
      Object.entries(newFilters).forEach(([key, value]) => {
        if (value) params.set(key, value);
      });
      setSearchParams(params, { replace: true });
    },
    [setSearchParams],
  );

  // Build server-side filters
  const serverFilters: TicketFilters = useMemo(
    () => ({
      status: filters.status || undefined,
      priority: filters.priority || undefined,
      calculated_priority: filters.calculated_priority || undefined,
      category: filters.category || undefined,
      search: filters.search || undefined,
      assignedTo: filters.status === "mis_tickets" ? user?.id : undefined,
      assigneeId: isAdmin && filters.assigneeId ? filters.assigneeId : undefined,
      clientId: filters.clientId || undefined,
      branchId: filters.branchId || undefined,
      policyTier: filters.policyTier || undefined,
      slaStatus: filters.slaStatus || undefined,
      channel: filters.channel || undefined,
      sort,
    }),
    [
      filters.status,
      filters.priority,
      filters.calculated_priority,
      filters.category,
      filters.search,
      user?.id,
      isAdmin,
      filters.assigneeId,
      filters.clientId,
      filters.branchId,
      filters.policyTier,
      filters.slaStatus,
      filters.channel,
      sort,
    ],
  );

  const {
    data,
    isLoading,
    refetch,
    error: ticketsError,
  } = useQuery({
    queryKey: ["tickets", currentPage, pageSize, serverFilters],
    queryFn: () => ticketService.fetchTickets(currentPage, pageSize, serverFilters),
  });

  useEffect(() => {
    if (!ticketsError) return;

    const message = ticketsError instanceof Error ? ticketsError.message : String(ticketsError);
    toast.error(`Error al cargar tickets: ${message}`);
  }, [ticketsError]);

  // Fetch global statistics
  const { data: statsData } = useQuery({
    queryKey: ["ticket-stats"],
    queryFn: () => ticketService.fetchTicketStats(),
    staleTime: 30000, // Cache for 30 seconds
  });

  const tickets = useMemo(() => sortTickets(data?.tickets || [], sort), [data?.tickets, sort]);
  const totalCount = data?.totalCount || 0;
  const totalPages = data?.totalPages || 1;

  // Global stats from server
  const stats: TicketStats = statsData || { total: 0, nuevos: 0, abiertos: 0, cerrados: 0 };

  // Persist page size to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(TICKETS_PAGE_SIZE_KEY, pageSize.toString());
    } catch (e) {
      // localStorage might not be available
    }
  }, [pageSize]);

  // Agrupa los eventos de Realtime y las acciones locales en una sola actualización.
  const scheduleRefetch = useCallback(() => {
    if (refreshTimeoutRef.current) return;

    refreshTimeoutRef.current = setTimeout(() => {
      refreshTimeoutRef.current = null;
      refetch();
    }, 300);
  }, [refetch]);

  useEffect(() => {
    const channel = supabase
      .channel("tickets-changes")
      .on("postgres_changes", { event: "*", schema: "public", table: "tickets" }, scheduleRefetch)
      .subscribe();

    return () => {
      if (refreshTimeoutRef.current) {
        clearTimeout(refreshTimeoutRef.current);
        refreshTimeoutRef.current = null;
      }
      supabase.removeChannel(channel);
    };
  }, [scheduleRefetch]);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  const handlePageSizeChange = (size: number) => {
    setPageSize(size);
    setCurrentPage(1);
  };

  const handleSortChange = (newSort: TicketSort) => {
    setSort(newSort);
    setCurrentPage(1);
  };

  const statCards = [
    {
      label: "Total",
      value: stats.total,
      icon: Ticket,
      color: "text-indigo-400",
      bgColor: "bg-indigo-500/10",
    },
    {
      label: "Nuevos",
      value: stats.nuevos,
      icon: Clock,
      color: "text-blue-400",
      bgColor: "bg-blue-500/10",
    },
    {
      label: "En Proceso",
      value: stats.abiertos,
      icon: AlertCircle,
      color: "text-amber-400",
      bgColor: "bg-amber-500/10",
    },
    {
      label: "Cerrados",
      value: stats.cerrados,
      icon: CheckCircle2,
      color: "text-emerald-400",
      bgColor: "bg-emerald-500/10",
    },
  ];

  return (
    <section
      className="ki-surface relative -m-4 min-h-[calc(100vh-4rem)] space-y-3 bg-[#0B0E14] p-4 text-slate-50 antialiased md:-m-6 md:space-y-4 md:p-6"
      aria-label="Tickets de soporte"
    >
      {/* Móvil: cabecera compacta en una sola fila */}
      <div className="flex items-center justify-between gap-3 md:hidden">
        <h1 className="min-w-0 truncate text-xl font-semibold tracking-tight text-slate-50">
          Tickets
        </h1>
        <div className="flex shrink-0 items-center gap-2">
          {canEdit && (
            <Button
              onClick={() => setIsCreateDialogOpen(true)}
              className="h-9 gap-1.5 bg-indigo-600 px-3 text-xs text-white hover:bg-indigo-500"
            >
              <Plus className="h-3.5 w-3.5" />
              Nuevo
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Más acciones de tickets"
                className="h-9 w-9 shrink-0 border-white/[0.08] bg-white/[0.03] text-slate-200 hover:bg-white/[0.06] hover:text-slate-50"
              >
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="ki-portal w-52 rounded-xl border border-white/10 bg-[#131722] p-1.5 text-slate-200 shadow-2xl shadow-black/80"
            >
              {canEdit && (
                <DropdownMenuItem
                  onSelect={() => setIsPhoneAttentionDialogOpen(true)}
                  className="gap-2 text-sm text-slate-200 focus:bg-white/[0.08] focus:text-slate-100 data-[highlighted]:bg-white/[0.08] data-[highlighted]:text-slate-100"
                >
                  <Phone className="h-4 w-4 text-slate-400" />
                  Registrar llamada
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                disabled={!isAdmin}
                onSelect={() => setIsMassCreateDialogOpen(true)}
                className="gap-2 text-sm text-slate-200 focus:bg-white/[0.08] focus:text-slate-100 data-[highlighted]:bg-white/[0.08] data-[highlighted]:text-slate-100"
              >
                <Users className="h-4 w-4 text-slate-400" />
                Creación Masiva
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Escritorio / tablet: título y todas las acciones visibles */}
      <div className="hidden flex-col gap-4 md:flex md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <h1 className="type-page-title">Tickets de soporte</h1>
          <p className="type-meta mt-1">
            Gestiona y da seguimiento a las solicitudes de soporte
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canEdit && (
            <>
              <Button
                onClick={() => setIsCreateDialogOpen(true)}
                size="lg"
                className="shrink-0 gap-2 bg-indigo-600 text-white hover:bg-indigo-500"
              >
                <Plus className="h-4 w-4" />
                Nuevo Ticket
              </Button>
              <Button
                onClick={() => setIsPhoneAttentionDialogOpen(true)}
                size="lg"
                className="shrink-0 gap-2 border-white/[0.08] bg-white/[0.03] text-slate-200 hover:bg-white/[0.06] hover:text-slate-50"
                variant="outline"
              >
                <Phone className="h-4 w-4" />
                Registrar llamada
              </Button>
            </>
          )}
          <Button
            onClick={() => setIsMassCreateDialogOpen(true)}
            size="lg"
            variant="outline"
            className="shrink-0 gap-2 border-white/[0.08] bg-white/[0.03] text-slate-200 hover:bg-white/[0.06] hover:text-slate-50"
            disabled={!isAdmin}
          >
            <Users className="h-4 w-4" />
            Creación Masiva
          </Button>
        </div>
      </div>

      {/* KPIs: carrusel horizontal deslizable en móvil, grid en escritorio */}
      <div className="no-scrollbar -mx-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-4 md:gap-4 md:overflow-visible md:px-0 md:pb-0">
        {statCards.map((stat) => (
          <Card
            key={stat.label}
            className="min-w-[136px] flex-shrink-0 snap-start border-white/[0.06] bg-[#131722] text-slate-100 shadow-none md:min-w-0"
          >
            <CardContent className="p-3 md:p-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className={`shrink-0 rounded-lg p-1.5 ${stat.bgColor}`}>
                  <stat.icon className={`h-4 w-4 ${stat.color}`} />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-lg font-semibold tabular-nums leading-tight text-slate-50 md:text-2xl">
                    {stat.value}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    {stat.label}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <Card className="border border-white/[0.06] bg-[#131722] text-slate-100 shadow-none">
        <CardContent className="p-3">
          <TicketsFilters
            filters={filters}
            onFiltersChange={setFilters}
            sort={sort}
            onSortChange={handleSortChange}
          />
        </CardContent>
      </Card>

      {/* Tabla en escritorio / tarjetas táctiles en móvil */}
      <Card className="overflow-hidden border-0 bg-transparent text-slate-100 shadow-none md:border md:border-white/[0.06] md:bg-[#131722]">
        <TicketsTable tickets={tickets} isLoading={isLoading} onTicketUpdated={scheduleRefetch} />

        {/* Pagination */}
        {!isLoading && totalCount > 0 && (
          <div className="mt-3 border-t border-white/[0.06] p-3 md:mt-0">
            <TicketsPagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalCount={totalCount}
              pageSize={pageSize}
              onPageChange={handlePageChange}
              onPageSizeChange={handlePageSizeChange}
            />
          </div>
        )}
      </Card>

      <CreateTicketDialog
        open={isCreateDialogOpen}
        onOpenChange={setIsCreateDialogOpen}
        onTicketCreated={scheduleRefetch}
      />
      <CreateMassTicketsDialog
        open={isMassCreateDialogOpen}
        onOpenChange={setIsMassCreateDialogOpen}
        onTicketsCreated={scheduleRefetch}
      />
      <PhoneAttentionDialog
        open={isPhoneAttentionDialogOpen}
        onOpenChange={setIsPhoneAttentionDialogOpen}
        onTicketCreated={scheduleRefetch}
      />
    </section>
  );
}
