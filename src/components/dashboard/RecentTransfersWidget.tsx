import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { ArrowRight, ArrowRightLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import TransferStatusBadge from "@/components/transfers/TransferStatusBadge";
import { transferStatsService } from "@/services/transferStatsService";

export function RecentTransfersWidget() {
  const { data = [], isLoading } = useQuery({
    queryKey: ["recentTransfers"],
    queryFn: () => transferStatsService.fetchRecentTransfers(8),
    refetchInterval: 60000,
  });

  return (
    <div className="instrument-panel overflow-hidden">
      <div className="flex items-center justify-between p-5 pb-3">
        <div>
          <h3 className="text-sm font-semibold">Transferencias recientes</h3>
          <p className="text-xs text-muted-foreground mt-0.5">Movimientos entre unidades</p>
        </div>
        <Button asChild variant="ghost" size="sm" className="shrink-0">
          <Link to="/inventory/transfers">
            Ver historial
            <ArrowRight className="ml-1 h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>
      <div className="divide-y divide-border/60 border-t border-border/60">
        {isLoading ? (
          <div className="p-4 space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        ) : data.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            Aún no hay transferencias registradas.
          </p>
        ) : (
          data.map((transfer) => (
            <Link
              key={transfer.id}
              to={`/inventory/transfers/${transfer.id}`}
              className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-muted/40 transition-colors"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <ArrowRightLeft className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate text-sm font-medium">{transfer.asset_description}</span>
                </div>
                <p className="truncate text-xs text-muted-foreground mt-0.5">
                  {transfer.from_business_unit_name} → {transfer.to_business_unit_name} ·{" "}
                  {format(new Date(transfer.request_date), "dd MMM, HH:mm", { locale: es })}
                </p>
              </div>
              <TransferStatusBadge status={transfer.status} />
            </Link>
          ))
        )}
      </div>
    </div>
  );
}

export default RecentTransfersWidget;
