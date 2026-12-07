import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
  Line,
} from "recharts";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import type { ForecastResult } from "@/services/predictionService";

interface PurchaseForecastCardProps {
  data: ForecastResult;
}

function formatCurrency(value: number) {
  if (value >= 1000000) return `$${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `$${(value / 1000).toFixed(0)}K`;
  return `$${value}`;
}

const PurchaseForecastCard: React.FC<PurchaseForecastCardProps> = ({ data }) => {
  if (!data.data || data.data.length === 0) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Proyección de Compras</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Datos insuficientes para proyección</p>
        </CardContent>
      </Card>
    );
  }

  const lastHistorical = data.data.filter((d) => d.actual !== null);
  const projections = data.data.filter((d) => d.predicted !== null);

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-sm font-medium">Proyección de Compras</CardTitle>
            <p className="text-xs text-muted-foreground">Basado en últimos 12 meses</p>
          </div>
          <div className="flex items-center gap-2">
            {data.trend === "up" && <TrendingUp className="h-4 w-4 text-emerald-500" />}
            {data.trend === "down" && <TrendingDown className="h-4 w-4 text-red-500" />}
            {data.trend === "stable" && <Minus className="h-4 w-4 text-muted-foreground" />}
            <Badge
              variant={
                data.trend === "up"
                  ? "default"
                  : data.trend === "down"
                    ? "destructive"
                    : "secondary"
              }
              className="text-xs"
            >
              {data.trend === "up"
                ? "↑ Crecimiento"
                : data.trend === "down"
                  ? "↓ Decremento"
                  : "→ Estable"}
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-3 gap-4 mb-4">
          <div className="text-center p-2 rounded-lg bg-muted/30">
            <p className="text-xs text-muted-foreground">Próximo mes</p>
            <p className="text-lg font-bold">{formatCurrency(data.nextMonthPrediction)}</p>
          </div>
          <div className="text-center p-2 rounded-lg bg-muted/30">
            <p className="text-xs text-muted-foreground">Variación</p>
            <p
              className={`text-lg font-bold ${data.changePercent >= 0 ? "text-emerald-600" : "text-red-600"}`}
            >
              {data.changePercent >= 0 ? "+" : ""}
              {data.changePercent}%
            </p>
          </div>
          <div className="text-center p-2 rounded-lg bg-muted/30">
            <p className="text-xs text-muted-foreground">Precisión (R²)</p>
            <p className="text-lg font-bold">{data.rSquared}</p>
          </div>
        </div>

        <div className="h-[250px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.data} margin={{ top: 10, right: 10, left: 10, bottom: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 10 }}
                tickFormatter={(val: string) => {
                  const parts = val.split("-");
                  const months = [
                    "Ene",
                    "Feb",
                    "Mar",
                    "Abr",
                    "May",
                    "Jun",
                    "Jul",
                    "Ago",
                    "Sep",
                    "Oct",
                    "Nov",
                    "Dic",
                  ];
                  return `${months[parseInt(parts[1]) - 1]}`;
                }}
              />
              <YAxis tick={{ fontSize: 10 }} tickFormatter={formatCurrency} />
              <Tooltip
                formatter={(value: number, name: string) => {
                  if (name === "actual") return [formatCurrency(value), "Real"];
                  if (name === "predicted") return [formatCurrency(value), "Proyectado"];
                  if (name === "upperBound") return [formatCurrency(value), "Límite superior"];
                  if (name === "lowerBound") return [formatCurrency(value), "Límite inferior"];
                  return [value, name];
                }}
                contentStyle={{
                  backgroundColor: "var(--card)",
                  border: "1px solid var(--border)",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
              />
              <Legend />
              <Area
                type="monotone"
                dataKey="upperBound"
                stroke="none"
                fill="var(--primary)"
                fillOpacity={0.05}
                name="upperBound"
              />
              <Area
                type="monotone"
                dataKey="lowerBound"
                stroke="none"
                fill="var(--primary)"
                fillOpacity={0.05}
                name="lowerBound"
              />
              <Line
                type="monotone"
                dataKey="actual"
                stroke="var(--primary)"
                strokeWidth={2}
                dot={{ r: 3, fill: "var(--primary)" }}
                name="actual"
                connectNulls={false}
              />
              <Line
                type="monotone"
                dataKey="predicted"
                stroke="var(--chart-2)"
                strokeWidth={2}
                strokeDasharray="5 5"
                dot={{ r: 3, fill: "var(--chart-2)" }}
                name="predicted"
                connectNulls={true}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
};

export default PurchaseForecastCard;
