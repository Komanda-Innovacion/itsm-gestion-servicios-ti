import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
      <Card className="rounded-xl border border-white/[0.06] bg-[#131722] shadow-none">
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
    <Card className="rounded-xl border border-white/[0.06] bg-[#131722] shadow-none">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium">Embudo de Helpdesk</CardTitle>
        <p className="type-meta">Conversión por etapa de resolución</p>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {data.map((item, index) => {
            const widthPercent = maxCount > 0 ? (item.count / maxCount) * 100 : 0;
            const isFirst = index === 0;

            return (
              <div key={item.stage} className="relative">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-medium">{item.stage}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold">{item.count}</span>
                    {!isFirst && (
                      <div className="flex items-center gap-1 text-muted-foreground">
                        <TrendingDown className="h-3 w-3" />
                        <span className="text-xs">{item.conversionRate}%</span>
                      </div>
                    )}
                  </div>
                </div>
                <div className="h-6 bg-muted/30 rounded-md overflow-hidden">
                  <div
                    className={cn(
                      "h-full rounded-md transition-all duration-500 ease-out",
                      STAGE_COLORS[item.stage] || "bg-gray-500",
                    )}
                    style={{ width: `${widthPercent}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4 pt-3 border-t">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Total en embudo</span>
            <span className="font-semibold text-foreground">{data[0]?.count || 0} tickets</span>
          </div>
          {data.length > 1 && (
            <div className="flex items-center justify-between text-xs text-muted-foreground mt-1">
              <span>Tasa de cierre</span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                {data[data.length - 1]?.count && data[0]?.count
                  ? Math.round((data[data.length - 1].count / data[0].count) * 100)
                  : 0}
                %
              </span>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default HelpdeskFunnelCard;
