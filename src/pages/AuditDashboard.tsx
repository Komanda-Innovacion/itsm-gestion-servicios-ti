import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
import { Download, RefreshCw, Filter, AlertTriangle, Eye } from "lucide-react";
import { AuditService } from "@/services/auditService";
import { AuditLogEntry, AuditSearchFilters, AuditSeverity } from "@/types/audit";
import { AuditDetailModal } from "@/components/audit/AuditDetailModal";
import { toast } from "sonner";

const SEVERITY_COLORS: Record<AuditSeverity, string> = {
  INFO: "bg-blue-100 text-blue-800",
  LOW: "bg-slate-100 text-slate-800",
  MEDIUM: "bg-yellow-100 text-yellow-800",
  HIGH: "bg-orange-100 text-orange-800",
  CRITICAL: "bg-red-100 text-red-800",
};

const ACTION_OPTIONS = [
  "CREATE",
  "READ",
  "UPDATE",
  "DELETE",
  "LOGIN",
  "LOGOUT",
  "LOGIN_FAILED",
  "EXPORT",
  "PRINT",
  "ASSIGN",
  "APPROVE",
  "REJECT",
  "RESTORE",
] as const;

const MODULE_OPTIONS = [
  "inventory",
  "purchases",
  "toner",
  "helpdesk",
  "maintenance",
  "management",
  "configuration",
  "auth",
  "system",
] as const;

export default function AuditDashboard() {
  const [filters, setFilters] = useState<AuditSearchFilters>({});
  const [page, setPage] = useState(1);
  const [realtime, setRealtime] = useState(false);
  const [selected, setSelected] = useState<AuditLogEntry | null>(null);
  const pageSize = 50;

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["audit", filters, page],
    queryFn: () => AuditService.search(filters, page, pageSize),
  });

  const { data: metrics } = useQuery({
    queryKey: ["audit-metrics"],
    queryFn: () => AuditService.getMetrics(),
  });

  useEffect(() => {
    if (!realtime) return;
    const channel = supabase
      .channel("audit-realtime")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "audit_log" }, () => {
        refetch();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [realtime, refetch]);

  const handleExport = async () => {
    try {
      const csv = await AuditService.exportCsv(filters);
      if (!csv) {
        toast.error("No hay datos para exportar");
        return;
      }
      const blob = new Blob([csv], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `audit-log-${new Date().toISOString()}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Exportación CSV completa");
    } catch (e) {
      toast.error("Error al exportar");
    }
  };

  return (
    <div className="container mx-auto p-4 md:p-6 space-y-6 min-w-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="type-page-title">Log de auditoría</h1>
          <p className="type-meta mt-1">
            Registro transversal de todas las acciones críticas del sistema
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setRealtime((r) => !r)}>
            <RefreshCw className={`h-4 w-4 mr-2 ${realtime ? "animate-spin" : ""}`} />
            {realtime ? "Realtime ON" : "Realtime OFF"}
          </Button>
          <Button variant="outline" size="sm" onClick={handleExport}>
            <Download className="h-4 w-4 mr-2" /> CSV
          </Button>
        </div>
      </div>

      {metrics && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Eventos hoy</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold tabular-nums">{metrics.total_today}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-red-600 flex items-center gap-1">
                <AlertTriangle className="h-4 w-4" /> Críticos hoy
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-red-600 tabular-nums">{metrics.critical_today}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Top usuario</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-lg font-semibold">{metrics.top_users[0]?.username ?? "—"}</div>
              <div className="text-xs text-muted-foreground">
                {metrics.top_users[0]?.count ?? 0} acciones
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Módulos activos</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold tabular-nums">{metrics.module_distribution.length}</div>
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Filter className="h-4 w-4" /> Filtros
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <Input
              placeholder="Usuario..."
              value={filters.username ?? ""}
              onChange={(e) => setFilters((f) => ({ ...f, username: e.target.value || undefined }))}
            />
            <Select
              value={filters.module ?? "all"}
              onValueChange={(v) =>
                setFilters((f) => ({ ...f, module: v === "all" ? undefined : (v as any) }))
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="Módulo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los módulos</SelectItem>
                {MODULE_OPTIONS.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={filters.action ?? "all"}
              onValueChange={(v) =>
                setFilters((f) => ({ ...f, action: v === "all" ? undefined : (v as any) }))
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="Acción" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas las acciones</SelectItem>
                {ACTION_OPTIONS.map((a) => (
                  <SelectItem key={a} value={a}>
                    {a}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={filters.severity ?? "all"}
              onValueChange={(v) =>
                setFilters((f) => ({ ...f, severity: v === "all" ? undefined : (v as any) }))
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="Severidad" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                <SelectItem value="INFO">INFO</SelectItem>
                <SelectItem value="LOW">LOW</SelectItem>
                <SelectItem value="MEDIUM">MEDIUM</SelectItem>
                <SelectItem value="HIGH">HIGH</SelectItem>
                <SelectItem value="CRITICAL">CRITICAL</SelectItem>
              </SelectContent>
            </Select>
            <Input
              type="date"
              value={filters.start_date?.split("T")[0] ?? ""}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  start_date: e.target.value ? `${e.target.value}T00:00:00.000Z` : undefined,
                }))
              }
            />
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
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fecha</TableHead>
                    <TableHead>Usuario</TableHead>
                    <TableHead>Acción</TableHead>
                    <TableHead className="hidden md:table-cell">Módulo</TableHead>
                    <TableHead className="hidden lg:table-cell">Entidad</TableHead>
                    <TableHead>Severidad</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.data.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                        Sin registros
                      </TableCell>
                    </TableRow>
                  )}
                  {data?.data.map((row) => (
                    <TableRow key={row.id} className="cursor-pointer hover:bg-muted/50">
                      <TableCell className="text-xs">
                        {new Date(row.timestamp).toLocaleString("es-MX")}
                      </TableCell>
                      <TableCell>{row.username}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{row.action}</Badge>
                      </TableCell>
                      <TableCell className="hidden md:table-cell text-sm">{row.module}</TableCell>
                      <TableCell className="hidden lg:table-cell text-sm">
                        {row.entity_type}#{row.entity_id ?? "—"}
                      </TableCell>
                      <TableCell>
                        <Badge className={SEVERITY_COLORS[row.severity]}>{row.severity}</Badge>
                      </TableCell>
                      <TableCell>
                        <Button variant="ghost" size="sm" onClick={() => setSelected(row)}>
                          <Eye className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
        {data && data.count > pageSize && (
          <div className="flex justify-between p-4 border-t">
            <span className="text-sm text-muted-foreground">
              Mostrando {(page - 1) * pageSize + 1}-{Math.min(page * pageSize, data.count)} de{" "}
              {data.count}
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
                disabled={page * pageSize >= data.count}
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
