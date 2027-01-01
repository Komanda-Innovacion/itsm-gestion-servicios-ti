import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Eye, History, Send } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import {
  fetchMonthlyReportLogs,
  fetchMonthlyReportSettings,
  previewMonthlyReport,
  sendMonthlyReportNow,
  updateMonthlyReportSettings,
  type MonthlyReportStats,
} from "@/services/monthlyReportService";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { ReportSectionSelector } from "@/components/settings/ReportSectionSelector";
import { updateMonthlyReportSections } from "@/services/monthlyReportService";

const formatMonth = (monthStart: string) => {
  try {
    return format(new Date(`${monthStart}T12:00:00`), "MMMM yyyy", { locale: es });
  } catch {
    return monthStart;
  }
};

const MESES_CORTOS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];
const monthShort = (ym: string) => {
  const [, m] = ym.split("-").map(Number);
  return MESES_CORTOS[m - 1];
};

export const MonthlyReportSettings: React.FC = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [preview, setPreview] = useState<MonthlyReportStats | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const { data: settings, isLoading: loadingSettings } = useQuery({
    queryKey: ["monthlyReportSettings"],
    queryFn: fetchMonthlyReportSettings,
  });
  const { data: logs = [], isLoading: loadingLogs } = useQuery({
    queryKey: ["monthlyReportLogs"],
    queryFn: fetchMonthlyReportLogs,
  });

  const toggleMutation = useMutation({
    mutationFn: updateMonthlyReportSettings,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["monthlyReportSettings"] });
      toast({ description: "Configuración mensual actualizada." });
    },
    onError: (e: Error) => toast({ variant: "destructive", description: `Error: ${e.message}` }),
  });

  const sectionsMutation = useMutation({
    mutationFn: updateMonthlyReportSections,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["monthlyReportSettings"] });
      toast({ description: "Contenido del reporte mensual actualizado." });
    },
    onError: (e: Error) => toast({ variant: "destructive", description: `Error: ${e.message}` }),
  });

  const previewMutation = useMutation({
    mutationFn: previewMonthlyReport,
    onSuccess: (data) => {
      setPreview(data.stats);
      setPreviewOpen(true);
    },
    onError: (e: Error) => toast({ variant: "destructive", description: `Error: ${e.message}` }),
  });

  const sendMutation = useMutation({
    mutationFn: sendMonthlyReportNow,
    onSuccess: (data) => {
      toast({
        title: "Reporte mensual enviado",
        description: `Enviado a ${data.sent} destinatario(s). Fallidos: ${data.failed}.`,
      });
      queryClient.invalidateQueries({ queryKey: ["monthlyReportLogs"] });
    },
    onError: (e: Error) => toast({ variant: "destructive", description: `Error: ${e.message}` }),
  });

  const enabled = settings?.enabled ?? true;

  return (
    <>
      <Card
        className={cn("border-muted", enabled ? "border-emerald-500/25" : "border-amber-500/25")}
      >
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="h-4 w-4 text-muted-foreground" />
              Reporte mensual
            </CardTitle>
            <Badge
              variant="secondary"
              className={cn(
                "border tabular-nums",
                enabled
                  ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-300"
                  : "border-amber-500/20 bg-amber-500/10 text-amber-300",
              )}
            >
              {enabled ? "Automático activo" : "Pausado"}
            </Badge>
          </div>
          <CardDescription>
            El día 1 de cada mes a las 07:00 (CDMX) se envía el reporte del mes calendario anterior:
            deltas contra el mes previo, desglose por semana y tendencia de 6 meses. Usa la misma
            lista de destinatarios que el resumen semanal.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {loadingSettings ? (
            <Skeleton className="h-16 w-full" />
          ) : (
            <div className="flex flex-col gap-3 rounded-lg border bg-muted/20 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-medium">Envío automático — día 1 de cada mes, 07:00 CDMX</p>
                <p className="type-meta">
                  {enabled
                    ? "Se enviará el próximo día 1 con los datos del mes anterior."
                    : "Pausado — el cron no enviará el reporte hasta reactivarlo."}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  checked={enabled}
                  className="data-[state=checked]:bg-indigo-600"
                  onCheckedChange={(v) => toggleMutation.mutate(v)}
                  disabled={toggleMutation.isPending}
                  aria-label="Activar envío automático mensual"
                />
                <span className="text-sm tabular-nums text-muted-foreground">
                  {enabled ? "Activado" : "Pausado"}
                </span>
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => previewMutation.mutate()}
              disabled={previewMutation.isPending}
            >
              <Eye className="mr-1.5 h-4 w-4" />
              {previewMutation.isPending ? "Generando…" : "Vista previa (mes pasado)"}
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  size="sm"
                  disabled={sendMutation.isPending}
                  className="bg-indigo-600 text-white hover:bg-indigo-500"
                >
                  <Send className="mr-1.5 h-4 w-4" />
                  {sendMutation.isPending ? "Enviando…" : "Enviar ahora"}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
                <AlertDialogHeader>
                  <AlertDialogTitle>¿Enviar el reporte mensual ahora?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Se enviará a los destinatarios activos con los datos del mes pasado. Esta acción
                    queda registrada en el historial.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction onClick={() => sendMutation.mutate()}>
                    Enviar reporte
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </CardContent>
      </Card>

      <ReportSectionSelector
        sections={settings?.sections ?? {}}
        disabled={loadingSettings || sectionsMutation.isPending}
        onChange={(next) => sectionsMutation.mutate(next)}
      />

      <Card className="border-muted">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4 text-muted-foreground" />
            Historial de envíos mensuales
          </CardTitle>
          <CardDescription>Últimos 10 envíos del reporte mensual.</CardDescription>
        </CardHeader>
        <CardContent>
          {loadingLogs ? (
            <Skeleton className="h-24 w-full" />
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mes</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="tabular-nums">Enviados</TableHead>
                    <TableHead className="tabular-nums">Fallidos</TableHead>
                    <TableHead>Fecha de envío</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                        Aún no se ha enviado ningún reporte mensual.
                      </TableCell>
                    </TableRow>
                  ) : (
                    logs.map((l) => (
                      <TableRow key={l.id}>
                        <TableCell className="font-medium capitalize tabular-nums">
                          {formatMonth(l.month_start)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              l.status === "sent"
                                ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-300"
                                : l.status === "partial"
                                  ? "border-amber-500/20 bg-amber-500/10 text-amber-300"
                                  : "border-red-500/20 bg-red-500/10 text-red-300"
                            }
                          >
                            {l.status === "sent"
                              ? "Enviado"
                              : l.status === "partial"
                                ? "Parcial"
                                : l.status === "skipped"
                                  ? "Omitido"
                                  : "Fallido"}
                          </Badge>
                        </TableCell>
                        <TableCell className="tabular-nums">{l.sent_count}</TableCell>
                        <TableCell className="tabular-nums">{l.failed_count}</TableCell>
                        <TableCell className="text-muted-foreground tabular-nums">
                          {format(new Date(l.sent_at), "d MMM yyyy, HH:mm", { locale: es })}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="ki-portal max-w-2xl rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
          <DialogHeader>
            <DialogTitle>Vista previa del reporte mensual</DialogTitle>
            <DialogDescription>
              {preview ? `${preview.monthLabel} · no se envió ningún correo.` : ""}
            </DialogDescription>
          </DialogHeader>
          {preview && <MonthlyPreviewGrid preview={preview} sections={settings?.sections ?? {}} />}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cerrar</Button>
            </DialogClose>
            <Button
              onClick={() => {
                setPreviewOpen(false);
                sendMutation.mutate();
              }}
              disabled={sendMutation.isPending}
              className="bg-indigo-600 text-white hover:bg-indigo-500"
            >
              <Send className="mr-1.5 h-4 w-4" />
              Enviar ahora
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

function MonthlyPreviewGrid({ preview, sections }: { preview: MonthlyReportStats; sections: Record<string, boolean> }) {
  const resolutionRate =
    preview.ticketsCreated > 0
      ? Math.round((preview.ticketsResolved / preview.ticketsCreated) * 100)
      : 0;
  const backlogDelta = preview.backlog - preview.backlogStart;
  const fmtRate = (rate: number | null) => (rate === null ? "—" : `${rate}%`);
  const fmtHours = (value: number | null) => {
    if (value === null) return "—";
    return value < 1 ? `${Math.round(value * 60)} min` : `${value} h`;
  };
  const slaResp = fmtRate(preview.sla.response.rate);
  const slaRes = fmtRate(preview.sla.resolution.rate);
  const firstResponse = fmtHours(preview.firstResponseHours);
  const groups: { title: string; items: { label: string; value: string }[] }[] = [];

  if (sections.executive_summary !== false) {
    groups.push({
      title: "Resumen ejecutivo",
      items: [
        { label: "Tickets creados", value: String(preview.ticketsCreated) },
        { label: "Tasa de resolución", value: `${resolutionRate}%` },
        { label: "Backlog fin de mes", value: String(preview.backlog) },
        { label: "SLA respuesta", value: slaResp },
        { label: "Primera respuesta", value: firstResponse },
        { label: "Tickets vencidos", value: String(preview.overdue.count) },
      ],
    });
  }
  if (sections.kpis !== false) {
    groups.push({
      title: "KPI principales",
      items: [
        { label: "Tasa de resolución", value: `${resolutionRate}%` },
        { label: "SLA respuesta", value: slaResp },
        { label: "SLA resolución", value: slaRes },
        { label: "Primera respuesta (MTTA)", value: firstResponse },
        { label: "MTTR", value: fmtHours(preview.mttrHours) },
        {
          label: "Satisfacción",
          value: preview.avgRating === null ? "—" : `${preview.avgRating}/5 (${preview.surveyCount})`,
        },
      ],
    });
  }
  if (sections.tickets !== false) {
    groups.push({
      title: "Tickets creados/resueltos",
      items: [
        { label: "Creados", value: String(preview.ticketsCreated) },
        { label: "Resueltos", value: String(preview.ticketsResolved) },
        { label: "Tasa de resolución", value: `${resolutionRate}%` },
      ],
    });
  }
  if (sections.backlog !== false) {
    groups.push({
      title: "Movimiento del backlog",
      items: [
        { label: "Backlog inicial", value: String(preview.backlogStart) },
        { label: "Backlog fin de mes", value: String(preview.backlog) },
        { label: "Variación neta", value: `${backlogDelta > 0 ? "+" : ""}${backlogDelta}` },
      ],
    });
  }
  if (sections.sla !== false) {
    groups.push({
      title: "SLA",
      items: [
        { label: "Cumplimiento respuesta", value: slaResp },
        { label: "Cumplimiento resolución", value: slaRes },
        {
          label: "Medibles respuesta",
          value: `${preview.sla.response.cumplidos}/${preview.sla.response.medibles}`,
        },
        {
          label: "Medibles resolución",
          value: `${preview.sla.resolution.cumplidos}/${preview.sla.resolution.medibles}`,
        },
        { label: "Sin póliza", value: String(preview.sla.sinPoliza) },
      ],
    });
  }
  if (sections.response_times !== false) {
    groups.push({
      title: "Primera respuesta y MTTR",
      items: [
        { label: "Primera respuesta (MTTA)", value: firstResponse },
        { label: "Tickets con respuesta", value: String(preview.firstResponseCount) },
        { label: "MTTR", value: fmtHours(preview.mttrHours) },
        { label: "Tickets resueltos", value: String(preview.ticketsResolved) },
      ],
    });
  }
  if (sections.priority_distribution !== false) {
    groups.push({
      title: "Prioridad y categoría",
      items: [
        {
          label: "Categoría principal",
          value: preview.topCategories[0]
            ? `${preview.topCategories[0].name} (${preview.topCategories[0].count})`
            : "—",
        },
        ...Object.entries(preview.byPriority).map(([priority, count]) => ({
          label: `Prioridad ${priority}`,
          value: String(count),
        })),
      ],
    });
  }
  if (sections.client_activity !== false) {
    groups.push({
      title: "Actividad por cliente",
      items: preview.clients.top.length
        ? preview.clients.top.map((c) => ({ label: c.name, value: String(c.count) }))
        : [{ label: "Sin actividad", value: "0" }],
    });
  }
  if (sections.overdue !== false) {
    groups.push({
      title: "Tickets vencidos",
      items: [
        { label: "Total vencidos", value: String(preview.overdue.count) },
        ...preview.overdue.oldest.map((t) => ({
          label: `${t.ticketNumber} · ${t.title}`,
          value: `${t.daysOverdue} d`,
        })),
      ],
    });
  }
  if (sections.aging !== false) {
    groups.push({
      title: "Antigüedad de pendientes",
      items: [
        {
          label: "Antigüedad promedio",
          value: preview.aging.averageDays === null ? "—" : `${preview.aging.averageDays} días`,
        },
        ...preview.aging.buckets.map((b) => ({ label: b.label, value: String(b.count) })),
      ],
    });
  }
  if (sections.recurring_incidents !== false) {
    groups.push({
      title: "Incidencias recurrentes",
      items: preview.recurring.groups.length
        ? preview.recurring.groups.slice(0, 5).map((g) => ({
            label: `${g.kind === "asset" ? "Equipo" : "Título"}: ${g.label}`,
            value: `${g.count}${g.open > 0 ? ` (${g.open} abiertos)` : ""}`,
          }))
        : [{ label: "Sin incidencias recurrentes", value: "0" }],
    });
  }
  if (sections.maintenance !== false || sections.toner !== false || sections.purchases !== false) {
    groups.push({
      title: "Operación",
      items: [
        ...(sections.maintenance !== false
          ? [{ label: "Mant. ejecutados", value: String(preview.maintenance.executed) }]
          : []),
        ...(sections.toner !== false
          ? [{ label: "Cambios tóner", value: String(preview.toner.changes) }]
          : []),
        ...(sections.purchases !== false
          ? [
              { label: "Compras", value: String(preview.purchases.count) },
              { label: "Altas inventario", value: String(preview.assetsNew) },
            ]
          : []),
      ],
    });
  }

  return (
    <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-1">
      {groups.filter((g) => g.items.length > 0).map((g) => (
        <div key={g.title}>
          <p className="mb-2 text-xs font-medium text-muted-foreground">{g.title}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {g.items.map((i) => (
              <div key={`${g.title}-${i.label}`} className="rounded-lg border bg-muted/20 p-3">
                <p className="type-meta break-words">{i.label}</p>
                <p className="text-lg font-bold tabular-nums">{i.value}</p>
              </div>
            ))}
          </div>
        </div>
      ))}
      {(sections.tickets !== false || sections.kpis !== false) && (
        <div className="grid gap-4 sm:grid-cols-2">
          {sections.tickets !== false && (
            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">
                Semanas del mes (creados · resueltos)
              </p>
              <div className="space-y-1">
                {preview.weeklyBreakdown.map((w) => (
                  <div
                    key={w.label}
                    className="flex items-center justify-between rounded-lg border bg-muted/20 px-3 py-1.5 text-sm"
                  >
                    <span className="capitalize text-muted-foreground">Del {w.label}</span>
                    <span className="font-bold tabular-nums">
                      {w.created} · {w.resolved}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {sections.kpis !== false && (
            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">
                Tendencia 6 meses (creados · resueltos)
              </p>
              <div className="space-y-1">
                {preview.trend.map((t, i) => (
                  <div
                    key={t.ym}
                    className={cn(
                      "flex items-center justify-between rounded-lg border px-3 py-1.5 text-sm",
                      i === preview.trend.length - 1
                        ? "border-indigo-500/40 bg-indigo-500/5"
                        : "bg-muted/20",
                    )}
                  >
                    <span className="text-muted-foreground">
                      {monthShort(t.ym)} {t.ym.slice(0, 4)}
                    </span>
                    <span className="font-bold tabular-nums">
                      {t.created} · {t.resolved}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
export default MonthlyReportSettings;
