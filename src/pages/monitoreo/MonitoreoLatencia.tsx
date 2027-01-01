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
  EyeOff,
  Gauge,
  RefreshCw,
  Timer,
  TrendingUp,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipProps,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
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
import { ChartCard } from "@/components/endpoints/analytics/AnalyticsCards";
import { InfoTooltip } from "@/components/intelligence-dashboard/InfoTooltip";
import {
  RANGOS_LATENCIA,
  useEstadisticasLatencia,
  usePeticionesLentas,
  type RangoLatencia,
} from "@/hooks/usePeticionesLentas";
import { obtenerConfigTelemetria } from "@/integrations/otel/telemetria";
import { esTelemetriaTercera } from "@/integrations/otel/operacion";
import type { OrigenPeticionLenta } from "@/integrations/otel/storePeticionesLentas";
import { calcularEstadisticasLatencias } from "@/services/slowRequestService";

const TINT_CRITICO = "border-destructive/30 bg-destructive/10 text-destructive";
const TINT_ALERTA = "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-400";
const TINT_NORMAL = "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400";

const CARD_OSCURA = "border-white/[0.06] bg-[#131722] text-slate-100 shadow-none";
const SELECT_CONTENT = "border-white/10 bg-[#171C2A] text-slate-200";
const SELECT_ITEM =
  "text-xs text-slate-300 focus:bg-white/[0.08] focus:text-slate-100 data-[highlighted]:bg-white/[0.08] data-[highlighted]:text-slate-100";
const SELECT_TRIGGER =
  "h-9 border-white/10 bg-white/[0.04] text-xs text-slate-200 tabular-nums hover:bg-white/[0.06] focus:ring-indigo-500/30";

const LIMITE_FILAS_TABLA = 50;
/** Muestras máximas para recalcular KPIs al excluir telemetría de terceros. */
const LIMITE_MUESTRA_ESTADISTICAS = 5000;

const COLOR_PROMEDIO = "#6366F1";
const COLOR_MAXIMA = "#F59E0B";
const COLOR_REJILLA = "rgba(255,255,255,0.06)";
const COLOR_EJE = "#94a3b8";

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

