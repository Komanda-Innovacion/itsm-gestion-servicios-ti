import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format, isToday, isTomorrow, isPast, differenceInDays } from "date-fns";
import { createLocalDateFromString } from "@/utils/dateUtils";
import { es } from "date-fns/locale";
import {
  CalendarPlus,
  Calendar,
  Building2,
  User,
  Clock,
  Play,
  Trash2,
  Filter,
  ChevronLeft,
  Monitor,
  Wrench,
  CheckCircle2,
  AlertCircle,
  XCircle,
  ClipboardList,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import {
  fetchSchedules,
  createSchedule,
  deleteSchedule,
  fetchChecklists,
  fetchProfiles,
} from "@/services/maintenanceService";
import { fetchBusinessUnits } from "@/services/businessUnitService";
import { fetchFilteredAssets } from "@/services/assetService";
import type {
  MaintenanceStatus,
  CreateMaintenanceScheduleInput,
  MaintenanceSchedule as IMaintenanceSchedule,
} from "@/types/maintenance";
import {
  prepareOptimistic,
  prependListItem,
  removeListItem,
  restoreQueries,
} from "@/lib/optimisticUpdate";

const MAINTENANCE_SCHEDULES_QUERY_KEY = ["maintenance-schedules"];

type MaintenanceRecord = { id: string } & Record<string, unknown>;

const statusConfig: Record<
  MaintenanceStatus,
  { color: string; icon: React.ElementType; label: string }
> = {
  pendiente: {
    color: "bg-amber-500/10 text-amber-600 border-amber-500/20 dark:text-amber-400",
    icon: Clock,
    label: "Pendiente",
  },
  en_progreso: {
    color: "bg-blue-500/10 text-blue-600 border-blue-500/20 dark:text-blue-400",
    icon: RefreshCw,
    label: "En Progreso",
  },
  completado: {
    color: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-400",
    icon: CheckCircle2,
    label: "Completado",
  },
  cancelado: {
    color: "bg-destructive/10 text-destructive border-destructive/20",
    icon: XCircle,
    label: "Cancelado",
  },
};

const getDateBadge = (dateStr: string) => {
  const date = new Date(dateStr);
  if (isToday(date))
    return { text: "Hoy", className: "bg-primary/10 text-primary border-primary/20" };
  if (isTomorrow(date))
    return { text: "Mañana", className: "bg-blue-500/10 text-blue-600 border-blue-500/20" };
  if (isPast(date)) {
    const days = differenceInDays(new Date(), date);
    return {
      text: `Atrasado ${days}d`,
      className: "bg-destructive/10 text-destructive border-destructive/20",
    };
  }
  const days = differenceInDays(date, new Date());
  if (days <= 7)
    return { text: `En ${days}d`, className: "bg-amber-500/10 text-amber-600 border-amber-500/20" };
  return null;
};

const MaintenanceSchedule: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [filterBusinessUnit, setFilterBusinessUnit] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [formData, setFormData] = useState<Partial<CreateMaintenanceScheduleInput>>({});

  // Queries
  const {
    data: schedules,
    isLoading: schedulesLoading,
    refetch,
  } = useQuery({
    queryKey: ["maintenance-schedules", filterBusinessUnit, filterStatus],
    queryFn: () =>
      fetchSchedules({
        businessUnitId: filterBusinessUnit !== "all" ? filterBusinessUnit : undefined,
        status: filterStatus !== "all" ? (filterStatus as MaintenanceStatus) : undefined,
      }),
  });

  const { data: checklists } = useQuery({
    queryKey: ["maintenance-checklists"],
    queryFn: fetchChecklists,
  });

  const { data: businessUnits } = useQuery({
    queryKey: ["business-units"],
    queryFn: fetchBusinessUnits,
    staleTime: 3600000, // 1 hour - datos estáticos
  });

  const { data: profiles } = useQuery({
    queryKey: ["profiles"],
    queryFn: fetchProfiles,
  });

  const { data: filteredAssets, isLoading: assetsLoading } = useQuery({
    queryKey: ["assets-for-maintenance", formData.business_unit_id],
    queryFn: () =>
      fetchFilteredAssets({
        businessUnitId: formData.business_unit_id,
        status: "Activo",
      }),
    enabled: !!formData.business_unit_id,
  });

  // Mutations
  const createMutation = useMutation({
    mutationFn: createSchedule,
    onMutate: async (input) => {
      const snapshot = await prepareOptimistic(queryClient, MAINTENANCE_SCHEDULES_QUERY_KEY);
      const tempId = `optimistic-${Date.now()}`;
      prependListItem<MaintenanceRecord>(queryClient, MAINTENANCE_SCHEDULES_QUERY_KEY, {
        id: tempId,
        ...(input as unknown as Record<string, unknown>),
        status: "pendiente",
      });
      return { snapshot, tempId };
    },
    onSuccess: (created, _variables, context) => {
      if (context?.tempId) {
        removeListItem<MaintenanceRecord>(
          queryClient,
          MAINTENANCE_SCHEDULES_QUERY_KEY,
          context.tempId,
        );
        if (created?.id) {
          prependListItem<MaintenanceRecord>(
            queryClient,
            MAINTENANCE_SCHEDULES_QUERY_KEY,
            created as unknown as MaintenanceRecord,
          );
        }
      }
      queryClient.invalidateQueries({ queryKey: MAINTENANCE_SCHEDULES_QUERY_KEY });
      toast.success("Mantenimiento programado exitosamente");
      setIsCreateDialogOpen(false);
      setFormData({});
    },
    onError: (error: Error, _variables, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast.error("Error al programar: " + error.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteSchedule,
    onMutate: async (id) => {
      const snapshot = await prepareOptimistic(queryClient, MAINTENANCE_SCHEDULES_QUERY_KEY);
      removeListItem<MaintenanceRecord>(queryClient, MAINTENANCE_SCHEDULES_QUERY_KEY, id);
      return { snapshot };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: MAINTENANCE_SCHEDULES_QUERY_KEY });
      toast.success("Programación eliminada");
    },
    onError: (error: Error, _id, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast.error("Error al eliminar: " + error.message);
    },
  });

  const handleCreate = () => {
    if (
      !formData.checklist_id ||
      !formData.business_unit_id ||
      !formData.asset_id ||
      !formData.scheduled_date ||
      !user?.id
    ) {
      toast.error("Por favor completa todos los campos requeridos");
      return;
    }

    createMutation.mutate({
      ...formData,
      created_by: user.id,
    } as CreateMaintenanceScheduleInput);
  };

  const handleExecute = (scheduleId: string) => {
    navigate(`/mantenimiento/ejecutar/${scheduleId}`);
  };

  // Filter schedules by search term
  const filteredSchedules = schedules?.filter((s) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      s.checklist?.name?.toLowerCase().includes(term) ||
      s.business_unit?.name?.toLowerCase().includes(term) ||
      s.asset?.description?.toLowerCase().includes(term) ||
      s.asset?.serial_number?.toLowerCase().includes(term)
    );
  });

  const activeFiltersCount = [
    filterBusinessUnit !== "all",
    filterStatus !== "all",
    searchTerm !== "",
  ].filter(Boolean).length;

  const clearFilters = () => {
    setFilterBusinessUnit("all");
    setFilterStatus("all");
    setSearchTerm("");
  };

  // Stats
  const stats = {
    total: schedules?.length || 0,
    pendiente: schedules?.filter((s) => s.status === "pendiente").length || 0,
    enProgreso: schedules?.filter((s) => s.status === "en_progreso").length || 0,
    atrasados:
      schedules?.filter(
        (s) => s.status === "pendiente" && isPast(createLocalDateFromString(s.scheduled_date)),
      ).length || 0,
  };

  if (schedulesLoading) {
    return (
      <div className="container mx-auto p-4 md:p-6 space-y-6">
        <div className="flex items-center gap-3">
          <Skeleton className="h-10 w-10" />
          <div>
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-4 w-48 mt-1" />
          </div>
        </div>
        <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-16" />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-48" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 md:p-6 space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/")} className="shrink-0">
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
              <Wrench className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Programar Mantenimiento</h1>
              <p className="text-muted-foreground text-sm">
                Gestiona los mantenimientos preventivos programados
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="outline" size="icon" onClick={() => refetch()}>
                <RefreshCw className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Actualizar</TooltipContent>
          </Tooltip>

          <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2">
                <CalendarPlus className="h-4 w-4" />
                <span className="hidden sm:inline">Nuevo Mantenimiento</span>
                <span className="sm:hidden">Nuevo</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                    <CalendarPlus className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <DialogTitle>Programar Mantenimiento</DialogTitle>
                    <DialogDescription>
                      Programa un nuevo mantenimiento preventivo
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2 sm:col-span-2">
                    <Label className="flex items-center gap-1">
                      <ClipboardList className="h-3.5 w-3.5 text-muted-foreground" />
                      Checklist <span className="text-destructive">*</span>
                    </Label>
                    <Select
                      value={formData.checklist_id || ""}
                      onValueChange={(v) => setFormData((p) => ({ ...p, checklist_id: v }))}
                    >
                      <SelectTrigger className="h-11">
                        <SelectValue placeholder="Seleccionar checklist" />
                      </SelectTrigger>
                      <SelectContent>
                        {checklists?.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="flex items-center gap-1">
                      <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                      Unidad de Negocio <span className="text-destructive">*</span>
                    </Label>
                    <Select
                      value={formData.business_unit_id || ""}
                      onValueChange={(v) =>
                        setFormData((p) => ({ ...p, business_unit_id: v, asset_id: undefined }))
                      }
                    >
                      <SelectTrigger className="h-11">
                        <SelectValue placeholder="Seleccionar unidad" />
                      </SelectTrigger>
                      <SelectContent>
                        {businessUnits?.map((b) => (
                          <SelectItem key={b.id} value={b.id}>
                            {b.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                      Fecha Programada <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      type="date"
                      className="h-11"
                      value={formData.scheduled_date || ""}
                      onChange={(e) =>
                        setFormData((p) => ({ ...p, scheduled_date: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label className="flex items-center gap-1">
                      <Monitor className="h-3.5 w-3.5 text-muted-foreground" />
                      Equipo <span className="text-destructive">*</span>
                    </Label>
                    <Select
                      value={formData.asset_id || ""}
                      onValueChange={(v) => setFormData((p) => ({ ...p, asset_id: v }))}
                      disabled={!formData.business_unit_id}
                    >
                      <SelectTrigger className="h-11">
                        <SelectValue
                          placeholder={
                            !formData.business_unit_id
                              ? "Primero selecciona una unidad de negocio"
                              : assetsLoading
                                ? "Cargando equipos..."
                                : "Seleccionar equipo"
                          }
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {filteredAssets?.length === 0 ? (
                          <div className="px-2 py-4 text-sm text-muted-foreground text-center">
                            No hay equipos activos en esta unidad
                          </div>
                        ) : (
                          filteredAssets?.map((asset) => (
                            <SelectItem key={asset.id} value={asset.id}>
                              <div className="flex flex-col">
                                <span className="font-medium">{asset.description}</span>
                                <span className="text-xs text-muted-foreground">
                                  {asset.brand} {asset.model} - S/N: {asset.serial_number}
                                </span>
                              </div>
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label className="flex items-center gap-1">
                      <User className="h-3.5 w-3.5 text-muted-foreground" />
                      Asignar a
                    </Label>
                    <Select
                      value={formData.assigned_to ?? "unassigned"}
                      onValueChange={(v) =>
                        setFormData((p) => ({ ...p, assigned_to: v === "unassigned" ? null : v }))
                      }
                    >
                      <SelectTrigger className="h-11">
                        <SelectValue placeholder="Sin asignar" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="unassigned">Sin asignar</SelectItem>
                        {profiles?.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.full_name || "Sin nombre"}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label>Notas</Label>
                    <Textarea
                      value={formData.notes || ""}
                      onChange={(e) => setFormData((p) => ({ ...p, notes: e.target.value }))}
                      placeholder="Notas adicionales..."
                      rows={3}
                    />
                  </div>
                </div>
              </div>
              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => setIsCreateDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button
                  onClick={handleCreate}
                  disabled={createMutation.isPending}
                  className="gap-2"
                >
                  {createMutation.isPending ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" />
                      Guardando...
                    </>
                  ) : (
                    <>
                      <CalendarPlus className="h-4 w-4" />
                      Programar
                    </>
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
        <Card className="hover:shadow-md transition-shadow">
          <CardContent className="pt-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total Programados</p>
                <p className="text-2xl font-bold">{stats.total}</p>
              </div>
              <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                <CalendarPlus className="h-5 w-5 text-primary" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="hover:shadow-md transition-shadow">
          <CardContent className="pt-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Pendientes</p>
                <p className="text-2xl font-bold">{stats.pendiente}</p>
              </div>
              <div className="h-10 w-10 rounded-full bg-amber-500/10 flex items-center justify-center">
                <Clock className="h-5 w-5 text-amber-600" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="hover:shadow-md transition-shadow">
          <CardContent className="pt-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">En Progreso</p>
                <p className="text-2xl font-bold">{stats.enProgreso}</p>
              </div>
              <div className="h-10 w-10 rounded-full bg-blue-500/10 flex items-center justify-center">
                <RefreshCw className="h-5 w-5 text-blue-600" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="hover:shadow-md transition-shadow border-destructive/20">
          <CardContent className="pt-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Atrasados</p>
                <p className="text-2xl font-bold text-destructive">{stats.atrasados}</p>
              </div>
              <div className="h-10 w-10 rounded-full bg-destructive/10 flex items-center justify-center">
                <AlertCircle className="h-5 w-5 text-destructive" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Collapsible open={filtersOpen} onOpenChange={setFiltersOpen}>
        <Card>
          <CardHeader className="py-3">
            <CollapsibleTrigger asChild>
              <div className="flex items-center justify-between cursor-pointer">
                <div className="flex items-center gap-2">
                  <Filter className="h-4 w-4 text-muted-foreground" />
                  <CardTitle className="text-base">Filtros</CardTitle>
                  {activeFiltersCount > 0 && (
                    <Badge variant="secondary" className="ml-2">
                      {activeFiltersCount} activo{activeFiltersCount > 1 ? "s" : ""}
                    </Badge>
                  )}
                </div>
                <ChevronLeft
                  className={`h-4 w-4 text-muted-foreground transition-transform ${filtersOpen ? "-rotate-90" : ""}`}
                />
              </div>
            </CollapsibleTrigger>
          </CardHeader>
          <CollapsibleContent>
            <CardContent className="pt-0 pb-4">
              <div className="flex flex-wrap items-end gap-4">
                <div className="flex-1 min-w-[200px]">
                  <Label className="text-xs text-muted-foreground mb-1.5 block">Buscar</Label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Buscar por checklist, unidad, equipo..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-9 h-10"
                    />
                  </div>
                </div>
                <div className="min-w-[180px]">
                  <Label className="text-xs text-muted-foreground mb-1.5 block">
                    Unidad de Negocio
                  </Label>
                  <Select value={filterBusinessUnit} onValueChange={setFilterBusinessUnit}>
                    <SelectTrigger className="h-10">
                      <Building2 className="h-4 w-4 mr-2 text-muted-foreground" />
                      <SelectValue placeholder="Todas" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas las unidades</SelectItem>
                      {businessUnits?.map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-[150px]">
                  <Label className="text-xs text-muted-foreground mb-1.5 block">Estado</Label>
                  <Select value={filterStatus} onValueChange={setFilterStatus}>
                    <SelectTrigger className="h-10">
                      <SelectValue placeholder="Todos" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos</SelectItem>
                      {Object.entries(statusConfig).map(([key, config]) => (
                        <SelectItem key={key} value={key}>
                          <div className="flex items-center gap-2">
                            <config.icon className="h-4 w-4" />
                            {config.label}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {activeFiltersCount > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={clearFilters}
                    className="h-10 text-muted-foreground"
                  >
                    <X className="h-4 w-4 mr-1" />
                    Limpiar
                  </Button>
                )}
              </div>
            </CardContent>
          </CollapsibleContent>
        </Card>
      </Collapsible>

      {/* Schedules Grid */}
      {filteredSchedules?.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-16">
            <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center mb-4">
              <Calendar className="h-8 w-8 text-muted-foreground" />
            </div>
            <h3 className="font-semibold text-lg mb-1">No hay mantenimientos programados</h3>
            <p className="text-muted-foreground text-sm text-center max-w-md">
              {searchTerm || filterBusinessUnit !== "all" || filterStatus !== "all"
                ? "No se encontraron resultados con los filtros aplicados"
                : "Comienza programando un nuevo mantenimiento preventivo para tus equipos"}
            </p>
            {!searchTerm && filterBusinessUnit === "all" && filterStatus === "all" && (
              <Button className="mt-4 gap-2" onClick={() => setIsCreateDialogOpen(true)}>
                <CalendarPlus className="h-4 w-4" />
                Programar Mantenimiento
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredSchedules?.map((schedule) => (
            <ScheduleCard
              key={schedule.id}
              schedule={schedule}
              onExecute={() => handleExecute(schedule.id)}
              onDelete={() => deleteMutation.mutate(schedule.id)}
              isDeleting={deleteMutation.isPending}
            />
          ))}
        </div>
      )}
    </div>
  );
};

interface ScheduleCardProps {
  schedule: IMaintenanceSchedule;
  onExecute: () => void;
  onDelete: () => void;
  isDeleting: boolean;
}

const ScheduleCard: React.FC<ScheduleCardProps> = ({
  schedule,
  onExecute,
  onDelete,
  isDeleting,
}) => {
  const config = statusConfig[schedule.status];
  const StatusIcon = config.icon;
  const dateBadge = schedule.status === "pendiente" ? getDateBadge(schedule.scheduled_date) : null;

  return (
    <Card className="group hover:shadow-lg transition-shadow duration-200 overflow-hidden">
      <div
        className={`h-1 ${
          schedule.status === "pendiente" &&
          isPast(createLocalDateFromString(schedule.scheduled_date))
            ? "bg-destructive"
            : schedule.status === "pendiente"
              ? "bg-amber-500"
              : schedule.status === "en_progreso"
                ? "bg-blue-500"
                : schedule.status === "completado"
                  ? "bg-emerald-500"
                  : "bg-muted"
        }`}
      />
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-3 min-w-0">
            <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
              <ClipboardList className="h-5 w-5 text-primary" />
            </div>
            <div className="min-w-0">
              <CardTitle className="text-base font-semibold line-clamp-2 leading-tight">
                {schedule.checklist?.name || "Checklist"}
              </CardTitle>
              {schedule.checklist?.description && (
                <CardDescription className="line-clamp-1 mt-0.5">
                  {schedule.checklist.description}
                </CardDescription>
              )}
            </div>
          </div>
          <Badge className={`shrink-0 ${config.color}`}>
            <StatusIcon className="h-3 w-3 mr-1" />
            {config.label}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-sm">
            <Building2 className="h-4 w-4 text-muted-foreground shrink-0" />
            <span className="truncate font-medium">{schedule.business_unit?.name || "N/A"}</span>
          </div>
          {schedule.asset && (
            <div className="flex items-start gap-2 text-sm">
              <Monitor className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="truncate font-medium">{schedule.asset.description}</p>
                <p className="text-xs text-muted-foreground truncate">
                  {schedule.asset.brand} {schedule.asset.model} • S/N:{" "}
                  {schedule.asset.serial_number}
                </p>
              </div>
            </div>
          )}
          <div className="flex items-center gap-2 text-sm">
            <Calendar className="h-4 w-4 text-muted-foreground shrink-0" />
            <span>
              {format(
                createLocalDateFromString(schedule.scheduled_date),
                "EEEE, d 'de' MMMM yyyy",
                { locale: es },
              )}
            </span>
            {dateBadge && (
              <Badge variant="outline" className={`ml-auto text-xs ${dateBadge.className}`}>
                {dateBadge.text}
              </Badge>
            )}
          </div>
          {schedule.assigned_profile && (
            <div className="flex items-center gap-2 text-sm">
              <User className="h-4 w-4 text-muted-foreground shrink-0" />
              <span className="truncate">
                {schedule.assigned_profile.full_name || "Sin nombre"}
              </span>
            </div>
          )}
        </div>

        <div className="flex gap-2 pt-2 border-t">
          {schedule.status === "pendiente" && (
            <Button size="sm" onClick={onExecute} className="flex-1 gap-1.5">
              <Play className="h-4 w-4" />
              Ejecutar
            </Button>
          )}
          {schedule.status === "en_progreso" && (
            <Button size="sm" onClick={onExecute} className="flex-1 gap-1.5">
              <RotateCcw className="h-4 w-4" />
              Continuar
            </Button>
          )}
          {schedule.status !== "completado" && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={onDelete}
                  disabled={isDeleting}
                  className="text-destructive hover:text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Eliminar</TooltipContent>
            </Tooltip>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default MaintenanceSchedule;
