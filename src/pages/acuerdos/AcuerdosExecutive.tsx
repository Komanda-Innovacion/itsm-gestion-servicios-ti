import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { acuerdoService } from "@/services/acuerdoService";
import { ACUERDO_PRIORIDAD_CONFIG, ACUERDO_ESTADO_CONFIG } from "@/types/acuerdos";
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

const PRIORIDAD_COLORS: Record<string, string> = {
  baja: "#22c55e",
  media: "#f59e0b",
  alta: "#ef4444",
  critica: "#dc2626",
};

const CHART_COLORS = ["#6366f1", "#22c55e", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899"];

export default function AcuerdosExecutivePage() {
  const { data, isLoading } = useQuery({
    queryKey: ["acuerdos-dashboard"],
    queryFn: () => acuerdoService.getDashboardData(),
    refetchInterval: 30000,
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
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

  if (!data) {
    return <div className="text-center py-12 text-muted-foreground">Error al cargar datos</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Seguimiento Ejecutivo</h1>
        <p className="text-muted-foreground">
          Vista global para dirección - indicadores de cumplimiento
        </p>
      </div>

      {/* Resumen ejecutivo */}
      <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
        <Card className="border-l-4 border-l-red-500">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Vencidos</p>
            <p className="text-3xl font-bold text-red-500">{data.vencidos}</p>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-orange-500">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Próximos a vencer</p>
            <p className="text-3xl font-bold text-orange-500">{data.proximos_vencer}</p>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-yellow-500">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Pendientes</p>
            <p className="text-3xl font-bold text-yellow-500">{data.pendientes}</p>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-green-500">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Completados</p>
            <p className="text-3xl font-bold text-green-500">{data.completados}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Pendientes por área */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Pendientes por Área</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={data.por_area}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="area" tick={{ fontSize: 11 }} />
                <YAxis />
                <Tooltip />
                <Bar dataKey="count" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Cumplimiento mensual */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Cumplimiento Mensual</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={data.cumplimiento_mensual}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="mes" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="total"
                  stroke="#e5e7eb"
                  name="Total"
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="completados"
                  stroke="#22c55e"
                  name="Completados"
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Top responsables */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Top Responsables</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {data.top_responsables.map((r, idx) => {
                const pct = r.total > 0 ? Math.round((r.completados / r.total) * 100) : 0;
                return (
                  <div key={r.user_id}>
                    <div className="flex items-center justify-between text-sm mb-1">
                      <div className="flex items-center gap-2">
                        <span className="text-muted-foreground w-5">{idx + 1}</span>
                        <span className="font-medium">{r.nombre}</span>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {r.completados}/{r.total} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-green-500 rounded-full"
                        style={{ width: `${Math.min(pct, 100)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
              {data.top_responsables.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-4">Sin datos</p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Acuerdos por prioridad */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Acuerdos por Prioridad</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {data.por_prioridad
                .filter((e) => e.count > 0)
                .map((entry) => (
                  <div key={entry.prioridad} className="flex items-center justify-between">
                    <Badge
                      variant={
                        ACUERDO_PRIORIDAD_CONFIG[
                          entry.prioridad as keyof typeof ACUERDO_PRIORIDAD_CONFIG
                        ]?.variant as any
                      }
                    >
                      {ACUERDO_PRIORIDAD_CONFIG[
                        entry.prioridad as keyof typeof ACUERDO_PRIORIDAD_CONFIG
                      ]?.label || entry.prioridad}
                    </Badge>
                    <div className="flex items-center gap-2">
                      <div className="w-32 h-2 bg-muted rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${data.total > 0 ? (entry.count / data.total) * 100 : 0}%`,
                            backgroundColor: PRIORIDAD_COLORS[entry.prioridad] || "#6366f1",
                          }}
                        />
                      </div>
                      <span className="text-sm font-medium w-8 text-right">{entry.count}</span>
                    </div>
                  </div>
                ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tendencia de acuerdos */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Tendencia de Acuerdos</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={data.cumplimiento_mensual}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="mes" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="total" fill="#e5e7eb" name="Creados" radius={[4, 4, 0, 0]} />
              <Bar dataKey="completados" fill="#22c55e" name="Completados" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}
