import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ClipboardList, MessageSquare, Reply } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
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
import { StatusBadge, PriorityBadge, STATUS_LABELS } from "@/components/portal/PortalBadges";
import { portalService, type MisSolicitudeItem } from "@/services/portalService";
import { usePortalIdentity } from "@/hooks/usePortalIdentity";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { usePaginationState } from "@/hooks/usePaginationState";
import { DataPagination } from "@/components/common/DataPagination";

export default function MisSolicitudes() {
  const navigate = useNavigate();
  const { data: identity } = usePortalIdentity();
  const { profile } = useAuth();
  const miUserId = profile?.id ?? "";
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const { page, pageSize, setPage, setPageSize, resetPage } = usePaginationState({
    storageKey: "mis_solicitudes_page_size",
  });

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(t);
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

  // Indicador de actividad pendiente: última respuesta visible del técnico,
  // distinta del usuario, en tickets abiertos/pendientes.
  const { data: lastComments } = useQuery({
    queryKey: ["portal-last-comments"],
    queryFn: async () => {
      const ids = (tickets as MisSolicitudeItem[] | undefined)?.map((t) => t.id) ?? [];
      return portalService.fetchLastComments(ids);
    },
    enabled: Boolean(tickets?.length),
    staleTime: 30 * 1000,
  });

  // ¿El colaborador tiene respuesta pendiente? puedo leer mi propio usuario vía
  // profiles (RLS: own) — comparamos contra auth.uid
  const { data: currentUser } = useQuery({
    queryKey: ["portal-current-user-id"],
    queryFn: async () => {
      const { data } = await supabase.auth.getUser();
      return data.user?.id ?? "";
    },
    staleTime: 5 * 60 * 1000,
  });

  function hasPendingAction(item: MisSolicitudeItem): boolean {
    const me = currentUser || miUserId;
    const last = lastComments?.[item.id];
    if (!me || !last) return false;
    const lastCommentIsMine = last.user_id === me;
    return (
      (item.status === "abierto" || item.status === "pendiente") && !!last && !lastCommentIsMine
    );
  }

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return tickets;
    return tickets.filter((t) => {
      if (q) {
        return (
          t.ticket_number?.toLowerCase().includes(q) ||
          t.title?.toLowerCase().includes(q) ||
          (t.ticket_categories?.name ?? "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [tickets, debouncedSearch]);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <ClipboardList className="h-6 w-6 text-primary" />
          Mis solicitudes
        </h1>
        <p className="text-sm text-muted-foreground">
          Consulta el estado y la conversación de tus solicitudes de TI
        </p>
      </div>

      <Input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Buscar por folio, asunto o categoría…"
        className="max-w-md"
      />

      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : totalCount === 0 ? (
        <Card>
          <CardContent className="p-8 text-center space-y-2">
            <MessageSquare className="h-8 w-8 mx-auto text-muted-foreground/50" />
            <p className="text-sm text-muted-foreground">
              No tienes solicitudes todavía. Crea una desde el portal si necesitas apoyo.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Folio</TableHead>
                  <TableHead>Asunto</TableHead>
                  <TableHead className="hidden md:table-cell">Categoría</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="hidden md:table-cell">Prioridad</TableHead>
                  <TableHead className="hidden lg:table-cell">Creada</TableHead>
                  <TableHead className="hidden lg:table-cell">Actualizada</TableHead>
                  <TableHead className="hidden xl:table-cell">Actividad</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((t) => (
                  <TableRow
                    key={t.id}
                    className="cursor-pointer"
                    onClick={() => navigate(`/portal/solicitud/${t.id}`)}
                  >
                    <TableCell className="font-mono text-xs">{t.ticket_number}</TableCell>
                    <TableCell className="font-medium max-w-[240px] truncate">{t.title}</TableCell>
                    <TableCell className="hidden md:table-cell text-muted-foreground text-sm">
                      {t.ticket_categories?.name ?? "—"}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={t.status} />
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <PriorityBadge priority={t.priority} />
                    </TableCell>
                    <TableCell className="hidden lg:table-cell text-muted-foreground text-sm">
                      {t.created_at
                        ? format(new Date(t.created_at), "dd MMM yyyy", { locale: es })
                        : "—"}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell text-muted-foreground text-sm">
                      {t.updated_at
                        ? format(new Date(t.updated_at), "dd MMM yyyy, HH:mm", { locale: es })
                        : "—"}
                    </TableCell>
                    <TableCell className="hidden xl:table-cell">
                      {hasPendingAction(t) ? (
                        <span className="flex items-center gap-1 text-amber-600 text-xs">
                          <Reply className="h-3.5 w-3.5" />
                          Esperando tu respuesta
                        </span>
                      ) : STATUS_LABELS[t.status] ? (
                        <span className="text-xs text-muted-foreground">—</span>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {!isLoading && totalCount > 0 && (
        <Card>
          <CardContent className="p-4">
            <DataPagination
              currentPage={page}
              totalPages={totalPages}
              totalCount={totalCount}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              itemLabel="solicitudes"
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
