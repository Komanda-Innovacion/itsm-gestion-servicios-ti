import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { AlertCircle, CheckCircle, Clock } from "lucide-react";

interface SLAGaugeCardProps {
  slaCompliance: {
    response: number;
    resolution: number;
  };
}

function getGaugeColor(percentage: number) {
  if (percentage >= 90) return "text-emerald-600";
  if (percentage >= 70) return "text-amber-600";
  return "text-red-600";
}

function getGaugeBgColor(percentage: number) {
  if (percentage >= 90) return "bg-emerald-600";
  if (percentage >= 70) return "bg-amber-600";
  return "bg-red-600";
}

function getStatusIcon(percentage: number) {
  if (percentage >= 90) return <CheckCircle className="h-5 w-5 text-emerald-600" />;
  if (percentage >= 70) return <Clock className="h-5 w-5 text-amber-600" />;
  return <AlertCircle className="h-5 w-5 text-red-600" />;
}

function getStatusText(percentage: number) {
  if (percentage >= 90) return "Excelente";
  if (percentage >= 70) return "Aceptable";
  if (percentage >= 50) return "En Riesgo";
  return "Crítico";
}

const SLAGaugeCard: React.FC<SLAGaugeCardProps> = ({ slaCompliance }) => {
  const { response = 0, resolution = 0 } = slaCompliance || {};

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium">Cumplimiento de SLA</CardTitle>
        <p className="text-xs text-muted-foreground">Respuesta y Resolución</p>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Response SLA */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {getStatusIcon(response)}
              <span className="text-sm font-medium">Respuesta</span>
            </div>
            <span className={cn("text-lg font-bold", getGaugeColor(response))}>{response}%</span>
          </div>
          <div className="h-3 bg-muted rounded-full overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-500",
                getGaugeBgColor(response),
              )}
              style={{ width: `${response}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Tiempo de primera respuesta</span>
            <span className={cn("font-medium", getGaugeColor(response))}>
              {getStatusText(response)}
            </span>
          </div>
        </div>

        {/* Resolution SLA */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {getStatusIcon(resolution)}
              <span className="text-sm font-medium">Resolución</span>
            </div>
            <span className={cn("text-lg font-bold", getGaugeColor(resolution))}>
              {resolution}%
            </span>
          </div>
          <div className="h-3 bg-muted rounded-full overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-500",
                getGaugeBgColor(resolution),
              )}
              style={{ width: `${resolution}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Tiempo de resolución</span>
            <span className={cn("font-medium", getGaugeColor(resolution))}>
              {getStatusText(resolution)}
            </span>
          </div>
        </div>

        {/* Overall Status */}
        <div className="pt-3 border-t">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Score General</span>
            <span
              className={cn(
                "text-lg font-bold",
                getGaugeColor(Math.round((response + resolution) / 2)),
              )}
            >
              {Math.round((response + resolution) / 2)}%
            </span>
          </div>
          <div className="mt-2 flex gap-1">
            <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
              <div className="h-full bg-blue-500" style={{ width: `${response}%` }} />
            </div>
            <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden -ml-1">
              <div
                className="h-full bg-emerald-500 rounded-full"
                style={{ width: `${resolution}%` }}
              />
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default SLAGaugeCard;
