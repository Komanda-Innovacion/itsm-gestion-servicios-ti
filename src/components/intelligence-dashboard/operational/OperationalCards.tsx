import { useId, useMemo } from "react";
import { useReducedMotion } from "framer-motion";
import { ArrowRight, BarChart3, Boxes } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cn } from "@/lib/utils";
import { InfoTooltip } from "../InfoTooltip";
import { OperationalDelta } from "./OperationalDelta";
import { formatearEntero, formatearPorcentaje } from "../intelligenceFormat";

export interface EquipmentTypeItem {
  name: string;
  value: number;
}

export interface EquipmentUnitItem {
  name: string;
  value: number;
}

export interface MonthlyPurchasePoint {
  name: string;
  compras: number;
  mes: string;
}

const TONOS_UNIDAD = ["#818CF8", "#6366F1", "#A5B4FC", "#4F46E5", "#C7D2FE", "#4338CA"];

function SkeletonFilas({ filas = 4 }: { filas?: number }) {
  return (
    <div className="space-y-4" aria-hidden="true">
      {Array.from({ length: filas }).map((_, indice) => (
        <div key={indice} className="space-y-2.5">
          <div className="flex justify-between gap-3">
            <div className="h-3 w-28 animate-pulse rounded bg-white/[0.05]" />
            <div className="h-3 w-14 animate-pulse rounded bg-white/[0.05]" />
          </div>
          <div className="h-1.5 w-full animate-pulse rounded-full bg-white/[0.06]" />
        </div>
      ))}
    </div>
  );
}

interface EquipmentTypeCardProps {
  items: EquipmentTypeItem[];
  totalAssets: number;
  isLoading: boolean;
  className?: string;
}

