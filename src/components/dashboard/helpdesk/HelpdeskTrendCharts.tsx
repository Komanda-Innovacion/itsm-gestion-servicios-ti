import { useMemo } from "react";
import { useReducedMotion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { chartAnimation } from "@/lib/motion";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  BarChart,
  Bar,
  Cell,
} from "recharts";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";

interface TrendChartsProps {
  ticketTrend: { date: string; count: number; resolved: number }[];
  ticketsByHour: { hour: number; count: number }[];
  ticketsByDay: { day: string; count: number }[];
}

const INDIGO = "#6366F1";
const INDIGO_DARK = "#3730A3";

const tooltipStyle = {
  backgroundColor: "#171C2A",
  border: "1px solid rgba(255,255,255,0.1)",
  borderRadius: "8px",
  fontSize: "12px",
  color: "#E2E8F0",
};

const chartCardClass = "rounded-2xl border border-white/[0.06] bg-[#131722] shadow-none";

export function HelpdeskTrendCharts({
  ticketTrend,
  ticketsByHour,
  ticketsByDay,
}: TrendChartsProps) {
  const reduceMotion = useReducedMotion();

  const formattedTrend = useMemo(
    () =>
      ticketTrend.map((item) => ({
        ...item,
        formattedDate: format(parseISO(item.date), "dd MMM", { locale: es }),
      })),
    [ticketTrend],
  );

  const formattedHours = useMemo(
    () =>
      ticketsByHour.map((item) => ({
        ...item,
        label: `${item.hour}:00`,
      })),
    [ticketsByHour],
  );

  return (
    <div className="space-y-3">
      <h3 className="type-section-title">Tendencias y distribución</h3>

      <Card className={chartCardClass}>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium text-slate-200">
            Tendencia de Tickets (Últimos 30 días)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={formattedTrend} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="rgba(255,255,255,0.06)"
                />
                <XAxis
                  dataKey="formattedDate"
                  tick={{ fontSize: 10, fill: "#94A3B8" }}
                  tickLine={false}
                  axisLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "#94A3B8" }}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  labelFormatter={(label) => `Fecha: ${label}`}
                  contentStyle={tooltipStyle}
                  labelStyle={{ color: "#E2E8F0" }}
                  itemStyle={{ color: "#E2E8F0" }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Line
                  type="monotone"
                  dataKey="count"
                  name="Recibidos"
                  stroke="#818CF8"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={!reduceMotion}
                  animationDuration={chartAnimation.duration}
                  animationEasing={chartAnimation.easing}
                  animationBegin={chartAnimation.begin}
                />
                <Line
                  type="monotone"
                  dataKey="resolved"
                  name="Resueltos"
                  stroke="#34D399"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={!reduceMotion}
                  animationDuration={chartAnimation.duration}
                  animationEasing={chartAnimation.easing}
                  animationBegin={chartAnimation.begin}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Card className={chartCardClass}>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-slate-200">
              Tickets por Hora del Día
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={formattedHours} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="rgba(255,255,255,0.06)"
                  />
                  <XAxis
                    dataKey="hour"
                    tick={{ fontSize: 10, fill: "#94A3B8" }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(hour) => `${hour}h`}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#94A3B8" }}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(255,255,255,0.04)" }}
                    labelFormatter={(hour) => `${hour}:00 hrs`}
                    formatter={(value: number) => [value, "Tickets"]}
                    contentStyle={tooltipStyle}
                    labelStyle={{ color: "#E2E8F0" }}
                    itemStyle={{ color: "#E2E8F0" }}
                  />
                  <Bar
                    dataKey="count"
                    fill={INDIGO}
                    radius={[3, 3, 0, 0]}
                    maxBarSize={22}
                    isAnimationActive={!reduceMotion}
                    animationDuration={chartAnimation.duration}
                    animationEasing={chartAnimation.easing}
                    animationBegin={chartAnimation.begin}
                  >
                    {formattedHours.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={entry.hour >= 9 && entry.hour <= 18 ? INDIGO : INDIGO_DARK}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className={chartCardClass}>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-slate-200">
              Tickets por Día de la Semana
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ticketsByDay} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="rgba(255,255,255,0.06)"
                  />
                  <XAxis
                    dataKey="day"
                    tick={{ fontSize: 11, fill: "#CBD5E1" }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#94A3B8" }}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(255,255,255,0.04)" }}
                    formatter={(value: number) => [value, "Tickets"]}
                    contentStyle={tooltipStyle}
                    labelStyle={{ color: "#E2E8F0" }}
                    itemStyle={{ color: "#E2E8F0" }}
                  />
                  <Bar
                    dataKey="count"
                    fill={INDIGO}
                    radius={[3, 3, 0, 0]}
                    maxBarSize={36}
                    isAnimationActive={!reduceMotion}
                    animationDuration={chartAnimation.duration}
                    animationEasing={chartAnimation.easing}
                    animationBegin={chartAnimation.begin}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
