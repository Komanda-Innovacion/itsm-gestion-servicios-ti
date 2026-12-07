import React from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { createLocalDateFromString } from "@/utils/dateUtils";
import { Inbox } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import type { DailyActivityReport } from "@/types/activityReports";

interface WeeklyReportDailyTableProps {
  dailyReports: DailyActivityReport[];
}

const statusConfig = {
  borrador: { label: "Borrador", className: "bg-amber-500/10 text-amber-700 border-amber-500/20" },
  enviado: {
    label: "Enviado",
    className: "bg-emerald-500/10 text-emerald-700 border-emerald-500/20",
  },
};

export const WeeklyReportDailyTable: React.FC<WeeklyReportDailyTableProps> = ({ dailyReports }) => {
  if (dailyReports.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
          <Inbox className="h-6 w-6 text-muted-foreground" />
        </div>
        <p className="font-medium">Sin reportes esta semana</p>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          Aún no hay reportes diarios registrados en este rango. Cambia de semana o pide al equipo
          documentar sus actividades.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader className="sticky top-0 bg-muted/60 backdrop-blur">
          <TableRow>
            <TableHead className="min-w-[170px]">Fecha</TableHead>
            <TableHead className="min-w-[150px]">Técnico</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead className="min-w-[220px]">Resumen</TableHead>
            <TableHead className="min-w-[160px]">Avance</TableHead>
            <TableHead className="text-center">Fotos</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {dailyReports.map((report) => {
            const items = report.items || [];
            const completed = items.filter((i) => i.completed).length;
            const total = items.length;
            const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;

            return (
              <TableRow key={report.id} className="hover:bg-muted/40">
                <TableCell>
                  <p className="font-medium capitalize">
                    {format(createLocalDateFromString(report.report_date), "EEEE d 'de' MMMM", {
                      locale: es,
                    })}
                  </p>
                  <p className="text-xs tabular-nums text-muted-foreground">
                    {format(createLocalDateFromString(report.report_date), "dd/MM/yyyy", {
                      locale: es,
                    })}
                  </p>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <Avatar className="h-7 w-7 shrink-0">
                      <AvatarFallback className="text-xs font-semibold">
                        {report.user_profile?.full_name?.[0] || "?"}
                      </AvatarFallback>
                    </Avatar>
                    <span className="text-sm">{report.user_profile?.full_name || "N/A"}</span>
                  </div>
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className={statusConfig[report.status].className}>
                    {statusConfig[report.status].label}
                  </Badge>
                </TableCell>
                <TableCell className="max-w-[260px]">
                  <span className="line-clamp-2 text-sm text-muted-foreground">
                    {report.summary ? report.summary : <span className="italic">Sin resumen</span>}
                  </span>
                </TableCell>
                <TableCell>
                  {total > 0 ? (
                    <div className="flex items-center gap-2">
                      <Progress value={percentage} className="h-1.5 w-16" />
                      <span
                        className={cn(
                          "text-xs font-medium tabular-nums",
                          percentage === 100
                            ? "text-emerald-600"
                            : percentage > 0
                              ? "text-amber-600"
                              : "text-muted-foreground",
                        )}
                      >
                        {completed}/{total} · {percentage}%
                      </span>
                    </div>
                  ) : (
                    <span className="text-xs text-muted-foreground">Sin actividades</span>
                  )}
                </TableCell>
                <TableCell className="text-center text-sm tabular-nums">
                  {(report.photos || []).length > 0 ? (
                    <span className="font-semibold text-blue-600">
                      {(report.photos || []).length}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
};
