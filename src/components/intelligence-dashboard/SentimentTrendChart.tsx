import { useMemo } from "react";
import { useReducedMotion } from "framer-motion";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { Activity, RotateCw } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { CustomerExperienceTrendPoint } from "@/types/customerExperience";
import { InfoTooltip } from "./InfoTooltip";
import { formatearEntero, formatearPorcentaje } from "./intelligenceFormat";

interface Props {
  trends: CustomerExperienceTrendPoint[];
  isLoading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  slaResponseRate?: number | null;
  slaResolutionRate?: number | null;
  slaLoading?: boolean;
}

interface PuntoGrafica {
  etiqueta: string;
  fechaLarga: string;
  timestamp: number;
  score: number;
  analizadas: number;
  positivas: number;
  negativas: number;
  frustracion: number;
}

/** Referencia visual de experiencia; no proviene del backend. */
const REFERENCIA_SENTIMIENTO = 70;

function TrendTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: PuntoGrafica }>;
}) {
  const punto = payload?.[0]?.payload;
  if (!active || !punto) return null;
  return (
    <div className="rounded-xl border border-white/10 bg-[#171C2A] px-3 py-2.5 text-xs shadow-2xl shadow-black/40">
      <p className="font-medium capitalize text-slate-100">{punto.fechaLarga}</p>
      <p className="mt-1.5 text-slate-400 tabular-nums">
        Score <span className="font-semibold text-slate-50">{punto.score.toFixed(1)}</span>/100
      </p>
      <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
        {formatearEntero(punto.analizadas)} analizadas · {formatearEntero(punto.positivas)} pos. ·{" "}
        {formatearEntero(punto.negativas)} neg.
      </p>
      <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
        Frustración alta: {formatearEntero(punto.frustracion)}
      </p>
    </div>
  );
}

export function SentimentTrendChart({
  trends,
  isLoading = false,
  error,
  onRetry,
  slaResponseRate,
  slaResolutionRate,
  slaLoading = false,
}: Props) {
  const reduceMotion = useReducedMotion();

  const puntos = useMemo<PuntoGrafica[]>(() => {
    return trends
      .filter(
        (punto) =>
          Number.isFinite(punto.analyzed_customer) &&
          punto.analyzed_customer > 0 &&
          typeof punto.avg_sentiment_score === "number" &&
          Number.isFinite(punto.avg_sentiment_score),
      )
      .map((punto) => {
        let etiqueta = punto.bucket;
        let fechaLarga = punto.bucket;
        let timestamp = 0;
        try {
          const fecha = parseISO(punto.bucket);
          timestamp = fecha.getTime();
          etiqueta = format(fecha, "d MMM", { locale: es });
          fechaLarga = format(fecha, "EEEE d MMM", { locale: es });
        } catch {
          // Se conserva el bucket original si no es una fecha ISO válida.
        }
        return {
          etiqueta,
          fechaLarga,
          timestamp,
          score: punto.avg_sentiment_score as number,
          analizadas: punto.analyzed_customer,
          positivas: punto.positive,
          negativas: punto.negative,
          frustracion: punto.high_frustration,
        };
      })
      .sort((a, b) => a.timestamp - b.timestamp);
  }, [trends]);

  const haySerie = puntos.length >= 3;
  const hayError = Boolean(error) && puntos.length === 0;
  const puntosProgreso = Math.min(puntos.length, 3);

  return (
    <article className="ki-card flex min-w-0 lg:h-full flex-col p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1.5">
          <h3 className="text-sm font-medium text-slate-200">Tendencia y SLA</h3>
          <InfoTooltip label="Explicar tendencia y SLA">
            <p className="font-medium text-slate-100">Tendencia de experiencia y SLA</p>
            <p>
              Score promedio diario (0–100) de mensajes de cliente analizados. La línea punteada en{" "}
              {REFERENCIA_SENTIMIENTO} es una referencia visual del objetivo, no un dato del
              backend.
            </p>
            <p>
              La serie se muestra a partir de 3 días con análisis. El SLA corresponde al periodo
              completo y no tiene serie diaria disponible.
            </p>
          </InfoTooltip>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400 tabular-nums">
          <span>
            SLA resp.{" "}
            <span className="font-medium text-slate-200">
              {slaLoading ? "—" : formatearPorcentaje(slaResponseRate)}
            </span>
          </span>
          <span className="h-3 w-px bg-white/[0.08]" aria-hidden="true" />
          <span>
            Resolución{" "}
            <span className="font-medium text-slate-200">
              {slaLoading ? "—" : formatearPorcentaje(slaResolutionRate)}
            </span>
          </span>
        </div>
      </div>

      <div className="mt-4 min-h-[288px] flex-1">
        {isLoading ? (
          <div className="flex h-[288px] flex-col justify-end gap-2" aria-hidden="true">
            <div className="h-full w-full animate-pulse rounded-xl bg-white/[0.03]" />
          </div>
        ) : hayError ? (
          <div className="flex h-[288px] flex-col items-center justify-center gap-2 text-center">
            <p className="text-sm text-slate-300">No se pudo cargar la tendencia</p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="ki-focus-ring inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-indigo-300 hover:bg-white/[0.05]"
              >
                <RotateCw className="h-3 w-3" aria-hidden="true" />
                Reintentar
              </button>
            )}
          </div>
        ) : !haySerie ? (
          <div className="flex h-[288px] flex-col items-center justify-center gap-3 text-center">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.04]">
              <Activity className="h-4 w-4 text-slate-400" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-200">Recopilando datos</p>
              <p className="mt-1 text-xs text-slate-400 tabular-nums">
                {puntosProgreso} de 3 días con análisis
              </p>
            </div>
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {[0, 1, 2].map((indice) => (
                <span
                  key={indice}
                  className={`h-1.5 w-8 rounded-full ${
                    indice < puntosProgreso ? "bg-[#818CF8]" : "bg-white/[0.07]"
                  }`}
                />
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="h-[288px] w-full" role="img" aria-label={`Tendencia del score promedio de sentimiento en ${puntos.length} días con análisis`}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={puntos} margin={{ top: 12, right: 8, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="ki-sentiment-area" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#818CF8" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#818CF8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    vertical={false}
                    stroke="rgba(255,255,255,0.05)"
                    strokeDasharray="3 6"
                  />
                  <XAxis
                    dataKey="etiqueta"
                    tick={{ fill: "#94A3B8", fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={28}
                    interval="preserveStartEnd"
                    dy={8}
                  />
                  <YAxis
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    tick={{ fill: "#94A3B8", fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    width={44}
                  />
                  <ReferenceLine
                    y={REFERENCIA_SENTIMIENTO}
                    stroke="#64748B"
                    strokeDasharray="4 5"
                    label={{
                      value: `Referencia ${REFERENCIA_SENTIMIENTO}`,
                      position: "insideTopRight",
                      fill: "#94A3B8",
                      fontSize: 10,
                    }}
                  />
                  <Tooltip
                    content={<TrendTooltip />}
                    cursor={{ stroke: "rgba(255,255,255,0.12)", strokeWidth: 1 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    stroke="#818CF8"
                    strokeWidth={2.2}
                    fill="url(#ki-sentiment-area)"
                    dot={false}
                    activeDot={{ r: 4, fill: "#A5B4FC", stroke: "#0B0E14", strokeWidth: 2 }}
                    isAnimationActive={!reduceMotion}
                    animationDuration={450}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <p className="sr-only">
              Score promedio de sentimiento por día. Línea de referencia visual en{" "}
              {REFERENCIA_SENTIMIENTO} sobre 100.
            </p>
          </>
        )}
      </div>
    </article>
  );
}
