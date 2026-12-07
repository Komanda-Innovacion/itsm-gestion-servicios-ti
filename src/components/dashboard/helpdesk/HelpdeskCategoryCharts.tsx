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
import { Badge } from "@/components/ui/badge";

interface CategoryChartsProps {
  ticketsByCategory: { name: string; count: number; color: string }[];
  ticketsByPriority: { priority: string; count: number }[];
  ticketsByStatus: { status: string; count: number }[];
}

const priorityColors: Record<string, string> = {
  critica: "#ef4444",
  alta: "#f97316",
  media: "#3b82f6",
  baja: "#6b7280",
};

const priorityLabels: Record<string, string> = {
  critica: "Crítica",
  alta: "Alta",
  media: "Media",
  baja: "Baja",
};

const statusColors: Record<string, string> = {
  nuevo: "#3b82f6",
  abierto: "#eab308",
  pendiente: "#f97316",
  cerrado: "#22c55e",
};

const statusLabels: Record<string, string> = {
  nuevo: "Nuevo",
  abierto: "Abierto",
  pendiente: "Pendiente",
  cerrado: "Cerrado",
};

export function HelpdeskCategoryCharts({
  ticketsByCategory,
  ticketsByPriority,
  ticketsByStatus,
}: CategoryChartsProps) {
  const priorityData = ticketsByPriority.map((item) => ({
    name: priorityLabels[item.priority] || item.priority,
    value: item.count,
    color: priorityColors[item.priority] || "#6b7280",
  }));

  const statusData = ticketsByStatus.map((item) => ({
    name: statusLabels[item.status] || item.status,
    value: item.count,
    color: statusColors[item.status] || "#6b7280",
  }));

  const categoryData = ticketsByCategory.map((item) => ({
    name: item.name,
    value: item.count,
    color: item.color,
  }));

  return (
    <div className="space-y-4">
      <h3 className="text-base md:text-lg font-semibold">Tipología y Prioridad</h3>
      <div className="grid gap-3 md:gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
        {/* By Category */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Tickets por Categoría</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    cx="50%"
                    cy="50%"
                    innerRadius={35}
                    outerRadius={65}
                    paddingAngle={2}
                    dataKey="value"
                  >
                    {categoryData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number, name: string, props: any) => [
                      value,
                      props.payload?.name || "Tickets",
                    ]}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            {/* Custom legend with scroll */}
            <div className="mt-2 max-h-[80px] overflow-y-auto">
              <div className="flex flex-wrap gap-x-3 gap-y-1 justify-center">
                {categoryData.map((entry, index) => (
                  <div key={index} className="flex items-center gap-1.5">
                    <div
                      className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                      style={{ backgroundColor: entry.color }}
                    />
                    <span
                      className="text-xs text-muted-foreground truncate max-w-[80px]"
                      title={entry.name}
                    >
                      {entry.name}
                    </span>
                    <span className="text-xs font-medium">({entry.value})</span>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* By Priority */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Tickets por Prioridad</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={priorityData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
                  <XAxis type="number" />
                  <YAxis dataKey="name" type="category" width={60} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                    {priorityData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* By Status */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Tickets por Estado</CardTitle>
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
                    outerRadius={80}
                    paddingAngle={2}
                    dataKey="value"
                  >
                    {statusData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value: number) => [value, "Tickets"]} />
                  <Legend
                    layout="vertical"
                    align="right"
                    verticalAlign="middle"
                    formatter={(value) => <span className="text-xs">{value}</span>}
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
