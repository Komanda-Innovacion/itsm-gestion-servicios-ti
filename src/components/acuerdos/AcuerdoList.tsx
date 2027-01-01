import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Search,
  Plus,
  Eye,
  Edit,
  AlertTriangle,
  Loader2,
  RefreshCw,
  Handshake,
  SlidersHorizontal,
} from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { acuerdoService } from "@/services/acuerdoService";
import { meetingMinutesService } from "@/services/meetingMinutesService";
import type { MeetingSeries } from "@/types/meetings";
import {
  ACUERDO_ESTADO_CONFIG,
  ACUERDO_PRIORIDAD_CONFIG,
  ACUERDO_ORIGEN_LABELS,
  type Acuerdo,
  type AcuerdoFilters,
} from "@/types/acuerdos";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DataPagination } from "@/components/common/DataPagination";
import { usePaginationState } from "@/hooks/usePaginationState";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  GESTION_BADGE_DANGER,
  GESTION_BADGE_INFO,
  GESTION_BADGE_NEUTRAL,
  GESTION_BADGE_SUCCESS,
  GESTION_BADGE_WARNING,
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

const ESTADO_CLASS: Record<string, string> = {
  pendiente: GESTION_BADGE_NEUTRAL,
  en_proceso: GESTION_BADGE_INFO,
  en_espera: GESTION_BADGE_WARNING,
  completado: GESTION_BADGE_SUCCESS,
  cancelado: GESTION_BADGE_NEUTRAL,
  vencido: GESTION_BADGE_DANGER,
};

const PRIORIDAD_CLASS: Record<string, string> = {
  baja: GESTION_BADGE_NEUTRAL,
  media: GESTION_BADGE_INFO,
  alta: GESTION_BADGE_WARNING,
  critica: GESTION_BADGE_DANGER,
};

