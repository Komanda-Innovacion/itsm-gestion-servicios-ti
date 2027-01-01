import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { AcuerdoKPICards } from "./AcuerdoKPICards";
import { acuerdoService } from "@/services/acuerdoService";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { cn } from "@/lib/utils";
import { GESTION_CARD, GESTION_EMPTY } from "@/components/gestion/gestionStyles";

const ESTADO_COLORS: Record<string, string> = {
  pendiente: "#f59e0b",
  en_proceso: "#6366f1",
  completado: "#22c55e",
  vencido: "#ef4444",
  en_espera: "#8b5cf6",
  cancelado: "#64748b",
};

const PRIORIDAD_COLORS: Record<string, string> = {
  baja: "#22c55e",
  media: "#6366f1",
  alta: "#f59e0b",
  critica: "#ef4444",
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

export function AcuerdoDashboard() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["acuerdos-dashboard"],
    queryFn: () => acuerdoService.getDashboardData(),
    refetchInterval: 30000,
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className={cn(GESTION_CARD, "p-4")}>
              <Skeleton className="h-14 w-full bg-white/[0.04]" />
            </div>
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className={cn(GESTION_CARD, "p-4")}>
              <Skeleton className="h-[280px] w-full bg-white/[0.04]" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className={GESTION_EMPTY}>
        <p className="text-sm text-slate-400">Error al cargar dashboard</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <AcuerdoKPICards data={data} />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <div className={GESTION_CARD}>
          <div className={CARD_HEADER}>
            <h2 className={CARD_TITLE}>Acuerdos por estado</h2>
          </div>
          <div className="p-3">
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie
                  data={data.por_estado.filter((e) => e.count > 0)}
                  dataKey="count"
                  nameKey="estado"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={2}
                  stroke="none"
                  label={({ estado, count }) => `${estado}: ${count}`}
                >
                  {data.por_estado
                    .filter((e) => e.count > 0)
                    .map((entry) => (
                      <Cell key={entry.estado} fill={ESTADO_COLORS[entry.estado] || "#64748b"} />
                    ))}
                </Pie>
                <Tooltip contentStyle={TOOLTIP_STYLE} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className={GESTION_CARD}>
          <div className={CARD_HEADER}>
            <h2 className={CARD_TITLE}>Acuerdos por prioridad</h2>
          </div>
          <div className="p-3">
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie
                  data={data.por_prioridad.filter((e) => e.count > 0)}
                  dataKey="count"
                  nameKey="prioridad"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={2}
                  stroke="none"
                  label={({ prioridad, count }) => `${prioridad}: ${count}`}
                >
                  {data.por_prioridad
                    .filter((e) => e.count > 0)
                    .map((entry) => (
                      <Cell
                        key={entry.prioridad}
                        fill={PRIORIDAD_COLORS[entry.prioridad] || "#64748b"}
                      />
                    ))}
                </Pie>
                <Tooltip contentStyle={TOOLTIP_STYLE} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className={GESTION_CARD}>
          <div className={CARD_HEADER}>
            <h2 className={CARD_TITLE}>Acuerdos por área</h2>
          </div>
          <div className="p-3">
            <ResponsiveContainer width="100%" height={240}>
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

        <div className={cn(GESTION_CARD, "lg:col-span-2")}>
          <div className={CARD_HEADER}>
            <h2 className={CARD_TITLE}>Cumplimiento mensual</h2>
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
                <Bar dataKey="total" fill="#334155" name="Total" radius={[4, 4, 0, 0]} />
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

        <div className={GESTION_CARD}>
          <div className={CARD_HEADER}>
            <h2 className={CARD_TITLE}>Top responsables</h2>
          </div>
          <div className="space-y-3 p-4">
            {data.top_responsables.slice(0, 5).map((r, idx) => {
              const pct = r.total > 0 ? Math.round((r.completados / r.total) * 100) : 0;
              return (
                <div key={r.user_id}>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="w-4 text-[11px] text-slate-500 tabular-nums">
                        {idx + 1}.
                      </span>
                      <span className="truncate text-xs text-slate-300">{r.nombre}</span>
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
                      {r.completados}/{r.total} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                    <div
                      className="h-full rounded-full bg-emerald-500"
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
      </div>
    </div>
  );
}
