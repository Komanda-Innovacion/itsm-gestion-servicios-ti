import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RefreshCw } from "lucide-react";
import { acuerdoService } from "@/services/acuerdoService";
import { ACUERDO_PRIORIDAD_CONFIG } from "@/types/acuerdos";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  Legend,
} from "recharts";
import { cn } from "@/lib/utils";
import {
  GESTION_BADGE_DANGER,
  GESTION_BADGE_INFO,
  GESTION_BADGE_NEUTRAL,
  GESTION_BADGE_SUCCESS,
  GESTION_BADGE_WARNING,
  GESTION_BUTTON_OUTLINE,
  GESTION_CARD,
  GESTION_EMPTY,
  GESTION_SURFACE,
} from "@/components/gestion/gestionStyles";

const PRIORIDAD_COLORS: Record<string, string> = {
  baja: "#22c55e",
  media: "#6366f1",
  alta: "#f59e0b",
  critica: "#ef4444",
};

const PRIORIDAD_CLASS: Record<string, string> = {
  baja: GESTION_BADGE_NEUTRAL,
  media: GESTION_BADGE_INFO,
  alta: GESTION_BADGE_WARNING,
  critica: GESTION_BADGE_DANGER,
};

const CHART_AXIS = { fontSize: 11, fill: "#94a3b8" };
const CHART_GRID = "rgba(255,255,255,0.06)";
const TOOLTIP_STYLE = {
  backgroundColor: "#171C2A",
  border: "1px solid rgba(255,255,255,0.1)",
  borderRadius: 12,
  color: "#f1f5f9",
  fontSize: 12,
};
const CARD_HEADER = "border-b border-white/[0.06] px-4 py-3";
const CARD_TITLE = "text-xs font-medium text-slate-300";

