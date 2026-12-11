import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import {
  ShieldCheck,
  Target,
  RefreshCcw,
  Star,
  TrendingUp,
  TrendingDown,
  Minus,
  Eye,
} from "lucide-react";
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

// Trend indicator with tooltip (invert=true when lower is better, e.g. reaperturas)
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

  // For SLA rates higher is better; for reopened (invert) lower is better
  const goodWhenUp = invert ? isNegative : isPositive;
  const badWhenUp = invert ? isPositive : isNegative;
  const indicator = isNeutral ? (
    <span className="inline-flex items-center gap-0.5 text-xs text-muted-foreground cursor-help">
      <Minus className="h-3 w-3" />
      <span>0%</span>
    </span>
  ) : (
    <span
      className={`inline-flex items-center gap-0.5 text-xs cursor-help ${
        goodWhenUp ? "text-green-600" : badWhenUp ? "text-red-600" : "text-muted-foreground"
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
    <div className="space-y-4">
      <h3 className="text-base md:text-lg font-semibold">Eficiencia y Calidad del Servicio</h3>
      <div className="grid gap-3 md:gap-4 grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-green-500" />
              SLA de Respuesta
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-2xl font-bold text-green-500">
                  {slaMedibles && slaMedibles.respuesta === 0 ? "—" : `${slaResponseRate}%`}
                </span>
                <TrendIndicator
                  change={trends?.slaResponseRate.change ?? null}
                  previousValue={trends?.slaResponseRate.previousValue ?? 0}
                />
              </div>
              <Progress value={slaResponseRate} className="h-2" />
              <p className="text-xs text-muted-foreground">
                Tickets respondidos dentro del SLA de su póliza
                {slaMedibles ? ` · ${slaMedibles.respuesta} medibles` : ""}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Target className="h-4 w-4 text-blue-500" />
              SLA de Resolución
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-2xl font-bold text-blue-500">
                  {slaMedibles && slaMedibles.resolucion === 0 ? "—" : `${slaResolutionRate}%`}
                </span>
                <TrendIndicator
                  change={trends?.slaResolutionRate.change ?? null}
                  previousValue={trends?.slaResolutionRate.previousValue ?? 0}
                />
              </div>
              <Progress value={slaResolutionRate} className="h-2" />
              <p className="text-xs text-muted-foreground">
                Tickets resueltos dentro del SLA de su póliza
                {slaMedibles ? ` · ${slaMedibles.resolucion} medibles` : ""}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center justify-between">
              <span className="flex items-center gap-2">
                <RefreshCcw className="h-4 w-4 text-orange-500" />
                Reaperturas
              </span>
              {hasReopenedDetails && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => setShowReopenDialog(true)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>Ver tickets reabiertos</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-2xl font-bold text-orange-500">{reopenedTickets}</span>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm text-muted-foreground">{reopenRate}%</span>
                  <TrendIndicator
                    change={trends?.reopenedTickets?.change ?? null}
                    previousValue={trends?.reopenedTickets?.previousValue ?? 0}
                    invert
                  />
                </div>
              </div>
              <Progress value={100 - reopenRate} className="h-2" />
              <p className="text-xs text-muted-foreground">Tickets reabiertos</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Star className="h-4 w-4 text-yellow-500 fill-yellow-500" />
                Satisfacción (CSAT)
              </span>
              {csatTotalSurveys > 0 && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => setShowSurveyDialog(true)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>Ver detalle de encuestas</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span
                  className={`text-2xl font-bold ${csatTotalSurveys > 0 ? "text-yellow-500" : "text-muted-foreground"}`}
                >
                  {csatTotalSurveys > 0 ? `${csatScore}%` : "--"}
                </span>
                {csatTotalSurveys > 0 && (
                  <span className="text-sm text-muted-foreground flex items-center gap-1">
                    <Star className="h-3 w-3 text-yellow-500 fill-yellow-500" />
                    {csatAverageRating.toFixed(1)}
                  </span>
                )}
              </div>
              <Progress value={csatTotalSurveys > 0 ? csatScore : 0} className="h-2" />
              <p className="text-xs text-muted-foreground">
                {csatTotalSurveys > 0
                  ? `${csatTotalSurveys} encuesta${csatTotalSurveys > 1 ? "s" : ""} recibida${csatTotalSurveys > 1 ? "s" : ""}`
                  : "Sin encuestas aún"}
              </p>
            </div>
          </CardContent>
        </Card>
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
