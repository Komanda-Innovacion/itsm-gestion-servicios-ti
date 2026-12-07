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
import { Building2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { getChartColor } from "@/utils/chartColors";

type MonthlyPurchasesByBUProps = {
  monthlyPurchasesByBU: {
    name: string;
    value: number;
    color: string;
  }[];
  className?: string;
};

const MonthlyPurchasesByBUCard: React.FC<MonthlyPurchasesByBUProps> = ({
  monthlyPurchasesByBU,
  className,
}) => {
  const total = monthlyPurchasesByBU.reduce((sum, entry) => sum + entry.value, 0);
  const hasData = monthlyPurchasesByBU.length > 0;

  const customTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const value = payload[0].value;
      const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : "0";

      return (
        <div className="bg-popover border border-border p-3 rounded-lg shadow-lg">
          <p className="font-semibold text-popover-foreground">{label}</p>
          <div className="mt-1 space-y-0.5">
            <p className="text-sm text-muted-foreground">
              Monto:{" "}
              <span className="font-medium text-popover-foreground">${value.toLocaleString()}</span>
            </p>
            <p className="text-sm text-muted-foreground">
              Porcentaje: <span className="font-medium text-popover-foreground">{percentage}%</span>
            </p>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <Card className={cn("card-hover", className)}>
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-lg bg-primary/10">
            <Building2 className="h-4 w-4 text-primary" />
          </div>
          <div>
            <CardTitle className="text-sm font-medium">Compras por Unidad de Negocio</CardTitle>
            <CardDescription className="text-xs">
              Distribución del gasto en el periodo
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="h-[280px] pt-2">
        {hasData ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={monthlyPurchasesByBU}
              margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-muted" />
              <XAxis
                dataKey="name"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11 }}
                className="text-muted-foreground"
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11 }}
                tickFormatter={(value) => `$${(value / 1000).toFixed(0)}k`}
                className="text-muted-foreground"
              />
              <Tooltip
                content={customTooltip}
                cursor={{ fill: "hsl(var(--muted))", opacity: 0.3 }}
              />
              <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                {monthlyPurchasesByBU.map((entry, index) => (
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

export default MonthlyPurchasesByBUCard;
