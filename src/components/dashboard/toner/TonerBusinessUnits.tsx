import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Building2, Trophy, Printer, Medal } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
  CartesianGrid,
  Cell,
  PieChart,
  Pie,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { getChartColor } from "@/utils/chartColors";
import { cn } from "@/lib/utils";

interface TonerBusinessUnitsProps {
  tonersConsumedByUnit: Array<{ unit: string; count: number }>;
  efficiencyRanking: Array<{
    rank: number;
    unit: string;
    efficiencyIndex: number;
    avgPrints: number;
    costPerPrint: number;
  }>;
}

const TonerBusinessUnits: React.FC<TonerBusinessUnitsProps> = ({
  tonersConsumedByUnit,
  efficiencyRanking,
}) => {
  const getMedalIcon = (rank: number) => {
    if (rank === 1)
      return (
        <div className="w-8 h-8 rounded-full bg-amber-400 flex items-center justify-center text-amber-900 font-bold">
          1
        </div>
      );
    if (rank === 2)
      return (
        <div className="w-8 h-8 rounded-full bg-gray-300 flex items-center justify-center text-gray-700 font-bold">
          2
        </div>
      );
    if (rank === 3)
      return (
        <div className="w-8 h-8 rounded-full bg-amber-600 flex items-center justify-center text-amber-100 font-bold">
          3
        </div>
      );
    return (
      <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-muted-foreground font-bold">
        {rank}
      </div>
    );
  };

  const getEfficiencyBadge = (index: number) => {
    if (index > 1.2)
      return <Badge className="bg-green-500/10 text-green-600 border-green-500/20">Alta</Badge>;
    if (index >= 0.9)
      return <Badge className="bg-amber-500/10 text-amber-600 border-amber-500/20">Media</Badge>;
    return <Badge className="bg-red-500/10 text-red-600 border-red-500/20">Baja</Badge>;
  };

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-popover border rounded-lg p-3 shadow-lg">
          <p className="font-semibold text-sm">{payload[0].payload.unit}</p>
          <p className="text-primary font-medium">{payload[0].value} tóneres</p>
        </div>
      );
    }
    return null;
  };

  // Prepare data for pie chart
  const pieData = tonersConsumedByUnit.slice(0, 5).map((item, idx) => ({
    ...item,
    fill: getChartColor(idx),
  }));

  const totalToners = tonersConsumedByUnit.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Building2 className="h-5 w-5 text-primary" />
        <h3 className="text-xl font-semibold">Unidades de Negocio</h3>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Toners Consumed - Pie Chart */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-medium flex items-center gap-2">
              <Printer className="h-4 w-4 text-muted-foreground" />
              Distribución de Consumo
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-4 min-w-0 sm:flex-row sm:items-center">
              <div className="w-full min-w-0 sm:w-[60%]">
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={2}
                      dataKey="count"
                    >
                      {pieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.fill} />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex-1 min-w-0 space-y-2">
                {pieData.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-2 text-sm">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.fill }} />
                    <span className="truncate flex-1">{item.unit}</span>
                    <span className="font-medium text-muted-foreground">
                      {((item.count / totalToners) * 100).toFixed(0)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Efficiency Ranking - Podium Style */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-medium flex items-center gap-2">
              <Trophy className="h-4 w-4 text-muted-foreground" />
              Top 5 Eficiencia
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {efficiencyRanking.slice(0, 5).map((item) => (
                <div
                  key={item.unit}
                  className={cn(
                    "flex items-center gap-3 p-3 rounded-lg transition-colors",
                    item.rank === 1 ? "bg-amber-500/5 border border-amber-500/20" : "bg-muted/50",
                  )}
                >
                  {getMedalIcon(item.rank)}
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{item.unit}</p>
                    <p className="text-xs text-muted-foreground">
                      {Math.round(item.avgPrints).toLocaleString()} imp/tóner
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold">{item.efficiencyIndex.toFixed(2)}</p>
                    {getEfficiencyBadge(item.efficiencyIndex)}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bar Chart - Full Width */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-medium">Consumo Total por Unidad</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart
              data={tonersConsumedByUnit}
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
              <YAxis fontSize={10} tick={{ fill: "hsl(var(--muted-foreground))" }} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={40}>
                {tonersConsumedByUnit.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={getChartColor(index)} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
};

export default TonerBusinessUnits;
