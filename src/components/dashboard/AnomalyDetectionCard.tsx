import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertTriangle, TrendingUp, TrendingDown, Activity } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AnomalyResult } from "@/services/predictionService";

interface AnomalyDetectionCardProps {
  purchases: AnomalyResult;
  tickets: AnomalyResult;
  /** Si el módulo de Compras está deshabilitado, su pestaña no se muestra. */
  mostrarCompras?: boolean;
}

function getSeverityBadge(severity: "low" | "medium" | "high") {
  const variants = {
    low: { variant: "secondary" as const, label: "Baja" },
    medium: { variant: "default" as const, label: "Media" },
    high: { variant: "destructive" as const, label: "Alta" },
  };
  const v = variants[severity];
  return (
    <Badge variant={v.variant} className="text-[10px]">
      {v.label}
    </Badge>
  );
}

function AnomalyList({ anomalies, label }: { anomalies: AnomalyResult; label: string }) {
  if (anomalies.totalAnomalies === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-center">
        <Activity className="h-8 w-8 text-emerald-500 mb-2" />
        <p className="text-sm font-medium">Sin anomalías detectadas</p>
        <p className="type-meta">
          Los valores se mantienen dentro de lo esperado
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
        <span>{anomalies.totalAnomalies} anomalías detectadas</span>
        <span>Desviación promedio: {anomalies.averageDeviation}σ</span>
      </div>
      {anomalies.anomalies.slice(0, 10).map((anomaly, index) => (
        <div
          key={index}
          className="flex items-center justify-between rounded-lg border border-white/[0.06] p-2 transition-colors hover:bg-white/[0.03]"
        >
          <div className="flex items-center gap-2">
            {anomaly.deviation > 0 ? (
              <TrendingUp className="h-3.5 w-3.5 text-red-500 shrink-0" />
            ) : (
              <TrendingDown className="h-3.5 w-3.5 text-blue-500 shrink-0" />
            )}
            <div>
              <p className="text-sm font-medium">{anomaly.date}</p>
              <p className="type-meta">
                Valor: {anomaly.value} | Esperado: {anomaly.expectedValue}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "text-xs font-medium",
                Math.abs(anomaly.deviation) > 2 ? "text-red-600" : "text-amber-600",
              )}
            >
              {anomaly.deviation > 0 ? "+" : ""}
              {anomaly.deviation}σ
            </span>
            {getSeverityBadge(anomaly.severity)}
          </div>
        </div>
      ))}
    </div>
  );
}

const AnomalyDetectionCard: React.FC<AnomalyDetectionCardProps> = ({
  purchases,
  tickets,
  mostrarCompras = true,
}) => {
  const totalCompras = mostrarCompras ? purchases.totalAnomalies : 0;
  const hasData = totalCompras > 0 || tickets.totalAnomalies > 0;

  return (
    <Card className="rounded-2xl border border-white/[0.06] bg-[#131722] shadow-none">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-sm font-medium text-slate-200">
              Detección de Anomalías
            </CardTitle>
            <p className="text-xs text-slate-400">Valores atípicos en KPIs</p>
          </div>
          {hasData && (
            <div className="flex items-center gap-1">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              <span className="text-xs font-medium text-amber-600">
                {totalCompras + tickets.totalAnomalies}
              </span>
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue={mostrarCompras ? "purchases" : "tickets"} className="w-full">
          <TabsList
            className={cn(
              "grid w-full border border-white/[0.06] bg-white/[0.03]",
              mostrarCompras ? "grid-cols-2" : "grid-cols-1",
            )}
          >
            {mostrarCompras && (
              <TabsTrigger
                value="purchases"
                className="text-xs data-[state=active]:bg-white/[0.08] data-[state=active]:text-slate-50"
              >
                Compras
              </TabsTrigger>
            )}
            <TabsTrigger
              value="tickets"
              className="text-xs data-[state=active]:bg-white/[0.08] data-[state=active]:text-slate-50"
            >
              Tickets
            </TabsTrigger>
          </TabsList>
          {mostrarCompras && (
            <TabsContent value="purchases">
              <AnomalyList anomalies={purchases} label="Compras" />
            </TabsContent>
          )}
          <TabsContent value="tickets">
            <AnomalyList anomalies={tickets} label="Tickets" />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
};

export default AnomalyDetectionCard;
