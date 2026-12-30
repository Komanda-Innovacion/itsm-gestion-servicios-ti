import { MessageSquare, RotateCw } from "lucide-react";
import type { CustomerExperienceOverview } from "@/types/customerExperience";
import { InfoTooltip } from "./InfoTooltip";
import { formatearEntero, formatearPorcentaje, formatearScore } from "./intelligenceFormat";

interface Props {
  calidad?: CustomerExperienceOverview["agent_communication"];
  cobertura?: CustomerExperienceOverview["coverage"]["agent"];
  isLoading?: boolean;
  error?: unknown;
  onRetry?: () => void;
}

function anchoSeguro(valor: number | null | undefined): number {
  if (typeof valor !== "number" || !Number.isFinite(valor)) return 0;
  return Math.min(100, Math.max(0, valor));
}

export function CommunicationQuality({
  calidad,
  cobertura,
  isLoading = false,
  error,
  onRetry,
}: Props) {
  const hayError = Boolean(error) && !calidad;
  const metricas = [
    { label: "Claridad", value: calidad?.avg_clarity },
    { label: "Empatía", value: calidad?.avg_empathy },
    { label: "Profesionalismo", value: calidad?.avg_professionalism },
    { label: "Próximos pasos", value: calidad?.avg_next_steps_clarity },
  ];

  const foco = metricas.reduce<{ label: string; value: number } | null>((minimo, metrica) => {
    if (
      typeof metrica.value !== "number" ||
      !Number.isFinite(metrica.value)
    ) {
      return minimo;
    }
    if (!minimo || metrica.value < minimo.value) {
      return { label: metrica.label, value: metrica.value };
    }
    return minimo;
  }, null);

  return (
    <article className="ki-card flex min-w-0 flex-col p-5 lg:h-full">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <h3 className="text-sm font-medium text-slate-200">Calidad comunicativa</h3>
          <InfoTooltip label="Explicar calidad comunicativa">
            <p className="font-medium text-slate-100">Calidad comunicativa</p>
            <p>
              Puntajes 0–100 de las respuestas del agente al cliente. Excluye mensajes internos y
              automáticos. Mide comunicación observable, no personalidad ni desempeño laboral.
            </p>
            {calidad && cobertura && (
              <>
                <p>
                  Muestra: {formatearEntero(calidad.analyzed)} de{" "}
                  {formatearEntero(cobertura.eligible)} respuestas elegibles (
                  {formatearPorcentaje(cobertura.coverage_pct)}).
                </p>
                <p>
                  Compromiso de seguimiento: {formatearPorcentaje(calidad.follow_up_commitment_pct)} ·
                  Próximos pasos poco claros: {formatearEntero(calidad.low_next_steps)} ·
                  Oportunidades de mejora: {formatearEntero(calidad.improvement_opportunities)}.
                </p>
              </>
            )}
          </InfoTooltip>
        </div>
        {!isLoading && calidad && (
          <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
            {formatearEntero(calidad.analyzed)} resp.
          </span>
        )}
      </div>

      {isLoading ? (
        <div className="mt-5 flex-1 space-y-5" aria-hidden="true">
          {[1, 2, 3, 4].map((indice) => (
            <div key={indice} className="space-y-2.5">
              <div className="flex justify-between gap-3">
                <div className="h-3 w-24 animate-pulse rounded bg-white/[0.05]" />
                <div className="h-3 w-12 animate-pulse rounded bg-white/[0.05]" />
              </div>
              <div className="h-1.5 w-full animate-pulse rounded-full bg-white/[0.06]" />
            </div>
          ))}
        </div>
      ) : hayError ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-10 text-center">
          <p className="text-sm text-slate-300">No se pudo cargar la calidad comunicativa</p>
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
      ) : !calidad || calidad.analyzed === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-10 text-center">
          <MessageSquare className="h-5 w-5 text-slate-500" aria-hidden="true" />
          <p className="text-sm text-slate-300">Sin respuestas analizadas</p>
          <p className="text-xs text-slate-400">Ajusta el periodo o los filtros.</p>
        </div>
      ) : (
        <div className="mt-5 flex flex-1 flex-col justify-between gap-4">
          <div className="flex flex-1 flex-col justify-between gap-4">
            {metricas.map((metrica) => {
              const disponible = typeof metrica.value === "number" && Number.isFinite(metrica.value);
              return (
                <div key={metrica.label}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-xs text-slate-400">{metrica.label}</span>
                    <span className="text-xs font-medium text-slate-100 tabular-nums">
                      {disponible ? `${formatearScore(metrica.value)}/100` : "—"}
                    </span>
                  </div>
                  <div
                    className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]"
                    role="img"
                    aria-label={`${metrica.label}: ${
                      disponible ? `${formatearScore(metrica.value)} de 100` : "sin dato"
                    }`}
                  >
                    <div
                      className="h-full rounded-full bg-[#818CF8]"
                      style={{ width: `${anchoSeguro(metrica.value)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          {foco && (
            <p className="border-t border-white/[0.06] pt-3 text-[11px] text-slate-400">
              Foco recomendado:{" "}
              <span className="font-medium text-slate-200">{foco.label}</span>
              <span aria-hidden="true"> · </span>
              <span className="font-medium text-slate-200 tabular-nums">
                {formatearScore(foco.value)}/100
              </span>
            </p>
          )}
        </div>
      )}
    </article>
  );
}
