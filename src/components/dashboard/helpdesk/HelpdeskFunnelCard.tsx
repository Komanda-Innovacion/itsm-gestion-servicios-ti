import React, { type CSSProperties } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { cn } from "@/lib/utils";
import { TrendingDown } from "lucide-react";

interface FunnelData {
  stage: string;
  count: number;
  conversionRate: number;
}

interface HelpdeskFunnelCardProps {
  data: FunnelData[];
}

const STAGE_COLORS: Record<string, string> = {
  Recibidos: "bg-blue-500",
  Asignados: "bg-indigo-500",
  "En Progreso": "bg-amber-500",
  Resueltos: "bg-emerald-500",
  Cerrados: "bg-gray-500",
};

const HelpdeskFunnelCard: React.FC<HelpdeskFunnelCardProps> = ({ data }) => {
  if (!data || data.length === 0) {
    return (
      <Card className="rounded-2xl border border-white/[0.06] bg-[#131722] shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Embudo de Helpdesk</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="type-meta">Sin datos disponibles</p>
        </CardContent>
      </Card>
    );
  }

  const maxCount = Math.max(...data.map((d) => d.count));

  return (
    <Card className="rounded-2xl border border-white/[0.06] bg-[#131722] shadow-none">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium">Embudo de Helpdesk</CardTitle>
        <p className="type-meta">Conversión por etapa de resolución</p>
      </CardHeader>
      <CardContent className="min-h-[280px]">
        <div className="space-y-3">
          {data.map((item, index) => {
            const widthPercent = maxCount > 0 ? (item.count / maxCount) * 100 : 0;
            const isFirst = index === 0;

            return (
              <div key={item.stage} className="relative">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium">{item.stage}</span>
                  <div className="flex items-center gap-2 tabular-nums">
                    <AnimatedNumber value={item.count} className="text-sm font-semibold" />
                    {!isFirst && (
                      <div className="flex items-center gap-1 text-muted-foreground">
                        <TrendingDown className="h-3 w-3" />
                        <AnimatedNumber
                          value={item.conversionRate}
                          suffix="%"
                          className="text-xs tabular-nums"
                        />
                      </div>
                    )}
                  </div>
                </div>
                <div className="h-6 overflow-hidden rounded-md bg-white/[0.06]">
                  <div
                    key={`${item.stage}-${item.count}`}
                    className={cn(
                      "bar-grow h-full w-full origin-left rounded-md",
                      STAGE_COLORS[item.stage] || "bg-gray-500",
                    )}
                    style={
                      {
                        "--bar-scale": Math.min(1, Math.max(0, widthPercent / 100)),
                      } as CSSProperties
                    }
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4 border-t border-white/[0.06] pt-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Total en embudo</span>
            <span className="flex items-baseline gap-1 font-semibold text-foreground tabular-nums">
              <AnimatedNumber value={data[0]?.count || 0} />
              <span>tickets</span>
            </span>
          </div>
          {data.length > 1 && (
            <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
              <span>Tasa de cierre</span>
              <span className="font-semibold text-emerald-400 tabular-nums">
                <AnimatedNumber
                  value={
                    data[data.length - 1]?.count && data[0]?.count
                      ? Math.round((data[data.length - 1].count / data[0].count) * 100)
                      : 0
                  }
                  suffix="%"
                />
              </span>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default HelpdeskFunnelCard;
