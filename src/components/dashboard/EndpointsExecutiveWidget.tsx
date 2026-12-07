import { Link } from "react-router-dom";
import { Monitor, ArrowRight } from "lucide-react";
import { useExtendedKpis } from "@/hooks/useEndpointAnalytics";
import { Skeleton } from "@/components/ui/skeleton";

/** Indicadores ejecutivos de endpoints para el Dashboard general (§10).
 *  Visible para todos los roles; el detalle técnico vive en Gestión de Endpoints.
 *  Reutiliza el mismo hook/cache que /endpoints (sin queries duplicadas). */
export default function EndpointsExecutiveWidget() {
  const { data: k, isLoading } = useExtendedKpis();

  if (isLoading || !k) {
    return <div className="instrument-panel h-28 animate-pulse" aria-label="Cargando endpoints" />;
  }

  const items = [
    { label: "Cobertura", value: k.coveragePct == null ? "—" : `${k.coveragePct}%` },
    { label: "Cumplimiento", value: k.compliancePct == null ? "—" : `${k.compliancePct}%` },
    { label: "Sin comunicación", value: k.stale + k.offline + k.neverSeen },
    { label: "Críticas", value: k.criticalUpdates },
    { label: "Alertas abiertas", value: k.openAlerts },
  ];

  return (
    <div className="instrument-panel overflow-hidden">
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4">
          <div className="shrink-0 rounded-xl bg-sky-500/10 p-2.5">
            <Monitor className="h-5 w-5 text-sky-500" aria-hidden />
          </div>
          <div>
            <h3 className="text-sm font-semibold">Endpoints</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {k.total} agentes activos
              {k.coveragePct != null ? ` · ${k.coveragePct}% del inventario` : ""}
            </p>
            <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
              {items.map((i) => (
                <div key={i.label} className="flex items-baseline gap-1.5">
                  <dt className="text-xs text-muted-foreground">{i.label}:</dt>
                  <dd className="text-sm font-bold tabular-nums">{i.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <Link
          to="/endpoints"
          className="inline-flex shrink-0 items-center gap-2 rounded-md bg-sky-600 px-3 py-2 text-sm font-medium text-white hover:bg-sky-600/90"
        >
          Ver endpoints <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>
    </div>
  );
}

export function EndpointsExecutiveSkeleton() {
  return <Skeleton className="h-28 w-full" />;
}
