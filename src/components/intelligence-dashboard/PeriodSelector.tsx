import { CalendarDays, Check, ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { construirRangoExperiencia } from "@/services/customerExperienceService";
import { formatearRangoCompacto } from "./intelligenceFormat";

interface PeriodSelectorProps {
  periodDays: number;
  onChange: (periodDays: number) => void;
}

const PERIODOS = [7, 30, 90, 180] as const;

function etiquetaPeriodo(dias: number): string {
  return dias === 7 ? "Últimos 7 días" : `Últimos ${dias} días`;
}

/**
 * Selector compacto de periodo. Conserva el contrato actual (`periodDays`)
 * y muestra el rango real que se consultará.
 */
export function PeriodSelector({ periodDays, onChange }: PeriodSelectorProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Seleccionar periodo"
          className="ki-focus-ring inline-flex h-9 items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 text-xs font-medium text-slate-200 transition-colors hover:border-white/[0.14] hover:bg-white/[0.05]"
        >
          <CalendarDays className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          <span className="tabular-nums">
            {formatearRangoCompacto(
              construirRangoExperiencia({ periodDays }).from,
              construirRangoExperiencia({ periodDays }).to,
            )}
          </span>
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="ki-portal w-72 rounded-xl border border-white/10 bg-[#171C2A] p-2 shadow-2xl shadow-black/40"
      >
        <p className="px-2 pb-2 pt-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
          Periodo de análisis
        </p>
        <div className="space-y-0.5">
          {PERIODOS.map((dias) => {
            const rango = construirRangoExperiencia({ periodDays: dias });
            const activo = dias === periodDays;
            return (
              <button
                key={dias}
                type="button"
                onClick={() => onChange(dias)}
                aria-pressed={activo}
                className={cn(
                  "ki-focus-ring flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors",
                  activo ? "bg-[#6366F1]/15" : "hover:bg-white/[0.05]",
                )}
              >
                <span className="min-w-0">
                  <span
                    className={cn(
                      "block text-xs font-medium",
                      activo ? "text-indigo-200" : "text-slate-200",
                    )}
                  >
                    {etiquetaPeriodo(dias)}
                  </span>
                  <span className="mt-0.5 block text-[11px] tabular-nums text-slate-400">
                    {formatearRangoCompacto(rango.from, rango.to)}
                  </span>
                </span>
                {activo && <Check className="h-3.5 w-3.5 shrink-0 text-indigo-300" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
