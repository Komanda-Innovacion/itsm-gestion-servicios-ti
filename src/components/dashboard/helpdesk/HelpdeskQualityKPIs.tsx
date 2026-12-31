import { useState } from "react";
import { Progress } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import { Star, TrendingUp, TrendingDown, Minus, Eye } from "lucide-react";
import { TrendData, ReopenedTicketDetail } from "@/services/helpdeskAnalyticsService";
import { SurveyDetail } from "@/services/satisfactionSurveyService";
import { SurveyDetailDialog } from "./SurveyDetailDialog";
import { ReopenedTicketsDialog } from "./ReopenedTicketsDialog";

interface QualityKPIsProps {
  slaResponseRate: number;
  slaResolutionRate: number;
  /** Tickets medidos contra la SLA de su póliza (denominador real de cada tasa). */
  slaMedibles?: { respuesta: number; resolucion: number };
  reopenedTickets: number;
  reopenRate: number;
  reopenedDetails?: ReopenedTicketDetail[];
  csatScore?: number;
  csatTotalSurveys?: number;
  csatAverageRating?: number;
  surveyDetails?: SurveyDetail[];
  dateRange?: { startDate: string; endDate: string };
  trends?: {
    slaResponseRate: TrendData;
    slaResolutionRate: TrendData;
    reopenedTickets?: TrendData;
  };
}

