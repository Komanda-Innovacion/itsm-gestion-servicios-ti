import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { prepareOptimistic, removeListItem, restoreQueries } from "@/lib/optimisticUpdate";

const MEETING_MINUTES_QUERY_KEY = ["meeting-minutes"];
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { meetingMinutesService } from "@/services/meetingMinutesService";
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  Plus,
  Search,
  FileText,
  Calendar,
  Users,
  Trash2,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  ListChecks,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { usePaginationState } from "@/hooks/usePaginationState";
import { DataPagination } from "@/components/common/DataPagination";
import type { MeetingMinutesFilters } from "@/types/meetings";
import { cn } from "@/lib/utils";
import {
  GESTION_BADGE_INFO,
  GESTION_BADGE_NEUTRAL,
  GESTION_BADGE_SUCCESS,
  GESTION_BUTTON_GHOST,
  GESTION_BUTTON_OUTLINE,
  GESTION_BUTTON_PRIMARY,
  GESTION_CARD,
  GESTION_EMPTY,
  GESTION_INPUT,
  GESTION_PROGRESS_BAR,
  GESTION_PROGRESS_TRACK,
  GESTION_SELECT_CONTENT,
  GESTION_SELECT_ITEM,
  GESTION_SELECT_TRIGGER,
  GESTION_SURFACE,
} from "@/components/gestion/gestionStyles";

const statusBadge: Record<string, { label: string; className: string }> = {
  borrador: { label: "Borrador", className: GESTION_BADGE_NEUTRAL },
  publicada: { label: "Publicada", className: GESTION_BADGE_INFO },
  firmada: { label: "Firmada", className: GESTION_BADGE_SUCCESS },
};

const ALERT_DARK = "border border-white/[0.08] bg-[#131722] text-slate-100 sm:rounded-2xl";

