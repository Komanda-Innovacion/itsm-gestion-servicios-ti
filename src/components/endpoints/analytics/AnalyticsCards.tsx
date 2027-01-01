import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/endpoints/endpoint-ui";

export const CHART_COLORS = [
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#64748b",
  "#ec4899",
];

export function ChartCard({
  title,
  hint,
  to,
  children,
  asOf,
  className,
}: {
  title: string;
  hint?: string;
  to?: string;
  children: React.ReactNode;
  asOf?: string | null;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0 pb-2">
        <div>
          <CardTitle className="text-base">{title}</CardTitle>
          {hint && <p className="type-meta mt-0.5">{hint}</p>}
        </div>
        {to && (
          <Link
            to={to}
            className="flex items-center gap-1 text-xs text-primary hover:underline"
            aria-label={`Ver detalle de ${title}`}
          >
            Detalle <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        )}
      </CardHeader>
      <CardContent>
        {children}
        {asOf && (
          <p className="mt-2 text-[11px] text-muted-foreground">
            Actualizado: {new Date(asOf).toLocaleString("es-MX")}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function NoData({ what }: { what: string }) {
  return (
    <EmptyState
      title="Sin datos suficientes"
      hint={`${what}. No se muestran estimaciones sin base.`}
    />
  );
}

export function OsDonutCard({
  data,
  to,
}: {
  data: { name: string; value: number }[];
  to?: string;
}) {
  const total = data.reduce((a, d) => a + d.value, 0);
  return (
    <ChartCard
      title="Sistema operativo"
      hint="Endpoints con agente activo. Cantidad y % del total evaluable."
      to={to}
    >
      {total === 0 ? (
        <NoData what="Ningún endpoint con OS reportado" />
      ) : (
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey="value"
                nameKey="name"
                innerRadius={55}
                outerRadius={85}
                paddingAngle={2}
                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
              >
                {data.map((_, i) => (
                  <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                formatter={(v: number) => [`${v} (${((v / total) * 100).toFixed(1)}%)`, "Equipos"]}
              />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

export function BuCoverageCard({
  data,
}: {
  data: {
    business_unit: string;
    activos_registrados: number;
    agentes_activos: number;
    reportan_ok: number;
    sin_reporte: number;
    nunca_reportado: number;
  }[];
}) {
  const rows = data.map((d) => ({
    name:
      d.business_unit?.length > 18 ? `${d.business_unit.slice(0, 17)}…` : (d.business_unit ?? "—"),
    Registrados: Number(d.activos_registrados ?? 0),
    "Con agente": Number(d.agentes_activos ?? 0),
    Reportan: Number(d.reportan_ok ?? 0),
    "Sin reporte": Number(d.sin_reporte ?? 0) + Number(d.nunca_reportado ?? 0),
  }));
  return (
    <ChartCard
      title="Cobertura por sucursal"
      hint="Registrados (inventario) vs con agente vs reportan. No confundir activos físicos con agentes."
      to="/endpoints/inventario"
    >
      {rows.length === 0 ? (
        <NoData what="Sin sucursales con datos" />
      ) : (
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 12 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} />
              <XAxis type="number" allowDecimals={false} />
              <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 12 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="Registrados" fill="#64748b" />
              <Bar dataKey="Con agente" fill="#0ea5e9" />
              <Bar dataKey="Reportan" fill="#10b981" />
              <Bar dataKey="Sin reporte" fill="#ef4444" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

export function ComplianceStackedCard({
  data,
}: {
  data: {
    business_unit: string;
    cumplen: number;
    con_pendientes: number;
    con_reinicio: number;
    con_errores: number;
    sin_datos: number;
  }[];
}) {
  const rows = data.map((d) => ({
    name:
      d.business_unit?.length > 16 ? `${d.business_unit.slice(0, 15)}…` : (d.business_unit ?? "—"),
    Cumplen: Number(d.cumplen ?? 0),
    Pendientes: Number(d.con_pendientes ?? 0),
    Reinicio: Number(d.con_reinicio ?? 0),
    Errores: Number(d.con_errores ?? 0),
    "Sin datos": Number(d.sin_datos ?? 0),
  }));
  return (
    <ChartCard
      title="Cumplimiento por sucursal"
      hint="Denominador: agentes activos con reporte reciente. «Sin datos» se excluye del % y se muestra aparte."
      to="/endpoints/actualizaciones"
    >
      {rows.length === 0 ? (
        <NoData what="Sin agentes activos para evaluar" />
      ) : (
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 12 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} />
              <XAxis type="number" allowDecimals={false} />
              <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 12 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="Cumplen" stackId="a" fill="#10b981" />
              <Bar dataKey="Pendientes" stackId="a" fill="#f59e0b" />
              <Bar dataKey="Reinicio" stackId="a" fill="#0ea5e9" />
              <Bar dataKey="Errores" stackId="a" fill="#ef4444" />
              <Bar dataKey="Sin datos" stackId="a" fill="#cbd5e1" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

export function SimpleBarCard({
  title,
  hint,
  data,
  to,
  color = "#0ea5e9",
}: {
  title: string;
  hint?: string;
  data: { name: string; value: number }[];
  to?: string;
  color?: string;
}) {
  return (
    <ChartCard title={title} hint={hint} to={to}>
      {data.length === 0 ? (
        <NoData what="Sin registros en este corte" />
      ) : (
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.slice(0, 12)} margin={{ bottom: 40 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11 }}
                interval={0}
                angle={-25}
                textAnchor="end"
                height={60}
              />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="value" fill={color} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}
