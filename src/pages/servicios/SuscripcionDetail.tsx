/**
 * Detalle de suscripción.
 *
 * La ficha se ordena por lo que se consulta: primero el estado y la fecha que
 * exige decisión, después identidad y contrato, dinero y vigencias. Las acciones
 * administrativas destructivas viven en su propia tarjeta, separadas de las
 * acciones del día a día (registrar pago, renovar, editar).
 */
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import {
  Ban,
  CalendarRange,
  ExternalLink,
  Loader2,
  Pencil,
  Play,
  RotateCcw,
  ShieldAlert,
  Users,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useDetalleUbicacion } from "@/contexts/LocationContext";
import { supabase } from "@/integrations/supabase/client";
import { AdjuntosSection } from "@/components/servicios/AdjuntosSection";
import { EstadoPagoBadge, EstadoSuscripcionBadge } from "@/components/servicios/EstadoBadge";
import { RegistrarPagoDialog, RenovarDialog } from "@/components/servicios/PagosRenovarDialogs";
import type { PagoFormValues } from "@/schemas/subscriptionSchemas";
import {
  cambiarEstado,
  cambiarResponsable,
  fetchPagos,
  fetchSuscripcion,
  marcarPagoRealizado,
  registrarPago,
  renovarSuscripcion,
} from "@/services/subscriptionService";
import {
  derivarEstado,
  formatearMoneda,
  gastoMensualEquivalente,
  hoyEnZona,
} from "@/services/subscriptionLogic";
import {
  ETIQUETAS_ESTADO,
  ETIQUETAS_PERIODICIDAD,
  type EstadoSuscripcion,
  type EstadoPago,
} from "@/types/subscription";
import { ServiciosPage, ServiciosCard } from "@/components/servicios/ServiciosPage";
import { ServiciosVacio } from "@/components/servicios/ServiciosVacio";
import { VencimientoChip } from "@/components/servicios/Vencimiento";
import {
  SERVICIOS_BUTTON_GHOST,
  SERVICIOS_BUTTON_OUTLINE,
  SERVICIOS_BUTTON_PRIMARY,
  SERVICIOS_DIALOG_CONTENT,
  SERVICIOS_SELECT_CONTENT,
  SERVICIOS_SELECT_ITEM,
  SERVICIOS_SELECT_TRIGGER,
  SERVICIOS_SURFACE,
} from "@/components/servicios/serviciosStyles";
import { cn } from "@/lib/utils";

