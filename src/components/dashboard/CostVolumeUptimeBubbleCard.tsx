import React, { useMemo } from "react";
import { useReducedMotion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { chartAnimation } from "@/lib/motion";
import {
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  ZAxis,
  CartesianGrid,
  Legend,
} from "recharts";

interface BubbleData {
  name: string;
  cost: number;
  volume: number;
  uptime: number;
}

interface CostVolumeUptimeBubbleCardProps {
  data: BubbleData[];
}

const COLORS = [
  "#3b82f6",
  "#22c55e",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#06b6d4",
  "#ec4899",
  "#84cc16",
];

const CostVolumeUptimeBubbleCard: React.FC<CostVolumeUptimeBubbleCardProps> = ({ data }) => {
  const reduceMotion = useReducedMotion();

  const chartData = useMemo(
    () =>
      (data ?? []).map((item, index) => ({
        ...item,
        z: item.uptime || 50,
        fill: COLORS[index % COLORS.length],
      })),
    [data],
  );

  if (!data || data.length === 0) {
    return (
      <Card className="rounded-2xl border border-white/[0.06] bg-[#131722] shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Costo vs Volumen vs Uptime</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="type-meta">Sin datos disponibles</p>
        </CardContent>
      </Card>
    );
  }

  const formatCurrency = (value: number) => {
    if (value >= 1000000) return `$${(value / 1000000).toFixed(1)}M`;
    if (value >= 1000) return `$${(value / 1000).toFixed(0)}K`;
    return `$${value}`;
  };

  return (
    <Card className="rounded-2xl border border-white/[0.06] bg-[#131722] shadow-none">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium">Costo vs Volumen vs Uptime</CardTitle>
        <p className="type-meta">Por Unidad de Negocio (tamaño = uptime)</p>
      </CardHeader>
      <CardContent>
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 10, right: 10, left: 10, bottom: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis
                dataKey="cost"
                type="number"
                name="Costo"
                tickFormatter={formatCurrency}
                tick={{ fontSize: 10 }}
                label={{ value: "Costo", position: "bottom", fontSize: 10 }}
              />
              <YAxis
                dataKey="volume"
                type="number"
                name="Tickets"
                tick={{ fontSize: 10 }}
                label={{ value: "Tickets", angle: -90, position: "insideLeft", fontSize: 10 }}
              />
              <ZAxis dataKey="z" range={[100, 800]} name="Uptime" />
              <Tooltip
                formatter={(value: number, name: string) => {
                  if (name === "cost") return [formatCurrency(value), "Costo"];
                  if (name === "volume") return [value, "Tickets"];
                  return [`${value}%`, "Uptime"];
                }}
                contentStyle={{
                  backgroundColor: "var(--card)",
                  border: "1px solid var(--border)",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
              />
              <Legend />
              <Scatter
                name="Unidades de Negocio"
                data={chartData}
                isAnimationActive={!reduceMotion}
                animationDuration={chartAnimation.duration}
                animationEasing={chartAnimation.easing}
                animationBegin={chartAnimation.begin}
              >
                {chartData.map((entry, index) => (
                  <path
                    key={`cell-${index}`}
                    d="M0,0m-10,0a10,10,0,1,0,20,0a10,10,0,1,0,-20,0"
                    fill={entry.fill}
                    fillOpacity={0.8}
                  />
                ))}
              </Scatter>
            </ScatterChart>
          </ResponsiveContainer>
        </div>

        <div className="flex flex-wrap gap-2 mt-2">
          {data.map((item, index) => (
            <div key={item.name} className="flex items-center gap-1 text-xs">
              <div
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: COLORS[index % COLORS.length] }}
              />
              <span className="truncate max-w-[80px]">{item.name}</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};

export default CostVolumeUptimeBubbleCard;
