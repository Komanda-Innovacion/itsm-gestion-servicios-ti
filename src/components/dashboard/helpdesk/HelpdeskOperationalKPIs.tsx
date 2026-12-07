import { Card, CardContent } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Ticket,
  CheckCircle,
  Clock,
  AlertTriangle,
  Timer,
  Hourglass,
  TrendingUp,
  TrendingDown,
  Minus,
} from "lucide-react";
import { TrendData } from "@/services/helpdeskAnalyticsService";

interface OperationalKPIsProps {
  totalTickets: number;
  ticketsToday: number;
  ticketsThisWeek: number;
  ticketsThisMonth: number;
  ticketsResolved: number;
  ticketsResolvedThisMonth: number;
  backlog: number;
  mttrMinutes: number;
  mttaSeconds: number;
  trends?: {
    totalTickets: TrendData;
    ticketsResolved: TrendData;
    backlog: TrendData;
    mttrMinutes: TrendData;
    mttaSeconds: TrendData;
  };
}

// Format MTTR: hours and minutes
function formatMTTR(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  return `${hours}h ${minutes}m`;
}

// Format MTTA: hours and minutes (from seconds)
function formatMTTA(totalSeconds: number): string {
  const totalMinutes = Math.floor(totalSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  return `${hours}h ${minutes}m`;
}

// Trend indicator component with tooltip
interface TrendIndicatorProps {
  change: number | null;
  previousValue: number | string;
  invertColors?: boolean;
  label?: string;
}

function TrendIndicator({
  change,
  previousValue,
  invertColors = false,
  label = "Período anterior",
}: TrendIndicatorProps) {
  if (change === null) {
    return null;
  }

  const isPositive = change > 0;
  const isNegative = change < 0;
  const isNeutral = change === 0;

  // For metrics like backlog and MTTR, lower is better (invert colors)
  const goodDirection = invertColors ? isNegative : isPositive;
  const badDirection = invertColors ? isPositive : isNegative;

  const indicator = isNeutral ? (
    <span className="inline-flex items-center gap-0.5 text-xs text-muted-foreground cursor-help">
      <Minus className="h-3 w-3" />
      <span>0%</span>
    </span>
  ) : (
    <span
      className={`inline-flex items-center gap-0.5 text-xs cursor-help ${
        goodDirection ? "text-green-600" : badDirection ? "text-red-600" : "text-muted-foreground"
      }`}
    >
      {isPositive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      <span>
        {isPositive ? "+" : ""}
        {change}%
      </span>
    </span>
  );

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>{indicator}</TooltipTrigger>
        <TooltipContent>
          <p className="text-xs">
            {label}: <span className="font-semibold">{previousValue}</span>
          </p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export function HelpdeskOperationalKPIs({
  totalTickets,
  ticketsToday,
  ticketsThisWeek,
  ticketsThisMonth,
  ticketsResolved,
  ticketsResolvedThisMonth,
  backlog,
  mttrMinutes,
  mttaSeconds,
  trends,
}: OperationalKPIsProps) {
  const row1Stats = [
    {
      title: "Tickets Totales",
      value: totalTickets,
      subtitle: `${ticketsThisMonth} este mes`,
      icon: Ticket,
      color: "text-blue-500",
      bgColor: "bg-blue-500/10",
      trend: trends?.totalTickets.change ?? null,
      previousValue: trends?.totalTickets.previousValue ?? 0,
      invertTrend: false,
    },
    {
      title: "Tickets Hoy",
      value: ticketsToday,
      subtitle: `${ticketsThisWeek} esta semana`,
      icon: Clock,
      color: "text-purple-500",
      bgColor: "bg-purple-500/10",
      trend: null,
      previousValue: 0,
      invertTrend: false,
    },
    {
      title: "Tickets Resueltos",
      value: ticketsResolved,
      subtitle: `${ticketsResolvedThisMonth} este mes`,
      icon: CheckCircle,
      color: "text-green-500",
      bgColor: "bg-green-500/10",
      trend: trends?.ticketsResolved.change ?? null,
      previousValue: trends?.ticketsResolved.previousValue ?? 0,
      invertTrend: false,
    },
    {
      title: "Backlog",
      value: backlog,
      subtitle: "Tickets pendientes",
      icon: AlertTriangle,
      color: backlog > 10 ? "text-red-500" : "text-orange-500",
      bgColor: backlog > 10 ? "bg-red-500/10" : "bg-orange-500/10",
      trend: trends?.backlog.change ?? null,
      previousValue: trends?.backlog.previousValue ?? 0,
      invertTrend: true, // Lower backlog is better
    },
  ];

  const row2Stats = [
    {
      title: "MTTR",
      value: formatMTTR(mttrMinutes),
      subtitle: "Tiempo promedio resolución",
      icon: Timer,
      color: "text-cyan-500",
      bgColor: "bg-cyan-500/10",
      trend: trends?.mttrMinutes.change ?? null,
      previousValue: formatMTTR(trends?.mttrMinutes.previousValue ?? 0),
      invertTrend: true, // Lower MTTR is better
    },
    {
      title: "MTTA",
      value: formatMTTA(mttaSeconds),
      subtitle: "Tiempo promedio primera respuesta",
      icon: Hourglass,
      color: "text-indigo-500",
      bgColor: "bg-indigo-500/10",
      trend: trends?.mttaSeconds.change ?? null,
      previousValue: formatMTTA(trends?.mttaSeconds.previousValue ?? 0),
      invertTrend: true, // Lower MTTA is better
    },
  ];

  return (
    <div className="space-y-4">
      <h3 className="text-base md:text-lg font-semibold">Desempeño Operativo</h3>

      {/* Row 1: 4 cards */}
      <div className="grid gap-3 md:gap-4 grid-cols-2 lg:grid-cols-4">
        {row1Stats.map((stat, index) => (
          <Card key={index}>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">{stat.title}</p>
                  <div className="flex items-center gap-2">
                    <p className={`text-2xl font-bold ${stat.color}`}>{stat.value}</p>
                    <TrendIndicator
                      change={stat.trend}
                      previousValue={stat.previousValue}
                      invertColors={stat.invertTrend}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{stat.subtitle}</p>
                </div>
                <div className={`p-3 rounded-full ${stat.bgColor}`}>
                  <stat.icon className={`h-5 w-5 ${stat.color}`} />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Row 2: 2 cards */}
      <div className="grid gap-3 md:gap-4 grid-cols-2 lg:grid-cols-2">
        {row2Stats.map((stat, index) => (
          <Card key={index}>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">{stat.title}</p>
                  <div className="flex items-center gap-2">
                    <p className={`text-2xl font-bold ${stat.color}`}>{stat.value}</p>
                    <TrendIndicator
                      change={stat.trend}
                      previousValue={stat.previousValue}
                      invertColors={stat.invertTrend}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{stat.subtitle}</p>
                </div>
                <div className={`p-3 rounded-full ${stat.bgColor}`}>
                  <stat.icon className={`h-5 w-5 ${stat.color}`} />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
