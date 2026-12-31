import React, { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface TicketHeatmapProps {
  data: { dayOfWeek: number; hour: number; count: number }[];
}

const DAY_NAMES = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const HOUR_LABELS = [0, 3, 6, 9, 12, 15, 18, 21];

function getHeatmapColor(count: number, max: number): string {
  if (max === 0 || count === 0) return "bg-white/[0.04]";
  const intensity = count / max;
  if (intensity < 0.25) return "bg-[#6366F1]/25";
  if (intensity < 0.5) return "bg-[#6366F1]/45";
  if (intensity < 0.75) return "bg-[#6366F1]/70";
  return "bg-[#818CF8]";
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
    <Card className="col-span-full rounded-2xl border border-white/[0.06] bg-[#131722] shadow-none">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium text-slate-200">
          Actividad por Día y Hora
        </CardTitle>
        <p className="text-xs text-slate-400">Volumen de tickets por día y hora de creación</p>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <div className="min-w-[560px]">
            <div className="mb-1 grid grid-cols-[2.5rem_repeat(24,minmax(0,1fr))] items-center gap-[2px]">
              <span aria-hidden="true" />
              {HOUR_LABELS.map((hour) => (
                <span
                  key={hour}
                  className="col-span-3 pl-0.5 text-[10px] font-medium text-slate-500 tabular-nums"
                >
                  {String(hour).padStart(2, "0")}
                </span>
              ))}
            </div>

            {matrix.map((dayData, dayIndex) => (
              <div
                key={DAY_NAMES[dayIndex]}
                className="mb-1 grid grid-cols-[2.5rem_repeat(24,minmax(0,1fr))] items-center gap-[2px]"
              >
                <span className="pr-2 text-right text-[11px] text-slate-400">
                  {DAY_NAMES[dayIndex]}
                </span>
                {dayData.map((count, hourIndex) => (
                  <div
                    key={hourIndex}
                    className={cn(
                      "h-6 rounded-sm transition-colors hover:ring-1 hover:ring-white/20",
                      getHeatmapColor(count, max),
                    )}
                    title={`${DAY_NAMES[dayIndex]} ${String(hourIndex).padStart(2, "0")}:00 — ${count} ticket${count === 1 ? "" : "s"}`}
                  />
                ))}
              </div>
            ))}

            <div className="mt-3 flex items-center justify-end gap-2 text-[11px] text-slate-500">
              <span>Menos</span>
              <div className="flex gap-[2px]">
                <div className="h-3 w-3 rounded-sm bg-white/[0.04]" />
                <div className="h-3 w-3 rounded-sm bg-[#6366F1]/25" />
                <div className="h-3 w-3 rounded-sm bg-[#6366F1]/45" />
                <div className="h-3 w-3 rounded-sm bg-[#6366F1]/70" />
                <div className="h-3 w-3 rounded-sm bg-[#818CF8]" />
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
