import { CardContent } from "@/components/ui/card";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { TrendingUp, TrendingDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { ChartContainer, ChartTooltipContent } from "@/components/ui/chart";

type MonthlyPurchaseTrendProps = {
  monthlyPurchaseTrend: {
    name: string;
    compras: number;
    mes: string;
  }[];
  className?: string;
};

const MonthlyPurchaseTrendCard: React.FC<MonthlyPurchaseTrendProps> = ({
  monthlyPurchaseTrend,
  className,
}) => {
  const calculatePercentageChange = () => {
    if (monthlyPurchaseTrend.length < 2) return { value: 0, isPositive: true };

    const currentMonth = monthlyPurchaseTrend[monthlyPurchaseTrend.length - 1].compras;
    const previousMonth = monthlyPurchaseTrend[monthlyPurchaseTrend.length - 2].compras;

    if (previousMonth === 0)
      return { value: currentMonth > 0 ? 100 : 0, isPositive: currentMonth > 0 };

    const change = ((currentMonth - previousMonth) / previousMonth) * 100;
    return { value: Math.abs(Math.round(change)), isPositive: change >= 0 };
  };

  const percentageChange = calculatePercentageChange();

  const lineColor = "hsl(var(--trace))";

  const currentMonthName =
    monthlyPurchaseTrend.length > 0
      ? monthlyPurchaseTrend[monthlyPurchaseTrend.length - 1].mes
      : "";
  const previousMonthName =
    monthlyPurchaseTrend.length > 1
      ? monthlyPurchaseTrend[monthlyPurchaseTrend.length - 2].mes
      : "";

  return (
    <div className={cn("instrument-panel card-hover overflow-hidden", className)}>
      <div className="instrument-panel-header">
        <div className="flex items-center gap-3">
          <span className="instrument-panel-title">Tendencia de Compras Mensuales</span>
          <span
            className={cn(
              "inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-semibold",
              percentageChange.isPositive
                ? "bg-emerald-500/10 text-emerald-500"
                : "bg-rose-500/10 text-rose-500",
            )}
          >
            {percentageChange.isPositive ? "+" : "-"}
            {percentageChange.value}%
            {percentageChange.isPositive ? (
              <TrendingUp className="h-3 w-3" />
            ) : (
              <TrendingDown className="h-3 w-3" />
            )}
          </span>
        </div>
      </div>
      <CardContent className="p-5">
        {monthlyPurchaseTrend.length > 1 && (
          <div className="mb-4 flex items-center gap-2 text-xs text-muted-foreground">
            <span className="font-medium">Comparativa:</span>
            <span className="font-mono">
              {currentMonthName}: {monthlyPurchaseTrend[monthlyPurchaseTrend.length - 1].compras}
            </span>
            <span className="text-muted-foreground/40">vs</span>
            <span className="font-mono">
              {previousMonthName}: {monthlyPurchaseTrend[monthlyPurchaseTrend.length - 2].compras}
            </span>
          </div>
        )}
        <div className="h-[300px]">
          <ChartContainer
            config={{
              compras: { label: "Compras", color: lineColor },
            }}
            className="aspect-auto h-full"
          >
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={monthlyPurchaseTrend}
                margin={{ top: 8, right: 20, left: 0, bottom: 8 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="hsl(var(--graticule))"
                />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  dy={10}
                  tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  dx={-6}
                  tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                  tickFormatter={(value) => `${value}`}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      return (
                        <ChartTooltipContent
                          active={active}
                          payload={payload}
                          formatter={(value) => [value, "Compras"]}
                        />
                      );
                    }
                    return null;
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="compras"
                  stroke={lineColor}
                  strokeWidth={2}
                  dot={true}
                  activeDot={{
                    r: 5,
                    fill: lineColor,
                    stroke: "hsl(var(--background))",
                    strokeWidth: 2,
                  }}
                />
              </LineChart>
            </ResponsiveContainer>
          </ChartContainer>
        </div>
      </CardContent>
    </div>
  );
};

export default MonthlyPurchaseTrendCard;