function TrendIndicator({
  change,
  previousValue,
  label = "Período anterior",
  invert = false,
}: {
  change: number | null;
  previousValue: number | string;
  label?: string;
  invert?: boolean;
}) {
  if (change === null) {
    return null;
  }

  const isPositive = change > 0;
  const isNegative = change < 0;
  const isNeutral = change === 0;

  const goodWhenUp = invert ? isNegative : isPositive;
  const badWhenUp = invert ? isPositive : isNegative;
  const indicator = isNeutral ? (
    <span className="inline-flex cursor-help items-center gap-0.5 text-[11px] text-slate-400 tabular-nums">
      <Minus className="h-3 w-3" />
      <span>0%</span>
    </span>
  ) : (
    <span
      className={`inline-flex cursor-help items-center gap-0.5 text-[11px] tabular-nums ${
        goodWhenUp ? "text-emerald-400" : badWhenUp ? "text-rose-400" : "text-slate-400"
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
            {label}: <span className="font-semibold">{previousValue}%</span>
          </p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export function HelpdeskQualityKPIs({
  slaResponseRate,
  slaResolutionRate,
  slaMedibles,
  reopenedTickets,
  reopenRate,
  reopenedDetails = [],
  csatScore = 0,
  csatTotalSurveys = 0,
  csatAverageRating = 0,
  surveyDetails = [],
  dateRange,
  trends,
}: QualityKPIsProps) {
  const [showSurveyDialog, setShowSurveyDialog] = useState(false);
  const [showReopenDialog, setShowReopenDialog] = useState(false);
  const hasReopenedDetails = reopenedDetails.length > 0;

  return (
    <div className="space-y-3">
      <h3 className="type-section-title">Eficiencia y calidad del servicio</h3>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <article className="min-w-0 rounded-xl border border-white/[0.06] bg-[#131722] p-4">
          <p className="text-[11px] font-medium uppercase leading-4 tracking-wider text-slate-400">
            SLA de Respuesta
          </p>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="text-2xl font-semibold leading-none tracking-tight text-slate-50 tabular-nums">
              {slaMedibles?.respuesta === 0 ? "—" : `${slaResponseRate}%`}
            </span>
            <TrendIndicator
              change={trends?.slaResponseRate.change ?? null}
              previousValue={trends?.slaResponseRate.previousValue ?? 0}
            />
          </div>
          <Progress
            value={slaResponseRate}
            className="mt-3 h-1.5 bg-white/[0.06]"
            indicatorClassName="bg-emerald-400"
          />
          <p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-400">
            Dentro del SLA de su póliza
            {slaMedibles ? ` · ${slaMedibles.respuesta} medibles` : ""}
          </p>
        </article>

        <article className="min-w-0 rounded-xl border border-white/[0.06] bg-[#131722] p-4">
          <p className="text-[11px] font-medium uppercase leading-4 tracking-wider text-slate-400">
            SLA de Resolución
          </p>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="text-2xl font-semibold leading-none tracking-tight text-slate-50 tabular-nums">
              {slaMedibles?.resolucion === 0 ? "—" : `${slaResolutionRate}%`}
            </span>
            <TrendIndicator
              change={trends?.slaResolutionRate.change ?? null}
              previousValue={trends?.slaResolutionRate.previousValue ?? 0}
            />
          </div>
          <Progress
            value={slaResolutionRate}
            className="mt-3 h-1.5 bg-white/[0.06]"
            indicatorClassName="bg-[#818CF8]"
          />
          <p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-400">
            Resueltos dentro del SLA de su póliza
            {slaMedibles ? ` · ${slaMedibles.resolucion} medibles` : ""}
          </p>
        </article>

        <article className="min-w-0 rounded-xl border border-white/[0.06] bg-[#131722] p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium uppercase leading-4 tracking-wider text-slate-400">
              Reaperturas
            </p>
            {hasReopenedDetails && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"
                      onClick={() => setShowReopenDialog(true)}
                      aria-label="Ver tickets reabiertos"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent className="border-white/10 bg-[#171C2A] text-slate-100">
                    <p>Ver tickets reabiertos</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="text-2xl font-semibold leading-none tracking-tight text-slate-50 tabular-nums">
              {reopenedTickets}
            </span>
            <span className="text-[11px] text-slate-400 tabular-nums">{reopenRate}%</span>
            <TrendIndicator
              change={trends?.reopenedTickets?.change ?? null}
              previousValue={trends?.reopenedTickets?.previousValue ?? 0}
              invert
            />
          </div>
          <Progress
            value={Math.min(100, reopenRate)}
            className="mt-3 h-1.5 bg-white/[0.06]"
            indicatorClassName="bg-amber-400"
          />
          <p className="mt-2 text-xs leading-5 text-slate-400">Tickets reabiertos</p>
        </article>

        <article className="min-w-0 rounded-xl border border-white/[0.06] bg-[#131722] p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium uppercase leading-4 tracking-wider text-slate-400">
              Satisfacción (CSAT)
            </p>
            {csatTotalSurveys > 0 && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"
                      onClick={() => setShowSurveyDialog(true)}
                      aria-label="Ver detalle de encuestas"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent className="border-white/10 bg-[#171C2A] text-slate-100">
                    <p>Ver detalle de encuestas</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span
              className={`text-2xl font-semibold leading-none tracking-tight tabular-nums ${
                csatTotalSurveys > 0 ? "text-slate-50" : "text-slate-500"
              }`}
            >
              {csatTotalSurveys > 0 ? `${csatScore}%` : "--"}
            </span>
            {csatTotalSurveys > 0 && (
              <span className="flex items-center gap-1 text-[11px] text-slate-400 tabular-nums">
                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                {csatAverageRating.toFixed(1)}
              </span>
            )}
          </div>
          <Progress
            value={csatTotalSurveys > 0 ? csatScore : 0}
            className="mt-3 h-1.5 bg-white/[0.06]"
            indicatorClassName="bg-amber-400"
          />
          <p className="mt-2 text-xs leading-5 text-slate-400">
            {csatTotalSurveys > 0
              ? `${csatTotalSurveys} encuesta${csatTotalSurveys > 1 ? "s" : ""} recibida${csatTotalSurveys > 1 ? "s" : ""}`
              : "Sin encuestas aún"}
          </p>
        </article>
      </div>

      <SurveyDetailDialog
        open={showSurveyDialog}
        onOpenChange={setShowSurveyDialog}
        surveys={surveyDetails}
        dateRange={dateRange}
      />

      <ReopenedTicketsDialog
        open={showReopenDialog}
        onOpenChange={setShowReopenDialog}
        tickets={reopenedDetails}
        dateRange={dateRange}
      />
    </div>
  );
}
