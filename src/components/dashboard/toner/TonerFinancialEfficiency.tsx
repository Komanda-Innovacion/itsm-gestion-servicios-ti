import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DollarSign,
  TrendingUp,
  PiggyBank,
  PieChart,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";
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
import { formatCurrency } from "@/utils/formatters";
import { getChartColor } from "@/utils/chartColors";
import { cn } from "@/lib/utils";

interface TonerFinancialEfficiencyProps {
  costPerPrintByUnit: Array<{ unit: string; cost: number }>;
  yieldVariation: number;
  estimatedSavings: number;
  tonerBudgetPercentage: number;
}

const TonerFinancialEfficiency: React.FC<TonerFinancialEfficiencyProps> = ({
  costPerPrintByUnit,
  yieldVariation,
  estimatedSavings,
  tonerBudgetPercentage,
}) => {
  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-popover border rounded-lg p-3 shadow-lg">
          <p className="font-semibold text-sm">{payload[0].payload.unit}</p>
          <p className="text-primary font-medium">${payload[0].value.toFixed(6)} por impresión</p>
        </div>
      );
    }
    return null;
  };

  // Find min and max cost units
  const sortedByCost = [...costPerPrintByUnit].sort((a, b) => a.cost - b.cost);
  const mostEfficient = sortedByCost[0];
  const leastEfficient = sortedByCost[sortedByCost.length - 1];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <DollarSign className="h-5 w-5 text-primary" />
        <h3 className="text-xl font-semibold">Eficiencia Financiera</h3>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="overflow-hidden">
          <CardContent className="p-5">
            <div className="flex items-start justify-between">
              <div className="space-y-1">
                <p className="text-sm text-muted-foreground">Variación de Rendimiento</p>
                <p className="text-2xl font-bold tracking-tight">{yieldVariation.toFixed(1)}%</p>
                <p className="text-xs text-muted-foreground">entre modelos</p>
              </div>
              <div className="p-2.5 rounded-xl bg-violet-500/10">
                <TrendingUp className="h-5 w-5 text-violet-500" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-green-500/20 bg-gradient-to-br from-green-500/5 to-transparent">
          <CardContent className="p-5">
            <div className="flex items-start justify-between">
              <div className="space-y-1">
                <p className="text-sm text-muted-foreground">Ahorro Potencial</p>
                <p className="text-2xl font-bold tracking-tight text-green-500">
                  {formatCurrency(estimatedSavings)}
                </p>
                <p className="text-xs text-muted-foreground">con alto rendimiento</p>
              </div>
              <div className="p-2.5 rounded-xl bg-green-500/10">
                <PiggyBank className="h-5 w-5 text-green-500" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardContent className="p-5">
            <div className="flex items-start justify-between">
              <div className="space-y-1">
                <p className="text-sm text-muted-foreground">Presupuesto TI</p>
                <p className="text-2xl font-bold tracking-tight">{tonerBudgetPercentage}%</p>
                <p className="text-xs text-muted-foreground">gasto en tóner</p>
              </div>
              <div className="p-2.5 rounded-xl bg-blue-500/10">
                <PieChart className="h-5 w-5 text-blue-500" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {/* Cost Per Print by Unit - Takes 2 columns */}
        <Card className="md:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-medium">Costo por Impresión por Unidad</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart
                data={costPerPrintByUnit}
                margin={{ top: 10, right: 10, left: 0, bottom: 80 }}
              >
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" vertical={false} />
                <XAxis
                  dataKey="unit"
                  fontSize={10}
                  angle={-45}
                  textAnchor="end"
                  height={80}
                  interval={0}
                  tick={{ fill: "hsl(var(--muted-foreground))" }}
                />
                <YAxis
                  fontSize={10}
                  tickFormatter={(value) => `$${value.toFixed(4)}`}
                  tick={{ fill: "hsl(var(--muted-foreground))" }}
                />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="cost" radius={[4, 4, 0, 0]} maxBarSize={35}>
                  {costPerPrintByUnit.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={getChartColor(index)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Efficiency Comparison */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-medium">Comparación de Eficiencia</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {mostEfficient && (
              <div className="p-4 rounded-xl bg-green-500/5 border border-green-500/20">
                <div className="flex items-center gap-2 mb-2">
                  <ArrowDownRight className="h-4 w-4 text-green-500" />
                  <span className="text-xs font-medium text-green-600">Más Eficiente</span>
                </div>
                <p className="font-medium truncate">{mostEfficient.unit}</p>
                <p className="text-lg font-bold text-green-500">${mostEfficient.cost.toFixed(6)}</p>
                <p className="text-xs text-muted-foreground">por impresión</p>
              </div>
            )}

            {leastEfficient && leastEfficient !== mostEfficient && (
              <div className="p-4 rounded-xl bg-red-500/5 border border-red-500/20">
                <div className="flex items-center gap-2 mb-2">
                  <ArrowUpRight className="h-4 w-4 text-red-500" />
                  <span className="text-xs font-medium text-red-600">Menos Eficiente</span>
                </div>
                <p className="font-medium truncate">{leastEfficient.unit}</p>
                <p className="text-lg font-bold text-red-500">${leastEfficient.cost.toFixed(6)}</p>
                <p className="text-xs text-muted-foreground">por impresión</p>
              </div>
            )}

            {mostEfficient && leastEfficient && mostEfficient !== leastEfficient && (
              <div className="p-3 rounded-lg bg-muted/50 text-center">
                <p className="text-xs text-muted-foreground mb-1">Diferencia</p>
                <p className="font-bold text-amber-500">
                  {(
                    ((leastEfficient.cost - mostEfficient.cost) / mostEfficient.cost) *
                    100
                  ).toFixed(0)}
                  %
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Savings Analysis */}
      <Card className="bg-gradient-to-r from-green-500/5 via-transparent to-transparent border-green-500/20">
        <CardContent className="p-6">
          <div className="flex flex-col md:flex-row md:items-center gap-4">
            <div className="p-3 rounded-2xl bg-green-500/10 w-fit">
              <PiggyBank className="h-8 w-8 text-green-500" />
            </div>
            <div className="flex-1">
              <h4 className="font-semibold text-lg">Oportunidad de Ahorro</h4>
              <p className="text-sm text-muted-foreground mt-1">
                Utilizando tóneres de alto rendimiento (20% más eficientes) se podría generar un
                ahorro estimado de:
              </p>
            </div>
            <div className="text-right">
              <p className="text-3xl font-bold text-green-500">
                {formatCurrency(estimatedSavings)}
              </p>
              <p className="text-sm text-muted-foreground">ahorro potencial</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default TonerFinancialEfficiency;
