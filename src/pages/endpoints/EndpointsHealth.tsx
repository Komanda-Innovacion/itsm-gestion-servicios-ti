import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Download, HardDrive } from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import { endpointService } from "@/services/endpointService";
import { downloadCsv, diskState, commBucket } from "@/services/endpointAnalyticsService";
import { useAnalyticsEndpoints, useAnalyticsSettings } from "@/hooks/useEndpointAnalytics";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  PageHeader,
  CommStatusBadge,
  EmptyState,
  TableSkeleton,
  RelativeTime,
} from "@/components/endpoints/endpoint-ui";
import { ChartCard, SimpleBarCard } from "@/components/endpoints/analytics/AnalyticsCards";

interface TrendPoint {
  t: number;
  label: string;
  freePct: number | null;
}

function linearProjection(pts: { t: number; v: number }[]): { perDay: number; r2: number } | null {
  if (pts.length < 5) return null;
  const spanH = (pts[pts.length - 1].t - pts[0].t) / 3_600_000;
  if (spanH < 48) return null; // historial insuficiente o irregular
  const n = pts.length;
  const x = pts.map((p) => (p.t - pts[0].t) / 86_400_000);
  const y = pts.map((p) => p.v);
  const mx = x.reduce((a, b) => a + b, 0) / n;
  const my = y.reduce((a, b) => a + b, 0) / n;
  const sxx = x.reduce((a, b) => a + (b - mx) ** 2, 0);
  const sxy = x.reduce((a, xi, i) => a + (xi - mx) * (y[i] - my), 0);
  if (sxx === 0) return null;
  const slope = sxy / sxx;
  const sst = y.reduce((a, b) => a + (b - my) ** 2, 0);
  const ssr = x.reduce((a, xi, i) => a + (y[i] - (my + slope * (xi - mx))) ** 2, 0);
  const r2 = sst === 0 ? 0 : 1 - ssr / sst;
  return { perDay: slope, r2 };
}

const DISK_TINT: Record<string, string> = {
  normal: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  advertencia: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  critico: "border-destructive/30 bg-destructive/10 text-destructive",
  desconocido: "border-border bg-muted text-muted-foreground",
  antiguo: "border-border bg-muted text-muted-foreground",
};

