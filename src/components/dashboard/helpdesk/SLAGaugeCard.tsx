import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { AlertCircle, CheckCircle, Clock } from "lucide-react";
import type { CumplimientoSla, DesgloseSla } from "@/services/helpdeskSla";

interface SLAGaugeCardProps {
  slaCompliance: {
    response: number | null;
    resolution: number | null;
  };
  /** Cumplimiento por plan de póliza (cada ticket contra la SLA de su póliza). */
  slaByPolicy?: DesgloseSla[];
  /** Cumplimiento por cuenta y su póliza asignada. */
  slaByClient?: DesgloseSla[];
  /** Tickets sin póliza resoluble, excluidos de las tasas. */
  slaSinPoliza?: number;
}

function textoTasa(cumplimiento: CumplimientoSla): string {
  return cumplimiento.rate === null ? "—" : `${cumplimiento.rate}%`;
}

function textoUmbral(grupo: DesgloseSla): string {
  const partes: string[] = [];
  if (grupo.slaRespuestaMinutos !== null) partes.push(`${grupo.slaRespuestaMinutos} min`);
  if (grupo.slaResolucionHoras !== null) partes.push(`${grupo.slaResolucionHoras} h`);
  return partes.join(" / ");
}

function getGaugeColor(percentage: number | null) {
  if (percentage === null) return "text-muted-foreground";
  if (percentage >= 90) return "text-emerald-600";
  if (percentage >= 70) return "text-amber-600";
  return "text-red-600";
}

function getGaugeBgColor(percentage: number | null) {
  if (percentage === null) return "bg-muted-foreground/30";
  if (percentage >= 90) return "bg-emerald-600";
  if (percentage >= 70) return "bg-amber-600";
  return "bg-red-600";
}

function getStatusIcon(percentage: number | null) {
  if (percentage === null) return <Clock className="h-5 w-5 text-muted-foreground" />;
  if (percentage >= 90) return <CheckCircle className="h-5 w-5 text-emerald-600" />;
  if (percentage >= 70) return <Clock className="h-5 w-5 text-amber-600" />;
  return <AlertCircle className="h-5 w-5 text-red-600" />;
}

function getStatusText(percentage: number | null) {
  if (percentage === null) return "Sin datos";
  if (percentage >= 90) return "Excelente";
  if (percentage >= 70) return "Aceptable";
  if (percentage >= 50) return "En Riesgo";
  return "Crítico";
}

const SLAGaugeCard: React.FC<SLAGaugeCardProps> = ({
  slaCompliance,
  slaByPolicy = [],
  slaByClient = [],
  slaSinPoliza = 0,
}) => {
  const response = slaCompliance?.response ?? null;
  const resolution = slaCompliance?.resolution ?? null;
  const valores = [response, resolution].filter((valor): valor is number => valor !== null);
  const score =
    valores.length > 0
      ? Math.round(valores.reduce((suma, valor) => suma + valor, 0) / valores.length)
      : null;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium">Cumplimiento de SLA</CardTitle>
        <p className="type-meta">Respuesta y Resolución</p>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Response SLA */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {getStatusIcon(response)}
              <span className="text-sm font-medium">Respuesta</span>
            </div>
            <span className={cn("text-lg font-bold", getGaugeColor(response))}>
              {response === null ? "—" : `${response}%`}
            </span>
          </div>
          <div className="h-3 bg-muted rounded-full overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-500",
                getGaugeBgColor(response),
              )}
              style={{ width: `${response ?? 0}%` }}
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
              {resolution === null ? "—" : `${resolution}%`}
            </span>
          </div>
          <div className="h-3 bg-muted rounded-full overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-500",
                getGaugeBgColor(resolution),
              )}
              style={{ width: `${resolution ?? 0}%` }}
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
            <span className={cn("text-lg font-bold", getGaugeColor(score))}>
              {score === null ? "—" : `${score}%`}
            </span>
          </div>
          <div className="mt-2 flex gap-1">
            <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
              <div className="h-full bg-blue-500" style={{ width: `${response ?? 0}%` }} />
            </div>
            <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden -ml-1">
              <div
                className="h-full bg-emerald-500 rounded-full"
                style={{ width: `${resolution ?? 0}%` }}
              />
            </div>
          </div>
        </div>

        {/* Cumplimiento contra la SLA de la póliza asignada a cada cuenta */}
        {!!slaByPolicy.length && (
          <div className="pt-3 border-t space-y-2">
            <p className="text-xs font-medium text-muted-foreground">Por póliza</p>
            {slaByPolicy.map((grupo) => (
              <div key={grupo.clave} className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: grupo.colorHex ?? "#9ca3af" }}
                  />
                  <span className="truncate font-medium">{grupo.etiqueta}</span>
                  <span className="text-muted-foreground shrink-0">({textoUmbral(grupo)})</span>
                </span>
                <span className="tabular-nums shrink-0">
                  Resp <strong>{textoTasa(grupo.respuesta)}</strong> · Resol{" "}
                  <strong>{textoTasa(grupo.resolucion)}</strong>
                </span>
              </div>
            ))}
          </div>
        )}

        {!!slaByClient.length && (
          <div className="pt-3 border-t space-y-2">
            <p className="text-xs font-medium text-muted-foreground">Por cuenta y póliza</p>
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {slaByClient.map((grupo) => (
                <div key={grupo.clave} className="flex items-center justify-between gap-2 text-xs">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{grupo.etiqueta}</span>
                    <span className="block truncate text-muted-foreground">
                      {grupo.nombrePoliza ?? "Sin póliza"}
                      {textoUmbral(grupo) ? ` · ${textoUmbral(grupo)}` : ""}
                    </span>
                  </span>
                  <span className="tabular-nums shrink-0 text-right">
                    Resp <strong>{textoTasa(grupo.respuesta)}</strong> · Resol{" "}
                    <strong>{textoTasa(grupo.resolucion)}</strong>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {slaSinPoliza > 0 && (
          <p className="text-[11px] text-muted-foreground">
            {slaSinPoliza} ticket{slaSinPoliza === 1 ? "" : "s"} sin póliza asignada no se midieron
            contra ningún SLA.
          </p>
        )}
      </CardContent>
    </Card>
  );
};

export default SLAGaugeCard;
