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
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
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
  INFO: "border-sky-500/20 bg-sky-500/10 text-sky-300",
  LOW: "border-white/10 bg-white/[0.05] text-slate-300",
  MEDIUM: "border-amber-500/20 bg-amber-500/10 text-amber-300",
  HIGH: "border-orange-500/20 bg-orange-500/10 text-orange-300",
  CRITICAL: "border-red-500/20 bg-red-500/10 text-red-300",
};

const SETTINGS_SELECT_CONTENT =
  "ki-portal rounded-xl border border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60";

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

  const filtrosActivos = useMemo(
    () => Object.keys(filters).filter((key) => key !== "search").length,
    [filters],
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
              <div className="text-xs tabular-nums text-muted-foreground">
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
        <CardContent className="p-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="h-9 rounded-lg border-white/[0.08] bg-white/[0.03] pl-9 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
                placeholder="Buscar por persona, detalle, folio..."
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                aria-label="Buscar en el registro de auditoría"
              />
            </div>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 shrink-0 gap-2 border-white/[0.08] bg-white/[0.03] text-slate-200 hover:bg-white/[0.06] hover:text-slate-50"
                  aria-label="Abrir filtros del registro"
                >
                  <Filter className="h-4 w-4" />
                  Filtros
                  {filtrosActivos > 0 && (
                    <Badge
                      variant="outline"
                      className="border-indigo-500/20 bg-indigo-500/10 px-1.5 py-0 text-[10px] tabular-nums text-indigo-300"
                    >
                      {filtrosActivos}
                    </Badge>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                sideOffset={6}
                className="ki-portal w-[min(36rem,calc(100vw-2rem))] rounded-2xl border border-white/10 bg-[#171C2A] p-4 text-slate-100 shadow-2xl shadow-black/60"
                onInteractOutside={(event) => {
                  const target = event.target as HTMLElement | null;
                  if (target?.closest("[data-radix-popper-content-wrapper]")) {
                    event.preventDefault();
                  }
                }}
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs text-muted-foreground">Persona</label>
                    <Input
                      className="h-9"
                      placeholder="Persona..."
                      value={filters.username ?? ""}
                      onChange={(e) => updateFilter("username", e.target.value || undefined)}
                      aria-label="Filtrar por persona"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-muted-foreground">Módulo</label>
                    <Select
                      value={filters.module ?? "all"}
                      onValueChange={(v) =>
                        updateFilter("module", v === "all" ? undefined : (v as AuditModule))
                      }
                    >
                      <SelectTrigger className="h-9" aria-label="Filtrar por módulo">
                        <SelectValue placeholder="Módulo" />
                      </SelectTrigger>
                      <SelectContent className={`max-h-80 ${SETTINGS_SELECT_CONTENT}`}>
                        <SelectItem value="all">Todos los módulos</SelectItem>
                        {AUDIT_MODULE_OPTIONS.map((m) => (
                          <SelectItem key={m} value={m}>
                            {labelModule(m)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-muted-foreground">Submódulo</label>
                    <Select
                      value={filters.entity_type ?? "all"}
                      onValueChange={(v) =>
                        updateFilter("entity_type", v === "all" ? undefined : v)
                      }
                    >
                      <SelectTrigger className="h-9" aria-label="Filtrar por submódulo">
                        <SelectValue placeholder="Submódulo" />
                      </SelectTrigger>
                      <SelectContent className={`max-h-80 ${SETTINGS_SELECT_CONTENT}`}>
                        <SelectItem value="all">Todos los submódulos</SelectItem>
                        {AUDIT_ENTITY_TYPE_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-muted-foreground">Acción</label>
                    <Select
                      value={filters.action ?? "all"}
                      onValueChange={(v) =>
                        updateFilter(
                          "action",
                          v === "all" ? undefined : (v as AuditSearchFilters["action"]),
                        )
                      }
                    >
                      <SelectTrigger className="h-9" aria-label="Filtrar por acción">
                        <SelectValue placeholder="Acción" />
                      </SelectTrigger>
                      <SelectContent className={`max-h-80 ${SETTINGS_SELECT_CONTENT}`}>
                        <SelectItem value="all">Todas las acciones</SelectItem>
                        {AUDIT_ACTION_OPTIONS.map((a) => (
                          <SelectItem key={a} value={a}>
                            {labelAction(a)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-muted-foreground">Resultado</label>
                    <Select
                      value={filters.outcome ?? "all"}
                      onValueChange={(v) =>
                        updateFilter("outcome", v === "all" ? undefined : (v as AuditOutcome))
                      }
                    >
                      <SelectTrigger className="h-9" aria-label="Filtrar por resultado">
                        <SelectValue placeholder="Resultado" />
                      </SelectTrigger>
                      <SelectContent className={SETTINGS_SELECT_CONTENT}>
                        <SelectItem value="all">Todos los resultados</SelectItem>
                        <SelectItem value="success">Sin error</SelectItem>
                        <SelectItem value="failure">Con error o rechazo</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-muted-foreground">Rol</label>
                    <Select
                      value={filters.role ?? "all"}
                      onValueChange={(v) => updateFilter("role", v === "all" ? undefined : v)}
                    >
                      <SelectTrigger className="h-9" aria-label="Filtrar por rol">
                        <SelectValue placeholder="Rol de la persona" />
                      </SelectTrigger>
                      <SelectContent className={SETTINGS_SELECT_CONTENT}>
                        <SelectItem value="all">Todos los roles</SelectItem>
                        {[
                          "admin",
                          "owner",
                          "auditor",
                          "tecnico",
                          "read_only",
                          "system",
                          "portal",
                        ].map((r) => (
                          <SelectItem key={r} value={r}>
                            {ROLE_LABELS[r] ?? labelRole(r)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-muted-foreground">Severidad</label>
                    <Select
                      value={filters.severity ?? "all"}
                      onValueChange={(v) =>
                        updateFilter("severity", v === "all" ? undefined : (v as AuditSeverity))
                      }
                    >
                      <SelectTrigger className="h-9" aria-label="Filtrar por severidad">
                        <SelectValue placeholder="Severidad" />
                      </SelectTrigger>
                      <SelectContent className={SETTINGS_SELECT_CONTENT}>
                        <SelectItem value="all">Todas las severidades</SelectItem>
                        {AUDIT_SEVERITY_OPTIONS.map((s) => (
                          <SelectItem key={s} value={s}>
                            {labelSeverity(s)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs text-muted-foreground">
                      Rango de fechas
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-[11px] text-muted-foreground">
                          Desde
                        </label>
                        <Input
                          className="h-9"
                          type="date"
                          value={
                            filters.start_date
                              ? new Date(filters.start_date).toLocaleDateString("en-CA")
                              : ""
                          }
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
                        <label className="mb-1 block text-[11px] text-muted-foreground">
                          Hasta
                        </label>
                        <Input
                          className="h-9"
                          type="date"
                          value={
                            filters.end_date
                              ? new Date(filters.end_date).toLocaleDateString("en-CA")
                              : ""
                          }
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
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3">
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {filtrosActivos} filtro(s) activo(s)
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={limpiarFiltros}
                    disabled={!hayFiltros}
                  >
                    <X className="mr-1 h-4 w-4" /> Limpiar filtros
                  </Button>
                </div>
              </PopoverContent>
            </Popover>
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
                        <TableCell className="whitespace-nowrap text-xs tabular-nums">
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
                          <Badge variant="outline" className={SEVERITY_COLORS[row.severity]}>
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
            <span className="text-sm tabular-nums text-muted-foreground">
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
