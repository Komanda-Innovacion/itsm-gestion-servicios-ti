import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Monitor } from "lucide-react";

interface PerformanceChartsProps {
  recordsByTechnician: { techName: string; count: number; avgDuration: number }[];
  topAssets: { description: string; serialNumber: string; count: number; avgDuration: number }[];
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
];

function getColor(index: number) {
  return CHART_COLORS[index % CHART_COLORS.length];
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-popover border rounded-lg p-3 shadow-md text-sm">
      <p className="font-medium mb-1">{label}</p>
      {payload.map((entry: any, i: number) => (
        <div key={i} className="flex items-center gap-2 text-xs" style={{ color: entry.color }}>
          <span className="h-2 w-2 rounded-full" style={{ background: entry.color }} />
          <span>
            {entry.name || "Valor"}:{" "}
            <strong>
              {entry.value}
              {entry.name === "avgDuration" || entry.name === "Duración Prom." ? " min" : ""}
            </strong>
          </span>
        </div>
      ))}
    </div>
  );
};

export function MaintenancePerformanceCharts({
  recordsByTechnician,
  topAssets,
}: PerformanceChartsProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <div className="h-8 w-1 rounded-full bg-chart-4" />
        <h3 className="text-base md:text-lg font-semibold">Rendimiento</h3>
      </div>
      <div className="grid gap-3 md:gap-4 grid-cols-1 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Top Técnicos</CardTitle>
          </CardHeader>
          <CardContent>
            {recordsByTechnician.length > 0 ? (
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={recordsByTechnician.slice(0, 8)} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
                    <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
                    <YAxis dataKey="techName" type="category" width={90} tick={{ fontSize: 10 }} />
                    <Tooltip
                      content={<CustomTooltip />}
                      formatter={(value: number) => [value, "Mantenimientos"]}
                    />
                    <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                      {recordsByTechnician.slice(0, 8).map((_, index) => (
                        <Cell key={`cell-${index}`} fill={getColor(index)} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex items-center justify-center h-[200px] text-muted-foreground text-sm">
                Sin datos de técnicos
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Equipos con Más Mantenimientos</CardTitle>
          </CardHeader>
          <CardContent>
            {topAssets.length > 0 ? (
              <div className="space-y-2 max-h-[260px] overflow-y-auto">
                {topAssets.slice(0, 8).map((asset, index) => (
                  <div key={index} className="flex items-center gap-3 p-2 rounded-lg bg-muted/30">
                    <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                      <Monitor className="h-4 w-4 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{asset.description}</p>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span>S/N: {asset.serialNumber}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold">{asset.count}</p>
                      <p className="text-[10px] text-muted-foreground">{asset.avgDuration} min</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center justify-center h-[200px] text-muted-foreground text-sm">
                Sin datos de equipos
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
