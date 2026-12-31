import React, { type CSSProperties } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AnimatedNumber } from "@/components/ui/animated-number";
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
  if (percentage === null) return "text-slate-400";
  if (percentage >= 90) return "text-emerald-400";
  if (percentage >= 70) return "text-amber-400";
  return "text-rose-400";
}

function getGaugeBgColor(percentage: number | null) {
  if (percentage === null) return "bg-slate-600";
  if (percentage >= 90) return "bg-emerald-400";
  if (percentage >= 70) return "bg-amber-400";
  return "bg-rose-400";
}

function getStatusIcon(percentage: number | null) {
  if (percentage === null) return <Clock className="h-4 w-4 shrink-0 text-slate-400" />;
  if (percentage >= 90) return <CheckCircle className="h-4 w-4 shrink-0 text-emerald-400" />;
  if (percentage >= 70) return <Clock className="h-4 w-4 shrink-0 text-amber-400" />;
  return <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />;
}

function getStatusText(percentage: number | null) {
  if (percentage === null) return "Sin datos";
  if (percentage >= 90) return "Excelente";
  if (percentage >= 70) return "Aceptable";
  if (percentage >= 50) return "En Riesgo";
  return "Crítico";
}

function SlaRow({ label, description, value }: { label: string; description: string; value: number | null }) {
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          {getStatusIcon(value)}
          <span className="truncate text-sm font-medium text-slate-200">{label}</span>
        </div>
        {value === null ? (
          <span className="shrink-0 text-lg font-semibold text-slate-400 tabular-nums">—</span>
        ) : (
          <AnimatedNumber
            value={value}
            suffix="%"
            className={cn("shrink-0 text-lg font-semibold tabular-nums", getGaugeColor(value))}
          />
        )}
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
        <div
          key={value ?? "sin-dato"}
          className={cn("bar-grow h-full w-full origin-left rounded-full", getGaugeBgColor(value))}
          style={
            {
              "--bar-scale": Math.min(1, Math.max(0, (value ?? 0) / 100)),
            } as CSSProperties
          }
        />
      </div>
      <div className="flex items-center justify-between gap-3 text-xs text-slate-400">
        <span className="truncate">{description}</span>
        <span className={cn("shrink-0 font-medium", getGaugeColor(value))}>
          {getStatusText(value)}
        </span>
      </div>
    </div>
  );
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
    <Card className="min-w-0 rounded-2xl border border-white/[0.06] bg-[#131722] shadow-none">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium text-slate-200">Cumplimiento de SLA</CardTitle>
        <p className="text-xs text-slate-400">Respuesta y Resolución</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <SlaRow label="Respuesta" description="Tiempo de primera respuesta" value={response} />
        <SlaRow label="Resolución" description="Tiempo de resolución" value={resolution} />

        <div className="border-t border-white/[0.06] pt-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-300">Score General</span>
            {score === null ? (
              <span className="text-lg font-semibold text-slate-400 tabular-nums">—</span>
            ) : (
              <AnimatedNumber
                value={score}
                suffix="%"
                className={cn("text-lg font-semibold tabular-nums", getGaugeColor(score))}
              />
            )}
          </div>
        </div>

        {!!slaByPolicy.length && (
          <div className="space-y-2 border-t border-white/[0.06] pt-3">
            <p className="text-xs font-medium text-slate-400">Por póliza</p>
            {slaByPolicy.map((grupo) => (
              <div key={grupo.clave} className="flex items-center justify-between gap-2 text-xs">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: grupo.colorHex ?? "#9ca3af" }}
                  />
                  <span className="truncate font-medium text-slate-300">{grupo.etiqueta}</span>
                  <span className="shrink-0 text-slate-500">({textoUmbral(grupo)})</span>
                </span>
                <span className="shrink-0 text-slate-400 tabular-nums">
                  Resp <strong className="text-slate-200">{textoTasa(grupo.respuesta)}</strong> ·
                  Resol <strong className="text-slate-200">{textoTasa(grupo.resolucion)}</strong>
                </span>
              </div>
            ))}
          </div>
        )}

        {!!slaByClient.length && (
          <div className="space-y-2 border-t border-white/[0.06] pt-3">
            <p className="text-xs font-medium text-slate-400">Por cuenta y póliza</p>
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {slaByClient.map((grupo) => (
                <div key={grupo.clave} className="flex items-center justify-between gap-2 text-xs">
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-slate-300">
                      {grupo.etiqueta}
                    </span>
                    <span className="block truncate text-slate-500">
                      {grupo.nombrePoliza ?? "Sin póliza"}
                      {textoUmbral(grupo) ? ` · ${textoUmbral(grupo)}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-slate-400 tabular-nums">
                    Resp <strong className="text-slate-200">{textoTasa(grupo.respuesta)}</strong> ·
                    Resol <strong className="text-slate-200">{textoTasa(grupo.resolucion)}</strong>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {slaSinPoliza > 0 && (
          <p className="text-[11px] text-slate-500">
            {slaSinPoliza} ticket{slaSinPoliza === 1 ? "" : "s"} sin póliza asignada no se midieron
            contra ningún SLA.
          </p>
        )}
      </CardContent>
    </Card>
  );
};

export default SLAGaugeCard;
