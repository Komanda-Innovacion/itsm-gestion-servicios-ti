import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  ShieldCheck,
  CalendarRange,
  CheckCircle2,
  MessageSquare,
  XCircle,
  TrendingUp,
  TrendingDown,
  Minus,
} from "lucide-react";

interface QualityIndicatorsProps {
  healthIndex: number;
  totalItems: number;
  completedItems: number;
  itemsWithObs: number;
  itemsNA: number;
  avgLeadTime: number | null;
  avgLeadTimeChange: number | null;
  qualityTrend?: { month: string; healthIndex: number }[];
}

export function MaintenanceQualityIndicators({
  healthIndex,
  totalItems,
  completedItems,
  itemsWithObs,
  itemsNA,
  avgLeadTime,
  avgLeadTimeChange,
}: QualityIndicatorsProps) {
  const getHealthColor = (index: number) => {
    if (index >= 90) return "text-emerald-500";
    if (index >= 75) return "text-amber-500";
    return "text-red-500";
  };

  const getHealthBg = (index: number) => {
    if (index >= 90) return "bg-emerald-500/10";
    if (index >= 75) return "bg-amber-500/10";
    return "bg-red-500/10";
  };

  const getHealthLabel = (index: number) => {
    if (index >= 90) return "Excelente";
    if (index >= 75) return "Aceptable";
    return "Requiere atención";
  };

  const indicators = [
    {
      title: "Índice de Salud",
      value: `${healthIndex}%`,
      subtitle: getHealthLabel(healthIndex),
      desc: `${completedItems + itemsNA} de ${totalItems} items OK`,
      icon: ShieldCheck,
      color: getHealthColor(healthIndex),
      bgColor: getHealthBg(healthIndex),
      trend: null,
    },
    {
      title: "Items Completados",
      value: completedItems,
      subtitle: `${totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0}% del total`,
      desc: "Sin observaciones",
      icon: CheckCircle2,
      color: "text-emerald-500",
      bgColor: "bg-emerald-500/10",
      trend: null,
    },
    {
      title: "Con Observaciones",
      value: itemsWithObs,
      subtitle: `${totalItems > 0 ? Math.round((itemsWithObs / totalItems) * 100) : 0}% del total`,
      desc: "Requieren seguimiento",
      icon: MessageSquare,
      color: "text-blue-500",
      bgColor: "bg-blue-500/10",
      trend: null,
    },
    {
      title: "No Aplica",
      value: itemsNA,
      subtitle: `${totalItems > 0 ? Math.round((itemsNA / totalItems) * 100) : 0}% del total`,
      desc: "Items omitidos",
      icon: XCircle,
      color: "text-muted-foreground",
      bgColor: "bg-muted",
      trend: null,
    },
    {
      title: "Lead Time Promedio",
      value: avgLeadTime !== null ? `${avgLeadTime} días` : "N/A",
      subtitle: avgLeadTime !== null ? "Entre programación y ejecución" : "Sin datos",
      desc: null,
      icon: CalendarRange,
      color: "text-indigo-500",
      bgColor: "bg-indigo-500/10",
      trend: avgLeadTimeChange,
    },
    {
      title: "Total Items Evaluados",
      value: totalItems,
      subtitle: "En el período seleccionado",
      desc: null,
      icon: CheckCircle2,
      color: "text-cyan-500",
      bgColor: "bg-cyan-500/10",
      trend: null,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <div className="h-8 w-1 rounded-full bg-chart-2" />
        <h3 className="text-base md:text-lg font-semibold">Indicadores de Calidad</h3>
      </div>
      <div className="grid gap-3 md:gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
        {indicators.map((stat, index) => (
          <Card key={index}>
            <CardContent className="pt-6">
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground">{stat.title}</p>
                  <div className="flex items-center gap-2">
                    <p className={`text-xl md:text-2xl font-bold ${stat.color}`}>{stat.value}</p>
                    {stat.trend !== null && (
                      <span
                        className={`inline-flex items-center gap-0.5 text-xs ${
                          stat.trend === 0
                            ? "text-muted-foreground"
                            : stat.trend! < 0
                              ? "text-green-600"
                              : "text-red-600"
                        }`}
                      >
                        {stat.trend === 0 ? (
                          <Minus className="h-3 w-3" />
                        ) : stat.trend! > 0 ? (
                          <TrendingUp className="h-3 w-3" />
                        ) : (
                          <TrendingDown className="h-3 w-3" />
                        )}
                        <span>
                          {stat.trend! > 0 ? "+" : ""}
                          {stat.trend}%
                        </span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">{stat.subtitle}</p>
                  {stat.desc && <p className="text-xs text-muted-foreground">{stat.desc}</p>}
                </div>
                <div className={`p-2.5 rounded-full ${stat.bgColor} shrink-0`}>
                  <stat.icon className={`h-4 w-4 ${stat.color}`} />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-muted-foreground" />
            Índice de Salud General
          </CardTitle>
          <CardDescription>
            Porcentaje de items completados sin observaciones sobre el total
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-6">
            <div className="relative h-28 w-28 shrink-0">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                <circle
                  cx="60"
                  cy="60"
                  r="52"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="8"
                  className="text-muted"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="52"
                  fill="none"
                  strokeWidth="8"
                  stroke="currentColor"
                  strokeLinecap="round"
                  className={getHealthColor(healthIndex)}
                  strokeDasharray={`${2 * Math.PI * 52}`}
                  strokeDashoffset={`${2 * Math.PI * 52 * (1 - healthIndex / 100)}`}
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className={`text-2xl font-bold ${getHealthColor(healthIndex)}`}>
                  {healthIndex}%
                </span>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-3 text-sm">
                <span className="h-3 w-3 rounded-full bg-emerald-500" />
                <span>
                  Completados: <strong>{completedItems}</strong>
                </span>
              </div>
              <div className="flex items-center gap-3 text-sm">
                <span className="h-3 w-3 rounded-full bg-blue-500" />
                <span>
                  Con observaciones: <strong>{itemsWithObs}</strong>
                </span>
              </div>
              <div className="flex items-center gap-3 text-sm">
                <span className="h-3 w-3 rounded-full bg-muted-foreground" />
                <span>
                  No aplica: <strong>{itemsNA}</strong>
                </span>
              </div>
              <div className="flex items-center gap-3 text-sm">
                <span className="h-3 w-3 rounded-full bg-slate-300" />
                <span>
                  Pendientes:{" "}
                  <strong>{totalItems - completedItems - itemsWithObs - itemsNA}</strong>
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
