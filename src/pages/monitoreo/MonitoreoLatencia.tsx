/**
 * Dashboard de monitoreo de latencia (OpenTelemetry).
 *
 * Acceso exclusivo del rol `owner`. Muestra las peticiones que superaron el
 * umbral de latencia configurado, agrupadas por operación, con la evolución
 * temporal y el detalle de cada evento.
 */

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  Clock,
  Gauge,
  RefreshCw,
  Timer,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { PageHeader, EmptyState, TableSkeleton, RelativeTime } from "@/components/endpoints/endpoint-ui";
import { SimpleBarCard, ChartCard } from "@/components/endpoints/analytics/AnalyticsCards";
import {
  RANGOS_LATENCIA,
  useEstadisticasLatencia,
  usePeticionesLentas,
  type RangoLatencia,
} from "@/hooks/usePeticionesLentas";
import { obtenerConfigTelemetria } from "@/integrations/otel/telemetria";
import type { OrigenPeticionLenta } from "@/integrations/otel/storePeticionesLentas";

const TINT_CRITICO = "border-destructive/30 bg-destructive/10 text-destructive";
const TINT_ALERTA = "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-400";
const TINT_NORMAL = "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400";

function formatoMs(valor: number): string {
  if (!Number.isFinite(valor) || valor <= 0) return "—";
  if (valor >= 10_000) return `${(valor / 1000).toFixed(1)} s`;
  if (valor >= 1000) return `${(valor / 1000).toFixed(2)} s`;
  return `${Math.round(valor)} ms`;
}

function clasePorLatencia(duracionMs: number, umbralMs: number): string {
  if (duracionMs >= umbralMs * 4) return TINT_CRITICO;
  if (duracionMs >= umbralMs * 2) return TINT_ALERTA;
  return TINT_NORMAL;
}

function Indicador({
  titulo,
  valor,
  detalle,
  icono: Icono,
  tono = "text-muted-foreground",
}: {
  titulo: string;
  valor: string;
  detalle?: string;
  icono: typeof Activity;
  tono?: string;
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">{titulo}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{valor}</p>
            {detalle && <p className="mt-1 truncate text-xs text-muted-foreground">{detalle}</p>}
          </div>
          <Icono className={`h-5 w-5 shrink-0 ${tono}`} aria-hidden />
        </div>
      </CardContent>
    </Card>
  );
}

