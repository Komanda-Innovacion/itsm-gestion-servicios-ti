import React, { useState } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { createLocalDateFromString } from "@/utils/dateUtils";
import { FileText, ChevronDown, ScrollText } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import type { WeeklyReportSummary } from "@/types/activityReports";

interface WeeklyReportSummariesProps {
  summary: WeeklyReportSummary;
}

export const WeeklyReportSummaries: React.FC<WeeklyReportSummariesProps> = ({ summary }) => {
  const [openDate, setOpenDate] = useState<string | null>(null);

  if (summary.summaries.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-12 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
          <ScrollText className="h-6 w-6 text-muted-foreground" />
        </div>
        <p className="font-medium">Sin resúmenes escritos</p>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          Cuando los técnicos agreguen el resumen del día, aparecerá aquí agrupado por fecha.
        </p>
      </div>
    );
  }

  const groupedByDate = summary.summaries.reduce(
    (acc, s) => {
      if (!acc[s.date]) acc[s.date] = [];
      acc[s.date].push(s);
      return acc;
    },
    {} as Record<string, typeof summary.summaries>,
  );

  const sortedDates = Object.keys(groupedByDate).sort((a, b) => b.localeCompare(a));

  return (
    <div className="space-y-3">
      {sortedDates.map((date, idx) => {
        const daySummaries = groupedByDate[date];
        const isOpen = openDate === null ? idx === 0 : openDate === date;
        return (
          <Collapsible
            key={date}
            open={isOpen}
            onOpenChange={(o) => setOpenDate(o ? date : `__closed__${Date.now()}`)}
          >
            <Card className="overflow-hidden border-blue-500/20 transition-shadow hover:shadow-sm">
              <CollapsibleTrigger asChild>
                <button className="w-full p-4 text-left" aria-expanded={isOpen}>
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/10">
                      <FileText className="h-5 w-5 text-blue-600" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium capitalize">
                        {format(createLocalDateFromString(date), "EEEE d 'de' MMMM yyyy", {
                          locale: es,
                        })}
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {daySummaries.length} {daySummaries.length > 1 ? "resúmenes" : "resumen"}
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className="border-blue-500/20 bg-blue-500/10 text-blue-700 tabular-nums"
                    >
                      {daySummaries.length} {daySummaries.length > 1 ? "técnicos" : "técnico"}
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
                <div className="space-y-2 border-t bg-muted/20 p-3">
                  {daySummaries.map((s, index) => (
                    <Card
                      key={`${s.date}-${s.user}-${index}`}
                      className="border-muted bg-background"
                    >
                      <CardContent className="p-3.5">
                        <div className="mb-2 flex items-center gap-2">
                          <Avatar className="h-7 w-7 shrink-0">
                            <AvatarFallback className="text-xs font-semibold">
                              {s.user?.[0] || "?"}
                            </AvatarFallback>
                          </Avatar>
                          <span className="text-sm font-medium">{s.user}</span>
                          <Badge
                            variant="secondary"
                            className="ml-auto bg-blue-500/10 text-[11px] text-blue-700"
                          >
                            Resumen del día
                          </Badge>
                        </div>
                        <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                          {s.text}
                        </p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </CollapsibleContent>
            </Card>
          </Collapsible>
        );
      })}
    </div>
  );
};
