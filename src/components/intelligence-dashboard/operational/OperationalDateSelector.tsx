import { CalendarDays, ChevronDown, RotateCcw } from "lucide-react";
import { endOfMonth, format, startOfMonth, subMonths } from "date-fns";
import { es } from "date-fns/locale";
import type { DateRange } from "react-day-picker";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface OperationalDateSelectorProps {
  dateRange: DateRange | undefined;
  onChange: (range: DateRange | undefined) => void;
}

function etiquetaRango(rango: DateRange | undefined): string {
  if (!rango?.from) return "Seleccionar fechas";
  if (!rango.to) return `Desde ${format(rango.from, "d MMM yyyy", { locale: es })}`;
  const mismoAnio = rango.from.getFullYear() === rango.to.getFullYear();
  if (mismoAnio) {
    return `${format(rango.from, "d MMM", { locale: es })} – ${format(
      rango.to,
      "d MMM yyyy",
      { locale: es },
    )}`;
  }
  return `${format(rango.from, "d MMM yyyy", { locale: es })} – ${format(
    rango.to,
    "d MMM yyyy",
    { locale: es },
  )}`;
}

/** Selector de rango para los módulos operativos; mismo estado que el panel legado. */
export function OperationalDateSelector({
  dateRange,
  onChange,
}: OperationalDateSelectorProps) {
  const hoy = new Date();
  const presets: Array<{ label: string; rango: () => DateRange }> = [
    {
      label: "Este mes",
      rango: () => ({ from: startOfMonth(hoy), to: endOfMonth(hoy) }),
    },
    {
      label: "Mes anterior",
      rango: () => {
        const anterior = subMonths(hoy, 1);
        return { from: startOfMonth(anterior), to: endOfMonth(anterior) };
      },
    },
    {
      label: "Últimos 3 meses",
      rango: () => ({
        from: startOfMonth(subMonths(hoy, 2)),
        to: endOfMonth(hoy),
      }),
    },
  ];

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Seleccionar rango de fechas de operación"
          className="ki-focus-ring inline-flex h-9 items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 text-xs font-medium text-slate-200 transition-colors hover:border-white/[0.14] hover:bg-white/[0.05]"
        >
          <CalendarDays className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          <span className="tabular-nums">{etiquetaRango(dateRange)}</span>
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        collisionPadding={12}
        className="ki-portal w-auto rounded-2xl border border-white/10 bg-[#171C2A] p-0 text-slate-100 shadow-2xl shadow-black/40"
      >
        <Calendar
          mode="range"
          defaultMonth={dateRange?.from ?? hoy}
          selected={dateRange}
          onSelect={onChange}
          numberOfMonths={1}
          className="pointer-events-auto p-3"
        />
        <div className="flex flex-wrap items-center gap-1 border-t border-white/[0.06] p-2">
          {presets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => onChange(preset.rango())}
              className="ki-focus-ring rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-slate-50"
            >
              {preset.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onChange({ from: startOfMonth(hoy), to: endOfMonth(hoy) })}
            className="ki-focus-ring ml-auto inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-100"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reiniciar
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
