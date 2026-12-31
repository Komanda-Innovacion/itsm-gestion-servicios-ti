import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface KPIEntry {
  name: string;
  value: number;
}

interface CorrelationPair {
  kpiA: string;
  kpiB: string;
  correlation: number;
}

interface KPICorrelationMatrixCardProps {
  kpis: KPIEntry[];
  correlations: CorrelationPair[];
}

function getCorrelationColor(value: number): string {
  const abs = Math.abs(value);
  if (abs < 0.2) return "bg-white/[0.06] text-slate-300";
  if (abs < 0.4)
    return value > 0
      ? "bg-[#6366F1]/20 text-indigo-200"
      : "bg-amber-500/15 text-amber-200";
  if (abs < 0.6)
    return value > 0
      ? "bg-[#6366F1]/40 text-indigo-100"
      : "bg-amber-500/30 text-amber-100";
  if (abs < 0.8)
    return value > 0
      ? "bg-[#6366F1]/65 text-white"
      : "bg-amber-500/55 text-white";
  return value > 0 ? "bg-[#6366F1] text-white" : "bg-amber-500 text-white";
}

const KPICorrelationMatrixCard: React.FC<KPICorrelationMatrixCardProps> = ({
  kpis,
  correlations,
}) => {
  if (!kpis || kpis.length === 0) {
    return (
      <Card className="rounded-2xl border border-white/[0.06] bg-[#131722] shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium text-slate-200">
            Matriz de Correlación
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-slate-400">Sin datos suficientes</p>
        </CardContent>
      </Card>
    );
  }

  const kpiNames = kpis.map((k) => k.name);

  const getCorrelation = (a: string, b: string): number => {
    if (a === b) return 1;
    const found = correlations.find(
      (c) => (c.kpiA === a && c.kpiB === b) || (c.kpiA === b && c.kpiB === a),
    );
    return found ? found.correlation : 0;
  };

  return (
    <Card className="rounded-2xl border border-white/[0.06] bg-[#131722] shadow-none">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium text-slate-200">Matriz de Correlación</CardTitle>
        <p className="text-xs text-slate-400">Relación entre KPIs del sistema</p>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr>
                <th className="p-1"></th>
                {kpiNames.map((name) => (
                  <th
                    key={name}
                    className="max-w-[60px] truncate p-1 text-center font-medium text-slate-400"
                    title={name}
                  >
                    {name.length > 6 ? name.substring(0, 6) + "..." : name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {kpiNames.map((rowName, i) => (
                <tr key={rowName}>
                  <td
                    className="max-w-[80px] truncate p-1 text-right font-medium text-slate-400"
                    title={rowName}
                  >
                    {rowName.length > 8 ? rowName.substring(0, 8) + "..." : rowName}
                  </td>
                  {kpiNames.map((colName, j) => {
                    const corr = getCorrelation(rowName, colName);
                    const isDiagonal = i === j;
                    return (
                      <td key={colName} className="p-1">
                        <div
                          className={cn(
                            "w-10 h-10 flex items-center justify-center rounded-md text-xs font-medium",
                            isDiagonal ? "bg-primary/10 text-primary" : getCorrelationColor(corr),
                          )}
                          title={`${rowName} vs ${colName}: ${corr.toFixed(2)}`}
                        >
                          {isDiagonal ? "—" : corr.toFixed(2)}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-2 flex items-center justify-end gap-3 text-xs text-slate-400">
          <div className="flex items-center gap-1">
            <div className="h-3 w-3 rounded bg-[#6366F1]" />
            <span>Positiva</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="h-3 w-3 rounded bg-amber-500" />
            <span>Negativa</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default KPICorrelationMatrixCard;
