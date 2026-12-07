import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PieChart, Pie, ResponsiveContainer, Cell, Tooltip, Legend } from "recharts";
import { cn } from "@/lib/utils";

type InvestmentPercentageByBUProps = {
  investmentPercentageByBU: {
    name: string;
    value: number;
    percentage: number;
    color: string;
  }[];
  className?: string;
};

const InvestmentPercentageByBUCard: React.FC<InvestmentPercentageByBUProps> = ({
  investmentPercentageByBU,
  className,
}) => {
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
          <p className="text-sm text-muted-foreground">Monto: ${data.value.toLocaleString()}</p>
          <p className="text-sm text-muted-foreground">Porcentaje: {data.percentage}%</p>
        </div>
      );
    }
    return null;
  };

  return (
    <Card className={cn("card-hover", className)}>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-medium">
          % de Inversión Mensual por Unidad de Negocio
        </CardTitle>
      </CardHeader>
      <CardContent className="h-[300px]">
        {investmentPercentageByBU.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={investmentPercentageByBU}
                cx="50%"
                cy="50%"
                labelLine={false}
                outerRadius={90}
                fill="#8884d8"
                dataKey="value"
              >
                {investmentPercentageByBU.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={chartColors[index % chartColors.length]} />
                ))}
              </Pie>
              <Tooltip content={customTooltip} />
              <Legend
                layout="horizontal"
                verticalAlign="bottom"
                align="center"
                formatter={(value) => <span className="text-xs">{value}</span>}
                wrapperStyle={{
                  paddingTop: "20px",
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "center",
                  gap: "10px",
                }}
              />
            </PieChart>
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

export default InvestmentPercentageByBUCard;