export function EquipmentTypeCard({
  items,
  totalAssets,
  isLoading,
  className,
}: EquipmentTypeCardProps) {
  const ordenados = useMemo(
    () => [...items].sort((a, b) => b.value - a.value),
    [items],
  );
  const total = totalAssets > 0 ? totalAssets : ordenados.reduce((suma, item) => suma + item.value, 0);

  return (
    <article className={cn("ki-card flex min-w-0 flex-col p-5", className)}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1.5">
          <h3 className="text-sm font-medium text-slate-200">Equipos por tipo</h3>
          <InfoTooltip label="Explicar equipos por tipo">
            <p className="font-medium text-slate-100">Equipos por tipo</p>
            <p>
              Activos con estado Activo agrupados por tipo de equipo. El porcentaje se calcula
              sobre el total de equipos del inventario.
            </p>
          </InfoTooltip>
        </div>
        {!isLoading && (
          <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
            {formatearEntero(totalAssets)} total
          </span>
        )}
      </div>

      <div className="mt-5 flex-1">
        {isLoading ? (
          <SkeletonFilas />
        ) : ordenados.length === 0 ? (
          <div className="flex h-[180px] flex-col items-center justify-center gap-2 text-center">
            <Boxes className="h-5 w-5 text-slate-500" aria-hidden="true" />
            <p className="text-sm text-slate-300">Sin equipos activos</p>
          </div>
        ) : (
          <div className="space-y-4">
            {ordenados.map((item) => {
              const share = total > 0 ? (item.value / total) * 100 : 0;
              return (
                <div key={item.name}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-xs text-slate-300" title={item.name}>
                      {item.name}
                    </span>
                    <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
                      <span className="font-medium text-slate-100">
                        {formatearEntero(item.value)}
                      </span>
                      <span aria-hidden="true"> · </span>
                      {formatearPorcentaje(share)}
                    </span>
                  </div>
                  <div
                    className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]"
                    role="img"
                    aria-label={`${item.name}: ${item.value} equipos, ${formatearPorcentaje(share)}`}
                  >
                    <div
                      className="h-full rounded-full bg-[#818CF8]"
                      style={{ width: `${Math.min(100, share)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </article>
  );
}

interface EquipmentUnitCardProps {
  items: EquipmentUnitItem[];
  isLoading: boolean;
  className?: string;
}

export function EquipmentUnitCard({ items, isLoading, className }: EquipmentUnitCardProps) {
  const ordenados = useMemo(() => [...items].sort((a, b) => b.value - a.value), [items]);
  const total = ordenados.reduce((suma, item) => suma + item.value, 0);

  return (
    <article className={cn("ki-card flex min-w-0 flex-col p-5", className)}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1.5">
          <h3 className="text-sm font-medium text-slate-200">Equipos por unidad de negocio</h3>
          <InfoTooltip label="Explicar equipos por unidad de negocio">
            <p className="font-medium text-slate-100">Equipos por unidad de negocio</p>
            <p>
              Distribución de activos activos entre unidades de negocio. Las unidades sin equipos
              activos no se muestran.
            </p>
          </InfoTooltip>
        </div>
        {!isLoading && (
          <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
            {formatearEntero(total)} activos
          </span>
        )}
      </div>

      <div className="mt-5 flex-1">
        {isLoading ? (
          <SkeletonFilas filas={5} />
        ) : ordenados.length === 0 ? (
          <div className="flex h-[180px] flex-col items-center justify-center gap-2 text-center">
            <Boxes className="h-5 w-5 text-slate-500" aria-hidden="true" />
            <p className="text-sm text-slate-300">Sin equipos asignados</p>
          </div>
        ) : (
          <>
            <div
              className="flex h-2.5 w-full gap-[2px] overflow-hidden rounded-full bg-white/[0.06]"
              role="img"
              aria-label={`Distribución de ${total} activos entre ${ordenados.length} unidades de negocio`}
            >
              {ordenados.map((item, indice) => {
                const share = total > 0 ? (item.value / total) * 100 : 0;
                return (
                  <span
                    key={item.name}
                    className="h-full first:rounded-l-full last:rounded-r-full"
                    style={{
                      width: `${share}%`,
                      backgroundColor: TONOS_UNIDAD[indice % TONOS_UNIDAD.length],
                    }}
                    title={`${item.name}: ${item.value} (${formatearPorcentaje(share)})`}
                  />
                );
              })}
            </div>
            <ul className="mt-4 divide-y divide-white/[0.05]">
              {ordenados.map((item, indice) => {
                const share = total > 0 ? (item.value / total) * 100 : 0;
                return (
                  <li
                    key={item.name}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs"
                  >
                    <span className="flex min-w-0 items-center gap-2 text-slate-300">
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: TONOS_UNIDAD[indice % TONOS_UNIDAD.length] }}
                        aria-hidden="true"
                      />
                      <span className="truncate" title={item.name}>
                        {item.name}
                      </span>
                    </span>
                    <span className="shrink-0 text-slate-400 tabular-nums">
                      <span className="font-medium text-slate-100">{formatearEntero(item.value)}</span>
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      {formatearPorcentaje(share)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </article>
  );
}

interface PurchaseTrendCardProps {
  data: MonthlyPurchasePoint[];
  isLoading: boolean;
  className?: string;
}

interface PurchaseTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: MonthlyPurchasePoint }>;
}

function PurchaseTooltip({ active, payload }: PurchaseTooltipProps) {
  const punto = payload?.[0]?.payload;
  if (!active || !punto) return null;
  return (
    <div className="rounded-xl border border-white/10 bg-[#171C2A] px-3 py-2.5 text-xs shadow-2xl shadow-black/40">
      <p className="font-medium capitalize text-slate-100">{punto.mes || punto.name}</p>
      <p className="mt-1 text-slate-400 tabular-nums">
        Compras:{" "}
        <span className="font-semibold text-slate-50">{formatearEntero(punto.compras)}</span>
      </p>
    </div>
  );
}

export function PurchaseTrendCard({ data, isLoading, className }: PurchaseTrendCardProps) {
  const reduceMotion = useReducedMotion();
  const idGradiente = `ki-purchase-${useId().replace(/:/g, "")}`;

  const cambio = useMemo(() => {
    if (data.length < 2) return null;
    const actual = data[data.length - 1].compras;
    const anterior = data[data.length - 2].compras;
    if (anterior === 0) return actual > 0 ? 100 : 0;
    return ((actual - anterior) / anterior) * 100;
  }, [data]);

  return (
    <article className={cn("ki-card flex min-w-0 flex-col p-5", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1.5">
          <h3 className="text-sm font-medium text-slate-200">Tendencia de compras</h3>
          <InfoTooltip label="Explicar tendencia de compras">
            <p className="font-medium text-slate-100">Tendencia de compras</p>
            <p>
              Número de compras registradas por mes dentro del rango de fechas seleccionado. La
              variación compara el último mes visible contra el anterior.
            </p>
          </InfoTooltip>
        </div>
        <OperationalDelta change={cambio} />
      </div>

      <div className="mt-4 min-h-[260px] flex-1">
        {isLoading ? (
          <div className="h-[260px] w-full animate-pulse rounded-xl bg-white/[0.03]" aria-hidden="true" />
        ) : data.length < 2 ? (
          <div className="flex h-[260px] flex-col items-center justify-center gap-2 text-center">
            <BarChart3 className="h-5 w-5 text-slate-500" aria-hidden="true" />
            <p className="text-sm text-slate-300">Sin histórico suficiente</p>
            <p className="text-xs text-slate-400">Se necesitan al menos 2 meses con datos.</p>
          </div>
        ) : (
          <div
            className="h-[260px] w-full"
            role="img"
            aria-label={`Tendencia de compras mensuales en ${data.length} meses`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{ top: 12, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id={idGradiente} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#818CF8" stopOpacity={0.26} />
                    <stop offset="100%" stopColor="#818CF8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  vertical={false}
                  stroke="rgba(255,255,255,0.05)"
                  strokeDasharray="3 6"
                />
                <XAxis
                  dataKey="name"
                  tick={{ fill: "#94A3B8", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  dy={8}
                  minTickGap={20}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "#94A3B8", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  width={44}
                />
                <Tooltip
                  content={<PurchaseTooltip />}
                  cursor={{ stroke: "rgba(255,255,255,0.12)", strokeWidth: 1 }}
                />
                <Area
                  type="monotone"
                  dataKey="compras"
                  stroke="#818CF8"
                  strokeWidth={2.2}
                  fill={`url(#${idGradiente})`}
                  dot={false}
                  activeDot={{ r: 4, fill: "#A5B4FC", stroke: "#0B0E14", strokeWidth: 2 }}
                  isAnimationActive={!reduceMotion}
                  animationDuration={450}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </article>
  );
}

interface AnalysisCTAProps {
  categorias: Array<{ etiqueta: string }>;
  onNavigate: () => void;
}

export function AnalysisCTA({ categorias, onNavigate }: AnalysisCTAProps) {
  return (
    <article className="ki-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-2">
        <h3 className="text-sm font-medium text-slate-200">Análisis detallado</h3>
        <div className="flex flex-wrap gap-1.5">
          {categorias.map((categoria) => (
            <span
              key={categoria.etiqueta}
              className="rounded-md bg-white/[0.05] px-2 py-1 text-[11px] text-slate-300"
            >
              {categoria.etiqueta}
            </span>
          ))}
        </div>
      </div>
      <button
        type="button"
        onClick={onNavigate}
        className="ki-focus-ring inline-flex h-9 shrink-0 items-center justify-center gap-2 self-start rounded-lg border border-[#6366F1]/40 bg-[#6366F1]/10 px-3 text-xs font-medium text-indigo-100 transition-colors hover:bg-[#6366F1]/15 sm:self-auto"
      >
        Ver análisis
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </article>
  );
}
