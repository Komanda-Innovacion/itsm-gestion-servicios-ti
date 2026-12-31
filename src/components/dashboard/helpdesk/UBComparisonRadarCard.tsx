import React, { type CSSProperties } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Star } from "lucide-react";

interface UBMetrics {
  name: string;
  cost: number;
  volume: number;
  satisfaction: number;
  openTickets: number;
}

interface UBComparisonRadarCardProps {
  data: UBMetrics[];
}

function normalizeValue(value: number, min: number, max: number): number {
  if (max === min) return 50;
  return ((value - min) / (max - min)) * 100;
}

function getMetricLabel(metric: keyof Omit<UBMetrics, "name">, value: number): string {
  switch (metric) {
    case "cost":
      return `$${value.toLocaleString()}`;
    case "volume":
      return value.toString();
    case "satisfaction":
      return `${value}%`;
    case "openTickets":
      return value.toString();
    default:
      return value.toString();
  }
}

const UBComparisonRadarCard: React.FC<UBComparisonRadarCardProps> = ({ data }) => {
  if (!data || data.length === 0) {
    return (
      <Card className="rounded-2xl border border-white/[0.06] bg-[#131722] shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Comparación de UB</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="type-meta">Sin datos disponibles</p>
        </CardContent>
      </Card>
    );
  }

  const metrics: (keyof Omit<UBMetrics, "name">)[] = ["volume", "satisfaction", "openTickets"];
  const metricLabels = {
    volume: "Volumen",
    satisfaction: "Satisfacción",
    openTickets: "Tickets Abiertos",
  };

  const maxValues = {
    volume: Math.max(...data.map((d) => d.volume)),
    satisfaction: 100,
    openTickets: Math.max(...data.map((d) => d.openTickets)),
  };

  return (
    <Card className="rounded-2xl border border-white/[0.06] bg-[#131722] shadow-none">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium">Comparación de Unidades de Negocio</CardTitle>
        <p className="type-meta">
          Métricas comparativas por UB (últimos 3 meses)
        </p>
      </CardHeader>
      <CardContent className="min-h-[220px]">
        <div className="space-y-4">
          {data.slice(0, 5).map((ub) => (
            <div key={ub.name} className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="max-w-[150px] truncate text-sm font-medium">{ub.name}</span>
                <div className="flex items-center gap-1 text-muted-foreground">
                  <Star className="h-3 w-3 fill-current text-amber-500" />
                  <span className="text-xs tabular-nums">{ub.satisfaction}%</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {metrics.map((metric) => {
                  const value = ub[metric];
                  const normalized = normalizeValue(value, 0, maxValues[metric]);

                  return (
                    <div key={metric} className="space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] text-muted-foreground">
                          {metricLabels[metric]}
                        </span>
                        <span className="text-[10px] font-medium tabular-nums">
                          {getMetricLabel(metric, value)}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
                        <div
                          key={`${metric}-${normalized}`}
                          className={cn(
                            "bar-grow h-full w-full origin-left rounded-full",
                            metric === "satisfaction"
                              ? "bg-emerald-500"
                              : metric === "openTickets"
                                ? "bg-amber-500"
                                : "bg-blue-500",
                          )}
                          style={
                            {
                              "--bar-scale": Math.min(1, Math.max(0, normalized / 100)),
                            } as CSSProperties
                          }
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {data.length > 5 && (
            <p className="type-meta text-center pt-2">
              +{data.length - 5} unidades más
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default UBComparisonRadarCard;
