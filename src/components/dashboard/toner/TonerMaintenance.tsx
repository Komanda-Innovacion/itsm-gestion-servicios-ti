import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Wrench, Clock, AlertTriangle, TrendingUp, Timer, Activity } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
  CartesianGrid,
  Cell,
} from "recharts";
import { Progress } from "@/components/ui/progress";
import { getChartColor } from "@/utils/chartColors";
import { cn } from "@/lib/utils";

interface TonerMaintenanceProps {
  avgDaysPerToner: number;
  avgDaysPerTonerByUnit: Array<{ unit: string; avgDays: number }>;
  avgPrintsByUnit: Array<{ unit: string; avgPrints: number }>;
  tonersChangesByUnit: Array<{ unit: string; changes: number }>;
  avgReplacementTime: number;
  failureRate: number;
  theoreticalVsActualYield: number;
}

const TonerMaintenance: React.FC<TonerMaintenanceProps> = ({
  avgDaysPerToner,
  avgDaysPerTonerByUnit,
  avgPrintsByUnit,
  tonersChangesByUnit,
  avgReplacementTime,
  failureRate,
  theoreticalVsActualYield,
}) => {
  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-popover border rounded-lg p-3 shadow-lg">
          <p className="font-semibold text-sm">{payload[0].payload.unit}</p>
          <p className="text-primary font-medium">{payload[0].value} cambios</p>
        </div>
      );
    }
    return null;
  };

  const getReplacementTimeStatus = (time: number) => {
    if (time <= 1) return { color: "text-green-500", bg: "bg-green-500/10", label: "Óptimo" };
    if (time <= 3) return { color: "text-amber-500", bg: "bg-amber-500/10", label: "Aceptable" };
    return { color: "text-red-500", bg: "bg-red-500/10", label: "Lento" };
  };

  const replacementStatus = getReplacementTimeStatus(avgReplacementTime);
  const yieldPercentage = theoreticalVsActualYield * 100;

  const kpis = [
    {
      title: "Duración Promedio",
      value: `${Math.round(avgDaysPerToner)}`,
      unit: "días/tóner",
      icon: Clock,
      color: "text-blue-500",
      bg: "bg-blue-500/10",
    },
    {
      title: "Tiempo Reemplazo",
      value: avgReplacementTime.toFixed(1),
      unit: "días promedio",
      icon: Timer,
      color: replacementStatus.color,
      bg: replacementStatus.bg,
      badge: replacementStatus.label,
    },
    {
      title: "Tasa de Fallas",
      value: `${(failureRate * 100).toFixed(1)}%`,
      unit: "de los tóneres",
      icon: AlertTriangle,
      color: failureRate > 0.1 ? "text-red-500" : "text-amber-500",
      bg: failureRate > 0.1 ? "bg-red-500/10" : "bg-amber-500/10",
    },
    {
      title: "Rendimiento Real",
      value: `${yieldPercentage.toFixed(0)}%`,
      unit: "vs teórico",
      icon: Activity,
      color: yieldPercentage >= 90 ? "text-green-500" : "text-amber-500",
      bg: yieldPercentage >= 90 ? "bg-green-500/10" : "bg-amber-500/10",
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Wrench className="h-5 w-5 text-primary" />
        <h3 className="text-xl font-semibold">Mantenimiento y Operación</h3>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
        {kpis.map((kpi, index) => (
          <Card key={index} className="overflow-hidden">
            <CardContent className="p-4">
              <div className="flex items-start justify-between mb-3">
                <div className={cn("p-2 rounded-lg", kpi.bg)}>
                  <kpi.icon className={cn("h-4 w-4", kpi.color)} />
                </div>
                {kpi.badge && (
                  <span className={cn("text-xs px-2 py-0.5 rounded-full", kpi.bg, kpi.color)}>
                    {kpi.badge}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground mb-1">{kpi.title}</p>
              <p className={cn("text-2xl font-bold", kpi.color)}>{kpi.value}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{kpi.unit}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Avg Days per Toner by Unit Chart */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-medium flex items-center gap-2">
            <Clock className="h-4 w-4 text-muted-foreground" />
            Tiempo Promedio de Cambio por Unidad de Negocio
          </CardTitle>
        </CardHeader>
        <CardContent>
          {avgDaysPerTonerByUnit.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart
                data={avgDaysPerTonerByUnit}
                margin={{ top: 10, right: 10, left: 0, bottom: 80 }}
              >
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" vertical={false} />
                <XAxis
                  dataKey="unit"
                  fontSize={9}
                  angle={-45}
                  textAnchor="end"
                  height={80}
                  interval={0}
                  tick={{ fill: "hsl(var(--muted-foreground))" }}
                />
                <YAxis
                  fontSize={10}
                  tick={{ fill: "hsl(var(--muted-foreground))" }}
                  label={{
                    value: "días",
                    angle: -90,
                    position: "insideLeft",
                    style: { fill: "hsl(var(--muted-foreground))", fontSize: 10 },
                  }}
                />
                <Tooltip
                  content={({ active, payload }: any) => {
                    if (active && payload && payload.length) {
                      return (
                        <div className="bg-popover border rounded-lg p-3 shadow-lg">
                          <p className="font-semibold text-sm">{payload[0].payload.unit}</p>
                          <p className="text-primary font-medium">
                            {payload[0].value} días promedio
                          </p>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Bar dataKey="avgDays" radius={[4, 4, 0, 0]} maxBarSize={35}>
                  {avgDaysPerTonerByUnit.map((_, index) => (
                    <Cell key={`cell-days-${index}`} fill={getChartColor(index)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[280px] flex items-center justify-center text-muted-foreground text-sm">
              No hay datos disponibles
            </div>
          )}
        </CardContent>
      </Card>

      {/* Avg Prints by Unit Chart */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-medium flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
            Rendimiento Promedio (Impresiones) por Unidad de Negocio
          </CardTitle>
        </CardHeader>
        <CardContent>
          {avgPrintsByUnit.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={avgPrintsByUnit} margin={{ top: 10, right: 10, left: 0, bottom: 80 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" vertical={false} />
                <XAxis
                  dataKey="unit"
                  fontSize={9}
                  angle={-45}
                  textAnchor="end"
                  height={80}
                  interval={0}
                  tick={{ fill: "hsl(var(--muted-foreground))" }}
                />
                <YAxis
                  fontSize={10}
                  tick={{ fill: "hsl(var(--muted-foreground))" }}
                  tickFormatter={(value) => `${(value / 1000).toFixed(0)}k`}
                />
                <Tooltip
                  content={({ active, payload }: any) => {
                    if (active && payload && payload.length) {
                      return (
                        <div className="bg-popover border rounded-lg p-3 shadow-lg">
                          <p className="font-semibold text-sm">{payload[0].payload.unit}</p>
                          <p className="text-primary font-medium">
                            {Math.round(payload[0].value).toLocaleString()} impresiones
                          </p>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Bar dataKey="avgPrints" radius={[4, 4, 0, 0]} maxBarSize={35}>
                  {avgPrintsByUnit.map((_, index) => (
                    <Cell key={`cell-prints-${index}`} fill={getChartColor(index)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[280px] flex items-center justify-center text-muted-foreground text-sm">
              No hay datos disponibles
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Changes by Unit */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-medium">Cambios por Unidad de Negocio</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart
                data={tonersChangesByUnit}
                margin={{ top: 10, right: 10, left: 0, bottom: 80 }}
              >
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" vertical={false} />
                <XAxis
                  dataKey="unit"
                  fontSize={9}
                  angle={-45}
                  textAnchor="end"
                  height={80}
                  interval={0}
                  tick={{ fill: "hsl(var(--muted-foreground))" }}
                />
                <YAxis fontSize={10} tick={{ fill: "hsl(var(--muted-foreground))" }} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="changes" radius={[4, 4, 0, 0]} maxBarSize={35}>
                  {tonersChangesByUnit.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={getChartColor(index)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Yield Comparison - Visual */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-medium flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
              Rendimiento Real vs Teórico
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Visual gauge */}
            <div className="relative pt-4">
              <div className="flex justify-between mb-2">
                <span className="text-sm font-medium">Rendimiento Actual</span>
                <span
                  className={cn(
                    "text-sm font-bold",
                    yieldPercentage >= 90
                      ? "text-green-500"
                      : yieldPercentage >= 70
                        ? "text-amber-500"
                        : "text-red-500",
                  )}
                >
                  {yieldPercentage.toFixed(0)}%
                </span>
              </div>
              <div className="relative h-4 rounded-full bg-muted overflow-hidden">
                <div
                  className={cn(
                    "absolute inset-y-0 left-0 rounded-full transition-all duration-500",
                    yieldPercentage >= 90
                      ? "bg-gradient-to-r from-green-500 to-green-400"
                      : yieldPercentage >= 70
                        ? "bg-gradient-to-r from-amber-500 to-amber-400"
                        : "bg-gradient-to-r from-red-500 to-red-400",
                  )}
                  style={{ width: `${Math.min(yieldPercentage, 100)}%` }}
                />
                {/* Target indicator at 100% */}
                <div className="absolute top-0 bottom-0 right-0 w-0.5 bg-foreground/30" />
              </div>
            </div>

            {/* Comparison cards */}
            <div className="grid grid-cols-2 gap-3">
              <div className="text-center p-4 rounded-xl bg-muted/50 border border-border/50">
                <p className="text-xs text-muted-foreground mb-1">Teórico</p>
                <p className="text-2xl font-bold">100%</p>
                <p className="text-xs text-muted-foreground">1,800 pág/tóner</p>
              </div>
              <div
                className={cn(
                  "text-center p-4 rounded-xl border",
                  yieldPercentage >= 90
                    ? "bg-green-500/5 border-green-500/20"
                    : yieldPercentage >= 70
                      ? "bg-amber-500/5 border-amber-500/20"
                      : "bg-red-500/5 border-red-500/20",
                )}
              >
                <p className="text-xs text-muted-foreground mb-1">Real</p>
                <p
                  className={cn(
                    "text-2xl font-bold",
                    yieldPercentage >= 90
                      ? "text-green-500"
                      : yieldPercentage >= 70
                        ? "text-amber-500"
                        : "text-red-500",
                  )}
                >
                  {yieldPercentage.toFixed(0)}%
                </p>
                <p className="text-xs text-muted-foreground">
                  {Math.round(1800 * theoreticalVsActualYield).toLocaleString()} pág/tóner
                </p>
              </div>
            </div>

            <div
              className={cn(
                "text-center text-sm p-3 rounded-lg",
                yieldPercentage >= 90
                  ? "bg-green-500/10 text-green-600"
                  : "bg-amber-500/10 text-amber-600",
              )}
            >
              {yieldPercentage >= 90
                ? "✅ Rendimiento dentro del rango esperado"
                : "⚠️ Rendimiento por debajo del esperado"}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default TonerMaintenance;