export function AcuerdoList() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<AcuerdoFilters>({
    estado: "todos",
    prioridad: "todas",
    origen: "todos",
    serie_id: "todas",
  });
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const { page, pageSize, setPage, setPageSize, resetPage } = usePaginationState({
    storageKey: "acuerdos_page_size",
  });

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    resetPage();
  }, [
    debouncedSearch,
    filters.estado,
    filters.prioridad,
    filters.origen,
    filters.serie_id,
    filters.responsable,
    filters.area,
    filters.proyecto,
    filters.unidad_negocio,
    resetPage,
  ]);

  const {
    data: acuerdosPage,
    isLoading,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: [
      "acuerdos",
      debouncedSearch,
      filters.estado,
      filters.prioridad,
      filters.origen,
      filters.serie_id,
      filters.responsable,
      filters.area,
      filters.proyecto,
      filters.unidad_negocio,
      page,
      pageSize,
    ],
    queryFn: () =>
      acuerdoService.fetchPage(
        { ...filters, search: debouncedSearch || undefined },
        { page, pageSize },
      ),
  });

  const acuerdos = acuerdosPage?.data ?? [];
  const totalCount = acuerdosPage?.totalCount ?? 0;
  const totalPages = acuerdosPage?.totalPages ?? 0;

  const { data: series = [], isLoading: isLoadingSeries } = useQuery({
    queryKey: ["meeting-series"],
    queryFn: async (): Promise<MeetingSeries[]> => meetingMinutesService.fetchSeries(),
  });

  const { data: pendingCount = 0 } = useQuery({
    queryKey: ["pending-sync-meetings"],
    queryFn: () => meetingMinutesService.countPendingSyncMeetings(),
    refetchInterval: 30000,
  });

  const syncMutation = useMutation({
    mutationFn: () => meetingMinutesService.syncAllPendingActionItems(),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["acuerdos"] });
      queryClient.invalidateQueries({ queryKey: ["pending-sync-meetings"] });
      if (result.meetings > 0) {
        toast.success(`${result.synced} acuerdo(s) generados de ${result.meetings} minuta(s)`);
      } else {
        toast.success("No se encontraron minutas pendientes de sincronizar");
      }
    },
  });

  useEffect(() => {
    if (syncMutation.isError) {
      const message = (syncMutation.error as any)?.message || "Error al sincronizar minutas";
      toast.error(message);
    }
  }, [syncMutation.isError, syncMutation.error]);

  const isVencido = (acuerdo: Acuerdo) => {
    if (!acuerdo.fecha_compromiso) return false;
    if (acuerdo.estado === "completado" || acuerdo.estado === "cancelado") return false;
    return new Date(acuerdo.fecha_compromiso) < new Date();
  };

  const activeFilters =
    (filters.estado !== "todos" ? 1 : 0) +
    (filters.prioridad !== "todas" ? 1 : 0) +
    (filters.origen !== "todos" ? 1 : 0) +
    (filters.serie_id !== "todas" ? 1 : 0);

  return (
    <div className={GESTION_SURFACE}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
            Acuerdos y Seguimiento
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Seguimiento de compromisos con clientes y proveedores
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
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-500/20 px-1 text-[10px] font-medium text-indigo-300 tabular-nums">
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
          <Button
            size="sm"
            onClick={() => navigate("/gestion/acuerdos/nuevo")}
            className={cn(GESTION_BUTTON_PRIMARY, "gap-1.5")}
          >
            <Plus className="h-3.5 w-3.5" /> Nuevo Acuerdo
          </Button>
        </div>
      </div>

      {pendingCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-500/20 bg-indigo-500/10 px-4 py-3">
          <div className="flex items-center gap-2 text-xs text-indigo-200">
            <Handshake className="h-4 w-4 shrink-0 text-indigo-300" />
            <span>
              Hay <strong className="tabular-nums">{pendingCount}</strong> minuta(s) con acciones
              que pueden convertirse en acuerdos
            </span>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="h-8 shrink-0 gap-1.5 border-indigo-500/30 bg-transparent text-indigo-200 hover:bg-indigo-500/10 hover:text-indigo-100"
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending}
          >
            {syncMutation.isPending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Sincronizando...
              </>
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5" /> Sincronizar todo
              </>
            )}
          </Button>
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <Input
            placeholder="Buscar por título, folio..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={cn(GESTION_INPUT, "pl-8")}
          />
        </div>
        {showFilters && (
          <div className="grid flex-1 gap-2 sm:grid-cols-4">
            <Select
              value={filters.serie_id}
              onValueChange={(v) =>
                setFilters((f) => ({ ...f, serie_id: v as AcuerdoFilters["serie_id"] }))
              }
              disabled={isLoadingSeries}
            >
              <SelectTrigger className={GESTION_SELECT_TRIGGER}>
                <SelectValue placeholder="Serie" />
              </SelectTrigger>
              <SelectContent className={GESTION_SELECT_CONTENT}>
                <SelectItem value="todas" className={GESTION_SELECT_ITEM}>
                  Todas las series
                </SelectItem>
                {series.map((serie) => (
                  <SelectItem key={serie.id} value={serie.id} className={GESTION_SELECT_ITEM}>
                    {serie.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={filters.estado}
              onValueChange={(v) => setFilters((f) => ({ ...f, estado: v as any }))}
            >
              <SelectTrigger className={GESTION_SELECT_TRIGGER}>
                <SelectValue placeholder="Estado" />
              </SelectTrigger>
              <SelectContent className={GESTION_SELECT_CONTENT}>
                <SelectItem value="todos" className={GESTION_SELECT_ITEM}>
                  Todos
                </SelectItem>
                <SelectItem value="pendiente" className={GESTION_SELECT_ITEM}>
                  Pendiente
                </SelectItem>
                <SelectItem value="en_proceso" className={GESTION_SELECT_ITEM}>
                  En proceso
                </SelectItem>
                <SelectItem value="en_espera" className={GESTION_SELECT_ITEM}>
                  En espera
                </SelectItem>
                <SelectItem value="completado" className={GESTION_SELECT_ITEM}>
                  Completado
                </SelectItem>
                <SelectItem value="cancelado" className={GESTION_SELECT_ITEM}>
                  Cancelado
                </SelectItem>
                <SelectItem value="vencido" className={GESTION_SELECT_ITEM}>
                  Vencido
                </SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={filters.prioridad}
              onValueChange={(v) => setFilters((f) => ({ ...f, prioridad: v as any }))}
            >
              <SelectTrigger className={GESTION_SELECT_TRIGGER}>
                <SelectValue placeholder="Prioridad" />
              </SelectTrigger>
              <SelectContent className={GESTION_SELECT_CONTENT}>
                <SelectItem value="todas" className={GESTION_SELECT_ITEM}>
                  Todas
                </SelectItem>
                <SelectItem value="baja" className={GESTION_SELECT_ITEM}>
                  Baja
                </SelectItem>
                <SelectItem value="media" className={GESTION_SELECT_ITEM}>
                  Media
                </SelectItem>
                <SelectItem value="alta" className={GESTION_SELECT_ITEM}>
                  Alta
                </SelectItem>
                <SelectItem value="critica" className={GESTION_SELECT_ITEM}>
                  Crítica
                </SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={filters.origen}
              onValueChange={(v) => setFilters((f) => ({ ...f, origen: v as any }))}
            >
              <SelectTrigger className={GESTION_SELECT_TRIGGER}>
                <SelectValue placeholder="Origen" />
              </SelectTrigger>
              <SelectContent className={GESTION_SELECT_CONTENT}>
                <SelectItem value="todos" className={GESTION_SELECT_ITEM}>
                  Todos
                </SelectItem>
                <SelectItem value="minuta" className={GESTION_SELECT_ITEM}>
                  Minuta
                </SelectItem>
                <SelectItem value="proyecto" className={GESTION_SELECT_ITEM}>
                  Proyecto
                </SelectItem>
                <SelectItem value="direccion" className={GESTION_SELECT_ITEM}>
                  Dirección
                </SelectItem>
                <SelectItem value="proveedor" className={GESTION_SELECT_ITEM}>
                  Proveedor
                </SelectItem>
                <SelectItem value="help_desk" className={GESTION_SELECT_ITEM}>
                  Help Desk
                </SelectItem>
                <SelectItem value="compra" className={GESTION_SELECT_ITEM}>
                  Compra
                </SelectItem>
                <SelectItem value="otro" className={GESTION_SELECT_ITEM}>
                  Otro
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-14 w-full rounded-2xl bg-white/[0.04]" />
          ))}
        </div>
      ) : !acuerdos || acuerdos.length === 0 ? (
        <div className={GESTION_EMPTY}>
          <Handshake className="h-8 w-8 text-slate-500" />
          <p className="text-sm font-medium text-slate-200">No se encontraron acuerdos</p>
          <p className="text-xs text-slate-400">
            Ajusta los filtros o crea un nuevo acuerdo para comenzar.
          </p>
        </div>
      ) : (
        <div className={cn(GESTION_CARD, "overflow-hidden")}>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-white/[0.06] hover:bg-transparent">
                  {[
                    "Folio",
                    "Título",
                    "Responsable",
                    "Área",
                    "Origen",
                    "Prioridad",
                    "Estado",
                    "Compromiso",
                    "Avance",
                    "",
                  ].map((label, i) => (
                    <TableHead
                      key={i}
                      className={cn(
                        "h-9 text-[10px] font-medium uppercase tracking-wider text-slate-500",
                        i === 9 && "w-[76px]",
                      )}
                    >
                      {label}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {acuerdos.map((acuerdo) => {
                  const estadoCfg = ACUERDO_ESTADO_CONFIG[acuerdo.estado] || {
                    label: acuerdo.estado,
                  };
                  const prioCfg = ACUERDO_PRIORIDAD_CONFIG[acuerdo.prioridad] || {
                    label: acuerdo.prioridad,
                  };
                  const vencido = isVencido(acuerdo);
                  return (
                    <TableRow
                      key={acuerdo.id}
                      className={cn(
                        "border-white/[0.06] transition-colors hover:bg-white/[0.03]",
                        vencido && "bg-rose-500/[0.03]",
                      )}
                    >
                      <TableCell className="py-2.5 text-[11px] text-slate-500 tabular-nums">
                        {acuerdo.folio}
                      </TableCell>
                      <TableCell className="max-w-[240px] py-2.5">
                        <div className="flex items-center gap-1.5">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="max-w-[200px] cursor-default truncate text-xs font-medium text-slate-100">
                                {acuerdo.titulo}
                              </span>
                            </TooltipTrigger>
                            <TooltipContent
                              side="top"
                              className="max-w-xs border border-white/10 bg-[#171C2A] text-slate-100"
                            >
                              <p className="break-words">{acuerdo.titulo}</p>
                            </TooltipContent>
                          </Tooltip>
                          {vencido && (
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="py-2.5 text-xs text-slate-300">
                        {acuerdo.responsable?.full_name || acuerdo.guest_responsable || "—"}
                        {acuerdo.guest_responsable && !acuerdo.responsable && (
                          <Badge
                            variant="outline"
                            className="ml-1.5 h-4 border-white/10 bg-white/[0.06] px-1.5 py-0 text-[10px] font-normal text-slate-400"
                          >
                            Invitado
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="py-2.5 text-xs text-slate-400">
                        {acuerdo.area || "—"}
                      </TableCell>
                      <TableCell className="py-2.5 text-xs text-slate-400">
                        {ACUERDO_ORIGEN_LABELS[
                          acuerdo.origen as keyof typeof ACUERDO_ORIGEN_LABELS
                        ] || acuerdo.origen}
                      </TableCell>
                      <TableCell className="py-2.5">
                        <Badge
                          variant="outline"
                          className={cn(
                            "h-5 px-2 text-[10px] font-medium",
                            PRIORIDAD_CLASS[acuerdo.prioridad] || GESTION_BADGE_NEUTRAL,
                          )}
                        >
                          {prioCfg.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="py-2.5">
                        <Badge
                          variant="outline"
                          className={cn(
                            "h-5 px-2 text-[10px] font-medium",
                            ESTADO_CLASS[acuerdo.estado] || GESTION_BADGE_NEUTRAL,
                          )}
                        >
                          {estadoCfg.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap py-2.5 text-xs tabular-nums">
                        {acuerdo.fecha_compromiso ? (
                          <span className={vencido ? "text-rose-400" : "text-slate-400"}>
                            {format(new Date(acuerdo.fecha_compromiso), "dd MMM yy", {
                              locale: es,
                            })}
                          </span>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </TableCell>
                      <TableCell className="py-2.5">
                        <div className="flex items-center gap-2">
                          <div className={cn(GESTION_PROGRESS_TRACK, "w-16")}>
                            <div
                              className={cn(
                                GESTION_PROGRESS_BAR,
                                acuerdo.porcentaje_avance === 100
                                  ? "bg-emerald-500"
                                  : "bg-indigo-500",
                              )}
                              style={{ width: `${Math.min(acuerdo.porcentaje_avance, 100)}%` }}
                            />
                          </div>
                          <span className="w-8 text-right text-[11px] text-slate-400 tabular-nums">
                            {acuerdo.porcentaje_avance}%
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="py-2.5">
                        <div className="flex justify-end gap-0.5">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Ver ${acuerdo.titulo}`}
                            className={cn(GESTION_BUTTON_GHOST, "h-7 w-7")}
                            onClick={() => navigate(`/gestion/acuerdos/${acuerdo.id}`)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Editar ${acuerdo.titulo}`}
                            className={cn(GESTION_BUTTON_GHOST, "h-7 w-7")}
                            onClick={() => navigate(`/gestion/acuerdos/${acuerdo.id}/editar`)}
                          >
                            <Edit className="h-3.5 w-3.5" />
                          </Button>
                        </div>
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
        <div className={cn(GESTION_CARD, "p-3")}>
          <DataPagination
            currentPage={page}
            totalPages={totalPages}
            totalCount={totalCount}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="acuerdos"
          />
        </div>
      )}
    </div>
  );
}
