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
  if (abs < 0.2) return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
  if (abs < 0.4)
    return value > 0
      ? "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
      : "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300";
  if (abs < 0.6)
    return value > 0
      ? "bg-blue-200 text-blue-800 dark:bg-blue-800/60 dark:text-blue-200"
      : "bg-orange-200 text-orange-800 dark:bg-orange-800/60 dark:text-orange-200";
  if (abs < 0.8)
    return value > 0
      ? "bg-blue-300 text-blue-900 dark:bg-blue-700/80 dark:text-blue-100"
      : "bg-orange-300 text-orange-900 dark:bg-orange-700/80 dark:text-orange-100";
  return value > 0
    ? "bg-blue-500 text-white dark:bg-blue-600 dark:text-white"
    : "bg-orange-500 text-white dark:bg-orange-600 dark:text-white";
}

const KPICorrelationMatrixCard: React.FC<KPICorrelationMatrixCardProps> = ({
  kpis,
  correlations,
}) => {
  if (!kpis || kpis.length === 0) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Matriz de Correlación</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Sin datos suficientes</p>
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
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium">Matriz de Correlación</CardTitle>
        <p className="text-xs text-muted-foreground">Relación entre KPIs del sistema</p>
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
                    className="p-1 text-center font-medium text-muted-foreground max-w-[60px] truncate"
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
                    className="p-1 font-medium text-muted-foreground text-right max-w-[80px] truncate"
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
        <div className="flex items-center justify-end gap-3 mt-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-1">
            <div className="w-3 h-3 rounded bg-blue-500" />
            <span>Positiva</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-3 h-3 rounded bg-orange-500" />
            <span>Negativa</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default KPICorrelationMatrixCard;
