import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  Cell,
} from "recharts";
import { Badge } from "@/components/ui/badge";

interface QualityAnalysisProps {
  categorySuccessRate: {
    category: string;
    total: number;
    completedRate: number;
    observationsRate: number;
    naRate: number;
  }[];
  itemsWithMostObservations: {
    itemName: string;
    category: string;
    count: number;
    total: number;
    rate: number;
  }[];
  topNoAplicaItems: {
    itemName: string;
    category: string;
    count: number;
  }[];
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
            {entry.name}: <strong>{entry.value}%</strong>
          </span>
        </div>
      ))}
    </div>
  );
};

export function MaintenanceQualityAnalysis({
  categorySuccessRate,
  itemsWithMostObservations,
  topNoAplicaItems,
}: QualityAnalysisProps) {
  const stackedData = categorySuccessRate.map((item) => ({
    ...item,
    observationsPct: item.observationsRate,
    naPct: item.naRate,
    completedPct: item.completedRate,
  }));

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <div className="h-8 w-1 rounded-full bg-chart-2" />
        <h3 className="text-base md:text-lg font-semibold">Análisis de Calidad por Item</h3>
      </div>
      <div className="grid gap-3 md:gap-4 grid-cols-1 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Tasa de Éxito por Categoría</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stackedData} layout="vertical" barSize={16}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tick={{ fontSize: 10 }}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <YAxis dataKey="category" type="category" width={90} tick={{ fontSize: 10 }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar
                    dataKey="completedPct"
                    name="Completado"
                    stackId="a"
                    fill="#22c55e"
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="observationsPct"
                    name="Con Obs."
                    stackId="a"
                    fill="#3b82f6"
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="naPct"
                    name="No Aplica"
                    stackId="a"
                    fill="#94a3b8"
                    radius={[0, 4, 4, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground justify-center">
              <div className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded bg-emerald-500" />
                <span>Completado</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded bg-blue-500" />
                <span>Con Obs.</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded bg-slate-400" />
                <span>No Aplica</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Items con Más Observaciones</CardTitle>
          </CardHeader>
          <CardContent>
            {itemsWithMostObservations.length > 0 ? (
              <div className="space-y-2 max-h-[280px] overflow-y-auto">
                {itemsWithMostObservations.slice(0, 8).map((item, index) => (
                  <div key={index} className="flex items-center gap-3 p-2 rounded-lg bg-muted/30">
                    <div className="h-8 w-8 rounded-full bg-red-500/10 flex items-center justify-center text-xs font-bold text-red-600 shrink-0">
                      {index + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{item.itemName}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <Badge variant="secondary" className="text-xs">
                          {item.category}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {item.count}/{item.total} ({item.rate}%)
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <div className="h-6 w-12 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full bg-red-500 rounded-full transition-all"
                          style={{ width: `${Math.min(item.rate, 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center justify-center h-[200px] text-muted-foreground text-sm">
                No hay items con observaciones
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {topNoAplicaItems.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">
              Items Marcados como No Aplica con Más Frecuencia
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-2 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {topNoAplicaItems.slice(0, 8).map((item, index) => (
                <div key={index} className="flex items-center gap-2 p-2 rounded-lg bg-muted/30">
                  <span className="text-xs font-bold text-muted-foreground">#{index + 1}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs truncate">{item.itemName}</p>
                    <p className="text-[10px] text-muted-foreground">{item.category}</p>
                  </div>
                  <Badge variant="secondary" className="text-xs shrink-0">
                    {item.count}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
