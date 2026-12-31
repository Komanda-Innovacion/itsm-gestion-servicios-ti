import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Cpu, HardDrive, MonitorCog, RotateCcw, Ticket } from "lucide-react";
import { useEndpointDetail } from "@/hooks/useEndpointQueries";
import { useDetalleUbicacion } from "@/contexts/LocationContext";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import {
  CommStatusBadge,
  SeverityBadge,
  UpdateStateBadge,
  EmptyState,
  RelativeTime,
  formatGB,
} from "@/components/endpoints/endpoint-ui";
import { formatInTimezone } from "@/config/timezone";

function Def({ k, v, mono }: { k: string; v: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b py-2 text-sm last:border-0">
      <span className="shrink-0 text-muted-foreground">{k}</span>
      <span className={cn("text-right font-medium", mono && "font-mono text-[13px]")}>
        {v ?? "—"}
      </span>
    </div>
  );
}

const KIND_LABEL: Record<string, string> = {
  heartbeat: "Reporte",
  disk: "Disco",
  reboot: "Reinicio",
  hardware_change: "Hardware",
  agent: "Agente",
  offline_gap: "Sin comunicación",
};

export default function EndpointDetail() {
  const { id = "" } = useParams();
  const { detail, drives, updates, alerts, measurements, tickets } = useEndpointDetail(id);
  const e = detail.data;

  useDetalleUbicacion(
    e
      ? {
          etiqueta: e.hostname || e.id,
          copiar: e.id,
        }
      : null,
  );

  if (detail.isLoading) {
    return (
      <div className="space-y-4 p-4 sm:p-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }
  if (!e) {
    return (
      <div className="p-4 sm:p-6">
        <Card>
          <EmptyState
            title="Endpoint no encontrado"
            hint="El equipo pudo darse de baja o el enlace es incorrecto."
            action={
              <Link
                to="/endpoints/inventario"
                className="text-sm font-medium text-primary hover:underline"
              >
                Volver al inventario
              </Link>
            }
          />
        </Card>
      </div>
    );
  }

  const stats = [
    { label: "Pendientes", value: e.pending_updates_count },
    { label: "Críticas", value: e.critical_updates_count },
    { label: "Fallidas", value: e.failed_updates_count },
    {
      label: "Disco libre mín.",
      value: e.min_free_pct != null ? `${Number(e.min_free_pct).toFixed(0)}%` : "—",
    },
  ];
  const driveList: any[] = drives.data ?? [];
  const updateList: any[] = updates.data ?? [];
  const alertList: any[] = alerts.data ?? [];
  const measList: any[] = measurements.data ?? [];
  const ticketList: any[] = tickets.data ?? [];

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <Link
        to="/endpoints/inventario"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden /> Inventario
      </Link>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <MonitorCog className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h1 className="type-page-title truncate">{e.hostname}</h1>
          <p className="type-meta mt-1">
            {[e.manufacturer, e.model].filter(Boolean).join(" ") || "Modelo desconocido"}
            {e.business_units?.name ? ` · ${e.business_units.name}` : ""}
          </p>
        </div>
        <span className="ml-auto flex flex-wrap gap-2">
          <CommStatusBadge status={e.comm_status} />
          {e.reboot_pending && (
            <Badge
              variant="outline"
              className="border-sky-500/30 bg-sky-500/10 font-medium text-sky-700 dark:text-sky-400"
            >
              <RotateCcw className="mr-1 h-3 w-3" aria-hidden /> Reinicio pendiente
            </Badge>
          )}
          {e.needs_review && <Badge variant="destructive">Requiere conciliación</Badge>}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardContent className="p-4">
              <p className="text-2xl font-bold tabular-nums tracking-tight">{s.value}</p>
              <p className="type-meta">{s.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <p className="type-meta">
        Último reporte <RelativeTime iso={e.last_seen_at} /> · Agente{" "}
        {e.agent_version ?? "desconocida"} ({e.agent_status})
      </p>

      <Tabs defaultValue="resumen">
        <TabsList className="w-full justify-start overflow-x-auto">
          <TabsTrigger value="resumen">Resumen</TabsTrigger>
          <TabsTrigger value="hardware">Hardware</TabsTrigger>
          <TabsTrigger value="storage">Almacenamiento</TabsTrigger>
          <TabsTrigger value="os">Sistema</TabsTrigger>
          <TabsTrigger value="updates">Actualizaciones ({e.pending_updates_count})</TabsTrigger>
          <TabsTrigger value="history">Historial</TabsTrigger>
          <TabsTrigger value="alerts">Alertas ({alertList.length})</TabsTrigger>
          <TabsTrigger value="tickets">Tickets ({ticketList.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="resumen">
          <Card>
            <CardContent className="grid gap-x-8 p-4 sm:grid-cols-2">
              <div>
                <Def k="Serie" v={e.serial_number} mono />
                <Def
                  k="Sistema operativo"
                  v={[e.os_name, e.os_version].filter(Boolean).join(" ") || null}
                />
                <Def k="Compilación" v={e.os_build} mono />
                <Def
                  k="Tipo"
                  v={
                    {
                      workstation: "Escritorio",
                      laptop: "Laptop",
                      server: "Servidor",
                      pos: "POS",
                      other: "Otro",
                    }[e.device_type] ?? e.device_type
                  }
                />
              </div>
              <div>
                <Def
                  k="Último arranque"
                  v={
                    e.last_boot_at
                      ? formatInTimezone(e.last_boot_at, {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })
                      : null
                  }
                />
                <Def k="Responsable" v={e.assigned_to} />
                <Def k="Sucursal" v={e.business_units?.name} />
                <Def k="Activo vinculado" v={e.asset_id ? e.asset_id.slice(0, 8) : null} mono />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="hardware">
          <Card>
            <CardContent className="grid gap-x-8 p-4 sm:grid-cols-2">
              <div>
                <p className="mb-1 flex items-center gap-2 text-sm font-medium">
                  <Cpu className="h-4 w-4 text-muted-foreground" aria-hidden /> Procesador
                </p>
                <Def k="Modelo" v={e.cpu_model} />
                <Def
                  k="Núcleos / hilos"
                  v={e.cpu_cores != null ? `${e.cpu_cores} / ${e.cpu_threads ?? "—"}` : null}
                />
              </div>
              <div>
                <p className="mb-1 text-sm font-medium">Memoria</p>
                <Def k="Total" v={e.ram_total_mb != null ? formatGB(e.ram_total_mb) : null} />
                <Def k="Libre" v={e.ram_free_mb != null ? formatGB(e.ram_free_mb) : null} />
                {e.ram_total_mb != null && e.ram_free_mb != null && (
                  <Progress
                    value={((e.ram_total_mb - e.ram_free_mb) / e.ram_total_mb) * 100}
                    className="mt-2 h-2"
                    aria-label="Memoria en uso"
                  />
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="storage">
          <Card>
            <CardContent className="space-y-4 p-4">
              {driveList.length === 0 && (
                <EmptyState
                  title="Sin datos de almacenamiento"
                  hint="El agente aún no reporta unidades de este equipo."
                />
              )}
              {driveList.map((d: any) => {
                const used = d.used_pct != null ? Number(d.used_pct) : null;
                const danger = used != null && used >= 90;
                return (
                  <div key={d.drive_letter}>
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <p className="flex items-center gap-2 font-medium">
                        <HardDrive className="h-4 w-4 text-muted-foreground" aria-hidden />
                        <span className="font-mono">{d.drive_letter}</span>
                        {d.label && (
                          <span className="font-normal text-muted-foreground">{d.label}</span>
                        )}
                      </p>
                      <p className="tabular-nums text-muted-foreground">
                        {d.free_gb ?? "—"} / {d.total_gb ?? "—"} GB libres
                        {d.drive_type ? ` · ${d.drive_type}` : ""}
                      </p>
                    </div>
                    {used != null && (
                      <Progress
                        value={used}
                        className={cn("mt-1.5 h-2", danger && "[&>div]:bg-destructive")}
                        aria-label={`${d.drive_letter} ${used.toFixed(0)} por ciento usado`}
                      />
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="os">
          <Card>
            <CardContent className="grid gap-x-8 p-4 sm:grid-cols-2">
              <div>
                <Def k="Nombre" v={e.os_name} />
                <Def k="Edición" v={e.os_edition} />
                <Def k="Versión" v={e.os_version} mono />
              </div>
              <div>
                <Def k="Compilación" v={e.os_build} mono />
                <Def k="Arquitectura" v={e.os_arch} />
                <Def k="Dominio / grupo" v={(e as any).domain_workgroup} />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="updates">
          <Card>
            <CardContent className="p-0">
              {updateList.length === 0 ? (
                <EmptyState
                  title="Sin actualizaciones registradas"
                  hint="Al día o el agente aún no completa su escaneo diario."
                />
              ) : (
                <ul className="divide-y">
                  {updateList.map((u: any) => (
                    <li key={u.id} className="space-y-1.5 p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        {u.kb && (
                          <span className="text-muted-foreground type-data">{u.kb}</span>
                        )}
                        <UpdateStateBadge state={u.install_state} />
                        {u.classification && <SeverityBadge value={u.classification} />}
                        {u.reboot_required && (
                          <Badge
                            variant="outline"
                            className="border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400"
                          >
                            Reinicio
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm font-medium">{u.title}</p>
                      <p className="type-meta">
                        Detectada <RelativeTime iso={u.detected_at} />
                        {u.install_state === "pending" &&
                          " · pendiente de instalación (no instalada)"}
                        {u.installed_at &&
                          ` · instalada ${formatInTimezone(u.installed_at, { dateStyle: "medium" })}`}
                      </p>
                      {u.install_error && (
                        <p className="rounded-lg bg-destructive/10 p-2 text-destructive type-data">
                          {u.install_error}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardContent className="p-0">
              {measList.length === 0 ? (
                <EmptyState
                  title="Sin historial suficiente"
                  hint="Se registran heartbeats, cambios de hardware, reinicios y brechas de comunicación."
                />
              ) : (
                <ul className="divide-y">
                  {measList.map((m: any) => (
                    <li key={m.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                      <span className="font-medium">{KIND_LABEL[m.kind] ?? m.kind}</span>
                      <span className="text-muted-foreground">
                        <RelativeTime iso={m.measured_at} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="alerts">
          <Card>
            <CardContent className="p-0">
              {alertList.length === 0 ? (
                <EmptyState
                  title="Sin alertas"
                  hint="Ninguna regla ha detectado condiciones en este equipo."
                />
              ) : (
                <ul className="divide-y">
                  {alertList.map((a: any) => (
                    <li key={a.id} className="flex flex-wrap items-center gap-2 p-4 text-sm">
                      <span className="type-data">{a.rule_code}</span>
                      <SeverityBadge value={a.severity} />
                      <Badge variant="outline">
                        {a.status === "open"
                          ? "Abierta"
                          : a.status === "acknowledged"
                            ? "Reconocida"
                            : "Resuelta"}
                      </Badge>
                      <span className="w-full text-muted-foreground">
                        {a.observed_value} (umbral {a.threshold_value}) · desde{" "}
                        <RelativeTime iso={a.first_seen_at} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="tickets">
          <Card>
            <CardContent className="p-0">
              {ticketList.length === 0 ? (
                <EmptyState
                  title="Sin tickets vinculados"
                  hint="Los tickets creados por reglas de este equipo aparecerán aquí."
                  action={
                    <Link
                      to="/helpdesk/tickets"
                      className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                    >
                      <Ticket className="h-4 w-4" aria-hidden /> Ir a Help Desk
                    </Link>
                  }
                />
              ) : (
                <ul className="divide-y">
                  {ticketList.map((t: any) => (
                    <li key={t.id}>
                      <Link
                        to={`/helpdesk/tickets/${t.id}`}
                        className="flex items-center justify-between gap-3 p-4 hover:bg-muted/50"
                      >
                        <div className="min-w-0">
                          <p className="type-data">
                            {t.ticket_number}
                          </p>
                          <p className="truncate text-sm font-medium">{t.title}</p>
                        </div>
                        <Badge variant="outline" className="shrink-0">
                          {t.status}
                        </Badge>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
