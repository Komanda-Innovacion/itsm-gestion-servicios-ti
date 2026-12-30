import { useState, type ReactNode } from "react";
import { RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { CANAL_OPTIONS, type CanalOficial } from "@/types/channels";
import {
  NIVEL_LABEL,
  SENTIMENT_LABEL,
  type CustomerExperienceFilterOptions,
  type CustomerExperienceFilterState,
} from "@/types/customerExperience";
import { contarFiltrosActivos } from "./intelligenceFormat";

interface IntelligenceFiltersPopoverProps {
  filters: CustomerExperienceFilterState;
  onChange: (filters: CustomerExperienceFilterState) => void;
  options?: CustomerExperienceFilterOptions;
}

const SELECT_TRIGGER =
  "h-9 rounded-lg border-white/[0.08] bg-white/[0.03] text-xs text-slate-100 focus:ring-[#818CF8] focus:ring-offset-[#171C2A]";
const SELECT_CONTENT =
  "ki-portal rounded-xl border border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/40";
const SELECT_ITEM =
  "rounded-lg py-2 pl-8 pr-2 text-xs text-slate-200 focus:bg-white/[0.07] focus:text-slate-50";

function Campo({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="block text-[11px] font-medium uppercase tracking-wider text-slate-400"
      >
        {label}
      </label>
      {children}
    </div>
  );
}

/**
 * Filtros de experiencia en un solo popover. Los cambios se aplican de
 * inmediato, igual que en la barra anterior; el periodo se controla aparte.
 */
export function IntelligenceFiltersPopover({
  filters,
  onChange,
  options,
}: IntelligenceFiltersPopoverProps) {
  const [abierto, setAbierto] = useState(false);
  const activos = contarFiltrosActivos(filters);
  const actualizar = (parcial: Partial<CustomerExperienceFilterState>) =>
    onChange({ ...filters, ...parcial });

  const limpiar = () =>
    onChange({
      ...filters,
      clientId: null,
      branchId: null,
      agentId: null,
      channel: null,
      sentiment: null,
      risk: null,
    });

  return (
    <Popover open={abierto} onOpenChange={setAbierto}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Filtros de experiencia${activos > 0 ? `, ${activos} activos` : ""}`}
          className={cn(
            "ki-focus-ring inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors",
            activos > 0
              ? "border-[#6366F1]/40 bg-[#6366F1]/10 text-indigo-100 hover:bg-[#6366F1]/15"
              : "border-white/[0.08] bg-white/[0.03] text-slate-200 hover:border-white/[0.14] hover:bg-white/[0.05]",
          )}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          Filtros
          <span
            className={cn(
              "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-semibold tabular-nums",
              activos > 0 ? "bg-[#6366F1] text-white" : "bg-white/[0.07] text-slate-400",
            )}
          >
            {activos}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        collisionPadding={12}
        className="ki-portal w-[min(34rem,calc(100vw-2rem))] rounded-2xl border border-white/10 bg-[#171C2A] p-4 text-slate-100 shadow-2xl shadow-black/80"
      >
        <div className="flex items-center justify-between gap-3 pb-3">
          <div>
            <p className="text-sm font-medium text-slate-100">Filtros de experiencia</p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {activos === 0 ? "Sin filtros activos" : `${activos} ${activos === 1 ? "filtro activo" : "filtros activos"}`}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={limpiar}
              disabled={activos === 0}
              className={cn(
                "ki-focus-ring inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors disabled:pointer-events-none disabled:opacity-40",
                activos > 0
                  ? "text-indigo-400 hover:bg-indigo-500/10 hover:text-indigo-300"
                  : "text-slate-400 hover:bg-white/[0.05] hover:text-slate-100",
              )}
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Limpiar
            </button>
            <button
              type="button"
              onClick={() => setAbierto(false)}
              aria-label="Cerrar filtros de experiencia"
              className="ki-focus-ring inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-100"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="grid gap-3 border-t border-white/[0.06] pt-4 sm:grid-cols-2">
          <Campo label="Cliente" htmlFor="ki-filtro-cliente">
            <Select
              value={filters.clientId ?? "todos"}
              onValueChange={(valor) => actualizar({ clientId: valor === "todos" ? null : valor })}
            >
              <SelectTrigger id="ki-filtro-cliente" className={SELECT_TRIGGER}>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent className={SELECT_CONTENT}>
                <SelectItem value="todos" className={SELECT_ITEM}>
                  Todos los clientes
                </SelectItem>
                {(options?.clientes ?? []).map((cliente) => (
                  <SelectItem key={cliente.id} value={cliente.id} className={SELECT_ITEM}>
                    {cliente.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Campo>

          <Campo label="Sucursal" htmlFor="ki-filtro-sucursal">
            <Select
              value={filters.branchId ?? "todas"}
              onValueChange={(valor) => actualizar({ branchId: valor === "todas" ? null : valor })}
            >
              <SelectTrigger id="ki-filtro-sucursal" className={SELECT_TRIGGER}>
                <SelectValue placeholder="Todas" />
              </SelectTrigger>
              <SelectContent className={SELECT_CONTENT}>
                <SelectItem value="todas" className={SELECT_ITEM}>
                  Todas las sucursales
                </SelectItem>
                {(options?.sucursales ?? []).map((sucursal) => (
                  <SelectItem key={sucursal.id} value={sucursal.id} className={SELECT_ITEM}>
                    {sucursal.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Campo>

          <Campo label="Agente" htmlFor="ki-filtro-agente">
            <Select
              value={filters.agentId ?? "todos"}
              onValueChange={(valor) => actualizar({ agentId: valor === "todos" ? null : valor })}
            >
              <SelectTrigger id="ki-filtro-agente" className={SELECT_TRIGGER}>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent className={SELECT_CONTENT}>
                <SelectItem value="todos" className={SELECT_ITEM}>
                  Todos los agentes
                </SelectItem>
                {(options?.agentes ?? []).map((agente) => (
                  <SelectItem key={agente.id} value={agente.id} className={SELECT_ITEM}>
                    {agente.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Campo>

          <Campo label="Canal" htmlFor="ki-filtro-canal">
            <Select
              value={filters.channel ?? "todos"}
              onValueChange={(valor) =>
                actualizar({ channel: valor === "todos" ? null : (valor as CanalOficial) })
              }
            >
              <SelectTrigger id="ki-filtro-canal" className={SELECT_TRIGGER}>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent className={SELECT_CONTENT}>
                <SelectItem value="todos" className={SELECT_ITEM}>
                  Todos los canales
                </SelectItem>
                {CANAL_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value} className={SELECT_ITEM}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Campo>

          <Campo label="Sentimiento" htmlFor="ki-filtro-sentimiento">
            <Select
              value={filters.sentiment ?? "todos"}
              onValueChange={(valor) =>
                actualizar({
                  sentiment:
                    valor === "todos" ? null : (valor as CustomerExperienceFilterState["sentiment"]),
                })
              }
            >
              <SelectTrigger id="ki-filtro-sentimiento" className={SELECT_TRIGGER}>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent className={SELECT_CONTENT}>
                <SelectItem value="todos" className={SELECT_ITEM}>
                  Todos
                </SelectItem>
                {(Object.keys(SENTIMENT_LABEL) as Array<keyof typeof SENTIMENT_LABEL>).map(
                  (sentimiento) => (
                    <SelectItem key={sentimiento} value={sentimiento} className={SELECT_ITEM}>
                      {SENTIMENT_LABEL[sentimiento]}
                    </SelectItem>
                  ),
                )}
              </SelectContent>
            </Select>
          </Campo>

          <Campo label="Riesgo" htmlFor="ki-filtro-riesgo">
            <Select
              value={filters.risk ?? "todos"}
              onValueChange={(valor) =>
                actualizar({
                  risk: valor === "todos" ? null : (valor as CustomerExperienceFilterState["risk"]),
                })
              }
            >
              <SelectTrigger id="ki-filtro-riesgo" className={SELECT_TRIGGER}>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent className={SELECT_CONTENT}>
                <SelectItem value="todos" className={SELECT_ITEM}>
                  Todos
                </SelectItem>
                {(["low", "medium", "high", "critical"] as const).map((nivel) => (
                  <SelectItem key={nivel} value={nivel} className={SELECT_ITEM}>
                    {NIVEL_LABEL[nivel]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Campo>
        </div>
      </PopoverContent>
    </Popover>
  );
}