function TooltipLatencia({ active, payload, label }: TooltipProps<number, string>) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="rounded-xl border border-white/10 bg-[#131722] px-3 py-2 text-xs text-slate-200 shadow-xl">
      <p className="mb-1 font-medium text-slate-300 tabular-nums">{label}</p>
      <div className="space-y-1">
        {payload.map((entrada) => (
          <div
            key={String(entrada.dataKey ?? entrada.name)}
            className="flex items-center justify-between gap-4"
          >
            <span className="flex items-center gap-1.5">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: entrada.color }}
                aria-hidden
              />
              {entrada.name}
            </span>
            <span className="font-medium tabular-nums">
              {formatoMs(Number(entrada.value ?? 0))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function OperacionesLentas({
  items,
}: {
  items: { operation: string; total: number }[];
}) {
  if (items.length === 0) {
    return (
      <EmptyState
        title="Sin operaciones lentas"
        hint="Cuando una operación supere el umbral aparecerá en este ranking."
      />
    );
  }

  const maximo = Math.max(...items.map((item) => item.total), 1);

  return (
    <div className="space-y-3.5">
      {items.map((item) => {
        const porcentaje = Math.min(Math.max((item.total / maximo) * 100, 0), 100);
        return (
          <div key={item.operation}>
            <div className="mb-1.5 flex items-start justify-between gap-3">
              <span className="min-w-0 flex-1 break-words text-xs text-slate-200">
                {item.operation}
              </span>
              <span className="shrink-0 text-xs font-medium text-slate-200 tabular-nums">
                {item.total}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className="h-full rounded-full bg-indigo-500 transition-all"
                style={{ width: `${porcentaje}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Indicador({
  titulo,
  valor,
  detalle,
  icono: Icono,
  tono = "text-slate-400",
}: {
  titulo: string;
  valor: string;
  detalle?: string;
  icono: typeof Activity;
  tono?: string;
}) {
  return (
    <Card className={CARD_OSCURA}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="type-meta">{titulo}</p>
            <p className="mt-1 text-2xl font-bold text-slate-100 tabular-nums">{valor}</p>
            {detalle && <p className="type-meta mt-1 truncate">{detalle}</p>}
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
  const [ocultarTerceros, setOcultarTerceros] = useState(true);
  const queryClient = useQueryClient();

  const config = useMemo(() => obtenerConfigTelemetria(), []);
  const { data: statsRpc, isLoading: cargandoStats } = useEstadisticasLatencia(rango, origen);
  const { data: filasCrudas, isLoading: cargandoFilas } = usePeticionesLentas(
    rango,
    origen,
    LIMITE_MUESTRA_ESTADISTICAS,
  );

  const filasSinTerceros = useMemo(
    () =>
      (filasCrudas ?? []).filter(
        (fila) => !esTelemetriaTercera(fila.http_url, fila.operation),
      ),
    [filasCrudas],
  );

  const stats = useMemo(
    () =>
      ocultarTerceros
        ? calcularEstadisticasLatencias(filasSinTerceros)
        : statsRpc,
    [ocultarTerceros, filasSinTerceros, statsRpc],
  );

  const filas = useMemo(() => {
    const base = ocultarTerceros ? filasSinTerceros : (filasCrudas ?? []);
    return base.slice(0, LIMITE_FILAS_TABLA);
  }, [ocultarTerceros, filasCrudas, filasSinTerceros]);

  const cargandoMetricas = ocultarTerceros ? cargandoFilas : cargandoStats;

  const topOperaciones = useMemo(
    () => (stats?.por_operacion ?? []).slice(0, 8),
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
        titleAccessory={
          <InfoTooltip label="Acerca del umbral de latencia">
            <p className="font-medium text-slate-200">Umbral de peticiones lentas</p>
            <p>
              El umbral se define con la variable de entorno{" "}
              <code className="text-[11px] text-indigo-300">VITE_OTEL_SLOW_THRESHOLD_MS</code>.
              Valor activo:{" "}
              <span className="tabular-nums">{config.slowThresholdMs} ms</span>.
            </p>
          </InfoTooltip>
        }
        description={`Peticiones que superaron el umbral de ${config.slowThresholdMs} ms, instrumentadas con OpenTelemetry.`}
      />

      {/* Barra de control */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.06] bg-[#131722] p-2 lg:flex-nowrap">
        <Select value={rango} onValueChange={(valor) => setRango(valor as RangoLatencia)}>
          <SelectTrigger
            id="filtro-rango"
            aria-label="Periodo"
            className={`${SELECT_TRIGGER} w-[150px]`}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent className={SELECT_CONTENT}>
            {RANGOS_LATENCIA.map((opcion) => (
              <SelectItem key={opcion.valor} value={opcion.valor} className={SELECT_ITEM}>
                {opcion.etiqueta}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={origen}
          onValueChange={(valor) => setOrigen(valor as OrigenPeticionLenta | "todos")}
        >
          <SelectTrigger
            id="filtro-origen"
            aria-label="Origen"
            className={`${SELECT_TRIGGER} w-[170px]`}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent className={SELECT_CONTENT}>
            <SelectItem value="todos" className={SELECT_ITEM}>
              Todos los orígenes
            </SelectItem>
            <SelectItem value="frontend" className={SELECT_ITEM}>
              Navegador
            </SelectItem>
            <SelectItem value="edge_function" className={SELECT_ITEM}>
              Edge Functions
            </SelectItem>
          </SelectContent>
        </Select>

        <label
          htmlFor="filtro-ocultar-terceros"
          className="flex h-9 cursor-pointer select-none items-center gap-2 rounded-md border border-white/10 bg-white/[0.04] px-3 text-xs text-slate-300 transition-colors hover:bg-white/[0.06]"
        >
          <Switch
            id="filtro-ocultar-terceros"
            checked={ocultarTerceros}
            onCheckedChange={setOcultarTerceros}
            className="data-[state=checked]:bg-indigo-500"
          />
          <EyeOff className="h-3.5 w-3.5 text-slate-400" aria-hidden />
          Ocultar terceros
        </label>

        <Badge
          variant="outline"
          className="h-9 border-white/10 bg-white/[0.04] px-3 text-xs text-slate-300 tabular-nums"
        >
          <Activity className="mr-1.5 h-3.5 w-3.5" aria-hidden />
          {config.otlpTracesUrl ? "Exportador OTLP activo" : "Exportador OTLP inactivo"}
        </Badge>

        <Button
          variant="outline"
          size="sm"
          className="ml-auto h-9 border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/[0.08] hover:text-slate-100"
          onClick={() => {
            void queryClient.invalidateQueries({ queryKey: ["monitoreo", "latencia"] });
          }}
        >
          <RefreshCw className="mr-2 h-4 w-4" aria-hidden />
          Actualizar
        </Button>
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
          className={CARD_OSCURA}
        >
          {cargandoMetricas ? (
            <div className="h-64" />
          ) : serieLatencia.length === 0 ? (
            <EmptyState
              title="Sin peticiones lentas en el periodo"
              hint="Cuando una operación supere el umbral de latencia aparecerá aquí."
            />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={serieLatencia} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={COLOR_REJILLA} />
                  <XAxis
                    dataKey="hora"
                    tick={{ fontSize: 11, fill: COLOR_EJE }}
                    stroke={COLOR_REJILLA}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: COLOR_EJE }}
                    stroke={COLOR_REJILLA}
                    tickFormatter={(v: number) => `${v} ms`}
                  />
                  <Tooltip
                    content={<TooltipLatencia />}
                    cursor={{ stroke: "rgba(255,255,255,0.12)" }}
                  />
                  <Line
                    type="monotone"
                    dataKey="Promedio"
                    stroke={COLOR_PROMEDIO}
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="Máxima"
                    stroke={COLOR_MAXIMA}
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>

        <ChartCard
          title="Operaciones con más peticiones lentas"
          hint="Número de eventos por operación (tabla, RPC o Edge Function)."
          className={CARD_OSCURA}
        >
          {cargandoMetricas ? (
            <div className="h-64" />
          ) : (
            <OperacionesLentas items={topOperaciones} />
          )}
        </ChartCard>
      </div>

      {/* Detalle */}
      <Card className={CARD_OSCURA}>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
          <div>
            <CardTitle className="text-base">Detalle de peticiones lentas</CardTitle>
            <p className="type-meta mt-0.5">
              Últimos eventos registrados, ordenados del más reciente al más antiguo.
            </p>
          </div>
          {stats && stats.total > 0 && (
            <Badge variant="outline" className="gap-1.5 tabular-nums">
              <Gauge className="h-3.5 w-3.5" aria-hidden />
              {stats.total} eventos
            </Badge>
          )}
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {cargandoFilas ? (
            <TableSkeleton rows={8} />
          ) : filas.length === 0 ? (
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
                    <TableCell className="type-data">{fila.operation}</TableCell>
                    <TableCell className="text-right">
                      <Badge
                        variant="outline"
                        className={`${clasePorLatencia(fila.duration_ms, fila.threshold_ms)} tabular-nums`}
                      >
                        {formatoMs(fila.duration_ms)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right text-xs text-muted-foreground tabular-nums">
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

      {!hayDatos && !cargandoMetricas && (
        <div className="flex items-start gap-2 rounded-lg border border-dashed border-white/[0.08] p-4 text-sm text-slate-400">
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
