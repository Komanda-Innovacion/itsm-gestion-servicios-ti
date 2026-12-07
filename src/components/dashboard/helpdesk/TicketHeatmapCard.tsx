import React, { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface TicketHeatmapProps {
  data: { dayOfWeek: number; hour: number; count: number }[];
}

const DAY_NAMES = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const HOUR_LABELS = ["0", "3", "6", "9", "12", "15", "18", "21"];

function getHeatmapColor(count: number, max: number): string {
  if (max === 0 || count === 0) return "bg-muted/30";
  const intensity = count / max;
  if (intensity < 0.25) return "bg-emerald-200 dark:bg-emerald-900";
  if (intensity < 0.5) return "bg-emerald-300 dark:bg-emerald-700";
  if (intensity < 0.75) return "bg-emerald-400 dark:bg-emerald-500";
  return "bg-emerald-500 dark:bg-emerald-400";
}

const TicketHeatmapCard: React.FC<TicketHeatmapProps> = ({ data }) => {
  const { matrix, max } = useMemo(() => {
    const matrix: number[][] = Array.from({ length: 7 }, () => Array(24).fill(0));
    let maxVal = 0;

    data.forEach((item) => {
      if (item.dayOfWeek >= 0 && item.dayOfWeek < 7 && item.hour >= 0 && item.hour < 24) {
        matrix[item.dayOfWeek][item.hour] = item.count;
        if (item.count > maxVal) maxVal = item.count;
      }
    });

    return { matrix, max: maxVal };
  }, [data]);

  return (
    <Card className="col-span-full">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium">Actividad por Día y Hora</CardTitle>
        <p className="text-xs text-muted-foreground">
          Volumen de tickets por día de la semana y hora del día
        </p>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <div className="min-w-[600px]">
            <div className="flex gap-1 mb-1 pl-10">
              {HOUR_LABELS.map((hour) => (
                <div key={hour} className="flex-1 text-center text-[10px] text-muted-foreground">
                  {hour}
                </div>
              ))}
            </div>

            {matrix.map((dayData, dayIndex) => (
              <div key={DAY_NAMES[dayIndex]} className="flex items-center gap-1 mb-1">
                <div className="w-10 text-xs text-muted-foreground text-right pr-2">
                  {DAY_NAMES[dayIndex]}
                </div>
                <div className="flex-1 flex gap-[2px]">
                  {dayData.map((count, hourIndex) => (
                    <div
                      key={hourIndex}
                      className={cn(
                        "flex-1 h-6 rounded-sm transition-colors",
                        getHeatmapColor(count, max),
                      )}
                      title={`${DAY_NAMES[dayIndex]} ${hourIndex}:00 - ${count} tickets`}
                    />
                  ))}
                </div>
              </div>
            ))}

            <div className="flex items-center justify-end gap-2 mt-3 text-xs text-muted-foreground">
              <span>Menos</span>
              <div className="flex gap-[2px]">
                <div className="w-4 h-4 rounded-sm bg-muted/30" />
                <div className="w-4 h-4 rounded-sm bg-emerald-200 dark:bg-emerald-900" />
                <div className="w-4 h-4 rounded-sm bg-emerald-300 dark:bg-emerald-700" />
                <div className="w-4 h-4 rounded-sm bg-emerald-400 dark:bg-emerald-500" />
                <div className="w-4 h-4 rounded-sm bg-emerald-500 dark:bg-emerald-400" />
              </div>
              <span>Más</span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default TicketHeatmapCard;
