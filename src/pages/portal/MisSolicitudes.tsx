import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { ArrowLeft, ClipboardList, MessageSquare, Reply, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatusBadge } from "@/components/portal/PortalBadges";
import { portalService, type MisSolicitudeItem } from "@/services/portalService";
import { usePortalIdentity } from "@/hooks/usePortalIdentity";
import { useAuth } from "@/contexts/AuthContext";
import { usePaginationState } from "@/hooks/usePaginationState";
import { DataPagination } from "@/components/common/DataPagination";
import {
  getPortalScopeLabel,
  getPortalTicketTitle,
  isWaitingForResponse,
  PORTAL_ROLE_LABELS,
} from "@/lib/portalScope";
import "@/components/intelligence-dashboard/intelligence.css";

export default function MisSolicitudes() {
  const navigate = useNavigate();
  const { data: identity } = usePortalIdentity();
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const { page, pageSize, setPage, setPageSize, resetPage } = usePaginationState({
    storageKey: "mis_solicitudes_page_size",
  });

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    resetPage();
  }, [debouncedSearch, resetPage]);

  const { data: pageResult, isLoading } = useQuery({
    queryKey: ["portal-my-tickets", { page, pageSize, search: debouncedSearch }],
    queryFn: () => portalService.fetchMyTicketsPage({ page, pageSize }),
    enabled: Boolean(identity),
    staleTime: 30 * 1000,
  });

  const tickets = pageResult?.data ?? [];
  const totalCount = pageResult?.totalCount ?? 0;
  const totalPages = pageResult?.totalPages ?? 0;

  const ticketIds = useMemo(() => tickets.map((ticket) => ticket.id), [tickets]);

  const { data: lastComments } = useQuery({
    queryKey: ["portal-last-comments", ticketIds],
    queryFn: () => portalService.fetchLastComments(ticketIds),
    enabled: ticketIds.length > 0,
    staleTime: 30 * 1000,
  });

  const filtered = useMemo(() => {
    const query = debouncedSearch.toLowerCase();
    if (!query) return tickets;
    return (tickets as MisSolicitudeItem[]).filter((ticket) => {
      return (
        ticket.ticket_number?.toLowerCase().includes(query) ||
        ticket.title?.toLowerCase().includes(query) ||
        getPortalTicketTitle(ticket).toLowerCase().includes(query) ||
        (ticket.ticket_categories?.name ?? "").toLowerCase().includes(query)
      );
    });
  }, [tickets, debouncedSearch]);

  const roleLabel = identity ? PORTAL_ROLE_LABELS[identity.role] : "";

  return (
    <section
      className="ki-surface relative -m-4 min-h-[calc(100vh-4rem)] bg-[#0B0E14] p-4 text-slate-50 antialiased md:-m-6 md:p-6"
      aria-label="Solicitudes de soporte"
    >
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="-ml-2 h-8 gap-1.5 px-2.5 text-xs font-medium text-slate-300 hover:bg-white/[0.05] hover:text-slate-100"
              onClick={() => navigate("/portal")}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Portal de Soporte
            </Button>
            <h1 className="mt-1 flex flex-wrap items-center gap-2.5 text-2xl font-semibold tracking-tight text-slate-50">
              <ClipboardList className="h-6 w-6 text-indigo-400" />
              Solicitudes
              {identity && (
                <span className="inline-flex items-center rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-slate-300">
                  {getPortalScopeLabel(identity)}
                </span>
              )}
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              {roleLabel === "Corporativo"
                ? "Consulta el estado y la conversación de todas las solicitudes de la cuenta."
                : roleLabel === "Gerente"
                  ? "Consulta el estado y la conversación de las solicitudes de tu sucursal."
                  : "Consulta el estado y la conversación de tus solicitudes de TI."}
            </p>
          </div>
        </div>

        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por folio, asunto o categoría…"
            className="h-9 rounded-lg border-white/[0.08] bg-white/[0.03] pl-9 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
          />
        </div>

        {isLoading ? (
          <div className="space-y-2">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-14 w-full rounded-xl bg-white/[0.04]" />
            ))}
          </div>
        ) : totalCount === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-white/[0.08] px-4 py-12 text-center">
            <MessageSquare className="mb-3 h-8 w-8 text-slate-600" />
            <p className="text-sm font-medium text-slate-200">No hay solicitudes todavía</p>
            <p className="mt-1 text-xs text-slate-400">
              Crea una desde el portal si necesitas apoyo del equipo de TI.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-[#131722] text-slate-100 shadow-none">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-white/[0.06] hover:bg-transparent">
                    <TableHead className="h-10 text-[11px] font-medium uppercase tracking-wider text-slate-500">
                      Folio
                    </TableHead>
                    <TableHead className="h-10 text-[11px] font-medium uppercase tracking-wider text-slate-500">
                      Asunto
                    </TableHead>
                    <TableHead className="hidden h-10 text-[11px] font-medium uppercase tracking-wider text-slate-500 md:table-cell">
                      Categoría
                    </TableHead>
                    <TableHead className="h-10 text-[11px] font-medium uppercase tracking-wider text-slate-500">
                      Estado
                    </TableHead>
                    <TableHead className="hidden h-10 text-[11px] font-medium uppercase tracking-wider text-slate-500 lg:table-cell">
                      Creada
                    </TableHead>
                    <TableHead className="hidden h-10 text-[11px] font-medium uppercase tracking-wider text-slate-500 lg:table-cell">
                      Actualizada
                    </TableHead>
                    <TableHead className="hidden h-10 text-[11px] font-medium uppercase tracking-wider text-slate-500 xl:table-cell">
                      Actividad
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((ticket) => {
                    const waiting = isWaitingForResponse(
                      ticket,
                      lastComments?.[ticket.id],
                      user?.id,
                    );
                    return (
                      <TableRow
                        key={ticket.id}
                        className="cursor-pointer border-white/[0.06] transition-colors hover:bg-white/[0.03]"
                        onClick={() => navigate(`/portal/solicitud/${ticket.id}`)}
                      >
                        <TableCell className="font-mono text-xs tabular-nums text-slate-400">
                          {ticket.ticket_number}
                        </TableCell>
                        <TableCell className="max-w-[260px] truncate text-sm font-medium text-slate-100">
                          {getPortalTicketTitle(ticket)}
                        </TableCell>
                        <TableCell className="hidden text-xs text-slate-400 md:table-cell">
                          {ticket.ticket_categories?.name ?? "—"}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={ticket.status} waiting={waiting} />
                        </TableCell>
                        <TableCell className="hidden text-xs tabular-nums text-slate-400 lg:table-cell">
                          {ticket.created_at
                            ? format(new Date(ticket.created_at), "dd MMM yyyy", { locale: es })
                            : "—"}
                        </TableCell>
                        <TableCell className="hidden text-xs tabular-nums text-slate-400 lg:table-cell">
                          {ticket.updated_at
                            ? format(new Date(ticket.updated_at), "dd MMM yyyy, HH:mm", {
                                locale: es,
                              })
                            : "—"}
                        </TableCell>
                        <TableCell className="hidden xl:table-cell">
                          {waiting ? (
                            <span className="flex items-center gap-1 text-xs text-amber-300">
                              <Reply className="h-3.5 w-3.5" />
                              Esperando tu respuesta
                            </span>
                          ) : (
                            <span className="text-xs text-slate-600">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        {!isLoading && totalCount > 0 && (
          <div className="rounded-2xl border border-white/[0.06] bg-[#131722] p-4 text-slate-100 shadow-none">
            <DataPagination
              currentPage={page}
              totalPages={totalPages}
              totalCount={totalCount}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              itemLabel="solicitudes"
            />
          </div>
        )}
      </div>
    </section>
  );
}