const SuscripcionDetail: React.FC = () => {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { isAdmin, canEdit, user } = useAuth();

  const [dialogoPago, setDialogoPago] = useState(false);
  const [dialogoRenovar, setDialogoRenovar] = useState(false);
  const [confirmarAccion, setConfirmarAccion] = useState<{
    estado: EstadoSuscripcion;
    texto: string;
    destructivo?: boolean;
  } | null>(null);

  const { data: sub, isLoading } = useQuery({
    queryKey: ["subscription", id],
    queryFn: () => fetchSuscripcion(id as string),
    enabled: Boolean(id),
    staleTime: 2 * 60 * 1000,
  });

  const { data: pagos } = useQuery({
    queryKey: ["subscriptionPayments", id],
    queryFn: () => fetchPagos(id as string),
    enabled: Boolean(id),
    staleTime: 2 * 60 * 1000,
  });

  const { data: responsables } = useQuery({
    queryKey: ["profilesResponsables"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, username")
        .order("full_name");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 10 * 60 * 1000,
  });

  useDetalleUbicacion(
    sub
      ? {
          etiqueta: sub.nombre,
          copiar: sub.id,
        }
      : null,
  );

  const invalidar = () => {
    queryClient.invalidateQueries({ queryKey: ["subscription", id] });
    queryClient.invalidateQueries({ queryKey: ["subscriptionPayments", id] });
    queryClient.invalidateQueries({ queryKey: ["subscriptions"] });
    queryClient.invalidateQueries({ queryKey: ["subscriptionStats"] });
  };

  const doRegistrarPago = useMutation({
    mutationFn: async (valores: PagoFormValues & { fecha_pago?: string }) => {
      // El input del resolver (z.coerce) llega con campos opcionales: se normaliza al tipo de salida.
      const normalizado = {
        ...valores,
        importe: Number(valores.importe),
        pago_status: valores.pago_status as EstadoPago,
        moneda: (valores.moneda ?? sub?.moneda ?? "MXN") as string,
        fecha_pago: valores.fecha_pago || null,
      };
      await registrarPago(id as string, normalizado, user?.id ?? "");
    },
    onSuccess: () => {
      invalidar();
      setDialogoPago(false);
      toast({ title: "Pago registrado" });
    },
  });

  const doRenovar = useMutation({
    mutationFn: async (desde: string) => {
      await renovarSuscripcion(
        id as string,
        desde,
        sub?.periodicidad ?? "anual",
        sub?.dias_periodicidad ?? null,
      );
    },
    onSuccess: () => {
      invalidar();
      setDialogoRenovar(false);
      toast({
        title: "Renovación confirmada",
        description: "Vencimiento y próximo cargo recalculados.",
      });
    },
  });

  const doCambiarEstado = useMutation({
    mutationFn: async (estado: EstadoSuscripcion) => {
      await cambiarEstado(id as string, estado, sub?.nombre ?? "");
    },
    onSuccess: (_d, estado) => {
      invalidar();
      setConfirmarAccion(null);
      toast({ title: `Estado actualizado: ${ETIQUETAS_ESTADO[estado]}` });
    },
  });

  const doCambiarResponsable = useMutation({
    mutationFn: async (responsableId: string) => {
      await cambiarResponsable(
        id as string,
        responsableId,
        nombreResponsable(responsableId, responsables),
      );
    },
    onSuccess: () => {
      invalidar();
      queryClient.invalidateQueries({ queryKey: ["profilesResponsables"] });
      toast({ title: "Responsable actualizado" });
    },
  });

  // Manejo de errores
  useEffect(() => {
    if (doRegistrarPago.isError) {
      toast({
        title: "Error al registrar el pago",
        description: String(doRegistrarPago.error),
        variant: "destructive",
      });
    }
  }, [doRegistrarPago.isError, doRegistrarPago.error]);

  useEffect(() => {
    if (doRenovar.isError) {
      toast({
        title: "Error al renovar",
        description: String(doRenovar.error),
        variant: "destructive",
      });
    }
  }, [doRenovar.isError, doRenovar.error]);

  useEffect(() => {
    if (doCambiarEstado.isError) {
      toast({
        title: "Error al cambiar estado",
        description: String(doCambiarEstado.error),
        variant: "destructive",
      });
    }
  }, [doCambiarEstado.isError, doCambiarEstado.error]);

  useEffect(() => {
    if (doCambiarResponsable.isError) {
      toast({ title: "Error", description: String(doCambiarResponsable.error), variant: "destructive" });
    }
  }, [doCambiarResponsable.isError, doCambiarResponsable.error]);

  const marcarPagado = async (pagoId: string) => {
    try {
      await marcarPagoRealizado(pagoId, id as string, hoyEnZona("America/Mexico_City"));
      invalidar();
      toast({ title: "Pago marcado como realizado" });
    } catch (e) {
      toast({ title: "Error", description: String(e), variant: "destructive" });
    }
  };

  const resumen = useMemo(() => {
    if (!sub) return null;
    const hoy = hoyEnZona("America/Mexico_City");
    return {
      hoy,
      estado: derivarEstado(sub, hoy),
      mes: gastoMensualEquivalente(sub),
      costoTotalConImp: (Number(sub.importe) || 0) * (1 + (Number(sub.impuestos_pct) || 0) / 100),
    };
  }, [sub]);

  if (isLoading || !sub || !resumen) {
    return (
      <section className={SERVICIOS_SURFACE}>
        <div className="container mx-auto space-y-4">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-10 w-72" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      </section>
    );
  }

  const cat = Array.isArray(sub.subscription_categories)
    ? sub.subscription_categories[0]
    : sub.subscription_categories;
  const prov = Array.isArray(sub.subscription_providers)
    ? sub.subscription_providers[0]
    : sub.subscription_providers;
  const bu = Array.isArray(sub.business_units) ? sub.business_units[0] : sub.business_units;
  const responsable = Array.isArray(sub.responsable) ? sub.responsable[0] : sub.responsable;
  const fechaClave =
    sub.proximo_cargo || sub.fecha_proxima_renovacion || sub.fecha_vencimiento;
  const ultimoPago = pagos?.[0];

  return (
    <ServiciosPage
      title={sub.nombre}
      description={`${cat?.nombre ?? "Sin categoría"} · ${prov?.nombre ?? "Sin proveedor"}`}
      migas={[
        { etiqueta: "Servicios", to: "/servicios" },
        { etiqueta: "Suscripciones", to: "/servicios/suscripciones" },
        { etiqueta: sub.nombre },
      ]}
      actions={
        <>
          {sub.url_panel && (
            <Button asChild variant="ghost" size="sm" className={SERVICIOS_BUTTON_GHOST}>
              <a href={sub.url_panel} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-2 h-4 w-4" aria-hidden /> Abrir panel
              </a>
            </Button>
          )}
          {canEdit && (
            <>
              <Button asChild variant="outline" size="sm" className={SERVICIOS_BUTTON_OUTLINE}>
                <Link to={`/servicios/suscripciones/${sub.id}/editar`}>
                  <Pencil className="mr-2 h-4 w-4" aria-hidden /> Editar
                </Link>
              </Button>
              <Button
                variant="outline"
                size="sm"
                className={SERVICIOS_BUTTON_OUTLINE}
                onClick={() => setDialogoRenovar(true)}
              >
                <RotateCcw className="mr-2 h-4 w-4" aria-hidden /> Renovar
              </Button>
              <Button
                size="sm"
                className="bg-indigo-600 hover:bg-indigo-500 text-white focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
                onClick={() => setDialogoPago(true)}
              >
                <Wallet className="mr-2 h-4 w-4" aria-hidden /> Registrar pago
              </Button>
            </>
          )}
        </>
      }
    >
      {/* Banda de estado: la primera pregunta es «¿en qué situación está?» */}
      <section className="grid gap-px overflow-hidden rounded-xl border border-white/[0.06] bg-white/[0.08] sm:grid-cols-2 lg:grid-cols-4">
        <div className="bg-[#131722] px-4 py-3.5">
          <span className="text-xs font-medium text-muted-foreground">Estado</span>
          <div className="mt-1.5">
            <EstadoSuscripcionBadge estado={resumen.estado} />
          </div>
        </div>
        <div className="bg-[#131722] px-4 py-3.5">
          <span className="text-xs font-medium text-muted-foreground">Próximo vencimiento</span>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium tabular-nums">{fechaCorta(fechaClave)}</span>
            <VencimientoChip hoy={resumen.hoy} fecha={fechaClave} />
          </div>
        </div>
        <div className="bg-[#131722] px-4 py-3.5">
          <span className="text-xs font-medium text-muted-foreground">Gasto mensual equivalente</span>
          <span className="mt-1.5 block text-lg font-semibold leading-none tabular-nums">
            {formatearMoneda(resumen.mes, sub.moneda)}
          </span>
        </div>
        <div className="bg-[#131722] px-4 py-3.5">
          <span className="text-xs font-medium text-muted-foreground">Último pago</span>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            {ultimoPago ? (
              <>
                <span className="text-sm font-medium tabular-nums">
                  {formatearMoneda(Number(ultimoPago.importe), ultimoPago.moneda)}
                </span>
                <EstadoPagoBadge estado={ultimoPago.pago_status} />
              </>
            ) : (
              <span className="text-sm text-muted-foreground">Sin pagos registrados</span>
            )}
          </div>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <ServiciosCard
          titulo="Identidad y contrato"
          cuerpoClassName="px-4 py-2"
        >
          <dl>
            <Fila etiqueta="Descripción" valor={sub.descripcion ?? "—"} />
            <Fila
              etiqueta="Panel del servicio"
              valor={
                sub.url_panel ? (
                  <a
                    className="break-all text-indigo-400 hover:text-indigo-300 hover:underline"
                    href={sub.url_panel}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {sub.url_panel}
                  </a>
                ) : (
                  "—"
                )
              }
            />
            <Fila etiqueta="Cuenta / usuario" valor={sub.cuenta ?? "—"} />
            <Fila
              etiqueta="Responsable"
              valor={responsable?.full_name || responsable?.username || "Sin asignar"}
            />
            <Fila etiqueta="Unidad de negocio" valor={bu?.name ?? "—"} />
            <Fila etiqueta="Referencia de contrato" valor={sub.referencia_contrato ?? "—"} />
            <Fila etiqueta="Método de pago" valor={sub.metodo_pago ?? "—"} />
            <Fila etiqueta="Observaciones" valor={sub.observaciones ?? "—"} />
          </dl>
        </ServiciosCard>

        <ServiciosCard titulo="Financiero y vigencias" cuerpoClassName="px-4 py-2">
          <dl>
            <Fila
              etiqueta="Importe"
              valor={`${formatearMoneda(Number(sub.importe), sub.moneda)} · ${ETIQUETAS_PERIODICIDAD[sub.periodicidad]}`}
            />
            <Fila etiqueta="Impuestos" valor={`${Number(sub.impuestos_pct) || 0}%`} />
            <Fila
              etiqueta="Total con impuestos"
              valor={formatearMoneda(resumen.costoTotalConImp, sub.moneda)}
            />
            <Fila
              etiqueta="Gasto mensual equivalente"
              valor={formatearMoneda(resumen.mes, sub.moneda)}
            />
            <Fila etiqueta="Periodo de cancelación" valor={
              sub.periodo_cancelacion_dias ? `${sub.periodo_cancelacion_dias} días` : "—"
            } />
            <Fila etiqueta="Contratación" valor={fechaCorta(sub.fecha_contratacion)} />
            <Fila etiqueta="Inicio" valor={fechaCorta(sub.fecha_inicio)} />
            <Fila etiqueta="Vencimiento" valor={fechaCorta(sub.fecha_vencimiento)} />
            <Fila etiqueta="Próxima renovación" valor={fechaCorta(sub.fecha_proxima_renovacion)} />
            <Fila etiqueta="Próximo cargo" valor={fechaCorta(sub.proximo_cargo)} />
            <Fila
              etiqueta="Renovación automática"
              valor={sub.renovacion_automatica ? "Sí" : "No"}
            />
          </dl>
        </ServiciosCard>
      </div>

      {isAdmin && (
        <ServiciosCard
          titulo={
            <span className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4" aria-hidden /> Administración
            </span>
          }
          descripcion="Acciones de ciclo de vida del servicio. La cancelación conserva el registro y su historial."
          cuerpoClassName="flex flex-col gap-4 px-4 py-4"
        >
          <div className="flex flex-wrap items-center gap-2">
            {sub.estado !== "suspendida" && (
              <Button
                variant="outline"
                size="sm"
                className={SERVICIOS_BUTTON_OUTLINE}
                onClick={() =>
                  setConfirmarAccion({
                    estado: "suspendida",
                    texto: "Suspender el servicio detiene los recordatorios de vencimiento.",
                  })
                }
              >
                <Ban className="mr-2 h-4 w-4" aria-hidden /> Suspender
              </Button>
            )}
            {(sub.estado === "suspendida" || sub.estado === "cancelada") && (
              <Button
                variant="outline"
                size="sm"
                className={SERVICIOS_BUTTON_OUTLINE}
                onClick={() =>
                  setConfirmarAccion({
                    estado: "activa",
                    texto: "Reactivar el servicio restablece los recordatorios.",
                  })
                }
              >
                <Play className="mr-2 h-4 w-4" aria-hidden /> Reactivar
              </Button>
            )}
            {sub.estado !== "cancelada" && (
              <Button
                variant="ghost"
                size="sm"
                className={cn(
                  SERVICIOS_BUTTON_GHOST,
                  "text-rose-400 hover:bg-rose-500/10 hover:text-rose-300",
                )}
                onClick={() =>
                  setConfirmarAccion({
                    estado: "cancelada",
                    texto:
                      "La cancelación conserva el registro y su historial; sólo detiene el ciclo del servicio.",
                    destructivo: true,
                  })
                }
              >
                <Ban className="mr-2 h-4 w-4" aria-hidden /> Cancelar servicio
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-white/[0.06] pt-4">
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <Users className="h-4 w-4" aria-hidden /> Responsable interno
            </span>
            <Select
              value={sub.responsable_id ?? "sin"}
              onValueChange={(v) => v !== "sin" && doCambiarResponsable.mutate(v)}
            >
              <SelectTrigger className={cn(SERVICIOS_SELECT_TRIGGER, "w-64")} aria-label="Cambiar responsable">
                <SelectValue placeholder="Selecciona un responsable" />
              </SelectTrigger>
              <SelectContent className={SERVICIOS_SELECT_CONTENT}>
                <SelectItem value="sin" disabled className={SERVICIOS_SELECT_ITEM}>
                  Selecciona un responsable…
                </SelectItem>
                {(responsables ?? []).map((r) => (
                  <SelectItem key={r.id} value={r.id} className={SERVICIOS_SELECT_ITEM}>
                    {r.full_name || r.username}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {doCambiarResponsable.isPending && (
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-hidden />
            )}
          </div>
        </ServiciosCard>
      )}

      <AdjuntosSection suscripcionId={sub.id} />

      <ServiciosCard
        titulo={
          <span className="flex items-center gap-2">
            <CalendarRange className="h-4 w-4" aria-hidden /> Historial de pagos
          </span>
        }
        descripcion={
          pagos?.length
            ? `${pagos.length} ${pagos.length === 1 ? "movimiento" : "movimientos"} registrados manualmente.`
            : undefined
        }
      >
        {!pagos?.length ? (
          <ServiciosVacio
            titulo="Sin pagos registrados"
            descripcion="Registra el primer pago para llevar el historial de este servicio."
            accion={
              canEdit && (
                <Button size="sm" className={SERVICIOS_BUTTON_PRIMARY} onClick={() => setDialogoPago(true)}>
                  Registrar pago
                </Button>
              )
            }
            className="py-10"
          />
        ) : (
          <>
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Estado</TableHead>
                    <TableHead>Fecha</TableHead>
                    <TableHead className="text-right">Importe</TableHead>
                    <TableHead>Periodo</TableHead>
                    <TableHead>Método / referencia</TableHead>
                    <TableHead className="w-px" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagos.map((p) => (
                    <TableRow key={p.id} className="border-white/[0.06] hover:bg-white/[0.04]">
                      <TableCell>
                        <EstadoPagoBadge estado={p.pago_status} />
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm tabular-nums">
                        {fechaCorta(p.fecha_pago)}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatearMoneda(Number(p.importe), p.moneda)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm tabular-nums">
                        {`${fechaCorta(p.periodo_desde)} – ${fechaCorta(p.periodo_hasta)}`}
                      </TableCell>
                      <TableCell className="text-sm">
                        {[p.metodo_pago, p.referencia].filter(Boolean).join(" · ") || "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        {canEdit && p.pago_status === "pendiente" && (
                          <Button size="sm" variant="ghost" className={SERVICIOS_BUTTON_GHOST} onClick={() => void marcarPagado(p.id)}>
                            Marcar pagado
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <ul className="divide-y md:hidden">
              {pagos.map((p) => (
                <li key={p.id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium tabular-nums">{fechaCorta(p.fecha_pago)}</p>
                      <p className="type-meta mt-0.5 tabular-nums">
                        {[p.metodo_pago, p.referencia].filter(Boolean).join(" · ") ||
                          "Sin referencia"}
                      </p>
                    </div>
                    <EstadoPagoBadge estado={p.pago_status} />
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold tabular-nums">
                      {formatearMoneda(Number(p.importe), p.moneda)}
                    </span>
                    {canEdit && p.pago_status === "pendiente" && (
                      <Button size="sm" variant="outline" className={SERVICIOS_BUTTON_OUTLINE} onClick={() => void marcarPagado(p.id)}>
                        Marcar pagado
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </ServiciosCard>

      <RegistrarPagoDialog
        abierta={dialogoPago}
        onOpenChange={setDialogoPago}
        suscripcion={sub}
        enviando={doRegistrarPago.isPending}
        onConfirmar={(v) => doRegistrarPago.mutate(v)}
      />
      <RenovarDialog
        abierta={dialogoRenovar}
        onOpenChange={setDialogoRenovar}
        suscripcion={sub}
        enviando={doRenovar.isPending}
        onConfirmar={(desde) => doRenovar.mutate(desde)}
      />
      <AlertDialog
        open={Boolean(confirmarAccion)}
        onOpenChange={(v) => !v && setConfirmarAccion(null)}
      >
        <AlertDialogContent className={cn(SERVICIOS_DIALOG_CONTENT, "max-w-lg")}>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar cambio de estado</AlertDialogTitle>
            <AlertDialogDescription>{confirmarAccion?.texto}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={SERVICIOS_BUTTON_OUTLINE}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className={
                confirmarAccion?.destructivo
                  ? "bg-rose-600 text-white hover:bg-rose-500"
                  : SERVICIOS_BUTTON_PRIMARY
              }
              onClick={() => confirmarAccion && doCambiarEstado.mutate(confirmarAccion.estado)}
            >
              Confirmar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ServiciosPage>
  );
};

// ---------------------------------------------------------------------------
// Helpers de render
// ---------------------------------------------------------------------------

function Fila({ etiqueta, valor }: { etiqueta: string; valor: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-0.5 border-b py-2.5 last:border-b-0 sm:grid-cols-3 sm:gap-3">
      <dt className="text-sm text-muted-foreground">{etiqueta}</dt>
      <dd className="min-w-0 break-words text-sm font-medium tabular-nums sm:col-span-2">{valor}</dd>
    </div>
  );
}

function fechaCorta(iso?: string | null) {
  if (!iso) return "—";
  return format(new Date(`${iso.slice(0, 10)}T12:00:00`), "d MMM yyyy", { locale: es });
}

function nombreResponsable(
  id: string,
  responsables:
    | Array<{ id: string; full_name?: string | null; username?: string | null }>
    | undefined,
): string {
  const r = responsables?.find((x) => x.id === id);
  return r?.full_name || r?.username || id;
}

export default SuscripcionDetail;
