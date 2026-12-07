import { Card, CardContent } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  ClipboardCheck,
  Calendar,
  Timer,
  TrendingUp,
  TrendingDown,
  Minus,
  AlertTriangle,
  Wrench,
  XCircle,
} from "lucide-react";

interface OperationalKPIsProps {
  totalRecords: number;
  thisMonthRecords: number;
  avgDuration: number;
  totalRecordsChange: number | null;
  avgDurationChange: number | null;
  complianceRate: number;
  totalScheduled: number;
  overdueCount: number;
  cancellationRate: number;
}

function TrendIndicator({
  change,
  invertColors = false,
}: {
  change: number | null;
  invertColors?: boolean;
}) {
  if (change === null) return null;
  const isPositive = change > 0;
  const isNegative = change < 0;
  const goodDirection = invertColors ? isNegative : isPositive;

  return (
    <span
      className={`inline-flex items-center gap-0.5 text-xs cursor-help ${
        change === 0 ? "text-muted-foreground" : goodDirection ? "text-green-600" : "text-red-600"
      }`}
    >
      {change === 0 ? (
        <Minus className="h-3 w-3" />
      ) : isPositive ? (
        <TrendingUp className="h-3 w-3" />
      ) : (
        <TrendingDown className="h-3 w-3" />
      )}
      <span>
        {isPositive ? "+" : ""}
        {change}%
      </span>
    </span>
  );
}

export function MaintenanceOperationalKPIs({
  totalRecords,
  thisMonthRecords,
  avgDuration,
  totalRecordsChange,
  avgDurationChange,
  complianceRate,
  totalScheduled,
  overdueCount,
  cancellationRate,
}: OperationalKPIsProps) {
  const kpiCards = [
    {
      title: "Total Registros",
      value: totalRecords,
      subtitle: `${thisMonthRecords} este mes`,
      icon: ClipboardCheck,
      color: "text-blue-500",
      bgColor: "bg-blue-500/10",
      trend: totalRecordsChange,
    },
    {
      title: "Este Mes",
      value: thisMonthRecords,
      subtitle: "Mantenimientos realizados",
      icon: Calendar,
      color: "text-emerald-500",
      bgColor: "bg-emerald-500/10",
      trend: null,
    },
    {
      title: "Duración Promedio",
      value: `${avgDuration} min`,
      subtitle: "Tiempo por mantenimiento",
      icon: Timer,
      color: "text-purple-500",
      bgColor: "bg-purple-500/10",
      trend: avgDurationChange,
    },
    {
      title: "Tasa de Cumplimiento",
      value: `${complianceRate}%`,
      subtitle: `${totalScheduled} programados`,
      icon: Wrench,
      color:
        complianceRate >= 80
          ? "text-green-500"
          : complianceRate >= 50
            ? "text-amber-500"
            : "text-red-500",
      bgColor:
        complianceRate >= 80
          ? "bg-green-500/10"
          : complianceRate >= 50
            ? "bg-amber-500/10"
            : "bg-red-500/10",
      trend: null,
    },
    {
      title: "Atrasados",
      value: overdueCount,
      subtitle: "Programaciones vencidas",
      icon: AlertTriangle,
      color: overdueCount > 0 ? "text-red-500" : "text-muted-foreground",
      bgColor: overdueCount > 0 ? "bg-red-500/10" : "bg-muted",
      trend: null,
    },
    {
      title: "Tasa Cancelación",
      value: `${cancellationRate}%`,
      subtitle: "De programaciones totales",
      icon: XCircle,
      color: cancellationRate > 10 ? "text-red-500" : "text-muted-foreground",
      bgColor: cancellationRate > 10 ? "bg-red-500/10" : "bg-muted",
      trend: null,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <div className="h-8 w-1 rounded-full bg-primary" />
        <h3 className="text-base md:text-lg font-semibold">KPIs Operativos</h3>
      </div>
      <div className="grid gap-3 md:gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
        {kpiCards.map((stat, index) => (
          <Card key={index}>
            <CardContent className="pt-6">
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground">{stat.title}</p>
                  <div className="flex items-center gap-2">
                    <p className={`text-xl md:text-2xl font-bold ${stat.color}`}>{stat.value}</p>
                    {stat.trend !== null && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <TrendIndicator change={stat.trend} />
                        </TooltipTrigger>
                      </Tooltip>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">{stat.subtitle}</p>
                </div>
                <div className={`p-2.5 rounded-full ${stat.bgColor} shrink-0`}>
                  <stat.icon className={`h-4 w-4 ${stat.color}`} />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
