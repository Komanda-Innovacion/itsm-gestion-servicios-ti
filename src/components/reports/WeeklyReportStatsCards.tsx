import React from "react";
import { FileCheck2, Send, ListChecks, Camera } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import type { WeeklyReportSummary } from "@/types/activityReports";

interface WeeklyReportStatsCardsProps {
  summary: WeeklyReportSummary;
  activeDays: number;
}

export const WeeklyReportStatsCards: React.FC<WeeklyReportStatsCardsProps> = ({
  summary,
  activeDays,
}) => {
  const sentRate =
    summary.totalReports > 0 ? Math.round((summary.sentReports / summary.totalReports) * 100) : 0;

  const stats = [
    {
      label: "Cobertura",
      value: `${activeDays}/7`,
      sub: `${summary.totalReports} reportes esta semana`,
      progress: Math.round((activeDays / 7) * 100),
      icon: FileCheck2,
      iconClass: "bg-blue-500/10 text-blue-600",
      barClass: "[&>div]:bg-blue-500",
    },
    {
      label: "Enviados",
      value: `${sentRate}%`,
      sub: `${summary.sentReports} enviados · ${summary.draftReports} borradores`,
      progress: sentRate,
      icon: Send,
      iconClass: "bg-emerald-500/10 text-emerald-600",
      barClass: "[&>div]:bg-emerald-500",
    },
    {
      label: "Checklist",
      value: `${summary.completionRate}%`,
      sub: `${summary.completedChecklistItems} de ${summary.totalChecklistItems} actividades`,
      progress: summary.completionRate,
      icon: ListChecks,
      iconClass: "bg-violet-500/10 text-violet-600",
      barClass: "[&>div]:bg-violet-500",
    },
    {
      label: "Fotos evidencia",
      value: String(summary.totalPhotos),
      sub: totalPhotosLabel(summary.totalPhotos),
      progress: null,
      icon: Camera,
      iconClass: "bg-orange-500/10 text-orange-600",
      barClass: "",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {stats.map((stat) => (
        <Card key={stat.label} className="border-muted transition-shadow hover:shadow-md">
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">{stat.label}</p>
              <div
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-lg",
                  stat.iconClass,
                )}
              >
                <stat.icon className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-1 text-2xl font-bold tabular-nums tracking-tight">{stat.value}</p>
            {stat.progress !== null ? (
              <>
                <Progress value={stat.progress} className={cn("mt-2.5 h-1.5", stat.barClass)} />
                <p className="mt-1.5 truncate text-xs text-muted-foreground tabular-nums">
                  {stat.sub}
                </p>
              </>
            ) : (
              <p className="mt-1.5 truncate text-xs text-muted-foreground tabular-nums">
                {stat.sub}
              </p>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
};

function totalPhotosLabel(n: number) {
  if (n === 0) return "Sin evidencia fotográfica";
  if (n === 1) return "1 foto en la semana";
  return `${n} fotos en la semana`;
}
