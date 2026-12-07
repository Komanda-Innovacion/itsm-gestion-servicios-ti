import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { format, parseISO, differenceInDays } from "date-fns";
import { CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";

interface GanttTask {
  id: string;
  title: string;
  assetDescription?: string;
  startDate: string;
  endDate: string;
  status: "pending" | "in_progress" | "completed" | "cancelled";
  priority: "alta" | "media" | "baja";
  type: "preventivo" | "correctivo";
}

interface MaintenanceGanttCardProps {
  tasks: GanttTask[];
}

const STATUS_LABELS: Record<string, string> = {
  pending: "Pendiente",
  in_progress: "En Progreso",
  completed: "Completado",
  cancelled: "Cancelado",
};

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-amber-500",
  in_progress: "bg-blue-500",
  completed: "bg-emerald-500",
  cancelled: "bg-gray-400",
};

const TASK_HEIGHT = 28;

const MaintenanceGanttCard: React.FC<MaintenanceGanttCardProps> = ({ tasks }) => {
  if (!tasks || tasks.length === 0) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Gantt de Mantenimiento</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Sin tareas de mantenimiento</p>
        </CardContent>
      </Card>
    );
  }

  const sortedTasks = [...tasks].sort(
    (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime(),
  );

  const allDates = sortedTasks.flatMap((t) => [parseISO(t.startDate), parseISO(t.endDate)]);
  const minDate = new Date(Math.min(...allDates.map((d) => d.getTime())));
  const maxDate = new Date(Math.max(...allDates.map((d) => d.getTime())));
  const totalDays = differenceInDays(maxDate, minDate) + 1 || 1;

  const months: { label: string; start: number; width: number }[] = [];
  const current = new Date(minDate);
  while (current <= maxDate) {
    const monthStart = new Date(current.getFullYear(), current.getMonth(), 1);
    const monthEnd = new Date(current.getFullYear(), current.getMonth() + 1, 0);
    const monthLabel = format(current, "MMM yyyy");
    const startOffset = differenceInDays(monthStart, minDate);
    const width = differenceInDays(monthEnd, monthStart) + 1;
    months.push({ label: monthLabel, start: Math.max(0, startOffset), width });
    current.setMonth(current.getMonth() + 1);
  }

  const dayWidth = Math.max(8, Math.min(24, Math.floor(600 / totalDays)));

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-sm font-medium">Gantt de Mantenimiento</CardTitle>
            <p className="text-xs text-muted-foreground">Timeline visual de tareas</p>
          </div>
          <CalendarDays className="h-4 w-4 text-muted-foreground" />
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <div style={{ minWidth: `${totalDays * dayWidth + 200}px` }}>
            <div className="flex mb-2">
              <div className="w-[180px] shrink-0 pr-2" />
              <div className="flex">
                {months.map((month, i) => (
                  <div
                    key={i}
                    className="text-[10px] text-muted-foreground font-medium border-l border-muted/30 pl-1"
                    style={{ width: `${month.width * dayWidth}px` }}
                  >
                    {month.label}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              {sortedTasks.map((task) => {
                const startOffset = differenceInDays(parseISO(task.startDate), minDate);
                const duration =
                  differenceInDays(parseISO(task.endDate), parseISO(task.startDate)) + 1;
                const left = startOffset * dayWidth;
                const width = Math.max(duration * dayWidth, 12);

                return (
                  <div
                    key={task.id}
                    className="flex items-center group hover:bg-muted/30 rounded transition-colors"
                    style={{ height: `${TASK_HEIGHT}px` }}
                  >
                    <div className="w-[180px] shrink-0 pr-2 flex items-center gap-1.5">
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px] px-1 py-0 h-4",
                          task.type === "correctivo"
                            ? "border-red-300 text-red-600"
                            : "border-blue-300 text-blue-600",
                        )}
                      >
                        {task.type === "correctivo" ? "C" : "P"}
                      </Badge>
                      <span className="text-xs truncate">{task.title}</span>
                    </div>
                    <div className="relative flex-1" style={{ height: `${TASK_HEIGHT}px` }}>
                      <div
                        className="absolute top-1/2 -translate-y-1/2 h-[18px] rounded-md flex items-center px-1.5 cursor-pointer hover:opacity-80 transition-opacity group/bar"
                        style={{
                          left: `${left}px`,
                          width: `${width}px`,
                          backgroundColor: STATUS_COLORS[task.status],
                          minWidth: "16px",
                        }}
                        title={`${task.title}: ${format(parseISO(task.startDate), "dd/MM/yy")} - ${format(parseISO(task.endDate), "dd/MM/yy")}`}
                      >
                        <span className="text-[9px] text-white font-medium truncate opacity-0 group-hover/bar:opacity-100 transition-opacity">
                          {format(parseISO(task.startDate), "dd/MM")}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 mt-3 text-[10px] text-muted-foreground">
          {Object.entries(STATUS_LABELS).map(([key, label]) => (
            <div key={key} className="flex items-center gap-1">
              <div className={cn("w-2.5 h-2.5 rounded", STATUS_COLORS[key])} />
              <span>{label}</span>
            </div>
          ))}
          <div className="ml-auto">
            <Badge variant="outline" className="text-[10px] border-blue-300 text-blue-600">
              P: Preventivo
            </Badge>
            <Badge variant="outline" className="text-[10px] border-red-300 text-red-600 ml-1">
              C: Correctivo
            </Badge>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default MaintenanceGanttCard;
