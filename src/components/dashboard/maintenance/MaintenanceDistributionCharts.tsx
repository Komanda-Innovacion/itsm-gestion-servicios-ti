import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from "recharts";

interface DistributionChartsProps {
  recordsByBusinessUnit: { unitName: string; count: number }[];
  durationDistribution: { range: string; count: number }[];
  recordsByChecklist: { checklistName: string; count: number; avgDuration: number }[];
}

const CHART_COLORS = [
  "#3b82f6",
  "#22c55e",
  "#f97316",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
  "#f59e0b",
  "#6366f1",
  "#d946ef",
  "#0ea5e9",
  "#84cc16",
  "#e11d48",
];

function getColor(index: number) {
  return CHART_COLORS[index % CHART_COLORS.length];
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-popover border rounded-lg p-3 shadow-md text-sm">
      <p className="font-medium mb-1">{label || payload[0]?.name}</p>
      {payload.map((entry: any, i: number) => (
        <div key={i} className="flex items-center gap-2 text-xs" style={{ color: entry.color }}>
          <span className="h-2 w-2 rounded-full" style={{ background: entry.color }} />
          <span>
            {entry.name || "Valor"}: <strong>{entry.value}</strong>
          </span>
        </div>
      ))}
    </div>
  );
};

export function MaintenanceDistributionCharts({
  recordsByBusinessUnit,
  durationDistribution,
  recordsByChecklist,
}: DistributionChartsProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <div className="h-8 w-1 rounded-full bg-accent" />
        <h3 className="text-base md:text-lg font-semibold">Distribución</h3>
      </div>
      <div className="grid gap-3 md:gap-4 grid-cols-1 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Por Unidad de Negocio</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={recordsByBusinessUnit}
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={80}
                    paddingAngle={2}
                    dataKey="count"
                    nameKey="unitName"
                  >
                    {recordsByBusinessUnit.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={getColor(index)} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 max-h-[100px] overflow-y-auto space-y-1">
              {recordsByBusinessUnit.slice(0, 8).map((entry, index) => (
                <div key={index} className="flex items-center justify-between text-xs px-1">
                  <div className="flex items-center gap-1.5 overflow-hidden">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: getColor(index) }}
                    />
                    <span className="truncate">{entry.unitName}</span>
                  </div>
                  <span className="font-medium shrink-0 ml-2">{entry.count}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Distribución de Duración</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={durationDistribution} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
                  <YAxis dataKey="range" type="category" width={70} tick={{ fontSize: 11 }} />
                  <Tooltip
                    content={<CustomTooltip />}
                    formatter={(value: number) => [value, "Mantenimientos"]}
                  />
                  <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                    {durationDistribution.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={getColor(index)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Por Tipo de Checklist</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={recordsByChecklist.slice(0, 8)} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
                  <YAxis
                    dataKey="checklistName"
                    type="category"
                    width={90}
                    tick={{ fontSize: 10 }}
                  />
                  <Tooltip
                    content={<CustomTooltip />}
                    formatter={(value: number, name: string) => {
                      if (name === "avgDuration") return [`${value} min`, "Duración Prom."];
                      return [value, "Mantenimientos"];
                    }}
                  />
                  <Bar dataKey="count" fill="#8b5cf6" radius={[0, 4, 4, 0]} name="count" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
