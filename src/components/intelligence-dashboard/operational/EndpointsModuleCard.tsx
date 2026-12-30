import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { useExtendedKpis } from "@/hooks/useEndpointAnalytics";
import { KpiCard } from "../KpiCard";
import { formatearEntero, formatearPorcentaje } from "../intelligenceFormat";

/** Tarjeta de endpoints con el mismo contrato de datos de `EndpointsExecutiveWidget`. */
export function EndpointsModuleCard() {
  const { data: k, isLoading } = useExtendedKpis();
  const sinDatos = !isLoading && !k;

  return (
    <KpiCard
      label="Endpoints"
      value={k ? formatearEntero(k.total) : "—"}
      suffix={k ? "agentes" : undefined}
      subline={
        k
          ? `Cobertura ${formatearPorcentaje(k.coveragePct)} · Cumplimiento ${formatearPorcentaje(k.compliancePct)}`
          : sinDatos
            ? "Sin datos de endpoints"
            : "—"
      }
      tooltipLabel="Explicar endpoints"
      tooltip={
        <>
          <p className="font-medium text-slate-100">Endpoints</p>
          <p>
            Agentes activos registrados en el inventario de endpoints y su nivel de cobertura y
            cumplimiento.
          </p>
          {k && (
            <p>
              Sin comunicación: {formatearEntero(k.stale + k.offline + k.neverSeen)} · Alertas
              abiertas: {formatearEntero(k.openAlerts)} · Actualizaciones críticas:{" "}
              {formatearEntero(k.criticalUpdates)}.
            </p>
          )}
          <p className="text-slate-400">Este indicador no aplica los filtros de experiencia.</p>
        </>
      }
      isLoading={isLoading}
      error={sinDatos}
      action={
        <Link
          to="/endpoints"
          className="ki-focus-ring inline-flex items-center gap-0.5 rounded px-1 text-[11px] font-medium text-indigo-300 transition-colors hover:text-indigo-200"
        >
          Ver
          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      }
    />
  );
}
