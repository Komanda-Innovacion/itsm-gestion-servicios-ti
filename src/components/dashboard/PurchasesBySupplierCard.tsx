import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Pie, PieChart, ResponsiveContainer, Cell, Tooltip, Legend } from "recharts";
import { Truck } from "lucide-react";
import { cn } from "@/lib/utils";
import { getChartColor } from "@/utils/chartColors";

type PurchasesBySupplierProps = {
  purchasesBySupplier: {
    name: string;
    value: number;
    color: string;
  }[];
  isLoading?: boolean;
  className?: string;
};

const PurchasesBySupplierCard: React.FC<PurchasesBySupplierProps> = ({
  purchasesBySupplier,
  isLoading = false,
  className,
}) => {
  const hasData = Array.isArray(purchasesBySupplier) && purchasesBySupplier.length > 0;

  const dataWithColors = hasData
    ? purchasesBySupplier.map((item, index) => ({
        ...item,
        color: getChartColor(index),
      }))
    : [];

  const total = hasData ? dataWithColors.reduce((sum, entry) => sum + entry.value, 0) : 0;

  const customTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      const percentage = total > 0 ? ((data.value / total) * 100).toFixed(1) : "0";

      return (
        <div className="bg-popover border border-border p-3 rounded-lg shadow-lg">
          <p className="font-semibold text-popover-foreground">{data.name}</p>
          <div className="mt-1 space-y-0.5">
            <p className="type-meta">
              Monto:{" "}
              <span className="font-medium text-popover-foreground">
                ${data.value.toLocaleString()}
              </span>
            </p>
            <p className="type-meta">
              Porcentaje: <span className="font-medium text-popover-foreground">{percentage}%</span>
            </p>
          </div>
        </div>
      );
    }
    return null;
  };

  const renderCustomLegend = (props: any) => {
    const { payload } = props;
    return (
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 mt-2">
        {payload.map((entry: any, index: number) => (
          <div key={`legend-${index}`} className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: entry.color }} />
            <span className="text-xs text-muted-foreground truncate max-w-[100px]">
              {entry.value}
            </span>
          </div>
        ))}
      </div>
    );
  };

  return (
    <Card className={cn("card-hover", className)}>
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-lg bg-chart-2/10">
            <Truck className="h-4 w-4 text-chart-2" />
          </div>
          <div>
            <CardTitle className="text-sm font-medium">Distribución por Proveedor</CardTitle>
            <CardDescription className="text-xs">Top 5 proveedores del periodo</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="h-[280px] pt-2">
        {isLoading ? (
          <div
            className="flex h-full flex-col items-center justify-center gap-3"
            aria-busy="true"
            aria-label="Cargando distribución por proveedor"
          >
            <div className="h-40 w-40 animate-pulse rounded-full border-[14px] border-muted/60 motion-reduce:animate-none" />
            <div className="h-3 w-28 animate-pulse rounded-md bg-muted/60 motion-reduce:animate-none" />
          </div>
        ) : hasData ? (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={dataWithColors}
                cx="50%"
                cy="45%"
                innerRadius={50}
                outerRadius={80}
                paddingAngle={2}
                dataKey="value"
              >
                {dataWithColors.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} strokeWidth={0} />
                ))}
              </Pie>
              <Tooltip content={customTooltip} />
              <Legend content={renderCustomLegend} />
            </PieChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center">
            <p className="type-meta">No hay datos para este periodo</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default PurchasesBySupplierCard;
