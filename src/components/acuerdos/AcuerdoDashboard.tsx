import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  Legend,
} from "recharts";

const ESTADO_COLORS: Record<string, string> = {
  pendiente: "#f59e0b",
  en_proceso: "#6366f1",
  completado: "#22c55e",
  vencido: "#ef4444",
  en_espera: "#8b5cf6",
  cancelado: "#6b7280",
};

const PRIORIDAD_COLORS: Record<string, string> = {
  baja: "#22c55e",
  media: "#f59e0b",
  alta: "#ef4444",
  critica: "#dc2626",
};

const CHART_COLORS = ["#6366f1", "#22c55e", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899"];

export function AcuerdoDashboard() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["acuerdos-dashboard"],
    queryFn: () => acuerdoService.getDashboardData(),
    refetchInterval: 30000,
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-4">
                <Skeleton className="h-20 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardContent className="p-4">
              <Skeleton className="h-[300px] w-full" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <Skeleton className="h-[300px] w-full" />
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return <div className="text-center py-12 text-muted-foreground">Error al cargar dashboard</div>;
  }

  return (
    <div className="space-y-6">
      <AcuerdoKPICards data={data} />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {/* Acuerdos por Estado */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Acuerdos por Estado</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={250}>
              <PieChart>
                <Pie
                  data={data.por_estado.filter((e) => e.count > 0)}
                  dataKey="count"
                  nameKey="estado"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  label={({ estado, count }) => `${estado}: ${count}`}
                >
                  {data.por_estado
                    .filter((e) => e.count > 0)
                    .map((entry) => (
                      <Cell key={entry.estado} fill={ESTADO_COLORS[entry.estado] || "#6b7280"} />
                    ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Acuerdos por Prioridad */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Acuerdos por Prioridad</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={250}>
              <PieChart>
                <Pie
                  data={data.por_prioridad.filter((e) => e.count > 0)}
                  dataKey="count"
                  nameKey="prioridad"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  label={({ prioridad, count }) => `${prioridad}: ${count}`}
                >
                  {data.por_prioridad
                    .filter((e) => e.count > 0)
                    .map((entry) => (
                      <Cell
                        key={entry.prioridad}
                        fill={PRIORIDAD_COLORS[entry.prioridad] || "#6b7280"}
                      />
                    ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Acuerdos por Área */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Acuerdos por Área</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={data.por_area}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="area" tick={{ fontSize: 11 }} />
                <YAxis />
                <Tooltip />
                <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Cumplimiento Mensual */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-sm">Cumplimiento Mensual</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={data.cumplimiento_mensual}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="mes" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="total" fill="#e5e7eb" name="Total" radius={[4, 4, 0, 0]} />
                <Bar
                  dataKey="completados"
                  fill="#22c55e"
                  name="Completados"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Top Responsables */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Top Responsables</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {data.top_responsables.slice(0, 5).map((r, idx) => (
                <div key={r.user_id} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground w-5">{idx + 1}.</span>
                    <span className="text-sm truncate max-w-[120px]">{r.nombre}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-green-500">{r.completados}</span>
                    <span className="text-muted-foreground">/</span>
                    <span>{r.total}</span>
                    <span className="text-muted-foreground">
                      ({r.total > 0 ? Math.round((r.completados / r.total) * 100) : 0}%)
                    </span>
                  </div>
                </div>
              ))}
              {data.top_responsables.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-4">Sin datos</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
