import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertTriangle, Download, Eye, Filter, RefreshCw, Search, X } from "lucide-react";
import { AuditService } from "@/services/auditService";
import {
  AuditLogEntry,
  AuditModule,
  AuditOutcome,
  AuditSearchFilters,
  AuditSeverity,
} from "@/types/audit";
import { AuditDetailModal } from "@/components/audit/AuditDetailModal";
import {
  AUDIT_ACTION_OPTIONS,
  AUDIT_ENTITY_TYPE_OPTIONS,
  AUDIT_MODULE_OPTIONS,
  AUDIT_SEVERITY_OPTIONS,
  ROLE_LABELS,
  describeAuditEntry,
  formatAuditValue,
  labelAction,
  labelEntityType,
  labelField,
  labelModule,
  labelRole,
  labelSeverity,
} from "@/lib/auditCatalog";
import { toast } from "sonner";

const SEVERITY_COLORS: Record<AuditSeverity, string> = {
  INFO: "bg-blue-100 text-blue-800 border-blue-200",
  LOW: "bg-slate-100 text-slate-800 border-slate-200",
  MEDIUM: "bg-yellow-100 text-yellow-800 border-yellow-200",
  HIGH: "bg-orange-100 text-orange-800 border-orange-200",
  CRITICAL: "bg-red-100 text-red-800 border-red-200",
};

const PAGE_SIZE = 50;