export default function EndpointsHealth() {
  const { data: settings } = useAnalyticsSettings();
  const { data: endpoints, isLoading } = useAnalyticsEndpoints();
  const [diskFilter, setDiskFilter] = useState("all");
  const [trendId, setTrendId] = useState<string>("");
  const s =
    settings ??
    ({ diskWarnPct: 20, diskCritPct: 10, commStaleHours: 24, commOfflineHours: 72 } as never);

  const rows = useMemo(
    () =>
      (endpoints ?? []).map((e) => {
        const stale = e.last_seen_at
          ? Date.now() - new Date(e.last_seen_at).getTime() > 7 * 86_400_000
          : true;
        const freshness = !e.last_seen_at
          ? "desconocido"
          : stale
            ? "antiguo"
            : diskState(e.min_free_pct, s as never);
        const comm = commBucket(e.last_seen_at, s as never);
        const uptimeH = e.last_boot_at
          ? (Date.now() - new Date(e.last_boot_at).getTime()) / 3_600_000
          : null;
        return { e, disk: freshness, comm, uptimeH };
      }),
    [endpoints, s],
  );

  const filtered = rows.filter((r) => diskFilter === "all" || r.disk === diskFilter);

  const commDist = useMemo(() => {
    const c: Record<string, number> = {
      reciente: 0,
      atrasado: 0,
      sin_comunicacion: 0,
      nunca: 0,
      desconocido: 0,
    };
    rows.forEach((r) => {
      c[r.comm] = (c[r.comm] ?? 0) + 1;
    });
    return Object.entries(c).map(([name, value]) => ({ name, value }));
  }, [rows]);

  const uptimeDist = useMemo(() => {
    const b = [
      { name: "<24h", value: 0 },
      { name: "1-7d", value: 0 },
      { name: "8-30d", value: 0 },
      { name: ">30d", value: 0 },
      { name: "desconocido", value: 0 },
    ];
    rows.forEach((r) => {
      if (r.uptimeH == null || Number.isNaN(r.uptimeH)) b[4].value++;
      else if (r.uptimeH < 24) b[0].value++;
      else if (r.uptimeH < 168) b[1].value++;
      else if (r.uptimeH < 720) b[2].value++;
      else b[3].value++;
    });
    return b;
  }, [rows]);

  const trendQ = useQuery({
    queryKey: ["endpoint-disk-trend", trendId],
    queryFn: () => endpointService.fetchMeasurements(trendId, "disk"),
    enabled: !!trendId,
    staleTime: 2 * 60_000,
  });

  const trend: TrendPoint[] = useMemo(() => {
    const ms = (trendQ.data ?? []) as {
      measured_at: string;
      payload: Record<string, number | null>;
    }[];
    return ms
      .map((m) => {
        const p = m.payload ?? {};
        const free = typeof p.free_pct === "number" ? p.free_pct : null;
        return {
          t: new Date(m.measured_at).getTime(),
          label: new Date(m.measured_at).toLocaleDateString("es-MX"),
          freePct: free,
        };
      })
      .filter((p) => !Number.isNaN(p.t))
      .sort((a, b) => a.t - b.t);
  }, [trendQ.data]);

  const proj = useMemo(() => {
    const pts = trend
      .filter((p) => p.freePct != null)
      .map((p) => ({ t: p.t, v: p.freePct as number }));
    const fit = linearProjection(pts);
    if (!fit || fit.perDay >= 0 || fit.r2 < 0.5) return null;
    const last = pts[pts.length - 1];
    const daysLeft = (last.v - (s as { diskCritPct: number }).diskCritPct) / Math.abs(fit.perDay);
    if (daysLeft < 0 || daysLeft > 365) return null;
    return { daysLeft: Math.round(daysLeft), r2: fit.r2, n: pts.length };
  }, [trend, s]);

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Salud y rendimiento"
        description="Espacio en disco, comunicación y tiempo activo. Un tiempo activo alto es señal de revisión, no una falla. Umbrales configurables por admin en Reglas."
        actions={
          <>
            <Select
              value={diskFilter}
              onValueChange={setDiskFilter}
              aria-label="Filtrar por estado de disco"
            >
              <SelectTrigger className="w-44">
                <SelectValue placeholder="Disco: todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Disco: todos</SelectItem>
                <SelectItem value="normal">Normal</SelectItem>
                <SelectItem value="advertencia">Advertencia</SelectItem>
                <SelectItem value="critico">Crítico</SelectItem>
                <SelectItem value="antiguo">Antiguo</SelectItem>
                <SelectItem value="desconocido">Desconocido</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                downloadCsv(
                  "salud-endpoints.csv",
                  filtered.map((r) => ({
                    hostname: r.e.hostname,
                    sucursal:
                      (r.e as { business_units?: { name: string } | null }).business_units?.name ??
                      "",
                    disco_min_libre_pct: r.e.min_free_pct ?? "",
                    estado_disco: r.disk,
                    comunicacion: r.comm,
                    ultimo_reporte: r.e.last_seen_at ?? "",
                    ultimo_arranque: r.e.last_boot_at ?? "",
                  })),
                )
              }
              aria-label="Exportar vista filtrada a CSV"
            >
              <Download className="mr-2 h-4 w-4" aria-hidden /> CSV
            </Button>
          </>
        }
      />

      <div className="grid gap-4 md:grid-cols-2">
        <SimpleBarCard
          title="Estado de comunicación"
          hint="Reciente / atrasado / sin comunicación / nunca, según horas configuradas."
          data={commDist}
          to="/endpoints/inventario?comm=offline"
        />
        <SimpleBarCard
          title="Tiempo activo (uptime)"
          hint="Desde el último arranque reportado. No se interpreta como falla."
          data={uptimeDist}
          color="#8b5cf6"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <HardDrive className="h-4 w-4" aria-hidden /> Espacio libre por equipo
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <TableSkeleton />
          ) : filtered.length === 0 ? (
            <EmptyState title="Sin equipos" hint="Ningún equipo coincide con el filtro." />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Equipo</TableHead>
                    <TableHead>Mín. libre</TableHead>
                    <TableHead>Estado disco</TableHead>
                    <TableHead>Comunicación</TableHead>
                    <TableHead>Último arranque</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.slice(0, 100).map((r) => (
                    <TableRow key={r.e.id} className="hover:bg-muted/50">
                      <TableCell>
                        <Link
                          className="font-medium text-primary hover:underline"
                          to={`/endpoints/${r.e.id}`}
                        >
                          {r.e.hostname}
                        </Link>
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {r.e.min_free_pct == null ? "—" : `${Number(r.e.min_free_pct).toFixed(1)}%`}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={DISK_TINT[r.disk]}>
                          {r.disk}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <CommStatusBadge status={r.e.comm_status} />
                      </TableCell>
                      <TableCell className="text-sm">
                        <RelativeTime iso={r.e.last_boot_at} fallback="desconocido" />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <ChartCard
        title="Tendencia de almacenamiento"
        hint="Selecciona un equipo. La proyección de agotamiento solo aparece con ≥5 mediciones en ≥48h y ajuste razonable; es una proyección, no un hecho."
      >
        <div className="mb-3 flex flex-wrap gap-2">
          <Select
            value={trendId}
            onValueChange={setTrendId}
            aria-label="Seleccionar equipo para tendencia"
          >
            <SelectTrigger className="w-64">
              <SelectValue placeholder="Seleccionar equipo…" />
            </SelectTrigger>
            <SelectContent>
              {(endpoints ?? []).slice(0, 200).map((e) => (
                <SelectItem key={e.id} value={e.id}>
                  {e.hostname}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {!trendId ? (
          <EmptyState
            title="Sin equipo seleccionado"
            hint="Elige un equipo para ver su evolución."
          />
        ) : trendQ.isLoading ? (
          <TableSkeleton rows={3} />
        ) : trend.length === 0 ? (
          <EmptyState
            title="Sin historial suficiente"
            hint="Este equipo aún no tiene mediciones de disco. No se genera proyección."
          />
        ) : (
          <>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tickFormatter={(v: number) => `${v}%`} />
                  <Tooltip formatter={(v: number) => [`${v}%`, "Libre"]} />
                  <ReferenceLine
                    y={(s as { diskCritPct: number }).diskCritPct}
                    stroke="#ef4444"
                    strokeDasharray="4 4"
                    label="crítico"
                  />
                  <Line
                    type="monotone"
                    dataKey="freePct"
                    stroke="#0ea5e9"
                    dot={false}
                    connectNulls
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            {proj ? (
              <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">
                Proyección: el espacio podría llegar al umbral crítico en ~{proj.daysLeft} días (n=
                {proj.n}, R²={proj.r2.toFixed(2)}). Proyección estadística, verificar tendencia.
              </p>
            ) : (
              <p className="mt-2 text-xs text-muted-foreground">
                Sin proyección: historial insuficiente o irregular para estimar con confianza.
              </p>
            )}
          </>
        )}
      </ChartCard>
    </div>
  );
}
