import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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

export function HelpdeskTrendCharts({
  ticketTrend,
  ticketsByHour,
  ticketsByDay,
}: TrendChartsProps) {
  const formattedTrend = ticketTrend.map((item) => ({
    ...item,
    formattedDate: format(parseISO(item.date), "dd MMM", { locale: es }),
  }));

  const formattedHours = ticketsByHour.map((item) => ({
    ...item,
    label: `${item.hour}:00`,
  }));

  return (
    <div className="space-y-4">
      <h3 className="text-base md:text-lg font-semibold">Tendencias y Distribución</h3>

      <div className="grid gap-3 md:gap-4 grid-cols-1">
        {/* Trend over time */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Tendencia de Tickets (Últimos 30 días)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={formattedTrend}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="formattedDate"
                    tick={{ fontSize: 10 }}
                    interval="preserveStartEnd"
                  />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip labelFormatter={(label) => `Fecha: ${label}`} />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="count"
                    name="Recibidos"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="resolved"
                    name="Resueltos"
                    stroke="#22c55e"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-3 md:gap-4 grid-cols-1 md:grid-cols-2">
        {/* By Hour */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Tickets por Hora del Día</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={formattedHours}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="hour"
                    tick={{ fontSize: 10 }}
                    tickFormatter={(hour) => `${hour}h`}
                  />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip
                    labelFormatter={(hour) => `${hour}:00 hrs`}
                    formatter={(value: number) => [value, "Tickets"]}
                  />
                  <Bar dataKey="count" fill="#8b5cf6" radius={[2, 2, 0, 0]}>
                    {formattedHours.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={entry.hour >= 9 && entry.hour <= 18 ? "#8b5cf6" : "#cbd5e1"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* By Day of Week */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Tickets por Día de la Semana</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ticketsByDay}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(value: number) => [value, "Tickets"]} />
                  <Bar dataKey="count" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
