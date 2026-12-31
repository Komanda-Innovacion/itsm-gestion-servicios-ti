import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Legend,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";

interface CategoryChartsProps {
  ticketsByCategory: { name: string; count: number; color: string }[];
  ticketsByPriority: { priority: string; count: number }[];
  ticketsByStatus: { status: string; count: number }[];
}

const priorityColors: Record<string, string> = {
  critica: "#F87171",
  alta: "#FB923C",
  media: "#818CF8",
  baja: "#94A3B8",
};

const priorityLabels: Record<string, string> = {
  critica: "Crítica",
  alta: "Alta",
  media: "Media",
  baja: "Baja",
};

const statusColors: Record<string, string> = {
  nuevo: "#60A5FA",
  abierto: "#F59E0B",
  pendiente: "#FB923C",
  cerrado: "#34D399",
  sin_asignar: "#94A3B8",
};

const statusLabels: Record<string, string> = {
  nuevo: "Nuevo",
  abierto: "Abierto",
  pendiente: "Pendiente",
  cerrado: "Cerrado",
  sin_asignar: "Sin asignar",
};

const tooltipStyle = {
  backgroundColor: "#171C2A",
  border: "1px solid rgba(255,255,255,0.1)",
  borderRadius: "8px",
  fontSize: "12px",
  color: "#E2E8F0",
};

export function HelpdeskCategoryCharts({
  ticketsByCategory,
  ticketsByPriority,
  ticketsByStatus,
}: CategoryChartsProps) {
  const priorityData = ticketsByPriority.map((item) => ({
    name: priorityLabels[item.priority] || item.priority,
    value: item.count,
    color: priorityColors[item.priority] || "#94A3B8",
  }));

  const statusData = ticketsByStatus.map((item) => ({
    name: statusLabels[item.status] || item.status,
    value: item.count,
    color: statusColors[item.status] || "#94A3B8",
  }));

  const categoryTotal = ticketsByCategory.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="space-y-3">
      <h3 className="type-section-title">Tipología y prioridad</h3>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Card className="min-w-0 rounded-xl border border-white/[0.06] bg-[#131722] shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-slate-200">
              Tickets por Categoría
            </CardTitle>
          </CardHeader>
          <CardContent>
            {ticketsByCategory.length === 0 ? (
              <p className="text-xs text-slate-400">Sin tickets en el periodo</p>
            ) : (
              <div className="max-h-[250px] space-y-3 overflow-y-auto pr-1">
                {ticketsByCategory.map((item) => {
                  const share =
                    categoryTotal > 0 ? Math.round((item.count / categoryTotal) * 100) : 0;
                  return (
                    <div key={item.name} className="min-w-0">
                      <div className="flex items-start justify-between gap-3">
                        <span className="min-w-0 break-words text-xs leading-5 text-slate-300">
                          {item.name}
                        </span>
                        <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
                          <span className="font-medium text-slate-100">{item.count}</span>
                          <span className="mx-1 text-slate-600" aria-hidden="true">
                            ·
                          </span>
                          {share}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${share}%`,
                            backgroundColor: item.color || "#6366F1",
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0 rounded-xl border border-white/[0.06] bg-[#131722] shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-slate-200">
              Tickets por Prioridad
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={priorityData} layout="vertical" margin={{ left: 8, right: 8 }}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(255,255,255,0.06)"
                    horizontal={true}
                    vertical={false}
                  />
                  <XAxis type="number" tick={{ fontSize: 11, fill: "#94A3B8" }} />
                  <YAxis
                    dataKey="name"
                    type="category"
                    width={60}
                    tick={{ fontSize: 11, fill: "#CBD5E1" }}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    labelStyle={{ color: "#E2E8F0" }}
                    itemStyle={{ color: "#E2E8F0" }}
                  />
                  <Bar dataKey="value" name="Tickets" radius={[0, 4, 4, 0]} maxBarSize={28}>
                    {priorityData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="min-w-0 rounded-xl border border-white/[0.06] bg-[#131722] shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-slate-200">
              Tickets por Estado
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    cx="50%"
                    cy="50%"
                    innerRadius={40}
                    outerRadius={76}
                    paddingAngle={2}
                    dataKey="value"
                  >
                    {statusData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} formatter={(value: number) => [value, "Tickets"]} />
                  <Legend
                    layout="vertical"
                    align="right"
                    verticalAlign="middle"
                    formatter={(value) => <span className="text-xs text-slate-300">{value}</span>}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
