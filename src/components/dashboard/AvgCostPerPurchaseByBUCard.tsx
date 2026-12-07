import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Bar,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { cn } from "@/lib/utils";

type AvgCostPerPurchaseByBUProps = {
  avgCostData: {
    businessUnits: {
      name: string;
      value: number;
      totalAmount: number;
      purchaseCount: number;
      color: string;
    }[];
    overallAverage: number;
  };
  className?: string;
};

const AvgCostPerPurchaseByBUCard: React.FC<AvgCostPerPurchaseByBUProps> = ({
  avgCostData,
  className,
}) => {
  const { businessUnits, overallAverage } = avgCostData;

  // Paleta de colores
  const chartColors = [
    "#00bdd6", // Color 1
    "#ff4281", // Color 2
    "#7c4dff", // Color 3
    "#ffc105", // Color 4
    "#ffec3d", // Color 5
  ];

  const customTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;

      return (
        <div className="bg-background border border-border p-3 rounded-md shadow-md">
          <p className="font-medium">Unidad: {data.name}</p>
          <p className="text-sm text-muted-foreground">
            Costo promedio: ${data.value.toLocaleString(undefined, { maximumFractionDigits: 2 })}
          </p>
          <p className="text-sm text-muted-foreground">Total de compras: {data.purchaseCount}</p>
        </div>
      );
    }
    return null;
  };

  return (
    <Card className={cn("card-hover", className)}>
      <CardHeader className="flex flex-col space-y-2">
        <CardTitle className="text-sm font-medium">
          Costo Promedio por Compra por Unidad de Negocio
        </CardTitle>
        <div className="bg-muted/50 p-2 rounded-md flex items-center justify-between">
          <span className="text-xs font-medium">Promedio general:</span>
          <span className="text-sm font-bold">
            ${overallAverage.toLocaleString(undefined, { maximumFractionDigits: 2 })}
          </span>
        </div>
      </CardHeader>
      <CardContent className="h-[300px]">
        {businessUnits.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={businessUnits} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
              <XAxis type="number" tickFormatter={(value) => `$${value.toLocaleString()}`} />
              <YAxis dataKey="name" type="category" width={80} tick={{ fontSize: 11 }} />
              <Tooltip content={customTooltip} />
              <Bar dataKey="value">
                {businessUnits.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={chartColors[index % chartColors.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center">
            <p className="text-muted-foreground">No hay datos disponibles</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default AvgCostPerPurchaseByBUCard;
