import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { format, formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import { createLocalDateFromString } from "@/utils/dateUtils";
import {
  Camera,
  CheckCircle2,
  ChevronLeft,
  ClipboardCheck,
  ClipboardList,
  Edit,
  Eye,
  Filter,
  FileText,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  User,
  X,
  PencilLine,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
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
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import {
  fetchActivityReports,
  fetchActivityReportById,
  fetchReportItems,
  fetchReportPhotos,
  getReportPhotoPublicUrl,
  deleteActivityReport,
} from "@/services/activityReportService";

const statusConfig = {
  borrador: { label: "Borrador", className: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  enviado: {
    label: "Enviado",
    className: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  },
};

const DailyActivityReports: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { isAdmin, isTechnician, user } = useAuth();
  const queryClient = useQueryClient();

  const [filterUserId, setFilterUserId] = useState<string>("all");
  const [filterFromDate, setFilterFromDate] = useState<string>("");
  const [filterToDate, setFilterToDate] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const canAccess = isAdmin || isTechnician;

  const {
    data: reports,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["activity-reports", filterUserId, filterFromDate, filterToDate],
    queryFn: () =>
      fetchActivityReports({
        userId: filterUserId !== "all" ? filterUserId : undefined,
        fromDate: filterFromDate || undefined,
        toDate: filterToDate || undefined,
      }),
  });

  const { data: selectedReport, isLoading: detailLoading } = useQuery({
    queryKey: ["activity-report", selectedReportId],
    queryFn: () => (selectedReportId ? fetchActivityReportById(selectedReportId) : null),
    enabled: !!selectedReportId && canAccess,
  });

  const { data: selectedReportItems, isLoading: itemsLoading } = useQuery({
    queryKey: ["activity-report-items", selectedReportId],
    queryFn: () => (selectedReportId ? fetchReportItems(selectedReportId) : []),
    enabled: !!selectedReportId && canAccess,
  });

  const { data: selectedReportPhotos, isLoading: photosLoading } = useQuery({
    queryKey: ["activity-report-photos", selectedReportId],
    queryFn: () => (selectedReportId ? fetchReportPhotos(selectedReportId) : []),
    enabled: !!selectedReportId && canAccess,
  });

  const deleteMutation = useMutation({
    mutationFn: (reportId: string) => deleteActivityReport(reportId),
    onSuccess: () => {
      toast({ description: "Reporte eliminado" });
      queryClient.invalidateQueries({ queryKey: ["activity-reports"] });
    },
    onError: (error: Error) => {
      toast({ variant: "destructive", description: "Error al eliminar: " + error.message });
    },
  });

  const activeFiltersCount = [
    filterUserId !== "all",
    filterFromDate !== "",
    filterToDate !== "",
    searchTerm !== "",
  ].filter(Boolean).length;

  const filteredReports = reports?.filter((r) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      r.user_profile?.full_name?.toLowerCase().includes(term) ||
      r.summary?.toLowerCase().includes(term) ||
      r.template?.name?.toLowerCase().includes(term)
    );
  });

  const userOptions = Array.from(
    new Map((reports || []).map((r) => [r.user_id, r.user_profile])).values(),
  );

  const stats = {
    total: reports?.length || 0,
    sent: reports?.filter((r) => r.status === "enviado").length || 0,
    drafts: reports?.filter((r) => r.status === "borrador").length || 0,
  };

  if (!canAccess) {
    return (
      <div className="container mx-auto p-4 md:p-6">
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            Solo los administradores y técnicos pueden acceder a los reportes de actividades.
          </CardContent>
        </Card>
      </div>
    );
  }

  const detailLoadingState = detailLoading || itemsLoading || photosLoading;

  if (isLoading) {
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

  const displayItems =
    selectedReportItems && selectedReportItems.length > 0
      ? selectedReportItems
      : selectedReport?.items;
  const displayPhotos =
    selectedReportPhotos && selectedReportPhotos.length > 0
      ? selectedReportPhotos
      : selectedReport?.photos;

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
              <ClipboardList className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Reportes de Actividad</h1>
              <p className="text-muted-foreground text-sm">
                Reporte diario de actividades de los usuarios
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
          <Button onClick={() => navigate("/reportes/editar")} className="gap-2">
            <Plus className="h-4 w-4" />
            Nueva Actividad
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 grid-cols-2 md:grid-cols-3">
        <Card className="hover:shadow-md transition-shadow">
          <CardContent className="pt-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total Reportes</p>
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
                <p className="text-sm text-muted-foreground">Enviados</p>
                <p className="text-2xl font-bold">{stats.sent}</p>
              </div>
              <div className="h-10 w-10 rounded-full bg-emerald-500/10 flex items-center justify-center">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="hover:shadow-md transition-shadow col-span-2 md:col-span-1">
          <CardContent className="pt-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Borradores</p>
                <p className="text-2xl font-bold">{stats.drafts}</p>
              </div>
              <div className="h-10 w-10 rounded-full bg-amber-500/10 flex items-center justify-center">
                <PencilLine className="h-5 w-5 text-amber-600" />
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
                      placeholder="Buscar por usuario, resumen, plantilla..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-9 h-10"
                    />
                  </div>
                </div>
                {isAdmin && (
                  <div className="min-w-[180px]">
                    <Label className="text-xs text-muted-foreground mb-1.5 block">Usuario</Label>
                    <Select value={filterUserId} onValueChange={setFilterUserId}>
                      <SelectTrigger className="h-10">
                        <User className="h-4 w-4 mr-2 text-muted-foreground" />
                        <SelectValue placeholder="Todos" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todos los usuarios</SelectItem>
                        {userOptions.map((profile) => (
                          <SelectItem key={profile?.id || ""} value={profile?.id || ""}>
                            {profile?.full_name || "Usuario"}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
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
                    onClick={() => {
                      setFilterUserId("all");
                      setFilterFromDate("");
                      setFilterToDate("");
                      setSearchTerm("");
                    }}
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

      {/* Reports List */}
      {filteredReports?.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-16">
            <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center mb-4">
              <ClipboardList className="h-8 w-8 text-muted-foreground" />
            </div>
            <h3 className="font-semibold text-lg mb-1">No hay reportes de actividad</h3>
            <p className="text-muted-foreground text-sm text-center max-w-md">
              {activeFiltersCount > 0
                ? "No se encontraron resultados con los filtros aplicados"
                : "Los reportes diarios de los usuarios aparecerán aquí"}
            </p>
            {activeFiltersCount === 0 && (
              <Button onClick={() => navigate("/reportes/editar")} className="gap-2 mt-4">
                <Plus className="h-4 w-4" />
                Registra tu actividad de hoy
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead className="hidden sm:table-cell">Usuario</TableHead>
                  <TableHead>Resumen</TableHead>
                  <TableHead className="hidden lg:table-cell">Plantilla</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredReports?.map((report) => (
                  <TableRow
                    key={report.id}
                    className="cursor-pointer hover:bg-muted/50"
                    onClick={() => setSelectedReportId(report.id)}
                  >
                    <TableCell>
                      <div>
                        <p className="text-sm font-medium">
                          {format(createLocalDateFromString(report.report_date), "d MMM yyyy", {
                            locale: es,
                          })}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatDistanceToNow(createLocalDateFromString(report.report_date), {
                            addSuffix: true,
                            locale: es,
                          })}
                        </p>
                        <p className="text-xs font-medium mt-1 sm:hidden">
                          {report.user_profile?.full_name || "N/A"}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <div className="flex items-center gap-2">
                        <div className="h-7 w-7 rounded-full bg-muted flex items-center justify-center text-xs font-medium shrink-0">
                          {report.user_profile?.full_name?.[0] || "?"}
                        </div>
                        <span className="text-sm truncate max-w-[140px]">
                          {report.user_profile?.full_name || "N/A"}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="max-w-[200px]">
                      <span className="text-sm line-clamp-2 text-muted-foreground">
                        {report.summary ? (
                          report.summary
                        ) : (
                          <span className="text-muted-foreground italic">Sin resumen</span>
                        )}
                      </span>
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      <span className="text-sm">{report.template?.name || "—"}</span>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary" className={statusConfig[report.status].className}>
                        {statusConfig[report.status].label}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedReportId(report.id);
                              }}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Ver detalle</TooltipContent>
                        </Tooltip>
                        {(isAdmin || report.user_id === user?.id) && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigate(`/reportes/editar?fecha=${report.report_date}`);
                                }}
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Editar</TooltipContent>
                          </Tooltip>
                        )}
                        {isAdmin && (
                          <AlertDialog
                            open={deleteTargetId === report.id}
                            onOpenChange={(open) => setDeleteTargetId(open ? report.id : null)}
                          >
                            <AlertDialogTrigger asChild>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-destructive hover:text-destructive"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>¿Eliminar este reporte?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Se eliminará el reporte y sus fotos de evidencia. Esta acción no
                                  se puede deshacer.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel onClick={() => setDeleteTargetId(null)}>
                                  Cancelar
                                </AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => deleteMutation.mutate(report.id)}
                                  className="bg-destructive hover:bg-destructive/90"
                                >
                                  Eliminar
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      {/* Detail Dialog */}
      <Dialog open={!!selectedReportId} onOpenChange={(open) => !open && setSelectedReportId(null)}>
        <DialogContent className="w-[calc(100%-2rem)] sm:w-full max-w-2xl max-h-[90dvh] p-0">
          <DialogHeader className="p-6 pb-0">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
                <ClipboardCheck className="h-6 w-6 text-primary" />
              </div>
              <div>
                <DialogTitle className="text-xl">Detalle del Reporte</DialogTitle>
                <p className="text-sm text-muted-foreground mt-0.5">
                  {selectedReport
                    ? format(
                        createLocalDateFromString(selectedReport.report_date),
                        "d 'de' MMMM yyyy",
                        {
                          locale: es,
                        },
                      )
                    : ""}
                </p>
              </div>
            </div>
          </DialogHeader>
          {detailLoadingState ? (
            <div className="p-6 space-y-4">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-40" />
            </div>
          ) : selectedReport ? (
            <ScrollArea className="max-h-[calc(90dvh-100px)]">
              <div className="p-6 pt-4 space-y-6">
                {/* Info + Status */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                      <User className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Realizado por</p>
                      <p className="font-semibold">
                        {selectedReport.user_profile?.full_name || "N/A"}
                      </p>
                    </div>
                  </div>
                  <Badge
                    variant="secondary"
                    className={statusConfig[selectedReport.status].className}
                  >
                    {statusConfig[selectedReport.status].label}
                  </Badge>
                </div>

                <Separator />

                {/* Summary */}
                <div>
                  <h4 className="text-sm font-semibold mb-2 flex items-center gap-2">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    Resumen de Actividades
                  </h4>
                  <Card className="p-4 bg-muted/30">
                    <p className="text-sm whitespace-pre-wrap">
                      {selectedReport.summary ? (
                        selectedReport.summary
                      ) : (
                        <span className="text-muted-foreground italic">Sin resumen</span>
                      )}
                    </p>
                  </Card>
                </div>

                {/* Checklist */}
                {displayItems && displayItems.length > 0 && (
                  <div>
                    <h4 className="text-sm font-semibold mb-3 flex items-center gap-2">
                      <ClipboardCheck className="h-4 w-4 text-muted-foreground" />
                      Checklist
                      {selectedReport.template?.name ? ` · ${selectedReport.template.name}` : ""}
                    </h4>
                    <div className="space-y-2">
                      {displayItems.map((item) => (
                        <div
                          key={item.id}
                          className={`flex items-start gap-3 p-3 rounded-lg ${
                            item.completed ? "bg-emerald-500/10" : "bg-muted/50"
                          }`}
                        >
                          {item.completed ? (
                            <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5 text-emerald-600" />
                          ) : (
                            <X className="h-5 w-5 shrink-0 mt-0.5 text-muted-foreground" />
                          )}
                          <div className="flex-1 min-w-0">
                            <p
                              className={`text-sm font-medium ${item.completed ? "" : "text-muted-foreground"}`}
                            >
                              {item.title}
                            </p>
                            {item.comment && (
                              <p className="text-xs text-muted-foreground mt-1 italic">
                                "{item.comment}"
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Photos */}
                {displayPhotos && displayPhotos.length > 0 && (
                  <div>
                    <h4 className="text-sm font-semibold mb-3 flex items-center gap-2">
                      <Camera className="h-4 w-4 text-muted-foreground" />
                      Fotos de Evidencia ({displayPhotos.length})
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {displayPhotos.map((photo) => (
                        <a
                          key={photo.id}
                          href={getReportPhotoPublicUrl(photo.file_path)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group relative aspect-square rounded-lg overflow-hidden border bg-muted"
                        >
                          <img
                            src={getReportPhotoPublicUrl(photo.file_path)}
                            alt={photo.file_name}
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform group-hover:scale-105"
                          />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </ScrollArea>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default DailyActivityReports;
