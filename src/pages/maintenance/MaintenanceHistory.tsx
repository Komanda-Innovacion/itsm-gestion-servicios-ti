import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format, formatDistanceToNow } from "date-fns";
import { createLocalDateFromString } from "@/utils/dateUtils";
import { es } from "date-fns/locale";
import {
  History,
  Building2,
  Calendar,
  User,
  Clock,
  Eye,
  Filter,
  ChevronLeft,
  ClipboardCheck,
  Monitor,
  CheckCircle2,
  XCircle,
  MessageSquare,
  AlertCircle,
  Search,
  X,
  RefreshCw,
  FileText,
  Timer,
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { fetchRecordsPage, fetchRecordById } from "@/services/maintenanceService";
import { fetchBusinessUnits } from "@/services/businessUnitService";
import { usePaginationState } from "@/hooks/usePaginationState";
import { DataPagination } from "@/components/common/DataPagination";
import type { MaintenanceRecord, ChecklistItemStatus } from "@/types/maintenance";

const itemStatusConfig: Record<
  ChecklistItemStatus,
  { icon: React.ElementType; color: string; label: string; bgColor: string }
> = {
  completado: {
    icon: CheckCircle2,
    color: "text-emerald-600 dark:text-emerald-400",
    label: "Completado",
    bgColor: "bg-emerald-500/10",
  },
  no_aplica: {
    icon: XCircle,
    color: "text-muted-foreground",
    label: "No Aplica",
    bgColor: "bg-muted",
  },
  pendiente: {
    icon: AlertCircle,
    color: "text-amber-600 dark:text-amber-400",
    label: "Pendiente",
    bgColor: "bg-amber-500/10",
  },
  con_observaciones: {
    icon: MessageSquare,
    color: "text-blue-600 dark:text-blue-400",
    label: "Con Observaciones",
    bgColor: "bg-blue-500/10",
  },
};

const MaintenanceHistory: React.FC = () => {
  const navigate = useNavigate();
  const [filterBusinessUnit, setFilterBusinessUnit] = useState<string>("all");
  const [filterFromDate, setFilterFromDate] = useState<string>("");
  const [filterToDate, setFilterToDate] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const { page, pageSize, setPage, setPageSize, resetPage } = usePaginationState({
    storageKey: "maintenance_history_page_size",
  });

  // Queries
  const {
    data: recordsPage,
    isLoading: recordsLoading,
    refetch,
  } = useQuery({
    queryKey: [
      "maintenance-records",
      filterBusinessUnit,
      filterFromDate,
      filterToDate,
      page,
      pageSize,
    ],
    queryFn: () =>
      fetchRecordsPage(
        {
          businessUnitId: filterBusinessUnit !== "all" ? filterBusinessUnit : undefined,
          fromDate: filterFromDate || undefined,
          toDate: filterToDate || undefined,
        },
        { page, pageSize },
      ),
  });

  const records = recordsPage?.data ?? [];
  const totalCount = recordsPage?.totalCount ?? 0;
  const totalPages = recordsPage?.totalPages ?? 0;

  useEffect(() => {
    resetPage();
  }, [filterBusinessUnit, filterFromDate, filterToDate, resetPage]);

  const { data: selectedRecord, isLoading: recordDetailLoading } = useQuery({
    queryKey: ["maintenance-record", selectedRecordId],
    queryFn: () => (selectedRecordId ? fetchRecordById(selectedRecordId) : null),
    enabled: !!selectedRecordId,
  });

  const { data: businessUnits } = useQuery({
    queryKey: ["business-units"],
    queryFn: fetchBusinessUnits,
    staleTime: 3600000, // 1 hour - datos estáticos de catálogo
  });

  // Filter records by search term
  const filteredRecords = records?.filter((r) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      r.checklist?.name?.toLowerCase().includes(term) ||
      r.business_unit?.name?.toLowerCase().includes(term) ||
      r.asset?.description?.toLowerCase().includes(term) ||
      r.performed_by_profile?.full_name?.toLowerCase().includes(term)
    );
  });

  // Group items by category
  const groupedItems = selectedRecord?.items?.reduce(
    (acc, item) => {
      const category = item.checklist_item?.category || "Sin categoría";
      if (!acc[category]) acc[category] = [];
      acc[category].push(item);
      return acc;
    },
    {} as Record<string, typeof selectedRecord.items>,
  );

  const activeFiltersCount = [
    filterBusinessUnit !== "all",
    filterFromDate !== "",
    filterToDate !== "",
    searchTerm !== "",
  ].filter(Boolean).length;

  const clearFilters = () => {
    setFilterBusinessUnit("all");
    setFilterFromDate("");
    setFilterToDate("");
    setSearchTerm("");
  };

  // Stats
  const stats = {
    total: totalCount,
    thisMonth:
      records?.filter((r) => {
        const date = createLocalDateFromString(r.performed_date.split("T")[0]);
        const now = new Date();
        return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
      }).length || 0,
    avgDuration: records?.length
      ? Math.round(
          records.reduce((sum, r) => sum + (r.duration_minutes || 0), 0) /
            records.filter((r) => r.duration_minutes).length,
        ) || 0
      : 0,
  };

  if (recordsLoading) {
    return (
      <div className="container mx-auto p-4 md:p-6 space-y-6">
        <div className="flex items-center gap-3">
          <Skeleton className="h-10 w-10" />
          <div>
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-4 w-48 mt-1" />
          </div>
        </div>
        <div className="grid gap-4 grid-cols-2 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-16" />
        <div className="space-y-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-20" />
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
              <History className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Historial de Mantenimientos</h1>
              <p className="text-muted-foreground text-sm">
                Consulta el historial de mantenimientos realizados
              </p>
            </div>
          </div>
        </div>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="outline" size="icon" onClick={() => refetch()}>
              <RefreshCw className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Actualizar</TooltipContent>
        </Tooltip>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 grid-cols-2 md:grid-cols-3">
        <Card className="hover:shadow-md transition-shadow">
          <CardContent className="pt-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total Registros</p>
                <p className="text-2xl font-bold">{stats.total}</p>
              </div>
              <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                <FileText className="h-5 w-5 text-primary" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="hover:shadow-md transition-shadow">
          <CardContent className="pt-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Este Mes</p>
                <p className="text-2xl font-bold">{stats.thisMonth}</p>
              </div>
              <div className="h-10 w-10 rounded-full bg-emerald-500/10 flex items-center justify-center">
                <Calendar className="h-5 w-5 text-emerald-600" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="hover:shadow-md transition-shadow col-span-2 md:col-span-1">
          <CardContent className="pt-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Duración Promedio</p>
                <p className="text-2xl font-bold">
                  {stats.avgDuration}{" "}
                  <span className="text-sm font-normal text-muted-foreground">min</span>
                </p>
              </div>
              <div className="h-10 w-10 rounded-full bg-blue-500/10 flex items-center justify-center">
                <Timer className="h-5 w-5 text-blue-600" />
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
                <div className="min-w-[140px]">
                  <Label className="text-xs text-muted-foreground mb-1.5 block">Desde</Label>
                  <Input
                    type="date"
                    value={filterFromDate}
                    onChange={(e) => setFilterFromDate(e.target.value)}
                    className="h-10"
                  />
                </div>
                <div className="min-w-[140px]">
                  <Label className="text-xs text-muted-foreground mb-1.5 block">Hasta</Label>
                  <Input
                    type="date"
                    value={filterToDate}
                    onChange={(e) => setFilterToDate(e.target.value)}
                    className="h-10"
                  />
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

      {/* Records List */}
      {filteredRecords?.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-16">
            <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center mb-4">
              <ClipboardCheck className="h-8 w-8 text-muted-foreground" />
            </div>
            <h3 className="font-semibold text-lg mb-1">No hay registros de mantenimiento</h3>
            <p className="text-muted-foreground text-sm text-center max-w-md">
              {activeFiltersCount > 0
                ? "No se encontraron resultados con los filtros aplicados"
                : "Los mantenimientos completados aparecerán aquí"}
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Checklist</TableHead>
                  <TableHead>Unidad / Equipo</TableHead>
                  <TableHead>Técnico</TableHead>
                  <TableHead>Fecha</TableHead>
                  <TableHead className="text-center">Duración</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRecords?.map((record) => (
                  <TableRow
                    key={record.id}
                    className="cursor-pointer hover:bg-muted/50"
                    onClick={() => setSelectedRecordId(record.id)}
                  >
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                          <ClipboardCheck className="h-4 w-4 text-primary" />
                        </div>
                        <span className="font-medium">
                          {record.checklist?.name || "Mantenimiento"}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div>
                        <p className="font-medium">{record.business_unit?.name || "N/A"}</p>
                        {record.asset && (
                          <p className="text-xs text-muted-foreground">
                            {record.asset.description}
                          </p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="h-7 w-7 rounded-full bg-muted flex items-center justify-center text-xs font-medium">
                          {record.performed_by_profile?.full_name?.[0] || "?"}
                        </div>
                        <span className="text-sm">
                          {record.performed_by_profile?.full_name || "N/A"}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div>
                        <p className="text-sm">
                          {format(
                            createLocalDateFromString(record.performed_date.split("T")[0]),
                            "d MMM yyyy",
                            { locale: es },
                          )}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatDistanceToNow(new Date(record.performed_date), {
                            addSuffix: true,
                            locale: es,
                          })}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      {record.duration_minutes ? (
                        <Badge variant="secondary" className="font-mono">
                          {record.duration_minutes} min
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground text-sm">-</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedRecordId(record.id);
                            }}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Ver detalle</TooltipContent>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      {!recordsLoading && totalCount > 0 && (
        <Card>
          <CardContent className="p-4">
            <DataPagination
              currentPage={page}
              totalPages={totalPages}
              totalCount={totalCount}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              itemLabel="mantenimientos"
            />
          </CardContent>
        </Card>
      )}

      {/* Detail Dialog */}
      <Dialog open={!!selectedRecordId} onOpenChange={(open) => !open && setSelectedRecordId(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] p-0">
          <DialogHeader className="p-6 pb-0">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
                <ClipboardCheck className="h-6 w-6 text-primary" />
              </div>
              <div>
                <DialogTitle className="text-xl">Detalle del Mantenimiento</DialogTitle>
                <p className="text-sm text-muted-foreground mt-0.5">
                  {selectedRecord?.checklist?.name}
                </p>
              </div>
            </div>
          </DialogHeader>
          {recordDetailLoading ? (
            <div className="p-6 space-y-4">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-40" />
            </div>
          ) : selectedRecord ? (
            <ScrollArea className="max-h-[calc(90vh-100px)]">
              <div className="p-6 pt-4 space-y-6">
                {/* Info Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Card className="p-4">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                        <Building2 className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Unidad de Negocio</p>
                        <p className="font-semibold">{selectedRecord.business_unit?.name}</p>
                      </div>
                    </div>
                  </Card>
                  <Card className="p-4">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-lg bg-blue-500/10 flex items-center justify-center">
                        <User className="h-5 w-5 text-blue-600" />
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Realizado por</p>
                        <p className="font-semibold">
                          {selectedRecord.performed_by_profile?.full_name || "N/A"}
                        </p>
                      </div>
                    </div>
                  </Card>
                  <Card className="p-4">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-lg bg-amber-500/10 flex items-center justify-center">
                        <Calendar className="h-5 w-5 text-amber-600" />
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Fecha</p>
                        <p className="font-semibold">
                          {format(
                            createLocalDateFromString(selectedRecord.performed_date.split("T")[0]),
                            "d 'de' MMMM yyyy",
                            { locale: es },
                          )}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {format(new Date(selectedRecord.performed_date), "HH:mm", { locale: es })}
                        </p>
                      </div>
                    </div>
                  </Card>
                  <Card className="p-4">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                        <Timer className="h-5 w-5 text-emerald-600" />
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Duración</p>
                        <p className="font-semibold">
                          {selectedRecord.duration_minutes || 0} minutos
                        </p>
                      </div>
                    </div>
                  </Card>
                </div>

                {/* Asset Info */}
                {selectedRecord.asset && (
                  <Card className="p-4 bg-muted/30">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-lg bg-background flex items-center justify-center">
                        <Monitor className="h-5 w-5 text-muted-foreground" />
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Equipo</p>
                        <p className="font-semibold">{selectedRecord.asset.description}</p>
                        <p className="text-xs text-muted-foreground">
                          S/N: {selectedRecord.asset.serial_number}
                        </p>
                      </div>
                    </div>
                  </Card>
                )}

                {/* General Notes */}
                {selectedRecord.general_notes && (
                  <div>
                    <h4 className="text-sm font-semibold mb-2 flex items-center gap-2">
                      <MessageSquare className="h-4 w-4 text-muted-foreground" />
                      Notas Generales
                    </h4>
                    <Card className="p-4 bg-muted/30">
                      <p className="text-sm">{selectedRecord.general_notes}</p>
                    </Card>
                  </div>
                )}

                <Separator />

                {/* Checklist Items by Category */}
                <div>
                  <h4 className="text-sm font-semibold mb-4">Items del Checklist</h4>
                  <div className="space-y-4">
                    {groupedItems &&
                      Object.entries(groupedItems).map(([category, items]) => (
                        <div key={category}>
                          <div className="flex items-center gap-2 mb-2">
                            <div className="h-6 w-6 rounded bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">
                              {items?.length}
                            </div>
                            <h5 className="font-medium text-sm">{category}</h5>
                          </div>
                          <div className="space-y-2 pl-8">
                            {items?.map((item) => {
                              const config = itemStatusConfig[item.status];
                              const Icon = config.icon;
                              return (
                                <div
                                  key={item.id}
                                  className={`flex items-start gap-3 p-3 rounded-lg ${config.bgColor}`}
                                >
                                  <Icon className={`h-5 w-5 shrink-0 mt-0.5 ${config.color}`} />
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <p className="text-sm font-medium">
                                        {item.checklist_item?.title}
                                      </p>
                                      <Badge variant="secondary" className="text-xs">
                                        {config.label}
                                      </Badge>
                                    </div>
                                    {item.comment && (
                                      <p className="text-xs text-muted-foreground mt-1 italic">
                                        "{item.comment}"
                                      </p>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            </ScrollArea>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default MaintenanceHistory;
