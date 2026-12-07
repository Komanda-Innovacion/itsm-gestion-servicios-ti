import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Bar,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { Layers } from "lucide-react";
import { cn } from "@/lib/utils";
import { getChartColor } from "@/utils/chartColors";

type MonthlySpendingByAssetTypeProps = {
  monthlySpendingByAssetType: {
    name: string;
    value: number;
    color: string;
  }[];
  className?: string;
};

const MonthlySpendingByAssetTypeCard: React.FC<MonthlySpendingByAssetTypeProps> = ({
  monthlySpendingByAssetType,
  className,
}) => {
  const hasData = monthlySpendingByAssetType.length > 0;

  const customTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-popover border border-border p-3 rounded-lg shadow-lg">
          <p className="font-semibold text-popover-foreground">{label}</p>
          <p className="text-sm text-muted-foreground mt-1">
            Gasto:{" "}
            <span className="font-medium text-popover-foreground">
              ${payload[0].value.toLocaleString()}
            </span>
          </p>
        </div>
      );
    }
    return null;
  };

  return (
    <Card className={cn("card-hover", className)}>
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-lg bg-chart-3/10">
            <Layers className="h-4 w-4 text-chart-3" />
          </div>
          <div>
            <CardTitle className="text-sm font-medium">Gasto por Tipo de Activo</CardTitle>
            <CardDescription className="text-xs">Inversión por categoría de equipo</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="h-[280px] pt-2">
        {hasData ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={monthlySpendingByAssetType}
              layout="vertical"
              margin={{ top: 5, right: 10, left: 0, bottom: 5 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                horizontal={true}
                vertical={false}
                className="stroke-muted"
              />
              <XAxis
                type="number"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11 }}
                tickFormatter={(value) => `$${(value / 1000).toFixed(0)}k`}
                className="text-muted-foreground"
              />
              <YAxis
                dataKey="name"
                type="category"
                width={80}
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11 }}
                className="text-muted-foreground"
              />
              <Tooltip
                content={customTooltip}
                cursor={{ fill: "hsl(var(--muted))", opacity: 0.3 }}
              />
              <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                {monthlySpendingByAssetType.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={getChartColor(index)} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center">
            <p className="text-muted-foreground text-sm">No hay datos disponibles</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default MonthlySpendingByAssetTypeCard;
