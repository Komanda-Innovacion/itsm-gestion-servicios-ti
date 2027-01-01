import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  Legend,
} from "recharts";
import { cn } from "@/lib/utils";
import {
  GESTION_CARD,
  GESTION_EMPTY,
  GESTION_TABS_LIST,
  GESTION_TAB_TRIGGER,
} from "@/components/gestion/gestionStyles";
import { ACUERDO_ESTADO_CONFIG, ACUERDO_PRIORIDAD_CONFIG } from "@/types/acuerdos";

const ESTADO_COLORS: Record<string, string> = {
  pendiente: "#6366f1",
  en_proceso: "#818cf8",
  completado: "#22c55e",
  vencido: "#ef4444",
  en_espera: "#f59e0b",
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
  color: "#E2E8F0",
  fontSize: 12,
};
const TOOLTIP_LABEL_STYLE = { color: "#E2E8F0", fontWeight: 500 };
const TOOLTIP_ITEM_STYLE = { color: "#E2E8F0" };
const LEYENDA_FORMATTER = (value: string) => (
  <span style={{ color: "#E2E8F0" }}>{value}</span>
);

interface BarraHorizontalItem {
  key: string;
  nombre: string;
  valor: number;
  color: string;
}

function BarrasHorizontales({
  items,
  total,
}: {
  items: BarraHorizontalItem[];
  total: number;
}) {
  if (items.length === 0) {
    return (
      <div className="flex h-[240px] items-center justify-center">
        <p className="text-xs text-slate-500">Sin datos</p>
      </div>
    );
  }

  return (
    <div className="space-y-3.5 p-4">
      {items.map((item) => {
        const pct = total > 0 ? Math.round((item.valor / total) * 100) : 0;
        const ancho = Math.min(Math.max(pct, 0), 100);
        return (
          <div key={item.key}>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                <span className="truncate text-xs text-slate-200">{item.nombre}</span>
              </span>
              <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
                <span className="font-medium text-slate-200">{item.valor}</span> · {pct}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${ancho}%`, backgroundColor: item.color }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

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

  const datosEstado = data.por_estado.filter((e) => e.count > 0);
  const datosPrioridad = data.por_prioridad.filter((e) => e.count > 0);
  const totalEstado = datosEstado.reduce((acumulado, entrada) => acumulado + entrada.count, 0);
  const totalPrioridad = datosPrioridad.reduce(
    (acumulado, entrada) => acumulado + entrada.count,
    0,
  );

  const itemsEstado = datosEstado.map((entry) => ({
    key: entry.estado,
    nombre:
      ACUERDO_ESTADO_CONFIG[entry.estado as keyof typeof ACUERDO_ESTADO_CONFIG]?.label ||
      entry.estado,
    valor: entry.count,
    color: ESTADO_COLORS[entry.estado] || "#64748b",
  }));

  const itemsPrioridad = datosPrioridad.map((entry) => ({
    key: entry.prioridad,
    nombre:
      ACUERDO_PRIORIDAD_CONFIG[entry.prioridad as keyof typeof ACUERDO_PRIORIDAD_CONFIG]?.label ||
      entry.prioridad,
    valor: entry.count,
    color: PRIORIDAD_COLORS[entry.prioridad] || "#64748b",
  }));

  return (
    <div className="space-y-4">
      <AcuerdoKPICards data={data} />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <div className={GESTION_CARD}>
          <div className={CARD_HEADER}>
            <h2 className={CARD_TITLE}>Acuerdos por estado</h2>
          </div>
          <BarrasHorizontales items={itemsEstado} total={totalEstado} />
        </div>

        <div className={GESTION_CARD}>
          <div className={CARD_HEADER}>
            <h2 className={CARD_TITLE}>Acuerdos por prioridad</h2>
          </div>
          <BarrasHorizontales items={itemsPrioridad} total={totalPrioridad} />
        </div>

        <div className={GESTION_CARD}>
          <div className={CARD_HEADER}>
            <h2 className={CARD_TITLE}>Pendientes por área</h2>
          </div>
          <div className="p-3">
            {data.por_area.length === 0 ? (
              <div className="flex h-[240px] items-center justify-center">
                <p className="text-xs text-slate-500">Sin datos</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={data.por_area}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} vertical={false} />
                  <XAxis dataKey="area" tick={CHART_AXIS} axisLine={false} tickLine={false} />
                  <YAxis tick={CHART_AXIS} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelStyle={TOOLTIP_LABEL_STYLE}
                    itemStyle={TOOLTIP_ITEM_STYLE}
                    cursor={{ fill: "rgba(255,255,255,0.04)" }}
                  />
                  <Bar
                    dataKey="count"
                    fill="#6366f1"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className={cn(GESTION_CARD, "lg:col-span-2")}>
          <div className={CARD_HEADER}>
            <h2 className={CARD_TITLE}>Cumplimiento y tendencia</h2>
          </div>
          <div className="p-3">
            <Tabs defaultValue="mensual">
              <TabsList className={GESTION_TABS_LIST}>
                <TabsTrigger value="mensual" className={GESTION_TAB_TRIGGER}>
                  Mensual
                </TabsTrigger>
                <TabsTrigger value="tendencia" className={GESTION_TAB_TRIGGER}>
                  Tendencia
                </TabsTrigger>
              </TabsList>

              <TabsContent value="mensual" className="mt-3">
                {data.cumplimiento_mensual.length === 0 ? (
                  <div className="flex h-[240px] items-center justify-center">
                    <p className="text-xs text-slate-500">Sin datos</p>
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={data.cumplimiento_mensual}>
                      <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} vertical={false} />
                      <XAxis dataKey="mes" tick={CHART_AXIS} axisLine={false} tickLine={false} />
                      <YAxis tick={CHART_AXIS} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        labelStyle={TOOLTIP_LABEL_STYLE}
                        itemStyle={TOOLTIP_ITEM_STYLE}
                        cursor={{ fill: "rgba(255,255,255,0.04)" }}
                      />
                      <Legend
                        wrapperStyle={{ fontSize: 11, color: "#E2E8F0" }}
                        formatter={LEYENDA_FORMATTER}
                      />
                      <Bar
                        dataKey="total"
                        fill="#64748b"
                        name="Total"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={28}
                      />
                      <Bar
                        dataKey="completados"
                        fill="#6366f1"
                        name="Completados"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={28}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </TabsContent>

              <TabsContent value="tendencia" className="mt-3">
                {data.cumplimiento_mensual.length === 0 ? (
                  <div className="flex h-[240px] items-center justify-center">
                    <p className="text-xs text-slate-500">Sin datos</p>
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={data.cumplimiento_mensual}>
                      <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} vertical={false} />
                      <XAxis dataKey="mes" tick={CHART_AXIS} axisLine={false} tickLine={false} />
                      <YAxis tick={CHART_AXIS} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        labelStyle={TOOLTIP_LABEL_STYLE}
                        itemStyle={TOOLTIP_ITEM_STYLE}
                        cursor={{ fill: "rgba(255,255,255,0.04)" }}
                      />
                      <Legend
                        wrapperStyle={{ fontSize: 11, color: "#E2E8F0" }}
                        formatter={LEYENDA_FORMATTER}
                      />
                      <Bar
                        dataKey="total"
                        fill="#64748b"
                        name="Creados"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={28}
                      />
                      <Bar
                        dataKey="completados"
                        fill="#6366f1"
                        name="Completados"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={28}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </TabsContent>
            </Tabs>
          </div>
        </div>

        <div className={GESTION_CARD}>
          <div className={CARD_HEADER}>
            <h2 className={CARD_TITLE}>Top responsables</h2>
          </div>
          {data.top_responsables.length === 0 ? (
            <div className="flex h-[240px] items-center justify-center">
              <p className="text-xs text-slate-500">Sin datos</p>
            </div>
          ) : (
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
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
