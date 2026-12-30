import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { ArrowRight, ArrowRightLeft } from "lucide-react";
import { transferStatsService } from "@/services/transferStatsService";
import { TRANSFER_STATUS_LABELS, type TransferStatus } from "@/types/transfers";
import { cn } from "@/lib/utils";
import { InfoTooltip } from "../InfoTooltip";

const ESTILO_ESTADO: Record<TransferStatus, string> = {
  SOLICITADA: "bg-white/[0.07] text-slate-300",
  PENDIENTE_APROBACION: "bg-amber-400/10 text-amber-200",
  APROBADA: "bg-emerald-400/10 text-emerald-200",
  RECHAZADA: "bg-red-400/10 text-red-200",
  EN_TRANSITO: "bg-[#6366F1]/15 text-indigo-200",
  COMPLETADA: "bg-emerald-400/10 text-emerald-200",
  CANCELADA: "bg-white/[0.04] text-slate-400",
  ESCALADA: "bg-red-500/15 text-red-200",
};

function fechaCorta(iso: string): string {
  try {
    return format(new Date(iso), "d MMM", { locale: es });
  } catch {
    return iso;
  }
}

export function RecentTransfersCard({ className }: { className?: string }) {
  const { data = [], isLoading } = useQuery({
    queryKey: ["recentTransfers"],
    queryFn: () => transferStatsService.fetchRecentTransfers(8),
    refetchInterval: 60000,
  });
  const visibles = data.slice(0, 5);

  return (
    <article className={cn("ki-card flex min-w-0 flex-col p-5", className)}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1.5">
          <h3 className="text-sm font-medium text-slate-200">Transferencias recientes</h3>
          <InfoTooltip label="Explicar transferencias recientes">
            <p className="font-medium text-slate-100">Transferencias recientes</p>
            <p>Últimos movimientos de activos entre unidades de negocio.</p>
          </InfoTooltip>
        </div>
        <Link
          to="/inventory/transfers"
          className="ki-focus-ring inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-indigo-200 transition-colors hover:bg-white/[0.05] hover:text-indigo-100"
        >
          Historial
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>

      {isLoading ? (
        <div className="mt-4 space-y-4" aria-hidden="true">
          {[1, 2, 3, 4].map((indice) => (
            <div key={indice} className="flex items-center gap-3">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-3.5 w-4/5 animate-pulse rounded bg-white/[0.06]" />
                <div className="h-3 w-3/5 animate-pulse rounded bg-white/[0.04]" />
              </div>
              <div className="h-5 w-16 animate-pulse rounded-full bg-white/[0.05]" />
            </div>
          ))}
        </div>
      ) : visibles.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-10 text-center">
          <ArrowRightLeft className="h-5 w-5 text-slate-500" aria-hidden="true" />
          <p className="text-sm text-slate-300">Sin transferencias recientes</p>
        </div>
      ) : (
        <ul className="-mx-1 mt-2 flex-1 divide-y divide-white/[0.05]">
          {visibles.map((transferencia) => (
            <li key={transferencia.id}>
              <Link
                to={`/inventory/transfers/${transferencia.id}`}
                className="ki-focus-ring -mx-1 flex items-center justify-between gap-3 rounded-lg px-1 py-3 transition-colors hover:bg-white/[0.03]"
              >
                <div className="min-w-0">
                  <p
                    className="truncate text-[13px] font-medium text-slate-100"
                    title={transferencia.asset_description}
                  >
                    {transferencia.asset_description}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-400 tabular-nums">
                    {transferencia.from_business_unit_name}
                    <span aria-hidden="true"> → </span>
                    {transferencia.to_business_unit_name}
                    <span aria-hidden="true"> · </span>
                    {fechaCorta(transferencia.request_date)}
                  </p>
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium",
                    ESTILO_ESTADO[transferencia.status] ?? "bg-white/[0.06] text-slate-300",
                  )}
                >
                  {TRANSFER_STATUS_LABELS[transferencia.status] ?? transferencia.status}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
