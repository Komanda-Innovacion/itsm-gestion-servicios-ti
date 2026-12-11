import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { Plus, Ticket, Clock, AlertCircle, CheckCircle2, Users, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ticketService, TicketFilters, TicketStats } from "@/services/ticketService";
import { TicketsTable } from "@/components/helpdesk/TicketsTable";
import { CreateTicketDialog } from "@/components/helpdesk/CreateTicketDialog";
import { CreateMassTicketsDialog } from "@/components/helpdesk/CreateMassTicketsDialog";
import { PhoneAttentionDialog } from "@/components/helpdesk/PhoneAttentionDialog";
import { TicketsFilters } from "@/components/helpdesk/TicketsFilters";
import { TicketsPagination } from "@/components/helpdesk/TicketsPagination";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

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

  const tickets = data?.tickets || [];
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

  const statCards = [
    {
      label: "Total",
      value: stats.total,
      icon: Ticket,
      color: "text-primary",
      bgColor: "bg-primary/10",
    },
    {
      label: "Nuevos",
      value: stats.nuevos,
      icon: Clock,
      color: "text-blue-500",
      bgColor: "bg-blue-500/10",
    },
    {
      label: "En Proceso",
      value: stats.abiertos,
      icon: AlertCircle,
      color: "text-amber-500",
      bgColor: "bg-amber-500/10",
    },
    {
      label: "Cerrados",
      value: stats.cerrados,
      icon: CheckCircle2,
      color: "text-green-500",
      bgColor: "bg-green-500/10",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tickets de Soporte</h1>
          <p className="text-muted-foreground">
            Gestiona y da seguimiento a las solicitudes de soporte
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canEdit && (
            <>
              <Button
                onClick={() => setIsCreateDialogOpen(true)}
                size="lg"
                className="gap-2 shrink-0"
              >
                <Plus className="h-4 w-4" />
                Nuevo Ticket
              </Button>
              <Button
                onClick={() => setIsPhoneAttentionDialogOpen(true)}
                size="lg"
                className="gap-2 shrink-0"
                variant="outline"
              >
                <Phone className="h-4 w-4" />
                Atención telefónica
              </Button>
            </>
          )}
          <Button
            onClick={() => setIsMassCreateDialogOpen(true)}
            size="lg"
            variant="outline"
            className="gap-2 shrink-0"
            disabled={!isAdmin}
          >
            <Users className="h-4 w-4" />
            Creación Masiva
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        {statCards.map((stat) => (
          <Card key={stat.label} className="border-0 shadow-sm min-w-0">
            <CardContent className="p-3 sm:p-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className={`p-2 rounded-lg shrink-0 ${stat.bgColor}`}>
                  <stat.icon className={`h-5 w-5 ${stat.color}`} />
                </div>
                <div className="min-w-0">
                  <p className="text-xl sm:text-2xl font-bold truncate">{stat.value}</p>
                  <p className="text-xs text-muted-foreground">{stat.label}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <Card className="border-0 shadow-sm">
        <CardContent className="p-4">
          <TicketsFilters filters={filters} onFiltersChange={setFilters} />
        </CardContent>
      </Card>

      {/* Table */}
      <Card className="border-0 shadow-sm overflow-hidden">
        <TicketsTable tickets={tickets} isLoading={isLoading} onTicketUpdated={scheduleRefetch} />

        {/* Pagination */}
        {!isLoading && totalCount > 0 && (
          <div className="border-t p-4">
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
    </div>
  );
}
