import React, { useMemo } from "react";
import { useReducedMotion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { chartAnimation } from "@/lib/motion";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";

interface TicketStatusEvolutionCardProps {
  data: { date: string; nuevo: number; abierto: number; cerrado: number }[];
}

const STATUS_COLORS = {
  nuevo: "#3b82f6",
  abierto: "#f59e0b",
  cerrado: "#22c55e",
};

const STATUS_NAMES = {
  nuevo: "Nuevos",
  abierto: "Abiertos",
  cerrado: "Cerrados",
};

const TicketStatusEvolutionCard: React.FC<TicketStatusEvolutionCardProps> = ({ data }) => {
  const reduceMotion = useReducedMotion();

  const chartData = useMemo(
    () =>
      (data ?? []).map((item) => ({
        ...item,
        date: new Date(item.date).toLocaleDateString("es-MX", { day: "numeric", month: "short" }),
      })),
    [data],
  );

  if (!data || data.length === 0) {
    return (
      <Card className="rounded-2xl border border-white/[0.06] bg-[#131722] shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Evolución de Estados</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="type-meta">Sin datos disponibles</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="rounded-2xl border border-white/[0.06] bg-[#131722] shadow-none">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium">Evolución de Estados de Tickets</CardTitle>
        <p className="type-meta">
          Tendencia acumulada: Nuevos, Abiertos y Cerrados (30 días)
        </p>
      </CardHeader>
      <CardContent>
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--card)",
                  border: "1px solid var(--border)",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
              />
              <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "10px" }} />
              {(Object.keys(STATUS_COLORS) as Array<keyof typeof STATUS_COLORS>).map((status) => (
                <Area
                  key={status}
                  type="monotone"
                  dataKey={status}
                  name={STATUS_NAMES[status]}
                  stackId="1"
                  stroke={STATUS_COLORS[status]}
                  fill={STATUS_COLORS[status]}
                  fillOpacity={0.8}
                  isAnimationActive={!reduceMotion}
                  animationDuration={chartAnimation.duration}
                  animationEasing={chartAnimation.easing}
                  animationBegin={chartAnimation.begin}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
};

export default TicketStatusEvolutionCard;
