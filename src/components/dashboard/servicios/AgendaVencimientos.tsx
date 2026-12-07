/**
 * Agenda de atención: qué servicios exigen una decisión hoy.
 *
 * Sustituye a la lista cronológica de "próximos vencimientos" por una cola
 * priorizada por urgencia (vencido → 7 días → 30 días), que es como el
 * responsable de servicios lee la cola de trabajo.
 */
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatearMoneda } from "@/services/subscriptionLogic";
import type { EstadisticasSuscripciones } from "@/services/subscriptionStatsService";
import { VencimientoChip, diasRestantes } from "@/components/servicios/Vencimiento";
import { ServiciosVacio } from "@/components/servicios/ServiciosVacio";

export const AgendaVencimientos = ({
  proximos,
  cargando,
  hoy,
}: {
  proximos: EstadisticasSuscripciones["proximosPagos"];
  cargando: boolean;
  hoy: string;
}) => {
  const pendientes = useMemo(
    () =>
      (proximos ?? [])
        .map((p) => ({ ...p, dias: diasRestantes(hoy, p.fecha) }))
        .filter((p) => p.dias !== null && p.dias <= 30)
        .sort((a, b) => (a.dias ?? 0) - (b.dias ?? 0)),
    [proximos, hoy],
  );

  return (
    <section
      aria-label="Servicios que requieren atención"
      className="flex flex-col overflow-hidden rounded-xl border bg-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold">Requiere atención</h2>
          {!cargando && pendientes.length > 0 && (
            <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-semibold tabular-nums text-destructive">
              {pendientes.length}
            </span>
          )}
        </div>
        <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
          <Link to="/servicios/vencimientos">
            Ver vencimientos
            <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
          </Link>
        </Button>
      </header>

      {cargando ? (
        <div className="space-y-2 p-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </div>
      ) : pendientes.length === 0 ? (
        <ServiciosVacio
          icon={CheckCircle2}
          titulo="Nada vence en los próximos 30 días"
          descripcion="No hay servicios vencidos ni próximos a vencer. Revisa la agenda completa para ver los próximos 90 días."
          accion={
            <Button asChild variant="outline" size="sm">
              <Link to="/servicios/vencimientos">Abrir agenda de vencimientos</Link>
            </Button>
          }
          className="py-10"
        />
      ) : (
        <ul className="divide-y">
          {pendientes.map((p) => (
            <li key={p.id}>
              <Link
                to={`/servicios/suscripciones/${p.id}`}
                className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{p.nombre}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                    {p.fecha
                      ? format(new Date(`${p.fecha}T12:00:00`), "d 'de' MMMM, yyyy", { locale: es })
                      : "Sin fecha"}
                  </p>
                </div>
                <span className="hidden whitespace-nowrap text-sm font-semibold tabular-nums sm:block">
                  {formatearMoneda(p.importe, p.moneda)}
                </span>
                <VencimientoChip hoy={hoy} fecha={p.fecha} variante="completo" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