export default function MeetingMinutes() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAdmin } = useAuth();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("todas");
  const [seriesFilter, setSeriesFilter] = useState("all");
  const [showFilters, setShowFilters] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const { page, pageSize, setPage, setPageSize, resetPage } = usePaginationState({
    storageKey: "meeting_minutes_page_size",
  });

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    resetPage();
  }, [debouncedSearch, statusFilter, seriesFilter, resetPage]);

  const { data: series = [] } = useQuery({
    queryKey: ["meeting-series"],
    queryFn: () => meetingMinutesService.fetchSeries(),
  });

  const filters: MeetingMinutesFilters = {
    search: debouncedSearch || undefined,
    status: statusFilter === "todas" ? undefined : (statusFilter as any),
    series_id: seriesFilter === "all" ? undefined : seriesFilter,
    meeting_type: "external",
    meeting_scope: "external",
  };

  const { data: meetingsPage, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["meeting-minutes", debouncedSearch, statusFilter, seriesFilter, page, pageSize],
    queryFn: () => meetingMinutesService.fetchPage(filters, { page, pageSize }),
  });

  const meetings = meetingsPage?.data ?? [];
  const totalCount = meetingsPage?.totalCount ?? 0;
  const totalPages = meetingsPage?.totalPages ?? 0;

  const deleteMutation = useMutation({
    mutationFn: (id: string) => meetingMinutesService.delete(id),
    onMutate: async (id) => {
      const snapshot = await prepareOptimistic(queryClient, MEETING_MINUTES_QUERY_KEY);
      removeListItem<{ id: string }>(queryClient, MEETING_MINUTES_QUERY_KEY, id);
      return { snapshot };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: MEETING_MINUTES_QUERY_KEY });
      toast.success("Minuta eliminada");
      setDeleteId(null);
    },
    onError: (error: any, _id, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast.error(error.message || "Error al eliminar la minuta");
      setDeleteId(null);
    },
  });

  const canCreate = isAdmin;
  const activeFilters = (statusFilter !== "todas" ? 1 : 0) + (seriesFilter !== "all" ? 1 : 0);

  return (
    <div className={GESTION_SURFACE}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">Minutas</h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Reuniones y minutas con clientes y proveedores
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowFilters((v) => !v)}
            className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filtros
            {activeFilters > 0 && (
              <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-500/20 px-1 text-[10px] font-medium text-indigo-300 tabular-nums">
                {activeFilters}
              </span>
            )}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isFetching && "animate-spin")} />
            Actualizar
          </Button>
          {canCreate && (
            <Button
              size="sm"
              onClick={() => navigate("/gestion/minutas/nueva")}
              className={cn(GESTION_BUTTON_PRIMARY, "gap-1.5")}
            >
              <Plus className="h-3.5 w-3.5" />
              Nueva Minuta
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <Input
            placeholder="Buscar por título..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={cn(GESTION_INPUT, "pl-8")}
          />
        </div>
        {showFilters && (
          <>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className={cn(GESTION_SELECT_TRIGGER, "w-full sm:w-[170px]")}>
                <SelectValue placeholder="Estado" />
              </SelectTrigger>
              <SelectContent className={GESTION_SELECT_CONTENT}>
                <SelectItem value="todas" className={GESTION_SELECT_ITEM}>
                  Todos los estados
                </SelectItem>
                <SelectItem value="borrador" className={GESTION_SELECT_ITEM}>
                  Borrador
                </SelectItem>
                <SelectItem value="publicada" className={GESTION_SELECT_ITEM}>
                  Publicada
                </SelectItem>
                <SelectItem value="firmada" className={GESTION_SELECT_ITEM}>
                  Firmada
                </SelectItem>
              </SelectContent>
            </Select>
            <Select value={seriesFilter} onValueChange={setSeriesFilter}>
              <SelectTrigger className={cn(GESTION_SELECT_TRIGGER, "w-full sm:w-[200px]")}>
                <SelectValue placeholder="Todas las series" />
              </SelectTrigger>
              <SelectContent className={GESTION_SELECT_CONTENT}>
                <SelectItem value="all" className={GESTION_SELECT_ITEM}>
                  Todas las series
                </SelectItem>
                {series.map((s) => (
                  <SelectItem key={s.id} value={s.id} className={GESTION_SELECT_ITEM}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 w-full rounded-2xl bg-white/[0.04]" />
          ))}
        </div>
      ) : meetings.length === 0 ? (
        <div className={GESTION_EMPTY}>
          <FileText className="h-8 w-8 text-slate-500" />
          <p className="text-sm font-medium text-slate-200">No hay minutas registradas</p>
          <p className="text-xs text-slate-400">Crea la primera minuta para comenzar.</p>
          {canCreate && (
            <Button
              size="sm"
              onClick={() => navigate("/gestion/minutas/nueva")}
              className={cn(GESTION_BUTTON_PRIMARY, "mt-2 gap-1.5")}
            >
              <Plus className="h-3.5 w-3.5" />
              Nueva Minuta
            </Button>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-[#131722]">
          {meetings.map((meeting, index) => {
            const status = statusBadge[meeting.status] || statusBadge.borrador;
            const totalActions = meeting.action_items?.length ?? 0;
            const doneActions =
              meeting.action_items?.filter((a) => a.status === "completada").length ?? 0;
            const pct = totalActions > 0 ? Math.round((doneActions / totalActions) * 100) : 0;
            return (
              <div
                key={meeting.id}
                role="button"
                tabIndex={0}
                onClick={() => navigate(`/gestion/minutas/${meeting.id}`)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") navigate(`/gestion/minutas/${meeting.id}`);
                }}
                className={cn(
                  "group flex cursor-pointer flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-white/[0.03] sm:flex-row sm:items-center",
                  index > 0 && "border-t border-white/[0.06]",
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-sm font-medium text-slate-100 group-hover:text-white">
                      {meeting.title}
                    </h3>
                    <Badge
                      variant="outline"
                      className={cn("h-5 px-2 text-[10px] font-medium", status.className)}
                    >
                      {status.label}
                    </Badge>
                    {meeting.series?.name && (
                      <Badge
                        variant="outline"
                        className="h-5 border-white/10 bg-white/[0.04] px-2 text-[10px] text-slate-400"
                      >
                        {meeting.series.name}
                      </Badge>
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
                    <span className="flex items-center gap-1 tabular-nums">
                      <Calendar className="h-3 w-3" />
                      {format(new Date(meeting.date), "dd MMM yyyy · HH:mm", { locale: es })}
                    </span>
                    <span className="flex items-center gap-1 tabular-nums">
                      <Users className="h-3 w-3" />
                      {meeting.attendees?.length ?? 0} asistentes
                    </span>
                    {meeting.creator?.full_name && (
                      <span className="truncate">Responsable: {meeting.creator.full_name}</span>
                    )}
                  </div>
                </div>
                <div className="flex w-full items-center gap-3 sm:w-auto sm:justify-end">
                  {totalActions > 0 && (
                    <div className="w-28 shrink-0 space-y-1">
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span className="flex items-center gap-1">
                          <ListChecks className="h-3 w-3" />
                          Acciones
                        </span>
                        <span className="tabular-nums">
                          {doneActions}/{totalActions}
                        </span>
                      </div>
                      <div className={GESTION_PROGRESS_TRACK}>
                        <div className={GESTION_PROGRESS_BAR} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )}
                  {isAdmin && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Eliminar ${meeting.title}`}
                      className={cn(
                        GESTION_BUTTON_GHOST,
                        "h-8 w-8 shrink-0 text-slate-500 hover:text-rose-400",
                      )}
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteId(meeting.id);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!isLoading && totalCount > 0 && (
        <div className={cn(GESTION_CARD, "p-3")}>
          <DataPagination
            currentPage={page}
            totalPages={totalPages}
            totalCount={totalCount}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="minutas"
          />
        </div>
      )}

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent className={ALERT_DARK}>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-slate-100">¿Eliminar minuta?</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-400">
              Esta acción no se puede deshacer. Se eliminará la minuta junto con todos sus datos
              asociados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={deleteMutation.isPending}
              className={cn(GESTION_BUTTON_OUTLINE, "sm:mt-0")}
            >
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                if (deleteId) deleteMutation.mutate(deleteId);
              }}
              disabled={deleteMutation.isPending}
              className="bg-rose-600 text-white hover:bg-rose-500"
            >
              {deleteMutation.isPending ? (
                <>
                  <Loader2 className="mr-1 h-4 w-4 animate-spin" /> Eliminando...
                </>
              ) : (
                "Eliminar"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