export default function MonitoreoLatencia() {
  const [rango, setRango] = useState<RangoLatencia>("24h");
  const [origen, setOrigen] = useState<OrigenPeticionLenta | "todos">("todos");
  const queryClient = useQueryClient();

  const config = useMemo(() => obtenerConfigTelemetria(), []);
  const { data: stats, isLoading: cargandoStats } = useEstadisticasLatencia(rango, origen);
  const { data: filas, isLoading: cargandoFilas } = usePeticionesLentas(rango, origen);

  const topOperaciones = useMemo(
    () =>
      (stats?.por_operacion ?? []).slice(0, 8).map((op) => ({
        name: op.operation.length > 22 ? `${op.operation.slice(0, 21)}…` : op.operation,
        value: op.total,
        avg_ms: op.avg_ms,
        max_ms: op.max_ms,
      })),
    [stats],
  );

  const serieLatencia = useMemo(
    () =>
      (stats?.por_hora ?? []).map((punto) => ({
        hora: new Date(punto.hora).toLocaleTimeString("es-MX", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        Promedio: punto.avg_ms,
        Máxima: punto.max_ms,
        Peticiones: punto.total,
      })),
    [stats],
  );

  const hayDatos = (stats?.total ?? 0) > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Monitoreo de latencia"
        description={`Peticiones que superaron el umbral de ${config.slowThresholdMs} ms, instrumentadas con OpenTelemetry. El umbral se define con VITE_OTEL_SLOW_THRESHOLD_MS.`}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void queryClient.invalidateQueries({ queryKey: ["monitoreo", "latencia"] });
            }}
          >
            <RefreshCw className="mr-2 h-4 w-4" aria-hidden />
            Actualizar
          </Button>
        }
      />

      {/* Filtros */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground" htmlFor="filtro-rango">
            Periodo
          </label>
          <Select value={rango} onValueChange={(valor) => setRango(valor as RangoLatencia)}>
            <SelectTrigger id="filtro-rango" className="w-[190px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RANGOS_LATENCIA.map((opcion) => (
                <SelectItem key={opcion.valor} value={opcion.valor}>
                  {opcion.etiqueta}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground" htmlFor="filtro-origen">
            Origen
          </label>
          <Select
            value={origen}
            onValueChange={(valor) => setOrigen(valor as OrigenPeticionLenta | "todos")}
          >
            <SelectTrigger id="filtro-origen" className="w-[190px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos los orígenes</SelectItem>
              <SelectItem value="frontend">Navegador</SelectItem>
              <SelectItem value="edge_function">Edge Functions</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Badge variant="outline" className="h-9 px-3">
          <Activity className="mr-1.5 h-3.5 w-3.5" aria-hidden />
          {config.otlpTracesUrl ? "Exportador OTLP activo" : "Exportador OTLP inactivo"}
        </Badge>
      </div>

      {/* Indicadores */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador
          titulo="Peticiones lentas"
          valor={String(stats?.total ?? 0)}
          detalle={`Periodo seleccionado · ${stats?.errores ?? 0} con error`}
          icono={Activity}
        />
        <Indicador
          titulo="Latencia promedio"
          valor={formatoMs(stats?.avg_ms ?? 0)}
          detalle={`Mediana p50: ${formatoMs(stats?.p50_ms ?? 0)}`}
          icono={Clock}
        />
        <Indicador
          titulo="Latencia p95"
          valor={formatoMs(stats?.p95_ms ?? 0)}
          detalle="95 % de las peticiones lentas por debajo de este valor"
          icono={TrendingUp}
          tono={stats && stats.p95_ms > config.slowThresholdMs * 3 ? "text-destructive" : undefined}
        />
        <Indicador
          titulo="Latencia máxima"
          valor={formatoMs(stats?.max_ms ?? 0)}
          detalle={`Umbral activo: ${config.slowThresholdMs} ms`}
          icono={Timer}
          tono={stats && stats.max_ms > config.slowThresholdMs * 10 ? "text-destructive" : undefined}
        />
      </div>

      {/* Gráficas */}
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Evolución de la latencia"
          hint="Promedio y máxima por hora para las peticiones que superaron el umbral."
        >
          {cargandoStats ? (
            <div className="h-64" />
          ) : serieLatencia.length === 0 ? (
            <EmptyState
              title="Sin peticiones lentas en el periodo"
              hint="Cuando una operación supere el umbral de latencia aparecerá aquí."
            />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={serieLatencia}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="hora" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v: number) => `${v} ms`} />
                  <Tooltip
                    formatter={(valor: number, nombre: string) => [
                      formatoMs(valor),
                      nombre === "Promedio" ? "Promedio" : "Máxima",
                    ]}
                  />
                  <Line
                    type="monotone"
                    dataKey="Promedio"
                    stroke="#0ea5e9"
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="Máxima"
                    stroke="#ef4444"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>

        <SimpleBarCard
          title="Operaciones con más peticiones lentas"
          hint="Número de eventos por operación (tabla, RPC o Edge Function)."
          data={topOperaciones}
          color="#f59e0b"
        />
      </div>

      {/* Detalle */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
          <div>
            <CardTitle className="text-base">Detalle de peticiones lentas</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Últimos eventos registrados, ordenados del más reciente al más antiguo.
            </p>
          </div>
          {stats && stats.total > 0 && (
            <Badge variant="outline" className="gap-1.5">
              <Gauge className="h-3.5 w-3.5" aria-hidden />
              {stats.total} eventos
            </Badge>
          )}
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {cargandoFilas ? (
            <TableSkeleton rows={8} />
          ) : !filas || filas.length === 0 ? (
            <EmptyState
              title="Sin peticiones lentas registradas"
              hint="No hay eventos que superen el umbral de latencia en el periodo seleccionado."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Operación</TableHead>
                  <TableHead className="text-right">Duración</TableHead>
                  <TableHead className="text-right">Estado</TableHead>
                  <TableHead>Origen</TableHead>
                  <TableHead>Ruta</TableHead>
                  <TableHead className="text-right">Cuándo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filas.map((fila) => (
                  <TableRow key={fila.id}>
                    <TableCell className="font-mono text-xs">{fila.operation}</TableCell>
                    <TableCell className="text-right">
                      <Badge
                        variant="outline"
                        className={clasePorLatencia(fila.duration_ms, fila.threshold_ms)}
                      >
                        {formatoMs(fila.duration_ms)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-xs text-muted-foreground">
                      {fila.http_status_code ?? "—"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {fila.source === "edge_function" ? "Edge Function" : "Navegador"}
                    </TableCell>
                    <TableCell className="max-w-[220px] truncate text-xs text-muted-foreground">
                      {fila.route ?? "—"}
                    </TableCell>
                    <TableCell className="text-right text-xs text-muted-foreground">
                      <RelativeTime iso={fila.created_at} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {!hayDatos && !cargandoStats && (
        <div className="flex items-start gap-2 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <p>
            La instrumentación sólo registra peticiones cuando el navegador está abierto y hay
            actividad real. Si esperabas eventos, revisa que la variable{" "}
            <code className="text-xs">VITE_OTEL_ENABLED</code> no esté en{" "}
            <code className="text-xs">false</code> y que el umbral (
            {config.slowThresholdMs} ms) sea el adecuado para las consultas más lentas.
          </p>
        </div>
      )}
    </div>
  );
}
