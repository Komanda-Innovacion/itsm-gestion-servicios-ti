import React, { useState } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { createLocalDateFromString } from "@/utils/dateUtils";
import { CheckCircle2, CircleDashed, ChevronDown, ListChecks } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import type { DailyActivityReport } from "@/types/activityReports";

interface WeeklyReportChecklistProps {
  dailyReports: DailyActivityReport[];
}

export const WeeklyReportChecklist: React.FC<WeeklyReportChecklistProps> = ({ dailyReports }) => {
  const [openId, setOpenId] = useState<string | null>(null);

  const allItems = dailyReports.flatMap((r) =>
    (r.items || []).map((i) => ({
      title: i.title,
      completed: i.completed,
      user: r.user_profile?.full_name || "Usuario",
      initial: (r.user_profile?.full_name?.[0] || "U").toUpperCase(),
      date: r.report_date,
      comment: i.comment,
    })),
  );

  if (allItems.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-12 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
          <ListChecks className="h-6 w-6 text-muted-foreground" />
        </div>
        <p className="font-medium">Sin actividades esta semana</p>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          Las actividades del checklist aparecerán aquí cuando los técnicos documenten su trabajo
          diario.
        </p>
      </div>
    );
  }

  const grouped = allItems.reduce(
    (acc, item) => {
      if (!acc[item.title]) acc[item.title] = [];
      acc[item.title].push(item);
      return acc;
    },
    {} as Record<string, typeof allItems>,
  );

  const sortedGroups = Object.entries(grouped).sort((a, b) => {
    const rate = (g: typeof allItems) =>
      g.length ? g.filter((i) => i.completed).length / g.length : 0;
    return rate(b[1]) - rate(a[1]);
  });

  return (
    <div className="space-y-3">
      {sortedGroups.map(([title, items]) => {
        const completed = items.filter((i) => i.completed).length;
        const total = items.length;
        const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;
        const isOpen = openId === title;
        const done = completed === total;

        return (
          <Collapsible key={title} open={isOpen} onOpenChange={(o) => setOpenId(o ? title : null)}>
            <Card
              className={cn(
                "overflow-hidden transition-shadow hover:shadow-sm",
                done ? "border-emerald-500/25" : "border-amber-500/25",
              )}
            >
              <CollapsibleTrigger asChild>
                <button className="w-full p-4 text-left" aria-expanded={isOpen}>
                  <div className="flex items-center gap-3">
                    <div
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                        done ? "bg-emerald-500/10" : "bg-amber-500/10",
                      )}
                    >
                      {done ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                      ) : (
                        <CircleDashed className="h-5 w-5 text-amber-600" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{title}</p>
                      <div className="mt-1.5 flex items-center gap-2">
                        <Progress value={percentage} className="h-1.5 max-w-[180px]" />
                        <span className="text-xs tabular-nums text-muted-foreground">
                          {completed}/{total}
                        </span>
                      </div>
                    </div>
                    <Badge
                      variant="secondary"
                      className={cn(
                        "tabular-nums",
                        done
                          ? "bg-emerald-500/10 text-emerald-700"
                          : completed > 0
                            ? "bg-amber-500/10 text-amber-700"
                            : "bg-muted text-muted-foreground",
                      )}
                    >
                      {percentage}%
                    </Badge>
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
                        isOpen && "rotate-180",
                      )}
                    />
                  </div>
                </button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <CardContent className="space-y-2 border-t bg-muted/20 p-3 pt-3">
                  {items.map((item, index) => (
                    <div
                      key={`${item.title}-${item.date}-${index}`}
                      className={cn(
                        "flex items-start gap-3 rounded-lg border p-3",
                        item.completed
                          ? "border-emerald-500/20 bg-emerald-500/[0.04]"
                          : "border-muted bg-background",
                      )}
                    >
                      <div
                        className={cn(
                          "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2",
                          item.completed
                            ? "border-emerald-500 bg-emerald-500 text-white"
                            : "border-muted-foreground/30",
                        )}
                      >
                        {item.completed && <CheckCircle2 className="h-4 w-4" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={cn(
                              "text-sm font-medium",
                              item.completed && "text-muted-foreground line-through",
                            )}
                          >
                            {item.user}
                          </span>
                          <span className="text-xs capitalize text-muted-foreground">
                            {format(createLocalDateFromString(item.date), "EEEE d MMM", {
                              locale: es,
                            })}
                          </span>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[11px]",
                              item.completed
                                ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-700"
                                : "border-amber-500/20 bg-amber-500/10 text-amber-700",
                            )}
                          >
                            {item.completed ? "Completado" : "Pendiente"}
                          </Badge>
                        </div>
                        {item.comment && (
                          <p className="mt-1.5 border-l-2 border-muted pl-3 text-sm italic text-muted-foreground">
                            “{item.comment}”
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </CardContent>
              </CollapsibleContent>
            </Card>
          </Collapsible>
        );
      })}
    </div>
  );
};
