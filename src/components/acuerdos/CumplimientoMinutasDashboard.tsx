import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Search,
  ArrowRight,
  Calendar,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Loader2,
} from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { acuerdoService } from "@/services/acuerdoService";
import { cn } from "@/lib/utils";
import {
  GESTION_BADGE_NEUTRAL,
  GESTION_BUTTON_GHOST,
  GESTION_CARD,
  GESTION_EMPTY,
  GESTION_INPUT,
  GESTION_PROGRESS_BAR,
  GESTION_PROGRESS_TRACK,
} from "@/components/gestion/gestionStyles";

export function CumplimientoMinutasDashboard() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");

  const { data: minutas = [], isLoading } = useQuery({
    queryKey: ["cumplimiento-por-minuta"],
    queryFn: () => acuerdoService.getCumplimientoPorMinuta(),
  });

  const filtered = search
    ? minutas.filter((m) => m.minuta_titulo.toLowerCase().includes(search.toLowerCase()))
    : minutas;

  const totalMinutas = minutas.length;
  const totalAcuerdos = minutas.reduce((s, m) => s + m.total_acuerdos, 0);
  const totalCompletados = minutas.reduce((s, m) => s + m.completados, 0);
  const totalVencidos = minutas.reduce((s, m) => s + m.vencidos, 0);
  const cumplimientoGlobal =
    totalAcuerdos > 0 ? Math.round((totalCompletados / totalAcuerdos) * 100) : 0;

  const getCumplimientoColor = (pct: number) => {
    if (pct >= 80) return "text-emerald-300";
    if (pct >= 50) return "text-amber-300";
    return "text-rose-300";
  };

  const getCumplimientoBarColor = (pct: number) => {
    if (pct >= 80) return "bg-emerald-500";
    if (pct >= 50) return "bg-amber-500";
    return "bg-rose-500";
  };

  return (
    <div className="space-y-4">
      <div className={cn(GESTION_CARD, "p-4")}>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
            <p className="text-[11px] text-slate-400">Minutas con acuerdos</p>
            <p className="mt-1 text-2xl font-semibold text-slate-100 tabular-nums">
              {totalMinutas}
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
            <p className="text-[11px] text-slate-400">Total acuerdos</p>
            <p className="mt-1 text-2xl font-semibold text-slate-100 tabular-nums">
              {totalAcuerdos}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3.5">
            <p className="text-[11px] text-emerald-200/80">Completados</p>
            <p className="mt-1 text-2xl font-semibold text-emerald-300 tabular-nums">
              {totalCompletados}
            </p>
          </div>
          <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-3.5">
            <p className="text-[11px] text-rose-200/80">Vencidos</p>
            <p className="mt-1 text-2xl font-semibold text-rose-300 tabular-nums">
              {totalVencidos}
            </p>
          </div>
        </div>
        <div className="mt-4 border-t border-white/[0.06] pt-4">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-medium text-slate-300">Cumplimiento global</p>
            <span
              className={cn(
                "text-xl font-semibold tabular-nums",
                getCumplimientoColor(cumplimientoGlobal),
              )}
            >
              {cumplimientoGlobal}%
            </span>
          </div>
          <div className={GESTION_PROGRESS_TRACK}>
            <div
              className={cn(GESTION_PROGRESS_BAR, getCumplimientoBarColor(cumplimientoGlobal))}
              style={{ width: `${cumplimientoGlobal}%` }}
            />
          </div>
        </div>
      </div>

      <div className="relative w-full max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
        <Input
          placeholder="Buscar minuta..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={cn(GESTION_INPUT, "pl-8")}
        />
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
        </div>
      ) : filtered.length === 0 ? (
        <div className={GESTION_EMPTY}>
          <FileText className="h-7 w-7 text-slate-500" />
          <p className="text-xs text-slate-400">
            {search
              ? "No se encontraron minutas con ese nombre"
              : "No hay minutas con acuerdos registrados"}
          </p>
        </div>
      ) : (
        <div className={cn(GESTION_CARD, "overflow-hidden")}>
          {filtered.map((m, index) => {
            const colorClass = getCumplimientoColor(m.porcentaje_cumplimiento);
            const barColorClass = getCumplimientoBarColor(m.porcentaje_cumplimiento);

            return (
              <div
                key={m.minuta_id}
                className={cn(
                  "flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-white/[0.03] sm:flex-row sm:items-center",
                  index > 0 && "border-t border-white/[0.06]",
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                    <p className="truncate text-xs font-medium text-slate-100">
                      {m.minuta_titulo}
                    </p>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                    <span className="flex items-center gap-1 tabular-nums">
                      <Calendar className="h-3 w-3" />
                      {m.minuta_fecha
                        ? format(new Date(m.minuta_fecha), "dd MMM yyyy", { locale: es })
                        : "—"}
                    </span>
                    <span className="flex items-center gap-1 text-emerald-300 tabular-nums">
                      <CheckCircle2 className="h-3 w-3" />
                      {m.completados} completados
                    </span>
                    {m.vencidos > 0 && (
                      <span className="flex items-center gap-1 text-rose-300 tabular-nums">
                        <AlertTriangle className="h-3 w-3" />
                        {m.vencidos} vencidos
                      </span>
                    )}
                    {m.en_proceso > 0 && (
                      <span className="flex items-center gap-1 text-indigo-300 tabular-nums">
                        <Clock className="h-3 w-3" />
                        {m.en_proceso} en proceso
                      </span>
                    )}
                    <span className="tabular-nums">{m.pendientes} pendientes</span>
                  </div>
                  <div className="mt-2 flex items-center gap-3">
                    <div className={cn(GESTION_PROGRESS_TRACK, "min-w-0 flex-1")}>
                      <div
                        className={cn("h-full rounded-full", barColorClass)}
                        style={{
                          width: `${Math.min(m.porcentaje_cumplimiento, 100)}%`,
                        }}
                      />
                    </div>
                    <span
                      className={cn(
                        "w-10 shrink-0 text-right text-xs font-semibold tabular-nums",
                        colorClass,
                      )}
                    >
                      {m.porcentaje_cumplimiento}%
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge
                    variant="outline"
                    className={cn("h-5 px-2 text-[10px] font-medium", GESTION_BADGE_NEUTRAL)}
                  >
                    <span className="tabular-nums">
                      {m.total_acuerdos} {m.total_acuerdos === 1 ? "acuerdo" : "acuerdos"}
                    </span>
                  </Badge>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Abrir minuta ${m.minuta_titulo}`}
                    className={cn(GESTION_BUTTON_GHOST, "h-7 w-7")}
                    onClick={() => navigate(`/gestion/minutas/${m.minuta_id}`)}
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
