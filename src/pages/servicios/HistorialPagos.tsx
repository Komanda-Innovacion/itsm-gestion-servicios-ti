/**
 * Historial global de pagos y renovaciones.
 *
 * Una banda de totales arriba (cuánto está pagado, pendiente y vencido), la
 * tabla densa en escritorio y tarjetas en móvil. Marcar un pago como realizado
 * es la acción más frecuente: por eso es una acción visible en la fila, con
 * estado de carga y sin pasar por un menú.
 */
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { CheckCircle2, Loader2, Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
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
import { EstadoPagoBadge } from "@/components/servicios/EstadoBadge";
import { ServiciosPage } from "@/components/servicios/ServiciosPage";
import { ServiciosToolbar } from "@/components/servicios/ServiciosToolbar";
import { ServiciosVacio } from "@/components/servicios/ServiciosVacio";
import {
  fetchPagosPage,
  fetchPaymentOverview,
  marcarPagoRealizado,
} from "@/services/subscriptionService";
import { usePaginationState } from "@/hooks/usePaginationState";
import { DataPagination } from "@/components/common/DataPagination";
import { formatearMoneda } from "@/services/subscriptionLogic";
import { ETIQUETAS_PAGO, type EstadoPago } from "@/types/subscription";
import {
  SERVICIOS_BUTTON_GHOST,
  SERVICIOS_BUTTON_OUTLINE,
  SERVICIOS_SELECT_CONTENT,
  SERVICIOS_SELECT_ITEM,
  SERVICIOS_SELECT_TRIGGER,
} from "@/components/servicios/serviciosStyles";
import { cn } from "@/lib/utils";

const ESTADOS: Array<EstadoPago | "todos"> = [
  "todos",
  "pendiente",
  "realizado",
  "vencido",
  "cancelado",
];

const HistorialPagos: React.FC = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { canEdit } = useAuth();
  const [estado, setEstado] = useState<EstadoPago | "todos">("todos");
  const [busqueda, setBusqueda] = useState("");
  const [debouncedBusqueda, setDebouncedBusqueda] = useState("");
  const [procesando, setProcesando] = useState<string | null>(null);
  const { page, pageSize, setPage, setPageSize, resetPage } = usePaginationState({
    storageKey: "pagos_page_size",
  });

  useEffect(() => {
    const t = setTimeout(() => setDebouncedBusqueda(busqueda.trim()), 300);
    return () => clearTimeout(t);
  }, [busqueda]);

  useEffect(() => {
    resetPage();
  }, [debouncedBusqueda, estado, resetPage]);

  const { data: overview } = useQuery({
    queryKey: ["paymentOverview"],
    queryFn: fetchPaymentOverview,
    staleTime: 3 * 60 * 1000,
  });

  const { data: pageResult, isLoading } = useQuery({
    queryKey: ["subscriptionPaymentsAll", { estado, debouncedBusqueda, page, pageSize }],
    queryFn: () => fetchPagosPage({ estado, busqueda: debouncedBusqueda }, { page, pageSize }),
    staleTime: 3 * 60 * 1000,
  });

  const pagos = pageResult?.data ?? [];
  const totalCount = pageResult?.totalCount ?? 0;
  const totalPages = pageResult?.totalPages ?? 0;

  const resumen = useMemo(() => overview ?? {
    realizado: {},
    pendiente: {},
    vencido: {},
    cancelado: {},
  }, [overview]);

  const marcar = async (pagoId: string, subId: string) => {
    setProcesando(pagoId);
    try {
      await marcarPagoRealizado(pagoId, subId, new Date().toISOString().slice(0, 10));
      queryClient.invalidateQueries({ queryKey: ["subscriptionPaymentsAll"] });
      queryClient.invalidateQueries({ queryKey: ["paymentOverview"] });
      queryClient.invalidateQueries({ queryKey: ["subscriptionPayments"] });
      queryClient.invalidateQueries({ queryKey: ["subscriptionStats"] });
      toast({ title: "Pago marcado como realizado" });
    } catch (e) {
      toast({ title: "Error", description: String(e), variant: "destructive" });
    } finally {
      setProcesando(null);
    }
  };

  const hayFiltros = estado !== "todos" || busqueda !== "";

  return (
    <ServiciosPage
      title="Historial de pagos"
      description="Movimientos registrados manualmente; los estados automáticos sólo reflejan el paso del tiempo."
    >
      <div className="grid gap-px overflow-hidden rounded-xl border border-white/[0.06] bg-white/[0.08] sm:grid-cols-3">
        {[
          { etiqueta: "Pagado", valores: resumen.realizado, punto: "bg-emerald-500" },
          { etiqueta: "Pendiente", valores: resumen.pendiente, punto: "bg-amber-500" },
          { etiqueta: "Vencido", valores: resumen.vencido, punto: "bg-destructive" },
        ].map((celda) => (
          <div key={celda.etiqueta} className="bg-[#131722] px-4 py-3.5">
            <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <span className={celda.punto} aria-hidden />
              {celda.etiqueta}
            </span>
            <span className="mt-1.5 block text-xl font-semibold leading-none tabular-nums">
              {Object.entries(celda.valores).length > 0
                ? Object.entries(celda.valores)
                    .map(([moneda, importe]) => formatearMoneda(importe, moneda))
                    .join(" · ")
                : formatearMoneda(0, "MXN")}
            </span>
          </div>
        ))}
      </div>

      <ServiciosToolbar
        busqueda={{
          valor: busqueda,
          onCambiar: setBusqueda,
          placeholder: "Buscar por servicio…",
          etiqueta: "Buscar pagos por servicio",
        }}
        resultado={
          isLoading ? "Cargando…" : `${totalCount} ${totalCount === 1 ? "pago" : "pagos"}`
        }
        hayFiltros={hayFiltros}
        onLimpiar={() => {
          setEstado("todos");
          setBusqueda("");
        }}
        chips={
          estado !== "todos"
            ? [{ etiqueta: `Estado: ${ETIQUETAS_PAGO[estado]}`, onQuitar: () => setEstado("todos") }]
            : []
        }
      >
        <Select value={estado} onValueChange={(v) => setEstado(v as EstadoPago | "todos")}>
          <SelectTrigger className={cn(SERVICIOS_SELECT_TRIGGER, "h-10 w-52")} aria-label="Filtrar por estado del pago">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className={SERVICIOS_SELECT_CONTENT}>
            {ESTADOS.map((e) => (
              <SelectItem key={e} value={e} className={SERVICIOS_SELECT_ITEM}>
                {e === "todos" ? "Todos los estados" : ETIQUETAS_PAGO[e]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </ServiciosToolbar>

      <section aria-label="Historial de pagos" className="overflow-hidden rounded-xl border border-white/[0.06] bg-[#131722]">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : totalCount === 0 ? (
          <ServiciosVacio
            icon={Receipt}
            titulo={
              hayFiltros ? "Ningún pago coincide con los filtros" : "Todavía no hay pagos registrados"
            }
            descripcion={
              hayFiltros
                ? "Prueba a quitar algún filtro para ver el historial completo."
                : "Registra los pagos desde la ficha de cada suscripción."
            }
            accion={
              hayFiltros && (
                <Button
                  variant="outline"
                  size="sm"
                  className={SERVICIOS_BUTTON_OUTLINE}
                  onClick={() => {
                    setEstado("todos");
                    setBusqueda("");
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
                    <TableHead>Servicio</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead>Fecha</TableHead>
                    <TableHead className="text-right">Importe</TableHead>
                    <TableHead>Periodo cubierto</TableHead>
                    <TableHead>Referencia</TableHead>
                    <TableHead className="w-px" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagos.map((p) => {
                    const sub = Array.isArray(p.subscriptions) ? p.subscriptions[0] : p.subscriptions;
                    return (
                      <TableRow key={p.id} className="border-white/[0.06] hover:bg-white/[0.04]">
                        <TableCell>
                          <Link
                            to={`/servicios/suscripciones/${p.subscription_id}`}
                            className="font-medium text-indigo-400 hover:text-indigo-300 hover:underline"
                          >
                            {sub?.nombre ?? "—"}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <EstadoPagoBadge estado={p.pago_status} />
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm tabular-nums">
                          {p.fecha_pago
                            ? format(new Date(`${p.fecha_pago}T12:00:00`), "d MMM yyyy", {
                                locale: es,
                              })
                            : "—"}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {formatearMoneda(Number(p.importe), p.moneda)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm tabular-nums">
                          {[p.periodo_desde, p.periodo_hasta].filter(Boolean).length
                            ? `${fecha(p.periodo_desde)} – ${fecha(p.periodo_hasta)}`
                            : "—"}
                        </TableCell>
                        <TableCell className="text-sm">{p.referencia ?? "—"}</TableCell>
                        <TableCell className="text-right">
                          {canEdit && p.pago_status === "pendiente" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className={SERVICIOS_BUTTON_GHOST}
                              onClick={() => void marcar(p.id, p.subscription_id)}
                              disabled={procesando === p.id}
                            >
                              {procesando === p.id ? (
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                              ) : (
                                <CheckCircle2 className="mr-2 h-4 w-4" aria-hidden />
                              )}
                              Marcar pagado
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            <ul className="divide-y md:hidden">
              {pagos.map((p) => {
                const sub = Array.isArray(p.subscriptions) ? p.subscriptions[0] : p.subscriptions;
                return (
                  <li key={p.id} className="px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link
                          to={`/servicios/suscripciones/${p.subscription_id}`}
                          className="truncate font-medium text-indigo-400 hover:text-indigo-300"
                        >
                          {sub?.nombre ?? "—"}
                        </Link>
                        <p className="type-meta mt-0.5 tabular-nums">
                          {p.fecha_pago
                            ? format(new Date(`${p.fecha_pago}T12:00:00`), "d MMM yyyy", {
                                locale: es,
                              })
                            : "Sin fecha"}
                          {p.referencia ? ` · ${p.referencia}` : ""}
                        </p>
                      </div>
                      <EstadoPagoBadge estado={p.pago_status} />
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold tabular-nums">
                        {formatearMoneda(Number(p.importe), p.moneda)}
                      </span>
                      {canEdit && p.pago_status === "pendiente" && (
                        <Button
                          size="sm"
                          variant="outline"
                          className={SERVICIOS_BUTTON_OUTLINE}
                          onClick={() => void marcar(p.id, p.subscription_id)}
                          disabled={procesando === p.id}
                        >
                          {procesando === p.id && (
                            <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" aria-hidden />
                          )}
                          Marcar pagado
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </ServiciosPage>
  );
};

function fecha(iso?: string | null) {
  if (!iso) return "—";
  return format(new Date(`${iso.slice(0, 10)}T12:00:00`), "d MMM yyyy", { locale: es });
}

export default HistorialPagos;