export default function AcuerdosExecutivePage() {
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["acuerdos-dashboard"],
    queryFn: () => acuerdoService.getDashboardData(),
    refetchInterval: 30000,
  });

  if (isLoading) {
    return (
      <div className={cn(GESTION_SURFACE, "space-y-4")}>
        <Skeleton className="h-8 w-64 bg-white/[0.04]" />
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-24 rounded-2xl bg-white/[0.04]" />
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2].map((i) => (
            <Skeleton key={i} className="h-[300px] rounded-2xl bg-white/[0.04]" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className={GESTION_SURFACE}>
        <div className={GESTION_EMPTY}>
          <p className="text-sm text-slate-400">Error al cargar datos</p>
        </div>
      </div>
    );
  }

  const kpis = [
    {
      label: "Vencidos",
      value: data.vencidos,
      dot: "bg-rose-400",
      text: "text-rose-300",
    },
    {
      label: "Próximos a vencer",
      value: data.proximos_vencer,
      dot: "bg-amber-400",
      text: "text-amber-300",
    },
    {
      label: "Pendientes",
      value: data.pendientes,
      dot: "bg-slate-400",
      text: "text-slate-200",
    },
    {
      label: "Completados",
      value: data.completados,
      dot: "bg-emerald-400",
      text: "text-emerald-300",
    },
  ];

  return (
    <div className={GESTION_SURFACE}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
            Seguimiento Ejecutivo
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Vista global para dirección · indicadores de cumplimiento
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          disabled={isFetching}
          className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
        >
          <RefreshCw className={cn("h-3.5 w-3.5", isFetching && "animate-spin")} />
          Actualizar
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {kpis.map((kpi) => (
          <div key={kpi.label} className={cn(GESTION_CARD, "p-4")}>
            <div className="flex items-center gap-1.5">
              <span className={cn("h-1.5 w-1.5 rounded-full", kpi.dot)} />
              <p className="text-[11px] font-medium text-slate-400">{kpi.label}</p>
            </div>
            <p className={cn("mt-2 text-3xl font-semibold tracking-tight tabular-nums", kpi.text)}>
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className={GESTION_CARD}>
          <div className={CARD_HEADER}>
            <h2 className={CARD_TITLE}>Pendientes por área</h2>
          </div>
          <div className="p-3">
            <ResponsiveContainer width="100%" height={290}>
              <BarChart data={data.por_area}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} vertical={false} />
                <XAxis dataKey="area" tick={CHART_AXIS} axisLine={false} tickLine={false} />
                <YAxis tick={CHART_AXIS} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  cursor={{ fill: "rgba(255,255,255,0.04)" }}
                />
                <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className={GESTION_CARD}>
          <div className={CARD_HEADER}>
            <h2 className={CARD_TITLE}>Cumplimiento mensual</h2>
          </div>
          <div className="p-3">
            <ResponsiveContainer width="100%" height={290}>
              <LineChart data={data.cumplimiento_mensual}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} vertical={false} />
                <XAxis dataKey="mes" tick={CHART_AXIS} axisLine={false} tickLine={false} />
                <YAxis tick={CHART_AXIS} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 11, color: "#94a3b8" }} />
                <Line
                  type="monotone"
                  dataKey="total"
                  stroke="#64748b"
                  name="Total"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="completados"
                  stroke="#818cf8"
                  name="Completados"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className={GESTION_CARD}>
          <div className={CARD_HEADER}>
            <h2 className={CARD_TITLE}>Top responsables</h2>
          </div>
          <div className="space-y-3.5 p-4">
            {data.top_responsables.map((r, idx) => {
              const pct = r.total > 0 ? Math.round((r.completados / r.total) * 100) : 0;
              return (
                <div key={r.user_id}>
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="w-4 text-slate-500 tabular-nums">{idx + 1}.</span>
                      <span className="truncate text-slate-200">{r.nombre}</span>
                    </div>
                    <span className="shrink-0 text-slate-400 tabular-nums">
                      {r.completados}/{r.total} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                    <div
                      className="h-full rounded-full bg-indigo-500"
                      style={{ width: `${Math.min(pct, 100)}%` }}
                    />
                  </div>
                </div>
              );
            })}
            {data.top_responsables.length === 0 && (
              <p className="py-4 text-center text-xs text-slate-500">Sin datos</p>
            )}
          </div>
        </div>

        <div className={GESTION_CARD}>
          <div className={CARD_HEADER}>
            <h2 className={CARD_TITLE}>Acuerdos por prioridad</h2>
          </div>
          <div className="space-y-3 p-4">
            {data.por_prioridad
              .filter((e) => e.count > 0)
              .map((entry) => {
                const cfg =
                  ACUERDO_PRIORIDAD_CONFIG[entry.prioridad as keyof typeof ACUERDO_PRIORIDAD_CONFIG];
                return (
                  <div key={entry.prioridad} className="flex items-center justify-between gap-3">
                    <Badge
                      variant="outline"
                      className={cn(
                        "h-5 px-2 text-[10px] font-medium",
                        PRIORIDAD_CLASS[entry.prioridad] || GESTION_BADGE_NEUTRAL,
                      )}
                    >
                      {cfg?.label || entry.prioridad}
                    </Badge>
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-32 overflow-hidden rounded-full bg-white/[0.06]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${data.total > 0 ? (entry.count / data.total) * 100 : 0}%`,
                            backgroundColor: PRIORIDAD_COLORS[entry.prioridad] || "#6366f1",
                          }}
                        />
                      </div>
                      <span className="w-7 text-right text-xs font-medium text-slate-200 tabular-nums">
                        {entry.count}
                      </span>
                    </div>
                  </div>
                );
              })}
            {data.por_prioridad.filter((e) => e.count > 0).length === 0 && (
              <p className="py-4 text-center text-xs text-slate-500">Sin datos</p>
            )}
          </div>
        </div>
      </div>

      <div className={GESTION_CARD}>
        <div className={CARD_HEADER}>
          <h2 className={CARD_TITLE}>Tendencia de acuerdos</h2>
        </div>
        <div className="p-3">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={data.cumplimiento_mensual}>
              <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} vertical={false} />
              <XAxis dataKey="mes" tick={CHART_AXIS} axisLine={false} tickLine={false} />
              <YAxis tick={CHART_AXIS} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                cursor={{ fill: "rgba(255,255,255,0.04)" }}
              />
              <Legend wrapperStyle={{ fontSize: 11, color: "#94a3b8" }} />
              <Bar dataKey="total" fill="#334155" name="Creados" radius={[4, 4, 0, 0]} />
              <Bar
                dataKey="completados"
                fill="#6366f1"
                name="Completados"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
