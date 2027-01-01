/**
 * Centro de notificaciones del módulo: historial de envíos, reintentos y
 * ejecuciones del proceso programado.
 *
 * Dos secciones (envíos y ejecuciones) en lugar de dos tablas apiladas: la
 * primera es el trabajo diario del rol técnico, la segunda es la traza
 * administrativa del ciclo programado. Los estados se muestran con etiquetas
 * en español y tintes dark-safe.
 */
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import {
  AlertCircle,
  BellRing,
  Clock,
  RefreshCw,
  Settings,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import {
  fetchLogsPage,
  fetchEjecuciones,
  reintentarNotificacion,
} from "@/services/subscriptionNotificationService";
import { usePaginationState } from "@/hooks/usePaginationState";
import { DataPagination } from "@/components/common/DataPagination";
import {
  ETIQUETAS_EVENTO,
  ETIQUETAS_NOTIFICACION,
  type CanalNotificacion,
  type EstadoNotificacion,
  type EventoSubscripcion,
} from "@/types/subscription";
import {
  CanalNotificacionPill,
  EstadoEjecucionBadge,
  EstadoNotificacionBadge,
} from "@/components/servicios/EstadoBadge";
import { ServiciosPage } from "@/components/servicios/ServiciosPage";
import { ServiciosToolbar } from "@/components/servicios/ServiciosToolbar";
import { ServiciosVacio } from "@/components/servicios/ServiciosVacio";
import {
  SERVICIOS_BUTTON_GHOST,
  SERVICIOS_BUTTON_OUTLINE,
  SERVICIOS_CARD,
  SERVICIOS_SELECT_CONTENT,
  SERVICIOS_SELECT_ITEM,
  SERVICIOS_SELECT_TRIGGER,
  SERVICIOS_TAB_TRIGGER,
  SERVICIOS_TABS_LIST,
} from "@/components/servicios/serviciosStyles";
import { cn } from "@/lib/utils";

const EVENTOS: Array<EventoSubscripcion | "todos"> = [
  "todos",
  "suscripcion_creada",
  "proxima_vencer",
  "vencida",
  "renovacion_confirmada",
  "pago_registrado",
  "pago_pendiente",
  "pago_vencido",
  "cancelada",
  "cambio_proveedor",
  "cambio_importe",
  "error_notificacion",
];
const CANALES: Array<CanalNotificacion | "todos"> = ["todos", "email", "slack"];
const ESTADOS: Array<EstadoNotificacion | "todos"> = [
  "todos",
  "pendiente",
  "enviado",
  "fallido",
  "reintentando",
];

const NotificacionesServicios: React.FC = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { canEdit, isAdmin } = useAuth();
  const [evento, setEvento] = useState<EventoSubscripcion | "todos">("todos");
  const [canal, setCanal] = useState<CanalNotificacion | "todos">("todos");
  const [estado, setEstado] = useState<EstadoNotificacion | "todos">("todos");
  const [procesando, setProcesando] = useState<string | null>(null);
  const [debouncedEvento, setDebouncedEvento] = useState<EventoSubscripcion | "todos">("todos");
  const [debouncedCanal, setDebouncedCanal] = useState<CanalNotificacion | "todos">("todos");
  const [debouncedEstado, setDebouncedEstado] = useState<EstadoNotificacion | "todos">("todos");
  const { page, pageSize, setPage, setPageSize, resetPage } = usePaginationState({
    storageKey: "notificaciones_logs_page_size",
  });

  useEffect(() => {
    const t = setTimeout(() => setDebouncedEvento(evento), 250);
    return () => clearTimeout(t);
  }, [evento]);
  useEffect(() => {
    const t = setTimeout(() => setDebouncedCanal(canal), 250);
    return () => clearTimeout(t);
  }, [canal]);
  useEffect(() => {
    const t = setTimeout(() => setDebouncedEstado(estado), 250);
    return () => clearTimeout(t);
  }, [estado]);

  useEffect(() => {
    resetPage();
  }, [debouncedEvento, debouncedCanal, debouncedEstado, resetPage]);

  const { data: pageResult, isLoading } = useQuery({
    queryKey: ["subscriptionLogs", {
      evento: debouncedEvento, canal: debouncedCanal, estado: debouncedEstado,
      page, pageSize,
    }],
    queryFn: () => fetchLogsPage({
      evento: debouncedEvento, canal: debouncedCanal, estado: debouncedEstado,
    }, { page, pageSize }),
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
  });

  const logs = pageResult?.data ?? [];
  const totalCount = pageResult?.totalCount ?? 0;
  const totalPages = pageResult?.totalPages ?? 0;

  const { data: ejecuciones, isLoading: cargandoEjecuciones } = useQuery({
    queryKey: ["subscriptionCronRuns"],
    queryFn: () => fetchEjecuciones(10),
    enabled: isAdmin,
    staleTime: 60 * 1000,
  });

  const conteo = useMemo(() => {
    const base = { fallido: 0, pendiente: 0, enviado: 0 };
    for (const l of logs) {
      if (l.estado === "fallido") base.fallido += 1;
      else if (l.estado === "pendiente" || l.estado === "reintentando") base.pendiente += 1;
      else base.enviado += 1;
    }
    return base;
  }, [logs]);

  const reintentar = async (logId: string) => {
    setProcesando(logId);
    try {
      const r = await reintentarNotificacion(logId);
      queryClient.invalidateQueries({ queryKey: ["subscriptionLogs"] });
      toast({
        title: r.ok ? "Notificación reenviada" : "El reintento falló",
        description: r.mensaje,
        variant: r.ok ? undefined : "destructive",
      });
    } finally {
      setProcesando(null);
    }
  };

  const hayFiltros = evento !== "todos" || canal !== "todos" || estado !== "todos";

  return (
    <ServiciosPage
      title="Notificaciones del módulo"
      description="Historial de avisos por correo y Slack, con reintentos manuales."
      actions={
        isAdmin && (
          <Button asChild variant="outline" size="sm" className={SERVICIOS_BUTTON_OUTLINE}>
            <Link to="/servicios/configuracion">
              <Settings className="mr-2 h-4 w-4" aria-hidden /> Configuración
            </Link>
          </Button>
        )
      }
    >
      <Tabs defaultValue="envios">
        <TabsList className={SERVICIOS_TABS_LIST}>
          <TabsTrigger value="envios" className={SERVICIOS_TAB_TRIGGER}>
            <BellRing className="mr-2 h-4 w-4" aria-hidden /> Envíos
          </TabsTrigger>
          {isAdmin && (
            <TabsTrigger value="ejecuciones" className={SERVICIOS_TAB_TRIGGER}>
              <Clock className="mr-2 h-4 w-4" aria-hidden /> Ejecuciones programadas
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="envios" className="mt-4 space-y-4">
          <div className="grid gap-px overflow-hidden rounded-xl border border-white/[0.06] bg-white/[0.08] sm:grid-cols-3">
            {[
              {
                etiqueta: "Fallidas",
                valor: conteo.fallido,
                punto: "h-1.5 w-1.5 rounded-full bg-destructive",
              },
              {
                etiqueta: "En cola",
                valor: conteo.pendiente,
                punto: "h-1.5 w-1.5 rounded-full bg-amber-500",
              },
              {
                etiqueta: "Enviadas",
                valor: conteo.enviado,
                punto: "h-1.5 w-1.5 rounded-full bg-emerald-500",
              },
            ].map((celda) => (
              <div key={celda.etiqueta} className="bg-[#131722] px-4 py-3.5">
                <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <span className={celda.punto} aria-hidden />
                  {celda.etiqueta}
                </span>
                <span className="mt-1.5 block text-xl font-semibold leading-none tabular-nums">
                  {celda.valor}
                </span>
              </div>
            ))}
          </div>

          <ServiciosToolbar
            resultado={
              isLoading ? "Cargando…" : `${totalCount} ${totalCount === 1 ? "aviso" : "avisos"}`
            }
            hayFiltros={hayFiltros}
            onLimpiar={() => {
              setEvento("todos");
              setCanal("todos");
              setEstado("todos");
            }}
            chips={[
              ...(evento !== "todos"
                ? [
                    {
                      etiqueta: `Evento: ${ETIQUETAS_EVENTO[evento]}`,
                      onQuitar: () => setEvento("todos"),
                    },
                  ]
                : []),
              ...(canal !== "todos"
                ? [
                    {
                      etiqueta: `Canal: ${canal === "email" ? "Correo" : "Slack"}`,
                      onQuitar: () => setCanal("todos"),
                    },
                  ]
                : []),
              ...(estado !== "todos"
                ? [
                    {
                      etiqueta: `Estado: ${ETIQUETAS_NOTIFICACION[estado]}`,
                      onQuitar: () => setEstado("todos"),
                    },
                  ]
                : []),
            ]}
          >
            <Select value={evento} onValueChange={(v) => setEvento(v as EventoSubscripcion | "todos")}>
              <SelectTrigger className={cn(SERVICIOS_SELECT_TRIGGER, "h-10 w-52")} aria-label="Filtrar por evento">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className={SERVICIOS_SELECT_CONTENT}>
                {EVENTOS.map((e) => (
                  <SelectItem key={e} value={e} className={SERVICIOS_SELECT_ITEM}>
                    {e === "todos" ? "Todos los eventos" : ETIQUETAS_EVENTO[e]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={canal} onValueChange={(v) => setCanal(v as CanalNotificacion | "todos")}>
              <SelectTrigger className={cn(SERVICIOS_SELECT_TRIGGER, "h-10 w-44")} aria-label="Filtrar por canal">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className={SERVICIOS_SELECT_CONTENT}>
                {CANALES.map((c) => (
                  <SelectItem key={c} value={c} className={SERVICIOS_SELECT_ITEM}>
                    {c === "todos" ? "Todos los canales" : c === "email" ? "Correo (Resend)" : "Slack"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={estado}
              onValueChange={(v) => setEstado(v as EstadoNotificacion | "todos")}
            >
              <SelectTrigger className={cn(SERVICIOS_SELECT_TRIGGER, "h-10 w-48")} aria-label="Filtrar por estado">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className={SERVICIOS_SELECT_CONTENT}>
                {ESTADOS.map((e) => (
                  <SelectItem key={e} value={e} className={SERVICIOS_SELECT_ITEM}>
                    {e === "todos" ? "Todos los estados" : ETIQUETAS_NOTIFICACION[e]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </ServiciosToolbar>

          <section
            aria-label="Historial de envíos"
            className="overflow-hidden rounded-xl border border-white/[0.06] bg-[#131722]"
          >
            {isLoading ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : totalCount === 0 ? (
              <ServiciosVacio
                icon={BellRing}
                titulo={
                  hayFiltros
                    ? "Ningún aviso coincide con los filtros"
                    : "Todavía no se ha enviado ningún aviso"
                }
                descripcion={
                  hayFiltros
                    ? "Prueba a quitar algún filtro para ver el historial completo."
                    : "Los avisos de vencimiento y de pago aparecerán aquí cuando se dispare el ciclo diario."
                }
                accion={
                  hayFiltros && (
                    <Button
                      variant="outline"
                      size="sm"
                      className={SERVICIOS_BUTTON_OUTLINE}
                      onClick={() => {
                        setEvento("todos");
                        setCanal("todos");
                        setEstado("todos");
                      }}
                    >
                      Limpiar filtros
                    </Button>
                  )
                }
              />
            ) : (
              <>
                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Evento</TableHead>
                        <TableHead>Suscripción</TableHead>
                        <TableHead>Canal</TableHead>
                        <TableHead>Estado</TableHead>
                        <TableHead>Generada</TableHead>
                        <TableHead>Enviada</TableHead>
                        <TableHead className="text-center">Intentos</TableHead>
                        {canEdit && <TableHead className="w-px" />}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {logs.map((l) => {
                        const sub = Array.isArray(l.subscriptions) ? l.subscriptions[0] : l.subscriptions;
                        const reintentable = canEdit && l.estado === "fallido";
                        return (
                          <TableRow key={l.id} className="border-white/[0.06] hover:bg-white/[0.04]">
                            <TableCell className="text-sm">{ETIQUETAS_EVENTO[l.evento]}</TableCell>
                            <TableCell className="text-sm">
                              {l.subscription_id ? (
                                <Link
                                  className="font-medium text-indigo-400 hover:text-indigo-300 hover:underline"
                                  to={`/servicios/suscripciones/${l.subscription_id}`}
                                >
                                  {sub?.nombre ?? "Ver registro"}
                                </Link>
                              ) : (
                                "—"
                              )}
                            </TableCell>
                            <TableCell>
                              <CanalNotificacionPill canal={l.canal} />
                            </TableCell>
                            <TableCell>
                              <EstadoNotificacionBadge estado={l.estado} />
                              {l.error && (
                                <p
                                  className="mt-1 flex items-start gap-1 text-[11px] text-destructive"
                                  title={l.error}
                                >
                                  <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
                                  <span className="max-w-56 truncate">{l.error}</span>
                                </p>
                              )}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                              {format(new Date(l.fecha_generada), "d MMM HH:mm", { locale: es })}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                              {l.fecha_enviada
                                ? format(new Date(l.fecha_enviada), "d MMM HH:mm", { locale: es })
                                : "—"}
                            </TableCell>
                            <TableCell className="text-center tabular-nums">{l.intentos}</TableCell>
                            {canEdit && (
                              <TableCell className="text-right">
                                {reintentable && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className={SERVICIOS_BUTTON_GHOST}
                                    onClick={() => void reintentar(l.id)}
                                    disabled={procesando === l.id}
                                    aria-label="Reintentar el envío"
                                  >
                                    <RefreshCw
                                      className={`h-3.5 w-3.5 ${procesando === l.id ? "animate-spin" : ""}`}
                                      aria-hidden
                                    />
                                    Reintentar
                                  </Button>
                                )}
                              </TableCell>
                            )}
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                <ul className="divide-y md:hidden">
                  {logs.map((l) => {
                    const sub = Array.isArray(l.subscriptions) ? l.subscriptions[0] : l.subscriptions;
                    const reintentable = canEdit && l.estado === "fallido";
                    return (
                      <li key={l.id} className="px-4 py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium">{ETIQUETAS_EVENTO[l.evento]}</p>
                            {l.subscription_id && (
                              <Link
                                className="truncate text-xs text-indigo-400 hover:text-indigo-300"
                                to={`/servicios/suscripciones/${l.subscription_id}`}
                              >
                                {sub?.nombre ?? "Ver registro"}
                              </Link>
                            )}
                          </div>
                          <EstadoNotificacionBadge estado={l.estado} />
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span className="flex items-center gap-2">
                            <CanalNotificacionPill canal={l.canal} />
                            <span className="tabular-nums">
                              {format(new Date(l.fecha_generada), "d MMM HH:mm", { locale: es })}
                            </span>
                          </span>
                          {reintentable && (
                            <Button
                              size="sm"
                              variant="outline"
                              className={SERVICIOS_BUTTON_OUTLINE}
                              onClick={() => void reintentar(l.id)}
                              disabled={procesando === l.id}
                            >
                              <RefreshCw
                                className={`mr-1.5 h-3.5 w-3.5 ${procesando === l.id ? "animate-spin" : ""}`}
                                aria-hidden
                              />
                              Reintentar
                            </Button>
                          )}
                        </div>
                        {l.error && (
                          <p className="mt-2 text-[11px] text-destructive">{l.error}</p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>

          {!isLoading && totalCount > 0 && (
            <Card className={SERVICIOS_CARD}>
              <CardContent className="p-4">
                <DataPagination
                  currentPage={page}
                  totalPages={totalPages}
                  totalCount={totalCount}
                  pageSize={pageSize}
                  onPageChange={setPage}
                  onPageSizeChange={setPageSize}
                  itemLabel="avisos"
                />
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {isAdmin && (
          <TabsContent value="ejecuciones" className="mt-4">
            <section
              aria-label="Ejecuciones programadas"
              className="overflow-hidden rounded-xl border border-white/[0.06] bg-[#131722]"
            >
              {cargandoEjecuciones ? (
                <div className="space-y-2 p-4">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-10 w-full" />
                  ))}
                </div>
              ) : !ejecuciones?.length ? (
                <ServiciosVacio
                  icon={ShieldCheck}
                  titulo="Sin ejecuciones registradas"
                  descripcion="El ciclo diario corre a las 08:00 (America/Mexico_City). Aquí quedará su traza en cuanto se complete la primera corrida."
                />
              ) : (
                <>
                  <div className="hidden md:block">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Fecha programada</TableHead>
                          <TableHead>Estado</TableHead>
                          <TableHead className="text-right">Procesadas</TableHead>
                          <TableHead className="text-right">Alertas</TableHead>
                          <TableHead className="text-right">Correo</TableHead>
                          <TableHead className="text-right">Slack</TableHead>
                          <TableHead className="text-right">Fallos</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {ejecuciones.map((e) => (
                          <TableRow key={e.id} className="border-white/[0.06] hover:bg-white/[0.04]">
                            <TableCell className="whitespace-nowrap text-sm tabular-nums">
                              {format(new Date(`${e.fecha_programada}T12:00:00`), "d MMM yyyy", {
                                locale: es,
                              })}
                            </TableCell>
                            <TableCell>
                              <EstadoEjecucionBadge estado={e.estado} />
                            </TableCell>
                            <TableCell className="text-right tabular-nums">{e.procesadas}</TableCell>
                            <TableCell className="text-right tabular-nums">
                              {e.alertas_generadas}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">{e.emails_enviados}</TableCell>
                            <TableCell className="text-right tabular-nums">{e.slack_enviados}</TableCell>
                            <TableCell
                              className={
                                e.fallos > 0
                                  ? "text-right font-medium tabular-nums text-destructive"
                                  : "text-right tabular-nums"
                              }
                            >
                              {e.fallos}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  <ul className="divide-y md:hidden">
                    {ejecuciones.map((e) => (
                      <li key={e.id} className="px-4 py-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium tabular-nums">
                            {format(new Date(`${e.fecha_programada}T12:00:00`), "d MMM yyyy", {
                              locale: es,
                            })}
                          </span>
                          <EstadoEjecucionBadge estado={e.estado} />
                        </div>
                        <p className="type-meta mt-1.5 tabular-nums">
                          {e.procesadas} procesadas · {e.alertas_generadas} alertas · {e.emails_enviados}{" "}
                          correo · {e.slack_enviados} Slack
                          {e.fallos > 0 && (
                            <span className="font-medium text-destructive"> · {e.fallos} fallos</span>
                          )}
                        </p>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          </TabsContent>
        )}
      </Tabs>
    </ServiciosPage>
  );
};

export default NotificacionesServicios;
