/**
 * Lecturas del gasto del módulo de Servicios.
 *
 * - Distribución por categoría: lista ordenada con barra proporcional (más
 *   legible que una torta y sin leyenda de colores difficultosa).
 * - Top de proveedores: barras horizontales.
 * - Evolución mensual: línea con área suave.
 *
 * Los colores salen de los tokens del tema (`hsl(var(--primary))`), así que las
 * gráficas respetan el modo oscuro en lugar de fijar un azul.
 */
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Skeleton } from "@/components/ui/skeleton";
import { formatearMoneda } from "@/services/subscriptionLogic";
import type { EstadisticasSuscripciones } from "@/services/subscriptionStatsService";

const MONEDA = (importe: number) => formatearMoneda(importe, "MXN");
const COLOR_PRIMARIO = "#6366F1";
const COLOR_EJE = "hsl(var(--muted-foreground))";
const COLOR_REJILLA = "hsl(var(--border))";

interface TooltipDatos {
  active?: boolean;
  payload?: Array<{ value?: number | string; name?: string }>;
  label?: string | number;
}

const TooltipContenido = ({ active, payload, label }: TooltipDatos) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="ki-portal rounded-lg border border-white/[0.08] bg-[#171C2A] px-3 py-2 text-xs text-slate-100 shadow-2xl shadow-black/60">
      <p className="font-medium">{label}</p>
      <p className="tabular-nums text-muted-foreground">{MONEDA(Number(payload[0].value ?? 0))}</p>
    </div>
  );
};

export const ServiciosDistribucion = ({
  stats,
  cargando,
}: {
  stats: EstadisticasSuscripciones | undefined;
  cargando: boolean;
}) => {
  if (cargando) return <Skeleton className="h-72 w-full rounded-xl" />;
  if (!stats) return null;

  const maxCategoria = Math.max(...stats.porCategoria.map((c) => c.valor), 0);

  return (
    <section
      aria-label="Gasto mensual por categoría"
      className="flex h-full flex-col overflow-hidden rounded-xl border border-white/[0.06] bg-[#131722]"
    >
      <header className="border-b border-white/[0.06] px-4 py-3">
        <h2 className="type-section-title">Gasto mensual por categoría</h2>
        <p className="type-meta mt-1">
          Sólo servicios en vigor (excluye cancelados y suspendidos).
        </p>
      </header>
      <div className="flex-1 p-4">
        {stats.porCategoria.length === 0 ? (
          <p className="type-meta py-10 text-center">
            Todavía no hay servicios registrados.
          </p>
        ) : (
          <ul className="space-y-3.5">
            {stats.porCategoria.slice(0, 8).map((c) => {
              const pct = maxCategoria > 0 ? Math.round((c.valor / maxCategoria) * 100) : 0;
              return (
                <li key={c.nombre}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-sm">{c.nombre}</span>
                    <span className="shrink-0 text-sm font-medium tabular-nums">
                      {MONEDA(c.valor)}
                    </span>
                  </div>
                  <div
                    className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"
                    role="img"
                    aria-label={`${c.nombre}: ${MONEDA(c.valor)}`}
                  >
                    <div
                      className="h-full rounded-full bg-indigo-500"
                      style={{ width: `${Math.max(pct, 2)}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
};

export const ServiciosCharts = ({
  stats,
  cargando,
}: {
  stats: EstadisticasSuscripciones | undefined;
  cargando: boolean;
}) => {
  if (cargando) {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <Skeleton key={i} className="h-72 w-full rounded-xl" />
        ))}
      </div>
    );
  }
  if (!stats) return null;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section
        aria-label="Gasto mensual por proveedor"
        className="flex flex-col overflow-hidden rounded-xl border border-white/[0.06] bg-[#131722]"
      >
        <header className="border-b border-white/[0.06] px-4 py-3">
          <h2 className="type-section-title">Top proveedores</h2>
          <p className="type-meta mt-1">Mayor compromiso mensual equivalente.</p>
        </header>
        <div className="flex-1 p-4">
          {stats.porProveedor.length === 0 ? (
            <p className="type-meta py-10 text-center">
              Todavía no hay proveedores con gasto asignado.
            </p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stats.porProveedor}
                  layout="vertical"
                  margin={{ left: 8, right: 16, top: 4, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={COLOR_REJILLA} horizontal={false} />
                  <XAxis
                    type="number"
                    tickFormatter={(v) => MONEDA(Number(v))}
                    fontSize={11}
                    tick={{ fill: COLOR_EJE }}
                    stroke={COLOR_REJILLA}
                  />
                  <YAxis
                    type="category"
                    dataKey="nombre"
                    width={120}
                    fontSize={11}
                    tick={{ fill: COLOR_EJE }}
                    stroke={COLOR_REJILLA}
                  />
                  <Tooltip
                    cursor={{ fill: "hsl(var(--muted))", opacity: 0.5 }}
                    content={<TooltipContenido />}
                  />
                  <Bar dataKey="valor" radius={[0, 4, 4, 0]} maxBarSize={22}>
                    {stats.porProveedor.map((p) => (
                      <Cell key={p.nombre} fill={COLOR_PRIMARIO} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      <section
        aria-label="Evolución del gasto pagado"
        className="flex flex-col overflow-hidden rounded-xl border border-white/[0.06] bg-[#131722]"
      >
        <header className="border-b border-white/[0.06] px-4 py-3">
          <h2 className="type-section-title">Evolución del gasto pagado</h2>
          <p className="type-meta mt-1">
            Suma de pagos realizados por mes (últimos 12 meses).
          </p>
        </header>
        <div className="flex-1 p-4">
          {stats.evolucionMensual.length === 0 ? (
            <p className="type-meta py-12 text-center">
              Aún no hay pagos registrados.
            </p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats.evolucionMensual} margin={{ left: 4, right: 12 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={COLOR_REJILLA} vertical={false} />
                  <XAxis
                    dataKey="mes"
                    fontSize={11}
                    tick={{ fill: COLOR_EJE }}
                    stroke={COLOR_REJILLA}
                  />
                  <YAxis
                    fontSize={11}
                    width={92}
                    tickFormatter={(v) => MONEDA(Number(v))}
                    tick={{ fill: COLOR_EJE }}
                    stroke={COLOR_REJILLA}
                  />
                  <Tooltip content={<TooltipContenido />} />
                  <Area
                    type="monotone"
                    dataKey="monto"
                    stroke={COLOR_PRIMARIO}
                    strokeWidth={2}
                    fill={COLOR_PRIMARIO}
                    fillOpacity={0.1}
                    dot={{ r: 3, strokeWidth: 0, fill: COLOR_PRIMARIO }}
                    activeDot={{ r: 5 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
