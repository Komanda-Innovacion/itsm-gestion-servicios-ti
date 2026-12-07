import React from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Clock,
  Download,
  FileSpreadsheet,
  Hash,
  Loader2,
  Tag,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { transferStatsService } from "@/services/transferStatsService";
import { transferService } from "@/services/transferService";
import { URGENCY_LABELS, UrgencyLevel } from "@/types/transfers";
import { cn } from "@/lib/utils";

const URGENCY_COLORS: Record<UrgencyLevel, string> = {
  NORMAL: "bg-sky-500/10 text-sky-600",
  ALTA: "bg-amber-500/10 text-amber-600",
  CRITICA: "bg-red-500/10 text-red-600",
};

function StatPill({
  label,
  value,
  className,
}: {
  label: string;
  value: string | number;
  className?: string;
}) {
  return (
    <div className={cn("rounded-xl border border-border/60 bg-background p-4", className)}>
      <p className="text-xs font-semibold uppercase text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
    </div>
  );
}

export function TransferReportsCard() {
  const { data: byUnit = [], isLoading: loadingUnit } = useQuery({
    queryKey: ["transferByUnit"],
    queryFn: () => transferStatsService.fetchTransfersByUnit(),
  });

  const { data: topAssets = [], isLoading: loadingAssets } = useQuery({
    queryKey: ["transferTopAssets"],
    queryFn: () => transferStatsService.fetchAssetsMostTransferred(10),
  });

  const { data: typeUrgency = { by_type: {}, by_urgency: {} }, isLoading: loadingType } = useQuery({
    queryKey: ["transferTypeUrgency"],
    queryFn: () => transferStatsService.fetchTransfersByTypeUrgency(),
  });

  const { data: avgTimes = { approval: {}, execution: {} }, isLoading: loadingTimes } = useQuery({
    queryKey: ["transferAvgTimes"],
    queryFn: () => transferStatsService.fetchAvgTimes(),
  });

  const [exporting, setExporting] = React.useState<"csv" | "xlsx" | null>(null);

  const handleExport = async (format: "csv" | "xlsx") => {
    setExporting(format);
    try {
      const csv = await transferService.exportCsv();
      if (!csv) {
        toast.error("No hay datos para exportar.");
        return;
      }
      const download = (blob: Blob, name: string) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = name;
        a.click();
        URL.revokeObjectURL(url);
      };
      if (format === "csv") {
        download(
          new Blob([csv], { type: "text/csv;charset=utf-8" }),
          `transferencias-${new Date().toISOString().slice(0, 10)}.csv`,
        );
      } else {
        const { default: JSZip } = await import("jszip");
        const zip = new JSZip();
        zip.file(`transferencias-${new Date().toISOString().slice(0, 10)}.csv`, "\uFEFF" + csv);
        const blob = await zip.generateAsync({ type: "blob" });
        download(blob, `transferencias-${new Date().toISOString().slice(0, 10)}.xlsx`);
      }
      toast.success("Exportación completada.");
    } catch {
      toast.error("Error al exportar.");
    } finally {
      setExporting(null);
    }
  };

  const hoursLabel = (hours: number) => {
    if (hours < 1) return `${(hours * 60).toFixed(0)} min`;
    if (hours < 24) return `${hours} h`;
    return `${(hours / 24).toFixed(1)} d`;
  };

  const totalTypeCount = Object.values(typeUrgency.by_type).reduce((a, b) => a + b, 0);
  const totalUrgencyCount = Object.values(typeUrgency.by_urgency).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">Reportes de Transferencias</h3>
          <p className="text-sm text-muted-foreground">
            Flujos entre unidades, tipos, urgencias y tiempos de gestión
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleExport("csv")}
            disabled={!!exporting}
          >
            <Download className="mr-2 h-4 w-4" /> CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleExport("xlsx")}
            disabled={!!exporting}
          >
            {exporting === "xlsx" ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="mr-2 h-4 w-4" />
            )}
            Excel
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <ArrowUpFromLine className="h-4 w-4 text-primary" />
              Movimientos por Unidad
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loadingUnit ? (
              <Skeleton className="h-64 w-full" />
            ) : byUnit.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">Sin datos.</p>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={byUnit} layout="vertical" margin={{ left: 8, right: 8 }}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="hsl(var(--border))"
                    horizontal={false}
                  />
                  <XAxis type="number" tick={{ fontSize: 12 }} />
                  <YAxis type="category" dataKey="unit" width={80} tick={{ fontSize: 12 }} />
                  <Tooltip
                    contentStyle={{
                      background: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 8,
                    }}
                  />
                  <Bar
                    dataKey="entrada"
                    name="Entradas"
                    stackId="a"
                    fill="hsl(var(--primary))"
                    radius={[0, 2, 2, 0]}
                  />
                  <Bar
                    dataKey="salida"
                    name="Salidas"
                    stackId="a"
                    fill="hsl(var(--signal))"
                    radius={[0, 2, 2, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Tag className="h-4 w-4 text-primary" />
              Por Tipo y Urgencia
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {loadingType ? (
              <Skeleton className="h-40 w-full" />
            ) : (
              <>
                <div>
                  <p className="text-xs font-semibold uppercase text-muted-foreground mb-2">
                    Tipo ({totalTypeCount})
                  </p>
                  <div className="space-y-2">
                    {Object.entries(typeUrgency.by_type)
                      .sort((a, b) => b[1] - a[1])
                      .map(([type, count]) => (
                        <div key={type} className="flex items-center justify-between text-sm">
                          <span className="truncate">{type}</span>
                          <span className="font-semibold">{count}</span>
                        </div>
                      ))}
                  </div>
                </div>
                <div className="border-t border-border/60 pt-4">
                  <p className="text-xs font-semibold uppercase text-muted-foreground mb-2">
                    Urgencia ({totalUrgencyCount})
                  </p>
                  <div className="flex gap-2">
                    {(Object.keys(URGENCY_LABELS) as UrgencyLevel[]).map((u) => (
                      <div
                        key={u}
                        className={cn("flex-1 rounded-lg px-3 py-2 text-center", URGENCY_COLORS[u])}
                      >
                        <p className="text-lg font-bold">{typeUrgency.by_urgency[u] ?? 0}</p>
                        <p className="text-[11px] font-medium">{URGENCY_LABELS[u]}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" />
              Tiempos promedio de gestión
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {loadingTimes ? (
              <Skeleton className="h-40 w-full" />
            ) : (
              <>
                <div>
                  <p className="text-xs font-semibold uppercase text-muted-foreground mb-2">
                    Aprobación
                  </p>
                  <div className="space-y-2">
                    {(Object.keys(URGENCY_LABELS) as UrgencyLevel[]).map((u) => (
                      <div key={u} className="flex items-center justify-between text-sm">
                        <span>{URGENCY_LABELS[u]}</span>
                        <span className="font-semibold">
                          {avgTimes.approval[u] != null ? hoursLabel(avgTimes.approval[u]) : "—"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="border-t border-border/60 pt-4">
                  <p className="text-xs font-semibold uppercase text-muted-foreground mb-2">
                    Ejecución
                  </p>
                  <div className="space-y-2">
                    {(Object.keys(URGENCY_LABELS) as UrgencyLevel[]).map((u) => (
                      <div key={u} className="flex items-center justify-between text-sm">
                        <span>{URGENCY_LABELS[u]}</span>
                        <span className="font-semibold">
                          {avgTimes.execution[u] != null ? hoursLabel(avgTimes.execution[u]) : "—"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Hash className="h-4 w-4 text-primary" />
            Activos con más transferencias
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loadingAssets ? (
            <div className="p-4 space-y-2">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-8 w-full" />
              ))}
            </div>
          ) : topAssets.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Sin datos.</p>
          ) : (
            <div className="divide-y divide-border/60">
              {topAssets.map((asset, i) => (
                <div key={asset.asset_id} className="flex items-center gap-3 px-5 py-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-bold">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{asset.asset_description}</p>
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <ArrowDownToLine className="h-3 w-3" />
                      {asset.count} {asset.count === 1 ? "movimiento" : "movimientos"}
                    </p>
                  </div>
                  <div className="w-24">
                    <div className="h-2 rounded-full bg-muted">
                      <div
                        className="h-2 rounded-full bg-primary"
                        style={{
                          width: `${(asset.count / Math.max(1, topAssets[0].count)) * 100}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default TransferReportsCard;
