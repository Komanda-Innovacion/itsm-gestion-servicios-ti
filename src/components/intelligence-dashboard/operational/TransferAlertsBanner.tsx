import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, CheckCircle2 } from "lucide-react";
import { transferStatsService } from "@/services/transferStatsService";
import { cn } from "@/lib/utils";

/** Resumen de aprobaciones pendientes de transferencias. */
export function TransferAlertsBanner() {
  const { data, isLoading } = useQuery({
    queryKey: ["transferAlerts"],
    queryFn: () => transferStatsService.fetchDashboardAlerts(),
    refetchInterval: 60000,
  });

  if (isLoading) {
    return <div className="ki-card h-[68px] animate-pulse" aria-hidden="true" />;
  }

  const escaladas = data?.critical_escalated_count ?? 0;
  const pendientes = data?.pending_count ?? 0;
  const vencidas = data?.critical_overdue_count ?? 0;
  const hayAlertas = escaladas + pendientes > 0;
  const etiquetaEscaladas = escaladas === 1 ? "escalada" : "escaladas";
  const etiquetaVencidas = vencidas === 1 ? "crítica" : "críticas";

  return (
    <article className="ki-card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <div className="flex min-w-0 items-start gap-3">
        {hayAlertas ? (
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
        )}
        <div className="min-w-0">
          <h3 className="text-sm font-medium text-slate-200">Aprobaciones de transferencias</h3>
          {hayAlertas ? (
            <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
              <span className="font-medium text-red-300">{escaladas}</span> {etiquetaEscaladas}
              <span aria-hidden="true"> · </span>
              <span className="font-medium text-slate-200">{pendientes}</span> en espera
              <span aria-hidden="true"> · </span>
              <span className={cn("font-medium", vencidas > 0 ? "text-amber-200" : "text-slate-200")}>
                {vencidas}
              </span>{" "}
              {etiquetaVencidas} &gt;24h
            </p>
          ) : (
            <p className="mt-0.5 text-xs text-slate-400">Sin pendientes, todo al corriente.</p>
          )}
        </div>
      </div>
      <Link
        to="/inventory/transfers/pending"
        className="ki-focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-indigo-200 transition-colors hover:bg-white/[0.05] hover:text-indigo-100"
      >
        Revisar
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </article>
  );
}
