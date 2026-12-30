import { MessageSquare, RotateCw } from "lucide-react";
import { SENTIMENT_LABEL, type SentimentIA } from "@/types/customerExperience";
import { cn } from "@/lib/utils";
import { InfoTooltip } from "./InfoTooltip";
import { formatearEntero, formatearPorcentaje } from "./intelligenceFormat";

interface Props {
  distribution: Record<SentimentIA, number>;
  percentages: Record<SentimentIA, number | null>;
  analyzed: number;
  eligible: number;
  coveragePct: number | null;
  avgSentimentScore: number | null;
  frustrationIndex: number | null;
  highFrustration: number;
  isLoading?: boolean;
  error?: unknown;
  onRetry?: () => void;
}

const ORDEN: SentimentIA[] = ["positive", "neutral", "negative", "mixed", "undetermined"];

const COLOR: Record<SentimentIA, string> = {
  positive: "#34D399",
  neutral: "#64748B",
  negative: "#F87171",
  mixed: "#818CF8",
  undetermined: "#475569",
};

export function SentimentDistribution({
  distribution,
  percentages,
  analyzed,
  eligible,
  coveragePct,
  avgSentimentScore,
  frustrationIndex,
  highFrustration,
  isLoading = false,
  error,
  onRetry,
}: Props) {
  const total = ORDEN.reduce((suma, clave) => suma + (distribution[clave] ?? 0), 0);
  const base = analyzed > 0 ? analyzed : total;
  const hayError = Boolean(error) && analyzed === 0;

  return (
    <article className="ki-card flex min-w-0 flex-col p-5 lg:h-full">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1.5">
          <h3 className="text-sm font-medium text-slate-200">Sentimiento del cliente</h3>
          <InfoTooltip label="Explicar distribución de sentimiento">
            <p className="font-medium text-slate-100">Sentimiento del cliente</p>
            <p>
              Mensajes auténticos de cliente con análisis de sentimiento en el periodo. Los
              porcentajes se calculan sobre el total analizado.
            </p>
            {base > 0 && (
              <p>
                Cobertura: {formatearEntero(analyzed)} de {formatearEntero(eligible)} elegibles (
                {formatearPorcentaje(coveragePct)}).
              </p>
            )}
            <p>
              Score promedio: {avgSentimentScore ?? "—"}/100 · Frustración alta o crítica:{" "}
              {formatearEntero(highFrustration)} (índice {formatearPorcentaje(frustrationIndex)}).
            </p>
          </InfoTooltip>
        </div>
        {!isLoading && (
          <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
            {formatearEntero(analyzed)} analizadas
          </span>
        )}
      </div>

      {isLoading ? (
        <div className="mt-5 flex flex-1 flex-col justify-center gap-5" aria-hidden="true">
          <div className="space-y-2.5">
            <div className="h-8 w-20 animate-pulse rounded-lg bg-white/[0.06]" />
            <div className="h-2.5 w-full animate-pulse rounded-full bg-white/[0.06]" />
          </div>
          <div className="space-y-3">
            {ORDEN.map((clave) => (
              <div key={clave} className="h-4 w-full animate-pulse rounded bg-white/[0.04]" />
            ))}
          </div>
        </div>
      ) : hayError ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-10 text-center">
          <p className="text-sm text-slate-300">No se pudo cargar la distribución</p>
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
      ) : base === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-10 text-center">
          <MessageSquare className="h-5 w-5 text-slate-500" aria-hidden="true" />
          <p className="text-sm text-slate-300">Sin interacciones analizadas</p>
          <p className="text-xs text-slate-400">Ajusta el periodo o los filtros.</p>
        </div>
      ) : (
        <div className="mt-5 flex flex-1 items-center">
          <div className="grid w-full grid-cols-1 gap-6 sm:grid-cols-[minmax(0,1fr)_minmax(200px,0.95fr)] sm:items-stretch">
            <div className="flex min-w-0 flex-col justify-between gap-5">
              <div>
                <p className="text-3xl font-semibold leading-none tracking-tight text-slate-50 tabular-nums">
                  {formatearEntero(base)}
                </p>
                <p className="mt-2 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Interacciones analizadas
                </p>
                <div
                  className="mt-4 flex h-2.5 w-full gap-[2px] overflow-hidden rounded-full bg-white/[0.06]"
                  role="img"
                  aria-label={`Distribución de sentimiento sobre ${base} interacciones analizadas`}
                >
                  {ORDEN.map((clave) => {
                    const valor = distribution[clave] ?? 0;
                    if (valor <= 0) return null;
                    const proporcion = (valor / base) * 100;
                    const pct = percentages[clave] ?? proporcion;
                    return (
                      <span
                        key={clave}
                        className="h-full first:rounded-l-full last:rounded-r-full"
                        style={{ width: `${proporcion}%`, backgroundColor: COLOR[clave] }}
                        title={`${SENTIMENT_LABEL[clave]}: ${valor} (${formatearPorcentaje(pct)})`}
                      />
                    );
                  })}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400 tabular-nums">
                <span>
                  Score prom.{" "}
                  <span className="font-medium text-slate-200">
                    {avgSentimentScore !== null ? `${avgSentimentScore}/100` : "—"}
                  </span>
                </span>
                <span>
                  Frustración{" "}
                  <span className="font-medium text-slate-200">
                    {formatearPorcentaje(frustrationIndex)}
                  </span>
                </span>
              </div>
            </div>

            <ul className="min-w-0 divide-y divide-white/[0.05]">
              {ORDEN.map((clave) => {
                const valor = distribution[clave] ?? 0;
                const pct = percentages[clave] ?? (base > 0 ? (valor / base) * 100 : null);
                return (
                  <li key={clave} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                    <span className="flex min-w-0 items-center gap-2 text-slate-300">
                      <span
                        className={cn("h-1.5 w-1.5 shrink-0 rounded-full", valor === 0 && "opacity-30")}
                        style={{ backgroundColor: COLOR[clave] }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{SENTIMENT_LABEL[clave]}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-slate-400">
                      <span className="font-medium text-slate-200">{formatearEntero(valor)}</span>
                      <span className="mx-1.5 text-slate-500">·</span>
                      {formatearPorcentaje(pct)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </article>
  );
}
