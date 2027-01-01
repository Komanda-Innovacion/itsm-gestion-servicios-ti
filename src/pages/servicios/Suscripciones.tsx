/**
 * Catálogo de suscripciones y servicios.
 *
 * Tabla densa en escritorio y lista de tarjetas en móvil; la barra de filtros
 * es sticky, muestra cuántos registros hay, deja ver qué filtros están activos
 * y permite limpiarlos de golpe. El estado de vencimiento se lee con un chip
 * de urgencia, no sólo con la fecha.
 */
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { PlusCircle, Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { useAuth } from "@/contexts/AuthContext";
import {
  fetchCategorias,
  fetchProveedores,
  fetchSuscripcionesPage,
} from "@/services/subscriptionService";
import { usePaginationState } from "@/hooks/usePaginationState";
import { DataPagination } from "@/components/common/DataPagination";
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
} from "@/types/subscription";
import { EstadoSuscripcionBadge } from "@/components/servicios/EstadoBadge";
import { ServiciosPage } from "@/components/servicios/ServiciosPage";
import { ServiciosToolbar } from "@/components/servicios/ServiciosToolbar";
import { ServiciosVacio } from "@/components/servicios/ServiciosVacio";
import { FechaVencimiento } from "@/components/servicios/Vencimiento";
import {
  SERVICIOS_BUTTON_OUTLINE,
  SERVICIOS_SELECT_CONTENT,
  SERVICIOS_SELECT_ITEM,
  SERVICIOS_SELECT_TRIGGER,
} from "@/components/servicios/serviciosStyles";
import { cn } from "@/lib/utils";

const ESTADOS_FILTRO: Array<EstadoSuscripcion | "todos"> = [
  "todos",
  "activa",
  "proxima_vencer",
  "pendiente_renovacion",
  "vencida",
  "suspendida",
  "cancelada",
];

/** Estados que dependen de la fecha de vencimiento (se calculan en el cliente). */
const ESTADOS_DERIVADOS: EstadoSuscripcion[] = ["activa", "proxima_vencer", "vencida"];

