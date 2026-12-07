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
import { Card, CardContent } from "@/components/ui/card";
import {
  Search,
  Plus,
  Eye,
  Edit,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Handshake,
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

  const { data: acuerdosPage, isLoading } = useQuery({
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

  // Manejo de errores para la mutación
  useEffect(() => {
    if (syncMutation.isError) {
      const message = (syncMutation.error as any)?.message || "Error al sincronizar minutas";
      toast.error(message);
    }
  }, [syncMutation.isError, syncMutation.error]);

  const getEstadoBadge = (estado: string) => {
    const cfg = ACUERDO_ESTADO_CONFIG[estado as keyof typeof ACUERDO_ESTADO_CONFIG];
    if (!cfg) return <Badge>{estado}</Badge>;
    return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
  };

  const getPrioridadBadge = (prioridad: string) => {
    const cfg = ACUERDO_PRIORIDAD_CONFIG[prioridad as keyof typeof ACUERDO_PRIORIDAD_CONFIG];
    if (!cfg) return <Badge>{prioridad}</Badge>;
    return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
  };

  const isVencido = (acuerdo: Acuerdo) => {
    if (!acuerdo.fecha_compromiso) return false;
    if (acuerdo.estado === "completado" || acuerdo.estado === "cancelado") return false;
    return new Date(acuerdo.fecha_compromiso) < new Date();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Listado de Acuerdos</h2>
        <Button onClick={() => navigate("/gestion/acuerdos/nuevo")}>
          <Plus className="h-4 w-4 mr-1" /> Nuevo Acuerdo
        </Button>
      </div>

      {pendingCount > 0 && (
        <Card className="border-amber-200 bg-amber-50 dark:bg-amber-950/20 dark:border-amber-800">
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-sm">
                <Handshake className="h-5 w-5 text-amber-600 shrink-0" />
                <span>
                  Hay <strong>{pendingCount} minuta(s)</strong> con action items que pueden
                  convertirse en acuerdos
                </span>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="shrink-0 border-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/30"
                onClick={() => syncMutation.mutate()}
                disabled={syncMutation.isPending}
              >
                {syncMutation.isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> Sincronizando...
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 mr-1" /> Sincronizar todo
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-4">
          <div className="grid gap-4 md:grid-cols-5">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por título, folio..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select
              value={filters.serie_id}
              onValueChange={(v) =>
                setFilters((f) => ({ ...f, serie_id: v as AcuerdoFilters["serie_id"] }))
              }
              disabled={isLoadingSeries}
            >
              <SelectTrigger>
                <SelectValue placeholder="Serie" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas las series</SelectItem>
                {series.map((serie) => (
                  <SelectItem key={serie.id} value={serie.id}>
                    {serie.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={filters.estado}
              onValueChange={(v) => setFilters((f) => ({ ...f, estado: v as any }))}
            >
              <SelectTrigger>
                <SelectValue placeholder="Estado" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                <SelectItem value="pendiente">Pendiente</SelectItem>
                <SelectItem value="en_proceso">En Proceso</SelectItem>
                <SelectItem value="en_espera">En Espera</SelectItem>
                <SelectItem value="completado">Completado</SelectItem>
                <SelectItem value="cancelado">Cancelado</SelectItem>
                <SelectItem value="vencido">Vencido</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={filters.prioridad}
              onValueChange={(v) => setFilters((f) => ({ ...f, prioridad: v as any }))}
            >
              <SelectTrigger>
                <SelectValue placeholder="Prioridad" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas</SelectItem>
                <SelectItem value="baja">Baja</SelectItem>
                <SelectItem value="media">Media</SelectItem>
                <SelectItem value="alta">Alta</SelectItem>
                <SelectItem value="critica">Crítica</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={filters.origen}
              onValueChange={(v) => setFilters((f) => ({ ...f, origen: v as any }))}
            >
              <SelectTrigger>
                <SelectValue placeholder="Origen" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                <SelectItem value="minuta">Minuta</SelectItem>
                <SelectItem value="proyecto">Proyecto</SelectItem>
                <SelectItem value="direccion">Dirección</SelectItem>
                <SelectItem value="proveedor">Proveedor</SelectItem>
                <SelectItem value="help_desk">Help Desk</SelectItem>
                <SelectItem value="compra">Compra</SelectItem>
                <SelectItem value="otro">Otro</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Folio</TableHead>
                <TableHead>Título</TableHead>
                <TableHead>Responsable</TableHead>
                <TableHead>Área</TableHead>
                <TableHead>Origen</TableHead>
                <TableHead>Prioridad</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Compromiso</TableHead>
                <TableHead>Avance</TableHead>
                <TableHead className="w-[80px]">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={10}>
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    </div>
                  </TableCell>
                </TableRow>
              )}
              {!isLoading && (!acuerdos || acuerdos.length === 0) && (
                <TableRow>
                  <TableCell colSpan={10} className="text-center py-8 text-muted-foreground">
                    No se encontraron acuerdos
                  </TableCell>
                </TableRow>
              )}
              {acuerdos?.map((acuerdo) => (
                <TableRow key={acuerdo.id} className={isVencido(acuerdo) ? "bg-red-500/5" : ""}>
                  <TableCell className="font-mono text-xs">{acuerdo.folio}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="font-medium truncate max-w-[200px] cursor-default">
                            {acuerdo.titulo}
                          </span>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="max-w-xs">
                          <p className="break-words">{acuerdo.titulo}</p>
                        </TooltipContent>
                      </Tooltip>
                      {isVencido(acuerdo) && (
                        <AlertTriangle className="h-4 w-4 text-red-500 shrink-0" />
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-sm">
                    {acuerdo.responsable?.full_name || acuerdo.guest_responsable || "—"}
                    {acuerdo.guest_responsable && !acuerdo.responsable && (
                      <Badge variant="outline" className="ml-1 text-[10px] font-normal">
                        Invitado
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">{acuerdo.area || "—"}</TableCell>
                  <TableCell className="text-sm">
                    {ACUERDO_ORIGEN_LABELS[acuerdo.origen as keyof typeof ACUERDO_ORIGEN_LABELS] ||
                      acuerdo.origen}
                  </TableCell>
                  <TableCell>{getPrioridadBadge(acuerdo.prioridad)}</TableCell>
                  <TableCell>{getEstadoBadge(acuerdo.estado)}</TableCell>
                  <TableCell className="text-sm">
                    {acuerdo.fecha_compromiso ? (
                      <div className="flex items-center gap-1">
                        {isVencido(acuerdo) && <Clock className="h-3 w-3 text-red-500" />}
                        <span className={isVencido(acuerdo) ? "text-red-500" : ""}>
                          {format(new Date(acuerdo.fecha_compromiso), "dd/MM/yyyy", { locale: es })}
                        </span>
                      </div>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <div className="w-16 h-2 bg-muted rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            acuerdo.porcentaje_avance === 100
                              ? "bg-green-500"
                              : acuerdo.porcentaje_avance >= 50
                                ? "bg-blue-500"
                                : acuerdo.porcentaje_avance >= 25
                                  ? "bg-yellow-500"
                                  : "bg-red-500"
                          }`}
                          style={{ width: `${acuerdo.porcentaje_avance}%` }}
                        />
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {acuerdo.porcentaje_avance}%
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => navigate(`/gestion/acuerdos/${acuerdo.id}`)}
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => navigate(`/gestion/acuerdos/${acuerdo.id}/editar`)}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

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
              itemLabel="acuerdos"
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
