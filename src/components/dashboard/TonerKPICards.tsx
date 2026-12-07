import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Printer, DollarSign, Award, Package } from "lucide-react";
import { cn } from "@/lib/utils";
import { TrendingUp, TrendingDown } from "lucide-react";
import TonerPrintsChart from "./TonerPrintsChart";
import TonerCostChart from "./TonerCostChart";

interface TonerKPIData {
  avgPrintsByUnit: Array<{ unit: string; avgPrints: number; color: string }>;
  avgCostPerPrint: number;
  costPerPrintByUnit: Array<{ unit: string; costPerPrint: number; color: string }>;
  efficiencyRanking: Array<{
    rank: number;
    unit: string;
    costPerPrint: number;
    efficiency: string;
    color: string;
  }>;
  totalRecords: number;
  totalTonerUsed: number;
  avgCostPerPrintChange?: number | null;
  totalTonerUsedChange?: number | null;
}

interface TonerKPICardsProps {
  data: TonerKPIData;
  isLoading?: boolean;
}

const TonerKPICards: React.FC<TonerKPICardsProps> = ({ data, isLoading }) => {
  const formatChange = (change: number | null | undefined) => {
    if (change === null || change === undefined) return null;

    const numericChange = change;
    if (isNaN(numericChange)) return null;

    const isPositive = numericChange > 0;
    const isNegative = numericChange < 0;

    return {
      value: Math.abs(numericChange).toFixed(1),
      isPositive,
      isNegative,
      icon: isPositive ? TrendingUp : TrendingDown,
      color: isPositive ? "text-green-600" : isNegative ? "text-red-600" : "text-muted-foreground",
    };
  };

  if (isLoading) {
    return (
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {[...Array(4)].map((_, i) => (
          <Card key={i} className="animate-pulse">
            <CardHeader className="pb-2">
              <div className="h-4 bg-muted rounded w-3/4"></div>
            </CardHeader>
            <CardContent>
              <div className="h-8 bg-muted rounded w-1/2 mb-2"></div>
              <div className="h-3 bg-muted rounded w-full"></div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  // Calculate overall averages
  const overallAvgPrints =
    data.avgPrintsByUnit.length > 0
      ? data.avgPrintsByUnit.reduce((sum, item) => sum + item.avgPrints, 0) /
        data.avgPrintsByUnit.length
      : 0;

  const overallAvgCostPerPrint = data.avgCostPerPrint;

  const totalTonerUsedChangeData = formatChange(data.totalTonerUsedChange);
  const avgCostPerPrintChangeData = formatChange(data.avgCostPerPrintChange);

  return (
    <div className="space-y-6">
      {/* Header and General KPIs + Ranking in one row */}
      <div>
        <h3 className="text-lg font-medium mb-3">KPI's de Tóner</h3>
        <div className="grid gap-4 md:grid-cols-3">
          {/* General KPI - Enhanced Card */}
          <Card className="card-hover border-2 border-primary/20 bg-gradient-to-r from-primary/5 to-accent/5">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">
                Costo Promedio por Impresión General
              </CardTitle>
              <div className="p-3 bg-primary/10 rounded-full">
                <DollarSign className="h-6 w-6 text-primary" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-primary mb-2">
                ${data.avgCostPerPrint.toFixed(4)}
              </div>
              {avgCostPerPrintChangeData && (
                <div className="flex items-center gap-1 mb-2">
                  <avgCostPerPrintChangeData.icon
                    className={cn("h-3 w-3", avgCostPerPrintChangeData.color)}
                  />
                  <p className={cn("text-xs font-medium", avgCostPerPrintChangeData.color)}>
                    {avgCostPerPrintChangeData.value}% desde el período anterior
                  </p>
                </div>
              )}
              <p className="text-sm text-muted-foreground">
                💰 Métrica clave de control financiero
              </p>
            </CardContent>
          </Card>

          {/* Total de Toner Usados en el Periodo */}
          <Card className="card-hover border-2 border-orange-500/20 bg-gradient-to-r from-orange-500/5 to-red-500/5">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">
                Total de Tóner Usados en el Periodo
              </CardTitle>
              <div className="p-3 bg-orange-500/10 rounded-full">
                <Package className="h-6 w-6 text-orange-500" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-orange-500 mb-2">{data.totalTonerUsed}</div>
              {totalTonerUsedChangeData && (
                <div className="flex items-center gap-1 mb-2">
                  <totalTonerUsedChangeData.icon
                    className={cn("h-3 w-3", totalTonerUsedChangeData.color)}
                  />
                  <p className={cn("text-xs font-medium", totalTonerUsedChangeData.color)}>
                    {totalTonerUsedChangeData.value}% desde el período anterior
                  </p>
                </div>
              )}
              {!totalTonerUsedChangeData && (
                <p className="text-xs text-muted-foreground mb-2">Sin datos de comparación</p>
              )}
              <p className="text-sm text-muted-foreground">📦 Cartuchos agotados en el período</p>
            </CardContent>
          </Card>

          {/* Ranking de eficiencia */}
          <Card className="card-hover">
            <CardHeader>
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Award className="h-4 w-4 text-yellow-500" />
                Ranking de Eficiencia
              </CardTitle>
            </CardHeader>
            <CardContent>
              {data.efficiencyRanking.length > 0 ? (
                <div className="space-y-3">
                  {data.efficiencyRanking.slice(0, 5).map((item, index) => (
                    <div
                      key={item.unit}
                      className="flex items-center justify-between p-2 rounded-lg bg-muted/30"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold text-white ${
                            index === 0
                              ? "bg-yellow-500"
                              : index === 1
                                ? "bg-gray-400"
                                : index === 2
                                  ? "bg-orange-600"
                                  : "bg-blue-500"
                          }`}
                        >
                          {item.rank}
                        </div>
                        <span className="text-sm font-medium truncate">{item.unit}</span>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-medium">${item.costPerPrint.toFixed(4)}</div>
                        <div className="text-xs text-muted-foreground">
                          {index === 0
                            ? "🏆 Más eficiente"
                            : index === 1
                              ? "🥈 Segunda"
                              : index === 2
                                ? "🥉 Tercera"
                                : "Top 5"}
                        </div>
                      </div>
                    </div>
                  ))}
                  {data.efficiencyRanking.length === 0 && (
                    <div className="text-center text-muted-foreground text-sm">
                      No hay datos suficientes
                    </div>
                  )}
                </div>
              ) : (
                <div className="h-[180px] flex items-center justify-center text-muted-foreground">
                  No hay datos disponibles
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Promedio de impresiones por tóner por unidad */}
        <Card className="card-hover">
          <CardHeader>
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Printer className="h-4 w-4 text-blue-500" />
              Promedio Impresiones por Tóner
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.avgPrintsByUnit.length > 0 ? (
              <TonerPrintsChart data={data.avgPrintsByUnit} overallAverage={overallAvgPrints} />
            ) : (
              <div className="h-[250px] flex items-center justify-center text-muted-foreground">
                No hay datos disponibles
              </div>
            )}
          </CardContent>
        </Card>

        {/* Costo promedio por impresión por unidad */}
        <Card className="card-hover">
          <CardHeader>
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <DollarSign className="h-4 w-4 text-red-500" />
              Costo por Impresión por Unidad
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.costPerPrintByUnit.length > 0 ? (
              <TonerCostChart
                data={data.costPerPrintByUnit}
                overallAverage={overallAvgCostPerPrint}
              />
            ) : (
              <div className="h-[250px] flex items-center justify-center text-muted-foreground">
                No hay datos disponibles
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default TonerKPICards;
