import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AlertTriangle, Clock, Mail, RefreshCw } from "lucide-react";
import { AuditService } from "@/services/auditService";
import {
  IMAP_RUN_STATUS_LABELS,
  formatDuration,
  formatImapSchedule,
} from "@/lib/auditCatalog";
import type { ImapRun } from "@/types/audit";

const STATUS_BADGE: Record<string, "default" | "destructive" | "outline" | "secondary"> = {
  ok: "default",
  partial: "secondary",
  error: "destructive",
  running: "outline",
  cold: "outline",
};

function fechaHora(value: string | null | undefined): string {
  if (!value) return "Sin registro";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Sin registro";
  return date.toLocaleString("es-MX", { dateStyle: "short", timeStyle: "medium" });
}

function estadoTexto(status: string): string {
  return IMAP_RUN_STATUS_LABELS[status] ?? "Sin estado";
}

export function AuditImapPanel() {
  const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
    queryKey: ["audit-imap-status"],
    queryFn: () => AuditService.getImapStatus(),
    refetchInterval: 60000,
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (isError) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <AlertTriangle className="h-8 w-8 text-destructive" />
          <div>
            <p className="font-medium text-destructive">
              No se pudo consultar el estado del correo IMAP
            </p>
            <p className="type-meta mt-1">
              {error instanceof Error
                ? error.message
                : "Ocurrió un error inesperado al consultar la información."}
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            <RefreshCw className="mr-2 h-4 w-4" /> Reintentar
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!data) return null;

  const cursor = data.cursor;
  const job = data.job;
  const runs: ImapRun[] = data.runs ?? [];
  const cronActivo = job?.active === true;
  const frecuencia = job
    ? formatImapSchedule(job.schedule)
    : "No se detectó una ejecución programada";

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="type-page-title">Correo IMAP</h2>
          <p className="type-meta mt-1">
            Frecuencia, cursor y resultados de la recepción automática de correo. La frecuencia de
            ejecución se administra fuera de este módulo y aquí solo se consulta.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
          <RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
          Actualizar
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Clock className="h-4 w-4" /> Frecuencia de ejecución
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-lg font-semibold">{frecuencia}</div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Badge
                variant="outline"
                className={
                  cronActivo
                    ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-300"
                    : "border-white/10 bg-white/[0.04] text-slate-400"
                }
              >
                {job ? (cronActivo ? "Programación activa" : "Programación inactiva") : "Sin programación"}
              </Badge>
              <span>Última ejecución programada: {fechaHora((data.last_cron_run?.start_time as string | undefined) ?? null)}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Mail className="h-4 w-4" /> Buzón supervisado
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <div className="font-medium">{cursor?.mailbox ?? "Sin buzón registrado"}</div>
            <div className="text-muted-foreground">
              {cursor
                ? `${cursor.host}:${cursor.port} · ${cursor.username}`
                : "Aún no hay conexión registrada"}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Estado del cursor</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <div className="font-medium">
              Último mensaje procesado: {cursor ? cursor.last_processed_uid : "Sin dato"}
            </div>
            <div className="text-muted-foreground">
              {cursor?.is_initialized
                ? `Inicializado el ${fechaHora(cursor.last_success_at)}`
                : "Cursor pendiente de inicialización"}
            </div>
            {cursor && cursor.consecutive_errors > 0 && (
              <div className="text-xs text-destructive">
                Errores consecutivos: {cursor.consecutive_errors}
              </div>
            )}
            {cursor?.last_error && (
              <div className="text-xs text-destructive">Último error: {cursor.last_error}</div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Ejecuciones recientes</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {runs.length === 0 ? (
            <div className="p-6 text-center text-sm text-muted-foreground">
              Aún no hay ejecuciones registradas.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Inicio</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead>Duración</TableHead>
                    <TableHead>Mensajes</TableHead>
                    <TableHead>Tickets</TableHead>
                    <TableHead>Comentarios</TableHead>
                    <TableHead>Omitidos</TableHead>
                    <TableHead>Errores</TableHead>
                    <TableHead>Adjuntos</TableHead>
                    <TableHead>Detalle</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {runs.map((run) => (
                    <TableRow key={run.id}>
                      <TableCell className="whitespace-nowrap text-xs">
                        {fechaHora(run.started_at)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={STATUS_BADGE[run.status] ?? "outline"}>
                          {estadoTexto(run.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs">
                        {formatDuration(run.duration_ms)}
                      </TableCell>
                      <TableCell className="text-xs">
                        {run.messages_processed} de {run.messages_found}
                      </TableCell>
                      <TableCell className="text-xs">{run.tickets_created}</TableCell>
                      <TableCell className="text-xs">{run.comments_created}</TableCell>
                      <TableCell className="text-xs">{run.skipped}</TableCell>
                      <TableCell className="text-xs">{run.errors}</TableCell>
                      <TableCell className="text-xs">{run.attachments_processed}</TableCell>
                      <TableCell className="max-w-[320px] text-xs text-muted-foreground">
                        {run.error_message ?? "Sin observaciones"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
