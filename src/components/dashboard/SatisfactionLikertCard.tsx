import React, { useMemo } from "react";
import { useReducedMotion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { chartAnimation } from "@/lib/motion";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
  CartesianGrid,
} from "recharts";

interface LikertResponse {
  rating: number;
  count: number;
}

interface LikertData {
  category: string;
  responses: LikertResponse[];
}

interface SatisfactionLikertCardProps {
  data: LikertData[];
}

const COLORS = ["#dc2626", "#f97316", "#eab308", "#84cc16", "#22c55e"];

const SatisfactionLikertCard: React.FC<SatisfactionLikertCardProps> = ({ data }) => {
  const reduceMotion = useReducedMotion();

  const chartData = useMemo(
    () =>
      (data ?? []).map((item) => {
        const entry: Record<string, string | number> = { name: item.category };
        let total = 0;
        item.responses.forEach((r) => (total += r.count));
        item.responses.forEach((r) => {
          entry[r.rating] = total > 0 ? Math.round((r.count / total) * 100) : 0;
        });
        return entry;
      }),
    [data],
  );

  if (!data || data.length === 0) {
    return (
      <Card className="rounded-2xl border border-white/[0.06] bg-[#131722] shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Satisfacción por Categoría</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="type-meta">Sin encuestas disponibles</p>
        </CardContent>
      </Card>
    );
  }

  const labels = ["Muy Malo", "Malo", "Regular", "Bueno", "Excelente"];

  return (
    <Card className="rounded-2xl border border-white/[0.06] bg-[#131722] shadow-none">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium">Satisfacción por Categoría</CardTitle>
        <p className="type-meta">Escala Likert (últimos 6 meses)</p>
      </CardHeader>
      <CardContent>
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              layout="vertical"
              margin={{ top: 10, right: 10, left: 80, bottom: 10 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis type="number" tick={{ fontSize: 10 }} unit="%" />
              <YAxis dataKey="name" type="category" tick={{ fontSize: 10 }} width={80} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--card)",
                  border: "1px solid var(--border)",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
                formatter={(value: number, name: string) => [
                  `${value}%`,
                  labels[parseInt(name) - 1] || name,
                ]}
              />
              <Legend />
              {[5, 4, 3, 2, 1].map((rating, index) => (
                <Bar
                  key={rating}
                  dataKey={rating}
                  stackId="a"
                  fill={COLORS[index]}
                  name={labels[index]}
                  isAnimationActive={!reduceMotion}
                  animationDuration={chartAnimation.duration}
                  animationEasing={chartAnimation.easing}
                  animationBegin={chartAnimation.begin}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
};

export default SatisfactionLikertCard;