export default function AuditDashboard() {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<AuditSearchFilters>({});
  const [searchText, setSearchText] = useState("");
  const [page, setPage] = useState(1);
  const [realtime, setRealtime] = useState(false);
  const [selected, setSelected] = useState<AuditLogEntry | null>(null);

  const { data: config } = useQuery({
    queryKey: ["audit-config"],
    queryFn: () => AuditService.getConfig(),
  });

  const realtimeConfigurado = config?.enable_real_time ?? false;

  useEffect(() => {
    setRealtime(realtimeConfigurado);
  }, [realtimeConfigurado]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFilters((prev) => {
        const next = searchText.trim() ? { ...prev, search: searchText.trim() } : { ...prev };
        if (!searchText.trim()) delete next.search;
        return next;
      });
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchText]);

  const {
    data,
    isLoading,
    isError,
    error,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["audit", filters, page],
    queryFn: () => AuditService.search(filters, page, PAGE_SIZE),
  });

  const { data: metrics } = useQuery({
    queryKey: ["audit-metrics"],
    queryFn: () => AuditService.getMetrics(),
    refetchInterval: realtime && realtimeConfigurado ? 30000 : false,
  });

  useEffect(() => {
    if (!realtime || !realtimeConfigurado) return;
    const channel = supabase
      .channel("audit-realtime")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "audit_log" }, () => {
        void refetch();
        void queryClient.invalidateQueries({ queryKey: ["audit-metrics"] });
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [realtime, realtimeConfigurado, refetch, queryClient]);

  const updateFilter = <K extends keyof AuditSearchFilters>(
    key: K,
    value: AuditSearchFilters[K] | undefined,
  ) => {
    setFilters((prev) => {
      const next = { ...prev };
      if (value === undefined || value === "" || value === "all") {
        delete next[key];
      } else {
        next[key] = value;
      }
      return next;
    });
    setPage(1);
  };

  const hayFiltros = useMemo(
    () => Object.keys(filters).length > 0 || searchText.trim().length > 0,
    [filters, searchText],
  );

  const limpiarFiltros = () => {
    setFilters({});
    setSearchText("");
    setPage(1);
  };

  const handleExport = async () => {
    try {
      const csv = await AuditService.exportCsv(filters);
      if (!csv) {
        toast.error("No hay registros para exportar con los filtros actuales");
        return;
      }
      const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `registro-auditoria-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);

      void AuditService.logEvent({
        action: "EXPORT",
        module: "configuration",
        entity_type: "audit_log",
        entity_description: "Exportación del registro de auditoría a CSV",
        change_reason: `Exportación CSV de ${data?.count ?? 0} registros`,
        additional_data: { format: "CSV", count: data?.count ?? 0 },
      });

      toast.success("Registro exportado en CSV");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo exportar el registro");
    }
  };

  return (
    <div className="space-y-6 min-w-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="type-page-title">Registro de auditoría</h2>
          <p className="type-meta mt-1">
            Historial legible de las acciones realizadas en el sistema y sus módulos de configuración.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${isFetching ? "animate-spin" : ""}`} />
            Actualizar
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setRealtime((r) => !r)}
            disabled={!realtimeConfigurado}
            title={
              realtimeConfigurado
                ? "Activa o desactiva la actualización automática del registro"
                : "La actualización en tiempo real está desactivada en la configuración de auditoría"
            }
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${realtime ? "animate-spin" : ""}`} />
            {!realtimeConfigurado
              ? "Tiempo real desactivado"
              : realtime
                ? "Tiempo real activado"
                : "Tiempo real desactivado"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => void handleExport()}>
            <Download className="h-4 w-4 mr-2" /> Exportar CSV
          </Button>
        </div>
      </div>

      {metrics && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Eventos registrados hoy</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold tabular-nums">{metrics.total_today}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-red-600 flex items-center gap-1">
                <AlertTriangle className="h-4 w-4" /> Eventos críticos hoy
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-red-600 tabular-nums">
                {metrics.critical_today}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Persona con más actividad hoy</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-lg font-semibold truncate">
                {metrics.top_users[0]?.username ?? "Sin actividad"}
              </div>
              <div className="text-xs text-muted-foreground">
                {metrics.top_users[0]?.count ?? 0} acciones
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Módulos con actividad hoy</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold tabular-nums">
                {metrics.module_distribution.length}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Filter className="h-4 w-4" /> Filtros del registro
            </CardTitle>
            {hayFiltros && (
              <Button variant="ghost" size="sm" onClick={limpiarFiltros}>
                <X className="h-4 w-4 mr-1" /> Limpiar filtros
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative lg:col-span-2">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Buscar por persona, detalle, folio o motivo..."
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                aria-label="Buscar en el registro de auditoría"
              />
            </div>
            <Input
              placeholder="Persona..."
              value={filters.username ?? ""}
              onChange={(e) => updateFilter("username", e.target.value || undefined)}
              aria-label="Filtrar por persona"
            />
            <Select
              value={filters.role ?? "all"}
              onValueChange={(v) => updateFilter("role", v === "all" ? undefined : v)}
            >
              <SelectTrigger aria-label="Filtrar por rol">
                <SelectValue placeholder="Rol de la persona" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los roles</SelectItem>
                {["admin", "owner", "auditor", "tecnico", "read_only", "system", "portal"].map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABELS[r] ?? labelRole(r)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={filters.module ?? "all"}
              onValueChange={(v) => updateFilter("module", v === "all" ? undefined : (v as AuditModule))}
            >
              <SelectTrigger aria-label="Filtrar por módulo">
                <SelectValue placeholder="Módulo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los módulos</SelectItem>
                {AUDIT_MODULE_OPTIONS.map((m) => (
                  <SelectItem key={m} value={m}>
                    {labelModule(m)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={filters.entity_type ?? "all"}
              onValueChange={(v) => updateFilter("entity_type", v === "all" ? undefined : v)}
            >
              <SelectTrigger aria-label="Filtrar por submódulo">
                <SelectValue placeholder="Submódulo" />
              </SelectTrigger>
              <SelectContent className="max-h-80">
                <SelectItem value="all">Todos los submódulos</SelectItem>
                {AUDIT_ENTITY_TYPE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={filters.action ?? "all"}
              onValueChange={(v) => updateFilter("action", v === "all" ? undefined : (v as AuditSearchFilters["action"]))}
            >
              <SelectTrigger aria-label="Filtrar por acción">
                <SelectValue placeholder="Acción" />
              </SelectTrigger>
              <SelectContent className="max-h-80">
                <SelectItem value="all">Todas las acciones</SelectItem>
                {AUDIT_ACTION_OPTIONS.map((a) => (
                  <SelectItem key={a} value={a}>
                    {labelAction(a)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={filters.outcome ?? "all"}
              onValueChange={(v) => updateFilter("outcome", v === "all" ? undefined : (v as AuditOutcome))}
            >
              <SelectTrigger aria-label="Filtrar por resultado">
                <SelectValue placeholder="Resultado" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los resultados</SelectItem>
                <SelectItem value="success">Sin error</SelectItem>
                <SelectItem value="failure">Con error o rechazo</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={filters.severity ?? "all"}
              onValueChange={(v) =>
                updateFilter("severity", v === "all" ? undefined : (v as AuditSeverity))
              }
            >
              <SelectTrigger aria-label="Filtrar por severidad">
                <SelectValue placeholder="Severidad" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas las severidades</SelectItem>
                {AUDIT_SEVERITY_OPTIONS.map((s) => (
                  <SelectItem key={s} value={s}>
                    {labelSeverity(s)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="grid grid-cols-2 gap-2 lg:col-span-2">
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">Desde</label>
                <Input
                  type="date"
                  value={filters.start_date ? new Date(filters.start_date).toLocaleDateString("en-CA") : ""}
                  onChange={(e) => {
                    const value = e.target.value;
                    updateFilter(
                      "start_date",
                      value ? new Date(`${value}T00:00:00`).toISOString() : undefined,
                    );
                  }}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">Hasta</label>
                <Input
                  type="date"
                  value={filters.end_date ? new Date(filters.end_date).toLocaleDateString("en-CA") : ""}
                  onChange={(e) => {
                    const value = e.target.value;
                    updateFilter(
                      "end_date",
                      value ? new Date(`${value}T23:59:59.999`).toISOString() : undefined,
                    );
                  }}
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : isError ? (
            <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
              <AlertTriangle className="h-8 w-8 text-destructive" />
              <div>
                <p className="font-medium text-destructive">
                  No se pudo cargar el registro de auditoría
                </p>
                <p className="type-meta mt-1">
                  {error instanceof Error ? error.message : "Ocurrió un error inesperado."}
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => void refetch()}>
                <RefreshCw className="h-4 w-4 mr-2" /> Reintentar
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fecha</TableHead>
                    <TableHead>Persona</TableHead>
                    <TableHead>Acción</TableHead>
                    <TableHead className="hidden md:table-cell">Módulo</TableHead>
                    <TableHead className="hidden lg:table-cell">Detalle</TableHead>
                    <TableHead>Severidad</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.data.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-10 text-muted-foreground">
                        No hay registros con los filtros seleccionados.
                      </TableCell>
                    </TableRow>
                  )}
                  {data?.data.map((row) => {
                    const changesCount =
                      Array.isArray(row.additional_data?.changes)
                        ? (row.additional_data?.changes as unknown[]).length
                        : 0;
                    return (
                      <TableRow
                        key={row.id}
                        className="cursor-pointer hover:bg-muted/50"
                        onClick={() => setSelected(row)}
                      >
                        <TableCell className="text-xs whitespace-nowrap">
                          {new Date(row.timestamp).toLocaleString("es-MX", {
                            dateStyle: "short",
                            timeStyle: "medium",
                          })}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">{row.username}</div>
                          <div className="text-xs text-muted-foreground">
                            {labelRole(row.user_role)}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{labelAction(row.action)}</Badge>
                        </TableCell>
                        <TableCell className="hidden md:table-cell text-sm">
                          <div>{labelModule(row.module)}</div>
                          <div className="text-xs text-muted-foreground">
                            {labelEntityType(row.entity_type)}
                          </div>
                        </TableCell>
                        <TableCell className="hidden lg:table-cell max-w-[360px]">
                          <div className="truncate text-sm">{describeAuditEntry(row)}</div>
                          {changesCount > 0 && (
                            <div className="text-xs text-muted-foreground">
                              {changesCount} cambio(s):{" "}
                              {(row.additional_data?.changes as Array<{ field: string }>)
                                .slice(0, 3)
                                .map((c) => labelField(c.field))
                                .join(", ")}
                              {changesCount > 3 ? "…" : ""}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge className={SEVERITY_COLORS[row.severity]}>
                            {labelSeverity(row.severity)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label="Ver detalle del evento"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelected(row);
                            }}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
        {data && data.count > PAGE_SIZE && (
          <div className="flex flex-wrap items-center justify-between gap-2 p-4 border-t">
            <span className="text-sm text-muted-foreground">
              Mostrando {(page - 1) * PAGE_SIZE + 1}-{Math.min(page * PAGE_SIZE, data.count)} de{" "}
              {data.count} registros
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Anterior
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page * PAGE_SIZE >= data.count}
                onClick={() => setPage((p) => p + 1)}
              >
                Siguiente
              </Button>
            </div>
          </div>
        )}
      </Card>

      <AuditDetailModal entry={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
