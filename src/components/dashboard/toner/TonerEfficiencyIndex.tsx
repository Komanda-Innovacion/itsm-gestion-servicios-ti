import React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { TrendingUp, TrendingDown, Minus, Info, Gauge } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface TonerEfficiencyIndexProps {
  index: number;
}

const TonerEfficiencyIndex: React.FC<TonerEfficiencyIndexProps> = ({ index }) => {
  const getStatus = (idx: number) => {
    if (idx > 1.2)
      return {
        label: "Excelente",
        color: "text-green-500",
        bg: "bg-gradient-to-br from-green-500/10 to-green-500/5",
        border: "border-green-500/30",
        icon: TrendingUp,
        description: "El uso del tóner es altamente eficiente",
      };
    if (idx >= 0.9)
      return {
        label: "Aceptable",
        color: "text-amber-500",
        bg: "bg-gradient-to-br from-amber-500/10 to-amber-500/5",
        border: "border-amber-500/30",
        icon: Minus,
        description: "El rendimiento está dentro de parámetros normales",
      };
    return {
      label: "Ineficiente",
      color: "text-red-500",
      bg: "bg-gradient-to-br from-red-500/10 to-red-500/5",
      border: "border-red-500/30",
      icon: TrendingDown,
      description: "Se recomienda revisar el uso de tóner",
    };
  };

  const status = getStatus(index);
  const Icon = status.icon;

  // Calculate gauge position (0-100%)
  const gaugeValue = Math.min(Math.max((index / 2) * 100, 0), 100);

  return (
    <Card className={cn("border-2 overflow-hidden", status.bg, status.border)}>
      <CardContent className="p-6">
        <div className="flex flex-col md:flex-row md:items-center gap-6">
          {/* Main Index Display */}
          <div className="flex items-center gap-4 flex-1">
            <div className={cn("p-4 rounded-2xl", status.bg)}>
              <Gauge className={cn("h-10 w-10", status.color)} />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <h3 className="type-section-title">Índice global de eficiencia</h3>
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Info className="h-4 w-4 text-muted-foreground cursor-help" />
                    </TooltipTrigger>
                    <TooltipContent className="max-w-md p-4 bg-popover" side="right">
                      <div className="space-y-3">
                        <div>
                          <h4 className="type-section-title mb-1">¿Qué es el IGE?</h4>
                          <p className="text-sm">
                            Mide qué tan bien se está utilizando el tóner en términos de costo e
                            impresiones generadas.
                          </p>
                        </div>
                        <div>
                          <h4 className="type-section-title mb-1">Fórmula</h4>
                          <code className="text-xs block bg-muted p-2 rounded">
                            IGE = (Impresiones/Tóner ÷ Costo/Tóner) × (Rendimiento Real ÷ 1800)
                          </code>
                        </div>
                      </div>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </div>
              <p className="text-sm text-muted-foreground">{status.description}</p>
            </div>
          </div>

          {/* Index Value */}
          <div className="flex items-center gap-6">
            <div className="text-center">
              <div className={cn("text-5xl font-bold tracking-tight", status.color)}>
                {index.toFixed(2)}
              </div>
              <div
                className={cn(
                  "text-sm font-medium mt-1 flex items-center justify-center gap-1",
                  status.color,
                )}
              >
                <Icon className="h-4 w-4" />
                {status.label}
              </div>
            </div>

            {/* Scale indicator */}
            <div className="hidden md:flex flex-col gap-1.5 text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-green-500"></div>
                <span>&gt; 1.2 Excelente</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-amber-500"></div>
                <span>0.9 - 1.2 Aceptable</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-red-500"></div>
                <span>&lt; 0.9 Ineficiente</span>
              </div>
            </div>
          </div>
        </div>

        {/* Visual gauge bar */}
        <div className="mt-6">
          <div className="relative h-3 bg-muted rounded-full overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-gradient-to-r from-red-500 via-amber-500 to-green-500 opacity-30"
              style={{ width: "100%" }}
            />
            <div
              className={cn(
                "absolute top-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 border-background shadow-lg transition-all duration-500",
                index > 1.2 ? "bg-green-500" : index >= 0.9 ? "bg-amber-500" : "bg-red-500",
              )}
              style={{ left: `calc(${gaugeValue}% - 8px)` }}
            />
          </div>
          <div className="flex justify-between mt-1 text-xs text-muted-foreground">
            <span>0</span>
            <span>0.9</span>
            <span>1.2</span>
            <span>2.0</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default TonerEfficiencyIndex;