const Suscripciones: React.FC = () => {
  const { canEdit } = useAuth();
  const [params, setParams] = useSearchParams();
  const hoy = hoyEnZona("America/Mexico_City");

  const estadoSolicitado = params.get("estado");
  const estado = ESTADOS_FILTRO.includes(estadoSolicitado as EstadoSuscripcion)
    ? (estadoSolicitado as EstadoSuscripcion)
    : "todos";
  const [categoriaId, setCategoriaId] = useState<string>("todas");
  const [proveedorId, setProveedorId] = useState<string>("todos");
  const [busqueda, setBusqueda] = useState("");
  const [debouncedBusqueda, setDebouncedBusqueda] = useState("");
  const { page, pageSize, setPage, setPageSize, resetPage } = usePaginationState({
    storageKey: "suscripciones_page_size",
  });

  useEffect(() => {
    const t = setTimeout(() => setDebouncedBusqueda(busqueda.trim()), 300);
    return () => clearTimeout(t);
  }, [busqueda]);

  useEffect(() => {
    resetPage();
  }, [debouncedBusqueda, estado, categoriaId, proveedorId, resetPage]);

  const { data: categorias } = useQuery({
    queryKey: ["subscriptionCategories"],
    queryFn: () => fetchCategorias(),
    staleTime: 10 * 60 * 1000,
  });
  const { data: proveedores } = useQuery({
    queryKey: ["subscriptionProviders"],
    queryFn: () => fetchProveedores(),
    staleTime: 10 * 60 * 1000,
  });

  const { data: pageResult, isLoading } = useQuery({
    queryKey: ["subscriptions", { estado, categoriaId, proveedorId, debouncedBusqueda, page, pageSize }],
    queryFn: () =>
      fetchSuscripcionesPage(
        {
          estado: ESTADOS_DERIVADOS.includes(estado as EstadoSuscripcion) ? "todos" : estado,
          categoriaId,
          proveedorId,
          busqueda: debouncedBusqueda,
        },
        { page, pageSize },
      ),
    staleTime: 5 * 60 * 1000,
  });

  const resultado = pageResult?.data ?? [];
  const totalCount = pageResult?.totalCount ?? 0;
  const totalPages = pageResult?.totalPages ?? 0;

  const suscripciones = useMemo(
    () =>
      (resultado ?? []).filter(
        (s) =>
          !ESTADOS_DERIVADOS.includes(estado as EstadoSuscripcion) ||
          derivarEstado(s, hoy) === estado,
      ),
    [resultado, estado, hoy],
  );

  const hayFiltros = estado !== "todos" || categoriaId !== "todas" || proveedorId !== "todos" || busqueda !== "";
  const total = totalCount;

  const limpiar = () => {
    setParams({}, { replace: true });
    setCategoriaId("todas");
    setProveedorId("todos");
    setBusqueda("");
  };

  const chips = useMemo(() => {
    const lista: Array<{ etiqueta: string; onQuitar: () => void }> = [];
    if (estado !== "todos") {
      lista.push({
        etiqueta: `Estado: ${ETIQUETAS_ESTADO[estado]}`,
        onQuitar: () => {
          const next = new URLSearchParams(params);
          next.delete("estado");
          setParams(next, { replace: true });
        },
      });
    }
    if (categoriaId !== "todas") {
      lista.push({
        etiqueta: `Categoría: ${categorias?.find((c) => c.id === categoriaId)?.nombre ?? "—"}`,
        onQuitar: () => setCategoriaId("todas"),
      });
    }
    if (proveedorId !== "todos") {
      lista.push({
        etiqueta: `Proveedor: ${proveedores?.find((p) => p.id === proveedorId)?.nombre ?? "—"}`,
        onQuitar: () => setProveedorId("todos"),
      });
    }
    if (busqueda !== "") {
      lista.push({ etiqueta: `Búsqueda: ${busqueda}`, onQuitar: () => setBusqueda("") });
    }
    return lista;
  }, [estado, categoriaId, proveedorId, busqueda, categorias, proveedores, params, setParams]);

  return (
    <ServiciosPage
      title="Suscripciones y servicios"
      description="Dominios, hosting, licencias, SaaS, cloud y demás servicios recurrentes."
      actions={
        canEdit && (
          <Button
            asChild
            size="sm"
            className="bg-indigo-600 hover:bg-indigo-500 text-white focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
          >
            <Link to="/servicios/suscripciones/nuevo">
              <PlusCircle className="mr-2 h-4 w-4" aria-hidden /> Nueva suscripción
            </Link>
          </Button>
        )
      }
    >
      <ServiciosToolbar
        busqueda={{
          valor: busqueda,
          onCambiar: setBusqueda,
          placeholder: "Buscar servicio…",
          etiqueta: "Buscar suscripciones",
        }}
        resultado={isLoading ? "Cargando…" : `${total} ${total === 1 ? "servicio" : "servicios"}`}
        hayFiltros={hayFiltros}
        onLimpiar={limpiar}
        chips={chips}
      >
        <Select
          value={estado}
          onValueChange={(v) => {
            const next = new URLSearchParams(params);
            if (v === "todos") next.delete("estado");
            else next.set("estado", v);
            setParams(next, { replace: true });
          }}
        >
          <SelectTrigger
            className={cn(SERVICIOS_SELECT_TRIGGER, "h-10 w-52")}
            aria-label="Filtrar por estado"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent className={SERVICIOS_SELECT_CONTENT}>
            {ESTADOS_FILTRO.map((e) => (
              <SelectItem key={e} value={e} className={SERVICIOS_SELECT_ITEM}>
                {e === "todos" ? "Todos los estados" : ETIQUETAS_ESTADO[e]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={categoriaId} onValueChange={setCategoriaId}>
          <SelectTrigger
            className={cn(SERVICIOS_SELECT_TRIGGER, "h-10 w-52")}
            aria-label="Filtrar por categoría"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent className={SERVICIOS_SELECT_CONTENT}>
            <SelectItem value="todas" className={SERVICIOS_SELECT_ITEM}>
              Todas las categorías
            </SelectItem>
            {(categorias ?? []).map((c) => (
              <SelectItem key={c.id} value={c.id} className={SERVICIOS_SELECT_ITEM}>
                {c.nombre}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={proveedorId} onValueChange={setProveedorId}>
          <SelectTrigger
            className={cn(SERVICIOS_SELECT_TRIGGER, "h-10 w-56")}
            aria-label="Filtrar por proveedor"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent className={SERVICIOS_SELECT_CONTENT}>
            <SelectItem value="todos" className={SERVICIOS_SELECT_ITEM}>
              Todos los proveedores
            </SelectItem>
            {(proveedores ?? []).map((p) => (
              <SelectItem key={p.id} value={p.id} className={SERVICIOS_SELECT_ITEM}>
                {p.nombre}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </ServiciosToolbar>

      <section
        aria-label="Catálogo de suscripciones"
        className="overflow-hidden rounded-xl border border-white/[0.06] bg-[#131722]"
      >
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : total === 0 ? (
          <ServiciosVacio
            icon={Repeat}
            titulo={
              hayFiltros
                ? "Ningún servicio coincide con los filtros"
                : "Todavía no hay suscripciones registradas"
            }
            descripcion={
              hayFiltros
                ? "Prueba a quitar algún filtro para ver el resto del catálogo."
                : "Registra dominios, licencias, hosting y SaaS para controlar sus vencimientos y su gasto."
            }
            accion={
              hayFiltros ? (
                <Button
                  variant="outline"
                  size="sm"
                  className={SERVICIOS_BUTTON_OUTLINE}
                  onClick={limpiar}
                >
                  Limpiar filtros
                </Button>
              ) : (
                canEdit && (
                  <Button
                    asChild
                    size="sm"
                    className="bg-indigo-600 hover:bg-indigo-500 text-white focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
                  >
                    <Link to="/servicios/suscripciones/nuevo">Registrar suscripción</Link>
                  </Button>
                )
              )
            }
          />
        ) : (
          <>
            {/* Escritorio: tabla densa */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Servicio</TableHead>
                    <TableHead>Categoría</TableHead>
                    <TableHead className="text-right">Importe</TableHead>
                    <TableHead>Próximo vencimiento</TableHead>
                    <TableHead>Estado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {suscripciones.map((s) => {
                    const cat = Array.isArray(s.subscription_categories)
                      ? s.subscription_categories[0]
                      : s.subscription_categories;
                    const prov = Array.isArray(s.subscription_providers)
                      ? s.subscription_providers[0]
                      : s.subscription_providers;
                    const importeMes = gastoMensualEquivalente(s);
                    return (
                      <TableRow key={s.id} className="border-white/[0.06] hover:bg-white/[0.04]">
                        <TableCell>
                          <Link
                            to={`/servicios/suscripciones/${s.id}`}
                            className="font-medium text-indigo-400 hover:text-indigo-300 hover:underline"
                          >
                            {s.nombre}
                          </Link>
                          <div className="text-xs text-muted-foreground">
                            {prov?.nombre ?? "Sin proveedor"}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm">{cat?.nombre ?? "—"}</TableCell>
                        <TableCell className="text-right">
                          <span className="block font-medium tabular-nums">
                            {formatearMoneda(importeMes, s.moneda)}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            al mes · {ETIQUETAS_PERIODICIDAD[s.periodicidad]}
                          </span>
                        </TableCell>
                        <TableCell>
                          <FechaVencimiento
                            hoy={hoy}
                            fecha={s.proximo_cargo || s.fecha_proxima_renovacion || s.fecha_vencimiento}
                          />
                        </TableCell>
                        <TableCell>
                          <EstadoSuscripcionBadge
                            estado={derivarEstado(s, hoy)}
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {/* Móvil: tarjetas */}
            <ul className="divide-y md:hidden">
              {suscripciones.map((s) => {
                const prov = Array.isArray(s.subscription_providers)
                  ? s.subscription_providers[0]
                  : s.subscription_providers;
                const importeMes = gastoMensualEquivalente(s);
                return (
                  <li key={s.id}>
                    <Link
                      to={`/servicios/suscripciones/${s.id}`}
                      className="block px-4 py-3 transition-colors hover:bg-white/[0.04]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{s.nombre}</p>
                          <p className="type-meta truncate">
                            {prov?.nombre ?? "Sin proveedor"} ·{" "}
                            {ETIQUETAS_PERIODICIDAD[s.periodicidad]}
                          </p>
                        </div>
                        <EstadoSuscripcionBadge estado={derivarEstado(s, hoy)} />
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold tabular-nums">
                          {formatearMoneda(importeMes, s.moneda)} / mes
                        </span>
                        <FechaVencimiento
                          hoy={hoy}
                          fecha={
                            s.proximo_cargo || s.fecha_proxima_renovacion || s.fecha_vencimiento
                          }
                        />
                      </div>
                    </Link>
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

export default Suscripciones;
