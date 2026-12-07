import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { DollarSign, TrendingUp, TrendingDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";

type MonthlyInvestmentTrendProps = {
  monthlyInvestmentTrend: {
    name: string;
    inversion: number;
    mes: string;
  }[];
  className?: string;
};

const MonthlyInvestmentTrendCard: React.FC<MonthlyInvestmentTrendProps> = ({
  monthlyInvestmentTrend,
  className,
}) => {
  // Calcular el cambio porcentual con respecto al mes anterior si hay datos suficientes
  const calculatePercentageChange = () => {
    if (monthlyInvestmentTrend.length < 2) return { value: 0, isPositive: true };

    const currentMonth = monthlyInvestmentTrend[monthlyInvestmentTrend.length - 1].inversion;
    const previousMonth = monthlyInvestmentTrend[monthlyInvestmentTrend.length - 2].inversion;

    if (previousMonth === 0)
      return { value: currentMonth > 0 ? 100 : 0, isPositive: currentMonth > 0 };

    const change = ((currentMonth - previousMonth) / previousMonth) * 100;
    return { value: Math.abs(Math.round(change)), isPositive: change >= 0 };
  };

  const percentageChange = calculatePercentageChange();

  // Nueva paleta de colores
  const lineColor = "#ff4281"; // Color 2

  // Obtener los nombres de los meses para mejor legibilidad
  const currentMonthName =
    monthlyInvestmentTrend.length > 0
      ? monthlyInvestmentTrend[monthlyInvestmentTrend.length - 1].mes
      : "";
  const previousMonthName =
    monthlyInvestmentTrend.length > 1
      ? monthlyInvestmentTrend[monthlyInvestmentTrend.length - 2].mes
      : "";

  return (
    <Card className={cn("col-span-full card-hover", className)}>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-medium">Tendencia de Inversión Mensual</CardTitle>
        <div className="flex items-center space-x-2">
          <span
            className={cn(
              "text-xs font-medium",
              percentageChange.isPositive ? "text-green-500" : "text-red-500",
            )}
          >
            {percentageChange.isPositive ? "+" : "-"}
            {percentageChange.value}%
          </span>
          {percentageChange.isPositive ? (
            <TrendingUp className="h-4 w-4 text-green-500" />
          ) : (
            <TrendingDown className="h-4 w-4 text-red-500" />
          )}
        </div>
      </CardHeader>
      <CardContent>
        {monthlyInvestmentTrend.length > 1 && (
          <div className="mb-4 text-xs text-muted-foreground">
            <span className="font-medium">Comparativa: </span>
            {currentMonthName}: $
            {monthlyInvestmentTrend[monthlyInvestmentTrend.length - 1].inversion.toLocaleString()}{" "}
            vs.&nbsp;
            {previousMonthName}: $
            {monthlyInvestmentTrend[monthlyInvestmentTrend.length - 2].inversion.toLocaleString()}
          </div>
        )}
        <div className="h-72">
          <ChartContainer
            config={{
              inversion: { label: "Inversión", color: lineColor },
            }}
            className="aspect-auto h-full"
          >
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={monthlyInvestmentTrend}
                margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} dy={10} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  dx={-10}
                  tickFormatter={(value) => `$${value}`}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      return (
                        <ChartTooltipContent
                          active={active}
                          payload={payload}
                          formatter={(value, name) => {
                            return [`$${value.toLocaleString()}`, "Inversión"];
                          }}
                        />
                      );
                    }
                    return null;
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="inversion"
                  name="Inversión"
                  stroke={lineColor}
                  strokeWidth={2}
                  dot={{ fill: lineColor, strokeWidth: 2 }}
                  activeDot={{ r: 6, fill: lineColor }}
                />
              </LineChart>
            </ResponsiveContainer>
          </ChartContainer>
        </div>
      </CardContent>
    </Card>
  );
};

export default MonthlyInvestmentTrendCard;
