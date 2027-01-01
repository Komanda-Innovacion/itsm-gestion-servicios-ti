/**
 * Resumen del portafolio de servicios (dashboard).
 *
 * Una sola banda segmentada en lugar de nueve tarjetas iguales: el estado del
 * portafolio se lee de un vistazo y cada segmento es un atajo al catálogo ya
 * filtrado. La elevación es sólo borde (nunca borde + sombra).
 */
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { formatearMoneda } from "@/services/subscriptionLogic";
import type { EstadisticasSuscripciones } from "@/services/subscriptionStatsService";
import { PUNTO } from "@/components/servicios/servicios-tokens";

interface Segmento {
  etiqueta: string;
  valor: number | undefined;
  punto: string;
  to: string;
}

export const ServiciosResumen = ({
  stats,
  cargando,
}: {
  stats: EstadisticasSuscripciones | undefined;
  cargando: boolean;
}) => {
  if (cargando || !stats) {
    return <Skeleton className="h-28 w-full rounded-xl" />;
  }

  const segmentos: Segmento[] = [
    {
      etiqueta: "Servicios registrados",
      valor: stats.total,
      punto: PUNTO.neutro,
      to: "/servicios/suscripciones",
    },
    {
      etiqueta: "Activos",
      valor: stats.activas,
      punto: PUNTO.ok,
      to: "/servicios/suscripciones?estado=activa",
    },
    {
      etiqueta: "Próximos a vencer",
      valor: stats.proximasVencer,
      punto: PUNTO.aviso,
      to: "/servicios/suscripciones?estado=proxima_vencer",
    },
    {
      etiqueta: "Vencidos",
      valor: stats.vencidas,
      punto: PUNTO.peligro,
      to: "/servicios/suscripciones?estado=vencida",
    },
  ];

  return (
    <div className="space-y-3">
      <div className="grid gap-px overflow-hidden rounded-xl border border-white/[0.06] bg-white/[0.08] sm:grid-cols-2 lg:grid-cols-6">
        {segmentos.map((s) => (
          <Link
            key={s.etiqueta}
            to={s.to}
            className="group bg-[#131722] px-4 py-3.5 transition-colors hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 focus-visible:ring-offset-2 focus-visible:ring-offset-[#131722]"
          >
            <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", s.punto)} aria-hidden />
              {s.etiqueta}
            </span>
            <span className="mt-1.5 flex items-baseline gap-1.5">
              <span className="text-xl font-semibold tabular-nums leading-none">{s.valor}</span>
              <ArrowUpRight
                className="h-3.5 w-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                aria-hidden
              />
            </span>
          </Link>
        ))}

        <div className="bg-[#131722] px-4 py-3.5 sm:col-span-2 lg:col-span-2">
          <span className="text-xs font-medium text-muted-foreground">
            Gasto mensual equivalente
          </span>
          <span className="mt-1.5 block text-xl font-semibold leading-none tabular-nums">
            {formatearMoneda(stats.gastoMensual, "MXN")}
          </span>
          <span className="mt-1.5 block text-xs text-muted-foreground tabular-nums">
            Compromiso anual {formatearMoneda(stats.gastoAnual, "MXN")}
          </span>
        </div>
      </div>

      <ul className="flex flex-wrap items-center gap-x-5 gap-y-1.5 px-1 text-xs text-muted-foreground">
        <li>
          Pendientes de renovación:{" "}
          <span className="font-medium tabular-nums text-slate-100">
            {stats.pendientesRenovacion}
          </span>
        </li>
        <li>
          Suspendidos:{" "}
          <span className="font-medium tabular-nums text-slate-100">{stats.suspendidas}</span>
        </li>
        <li>
          Cancelados:{" "}
          <span className="font-medium tabular-nums text-slate-100">{stats.canceladas}</span>
        </li>
        <li>
          Notificaciones pendientes:{" "}
          <span className="font-medium tabular-nums text-slate-100">
            {stats.notificacionesPendientes}
          </span>
        </li>
        <li className="flex items-center gap-1.5">
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              stats.notificacionesFallidas > 0 ? PUNTO.peligro : PUNTO.neutro,
            )}
            aria-hidden
          />
          Notificaciones fallidas:{" "}
          <span
            className={cn(
              "font-medium tabular-nums",
              stats.notificacionesFallidas > 0 ? "text-rose-300" : "text-slate-100",
            )}
          >
            {stats.notificacionesFallidas}
          </span>
        </li>
      </ul>
    </div>
  );
};

/** Aviso de fallos de notificación: sólo aparece cuando hay algo que reintentar. */
export const AvisoNotificaciones = ({
  fallidas,
  pendientes,
}: {
  fallidas: number;
  pendientes: number;
}) => {
  if (fallidas === 0 && pendientes === 0) return null;
  const critico = fallidas > 0;
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3",
        critico
          ? "border-rose-500/20 bg-rose-500/10"
          : "border-amber-500/20 bg-amber-500/10",
      )}
    >
      <p className="type-body">
        {critico ? (
          <>
            <span className="font-medium text-rose-300">
              {fallidas} {fallidas === 1 ? "notificación fallida" : "notificaciones fallidas"}
            </span>
            {pendientes > 0 && <> y {pendientes} en cola</>} esperan atención en el centro de
            notificaciones.
          </>
        ) : (
          <>
            <span className="font-medium text-amber-300">
              {pendientes} {pendientes === 1 ? "aviso pendiente" : "avisos pendientes"}
            </span>{" "}
            de envío.
          </>
        )}
      </p>
      <Link
        to="/servicios/notificaciones"
        className="text-sm font-medium text-indigo-400 hover:text-indigo-300 hover:underline"
      >
        Ir al centro de notificaciones
      </Link>
    </div>
  );
};
