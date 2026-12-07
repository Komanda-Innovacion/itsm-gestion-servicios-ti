import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Bar,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { getChartColor } from "@/utils/chartColors";
import { cn } from "@/lib/utils";
import { Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type AssetTypesByBUProps = {
  assetTypesData: {
    data: any[];
    assetTypes: string[];
    assetTypeColors: Record<string, string>;
  };
  className?: string;
};

const AssetTypesByBUCard: React.FC<AssetTypesByBUProps> = ({ assetTypesData, className }) => {
  const { data, assetTypes, assetTypeColors } = assetTypesData;
  const [selectedBU, setSelectedBU] = useState<string | null>(null);

  // Filter data based on selected BU
  const filteredData = selectedBU ? data.filter((item) => item.name === selectedBU) : data;

  return (
    <Card className={cn("card-hover", className)}>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-medium">
          Tipos de Activos más Adquiridos por Unidad de Negocio
        </CardTitle>
        {data.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="ml-auto h-8 flex items-center gap-1">
                {selectedBU || "Todas las unidades"}
                <ChevronDown className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[200px]">
              <DropdownMenuItem onClick={() => setSelectedBU(null)}>
                <span>Todas las unidades</span>
                {selectedBU === null && <Check className="h-4 w-4 ml-auto" />}
              </DropdownMenuItem>
              {data.map((item) => (
                <DropdownMenuItem key={item.name} onClick={() => setSelectedBU(item.name)}>
                  <span>{item.name}</span>
                  {selectedBU === item.name && <Check className="h-4 w-4 ml-auto" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </CardHeader>
      <CardContent className="h-[300px]">
        {data.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={filteredData} barGap={0} barCategoryGap={20}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Legend />
              {assetTypes.map((type, index) => (
                <Bar
                  key={type}
                  dataKey={type}
                  fill={assetTypeColors[type] || getChartColor(index)}
                  stackId="stack"
                />
              ))}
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

export default AssetTypesByBUCard;
