import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import { AnimatedNumber } from "@/components/ui/animated-number";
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

function formatMTTR(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  return `${hours}h ${minutes}m`;
}

function formatMTTA(totalSeconds: number): string {
  const totalMinutes = Math.floor(totalSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  return `${hours}h ${minutes}m`;
}

function AnimatedDuration({
  minutes,
  className,
}: {
  minutes: number;
  className?: string;
}) {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  if (hours === 0) {
    return <AnimatedNumber value={remainingMinutes} suffix="m" className={className} />;
  }

  return (
    <span className={`inline-flex items-baseline gap-1 tabular-nums ${className ?? ""}`}>
      <AnimatedNumber value={hours} suffix="h" />
      <AnimatedNumber value={remainingMinutes} suffix="m" />
    </span>
  );
}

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

  const goodDirection = invertColors ? isNegative : isPositive;
  const badDirection = invertColors ? isPositive : isNegative;

  const indicator = isNeutral ? (
    <span className="inline-flex cursor-help items-center gap-0.5 text-[11px] text-slate-400 tabular-nums">
      <Minus className="h-3 w-3" />
      <span>0%</span>
    </span>
  ) : (
    <span
      className={`inline-flex cursor-help items-center gap-0.5 text-[11px] tabular-nums ${
        goodDirection ? "text-emerald-400" : badDirection ? "text-rose-400" : "text-slate-400"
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
        <TooltipContent className="border-white/10 bg-[#171C2A] text-slate-100">
          <p className="text-xs">
            {label}: <span className="font-semibold">{previousValue}</span>
          </p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

const valueClass =
  "text-2xl font-semibold leading-none tracking-tight text-slate-50 tabular-nums";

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
  const mttaMinutes = Math.floor(mttaSeconds / 60);
  const stats = [
    {
      title: "Tickets Totales",
      value: totalTickets,
      subtitle: `${ticketsThisMonth} este mes`,
      trend: trends?.totalTickets.change ?? null,
      previousValue: trends?.totalTickets.previousValue ?? 0,
      invertTrend: false,
    },
    {
      title: "Tickets Hoy",
      value: ticketsToday,
      subtitle: `${ticketsThisWeek} esta semana`,
      trend: null,
      previousValue: 0,
      invertTrend: false,
    },
    {
      title: "Tickets Resueltos",
      value: ticketsResolved,
      subtitle: `${ticketsResolvedThisMonth} este mes`,
      trend: trends?.ticketsResolved.change ?? null,
      previousValue: trends?.ticketsResolved.previousValue ?? 0,
      invertTrend: false,
    },
    {
      title: "Backlog",
      value: backlog,
      subtitle: "Tickets pendientes",
      trend: trends?.backlog.change ?? null,
      previousValue: trends?.backlog.previousValue ?? 0,
      invertTrend: true,
    },
    {
      title: "MTTR",
      durationMinutes: mttrMinutes,
      subtitle: "Tiempo promedio resolución",
      trend: trends?.mttrMinutes.change ?? null,
      previousValue: formatMTTR(trends?.mttrMinutes.previousValue ?? 0),
      invertTrend: true,
    },
    {
      title: "MTTA",
      durationMinutes: mttaMinutes,
      subtitle: "Tiempo promedio primera respuesta",
      trend: trends?.mttaSeconds.change ?? null,
      previousValue: formatMTTA(trends?.mttaSeconds.previousValue ?? 0),
      invertTrend: true,
    },
  ];

  return (
    <div className="space-y-3">
      <h3 className="type-section-title">Desempeño operativo</h3>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {stats.map((stat) => (
          <article
            key={stat.title}
            className="flex min-h-[112px] min-w-0 flex-col rounded-2xl border border-white/[0.06] bg-[#131722] p-4"
          >
            <p className="text-[11px] font-medium uppercase leading-4 tracking-wider text-slate-400">
              {stat.title}
            </p>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              {"value" in stat ? (
                <AnimatedNumber value={stat.value} className={valueClass} />
              ) : (
                <AnimatedDuration minutes={stat.durationMinutes} className={valueClass} />
              )}
              <TrendIndicator
                change={stat.trend}
                previousValue={stat.previousValue}
                invertColors={stat.invertTrend}
              />
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-400">{stat.subtitle}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
