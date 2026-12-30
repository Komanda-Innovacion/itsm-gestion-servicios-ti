import { format } from "date-fns";
import { es } from "date-fns/locale";
import { RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  type CustomerExperienceFilterOptions,
  type CustomerExperienceFilterState,
  type CustomerExperienceOverview,
} from "@/types/customerExperience";
import { cn } from "@/lib/utils";
import { IconActionButton } from "./IconActionButton";
import { InfoTooltip } from "./InfoTooltip";
import { IntelligenceFiltersPopover } from "./IntelligenceFiltersPopover";
import { PeriodSelector } from "./PeriodSelector";
import { formatearPorcentaje } from "./intelligenceFormat";

interface IntelligenceHeaderProps {
  filters: CustomerExperienceFilterState;
  onChangeFilters: (filters: CustomerExperienceFilterState) => void;
  onPeriodChange: (periodDays: number) => void;
  options?: CustomerExperienceFilterOptions;
  overview?: CustomerExperienceOverview;
  isLoadingOverview: boolean;
  onRefresh: () => void;
  refreshing: boolean;
  onOpenCopilot: () => void;
  nombreUsuario?: string | null;
}

function obtenerSaludo(): string {
  const hora = new Date().getHours();
  if (hora < 12) return "Buenos días";
  if (hora < 18) return "Buenas tardes";
  return "Buenas noches";
}

function formatearFechaCaptura(iso: string | null | undefined): string | null {
  if (!iso) return null;
  try {
    return format(new Date(iso), "d MMM yyyy", { locale: es });
  } catch {
    return null;
  }
}

function ContextoCobertura({ overview }: { overview?: CustomerExperienceOverview }) {
  if (!overview) {
    return (
      <>
        <p className="font-medium text-slate-100">Cobertura de inteligencia</p>
        <p>Sin datos de cobertura para el periodo seleccionado.</p>
      </>
    );
  }

  const cliente = overview.coverage.customer;
  const agente = overview.coverage.agent;
  const captura = formatearFechaCaptura(overview.data_quality?.capture_started_at);
  const parcial = overview.data_quality?.period_precedes_capture;

  return (
    <>
      <p className="font-medium text-slate-100">Cobertura de inteligencia</p>
      <p>
        <span className="text-slate-100">Cliente:</span> {cliente.analyzed} de {cliente.eligible}{" "}
        elegibles ({formatearPorcentaje(cliente.coverage_pct)}).
      </p>
      <p>
        <span className="text-slate-100">Agente:</span> {agente.analyzed} de {agente.eligible}{" "}
        respuestas ({formatearPorcentaje(agente.coverage_pct)}).
      </p>
      {parcial ? (
        <p className="text-amber-200">
          El periodo inicia antes de la captura de interacciones
          {captura ? ` (${captura})` : ""}; la cobertura es parcial.
        </p>
      ) : captura ? (
        <p>Captura de interacciones iniciada el {captura}.</p>
      ) : null}
      <p className="text-slate-400">
        Los porcentajes usan denominadores propios: mensajes de cliente y respuestas de agente.
      </p>
    </>
  );
}

export function IntelligenceHeader({
  filters,
  onChangeFilters,
  onPeriodChange,
  options,
  overview,
  isLoadingOverview,
  onRefresh,
  refreshing,
  onOpenCopilot,
  nombreUsuario,
}: IntelligenceHeaderProps) {
  const nombre = nombreUsuario?.trim().split(/\s+/)[0];
  const saludo = `${obtenerSaludo()}${nombre ? `, ${nombre}` : ""}`;

  const cobertura = overview?.coverage.customer.coverage_pct ?? null;
  const coberturaParcial = overview?.data_quality?.period_precedes_capture === true;
  const etiquetaCobertura = isLoadingOverview
    ? "Cobertura IA: calculando…"
    : `Cobertura IA: ${formatearPorcentaje(cobertura)}`;

  return (
    <header className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="text-lg font-semibold tracking-tight text-slate-50">Komanda Intelligence</h1>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border border-white/[0.06] bg-white/[0.03] py-1 pl-2.5 pr-0.5 text-[11px] font-medium text-slate-300",
              isLoadingOverview && "text-slate-400",
            )}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                cobertura === null
                  ? "bg-slate-500"
                  : coberturaParcial
                    ? "bg-amber-400"
                    : "bg-emerald-400",
              )}
              aria-hidden="true"
            />
            <span className="tabular-nums">{etiquetaCobertura}</span>
            <InfoTooltip label="Explicar cobertura de inteligencia" align="start">
              <ContextoCobertura overview={overview} />
            </InfoTooltip>
          </span>
        </div>
        <p className="text-[13px] text-slate-400">
          {saludo} <span aria-hidden="true">·</span> Experiencia y operación en un vistazo
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 xl:justify-end">
        <PeriodSelector periodDays={filters.periodDays} onChange={onPeriodChange} />
        <IntelligenceFiltersPopover filters={filters} onChange={onChangeFilters} options={options} />
        <Button
          type="button"
          size="sm"
          onClick={onOpenCopilot}
          className="ki-focus-ring h-9 gap-2 rounded-lg bg-[#6366F1] px-3 text-xs font-medium text-white shadow-none hover:bg-[#7C7FF5] focus-visible:ring-0"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Copiloto IA
        </Button>
        <IconActionButton
          label={refreshing ? "Actualizando datos" : "Actualizar datos"}
          icon={RefreshCw}
          loading={refreshing}
          onClick={onRefresh}
          className={cn(refreshing && "text-indigo-300")}
        />
      </div>
    </header>
  );
}
