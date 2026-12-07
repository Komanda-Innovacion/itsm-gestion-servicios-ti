import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DollarSign, Printer, BarChart3, TrendingUp, FileText } from "lucide-react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
  CartesianGrid,
  Cell,
} from "recharts";
import { formatCurrency } from "@/utils/formatters";
import { getChartColor } from "@/utils/chartColors";
import { cn } from "@/lib/utils";

interface TonerGeneralSummaryProps {
  avgCostPerPrint: number;
  monthlyCostTrend: Array<{ month: string; cost: number }>;
  totalTonersUsed: number;
  avgPrintsPerToner: number;
  costPerPrintByUnit: Array<{ unit: string; cost: number }>;
}

const TonerGeneralSummary: React.FC<TonerGeneralSummaryProps> = ({
  avgCostPerPrint,
  monthlyCostTrend,
  totalTonersUsed,
  avgPrintsPerToner,
  costPerPrintByUnit,
}) => {
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-popover border rounded-lg p-3 shadow-lg">
          <p className="font-semibold text-sm">
            {payload[0].payload.month || payload[0].payload.unit}
          </p>
          <p className="text-primary font-medium">
            {payload[0].name === "cost" && payload[0].payload.month
              ? formatCurrency(payload[0].value)
              : `$${payload[0].value.toFixed(6)}`}
          </p>
        </div>
      );
    }
    return null;
  };

  const kpis = [
    {
      title: "Costo por Impresión",
      value: `$${avgCostPerPrint.toFixed(6)}`,
      subtitle: "Promedio general",
      icon: DollarSign,
      color: "text-emerald-500",
      bg: "bg-emerald-500/10",
    },
    {
      title: "Tóneres Utilizados",
      value: totalTonersUsed.toLocaleString(),
      subtitle: "Total histórico",
      icon: Printer,
      color: "text-blue-500",
      bg: "bg-blue-500/10",
    },
    {
      title: "Impresiones por Tóner",
      value: Math.round(avgPrintsPerToner).toLocaleString(),
      subtitle: "Promedio",
      icon: FileText,
      color: "text-violet-500",
      bg: "bg-violet-500/10",
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <BarChart3 className="h-5 w-5 text-primary" />
        <h3 className="text-xl font-semibold">Resumen General</h3>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        {kpis.map((kpi, index) => (
          <Card key={index} className="overflow-hidden">
            <CardContent className="p-5">
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">{kpi.title}</p>
                  <p className="text-2xl font-bold tracking-tight">{kpi.value}</p>
                  <p className="text-xs text-muted-foreground">{kpi.subtitle}</p>
                </div>
                <div className={cn("p-2.5 rounded-xl", kpi.bg)}>
                  <kpi.icon className={cn("h-5 w-5", kpi.color)} />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Charts */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Monthly Cost Trend */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-medium flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
              Tendencia de Costo Mensual
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart
                data={monthlyCostTrend}
                margin={{ top: 10, right: 10, left: 0, bottom: 40 }}
              >
                <defs>
                  <linearGradient id="colorCost" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" vertical={false} />
                <XAxis
                  dataKey="month"
                  fontSize={10}
                  angle={-45}
                  textAnchor="end"
                  height={60}
                  tick={{ fill: "hsl(var(--muted-foreground))" }}
                />
                <YAxis
                  fontSize={10}
                  tickFormatter={(value) => `$${(value / 1000).toFixed(0)}k`}
                  tick={{ fill: "hsl(var(--muted-foreground))" }}
                />
                <Tooltip content={<CustomTooltip />} />
                <Area
                  type="monotone"
                  dataKey="cost"
                  stroke="hsl(var(--primary))"
                  strokeWidth={2}
                  fill="url(#colorCost)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Cost Per Print by Unit */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-medium flex items-center gap-2">
              <DollarSign className="h-4 w-4 text-muted-foreground" />
              Costo por Impresión por Unidad
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart
                data={costPerPrintByUnit}
                margin={{ top: 10, right: 10, left: 0, bottom: 60 }}
                layout="vertical"
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  className="stroke-muted"
                  horizontal={true}
                  vertical={false}
                />
                <XAxis
                  type="number"
                  fontSize={10}
                  tickFormatter={(value) => `$${value.toFixed(4)}`}
                  tick={{ fill: "hsl(var(--muted-foreground))" }}
                />
                <YAxis
                  type="category"
                  dataKey="unit"
                  fontSize={10}
                  width={100}
                  tick={{ fill: "hsl(var(--muted-foreground))" }}
                />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="cost" radius={[0, 4, 4, 0]} maxBarSize={24}>
                  {costPerPrintByUnit.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={getChartColor(index)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default TonerGeneralSummary;
