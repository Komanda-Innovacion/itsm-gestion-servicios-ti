import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, Clock, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { transferStatsService } from "@/services/transferStatsService";
import { cn } from "@/lib/utils";

export function TransferAlertsWidget() {
  const { data, isLoading } = useQuery({
    queryKey: ["transferAlerts"],
    queryFn: () => transferStatsService.fetchDashboardAlerts(),
    refetchInterval: 60000,
  });

  if (isLoading) {
    return <div className="instrument-panel h-[120px] animate-pulse" />;
  }

  const total = (data?.pending_count ?? 0) + (data?.critical_escalated_count ?? 0);
  const hasAlerts = total > 0;

  return (
    <div className="instrument-panel overflow-hidden">
      <div className="flex items-start justify-between gap-4 p-5">
        <div className="flex items-start gap-4">
          <div
            className={cn(
              "p-2.5 rounded-xl shrink-0",
              hasAlerts ? "bg-red-500/10" : "bg-emerald-500/10",
            )}
          >
            {hasAlerts ? (
              <AlertTriangle
                className={cn("h-5 w-5", hasAlerts ? "text-red-600" : "text-emerald-600")}
              />
            ) : (
              <Clock className="h-5 w-5 text-emerald-600" />
            )}
          </div>
          <div>
            <h3 className="text-sm font-semibold">Aprobaciones de transferencias</h3>
            <p className="text-xs text-muted-foreground mt-1">
              {hasAlerts ? (
                <>
                  <span className="font-semibold text-red-600">
                    {data!.critical_escalated_count}
                  </span>{" "}
                  escaladas ·<span className="font-semibold"> {data!.pending_count}</span> en espera
                  ·{" "}
                  <span className="font-semibold text-amber-600">
                    {data!.critical_overdue_count}
                  </span>{" "}
                  críticas {">"}24h
                </>
              ) : (
                "Sin pendientes. Todo está al corriente."
              )}
            </p>
          </div>
        </div>
        <Button asChild variant="ghost" size="sm" className="shrink-0">
          <Link to="/inventory/transfers/pending">
            Ver
            <ArrowRight className="ml-1 h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>
    </div>
  );
}

export function PendingTransfersMiniWidget() {
  const { data, isLoading } = useQuery({
    queryKey: ["transferAlertsMini"],
    queryFn: () => transferStatsService.fetchDashboardAlerts(),
    refetchInterval: 60000,
  });

  if (isLoading) {
    return <div className="instrument-panel h-[90px] animate-pulse" />;
  }

  const pending = data?.pending_count ?? 0;
  const escalated = data?.critical_escalated_count ?? 0;

  return (
    <div className="instrument-panel p-5 flex items-center justify-between gap-4">
      <div className="flex items-start gap-3">
        <div
          className={cn("p-2 rounded-lg shrink-0", escalated > 0 ? "bg-red-500/10" : "bg-muted/50")}
        >
          <Inbox
            className={cn("h-4 w-4", escalated > 0 ? "text-red-600" : "text-muted-foreground")}
          />
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Aprobaciones pendientes</p>
          <p className="instrument-value text-2xl">{pending}</p>
        </div>
      </div>
      <Button asChild variant="ghost" size="sm">
        <Link to="/inventory/transfers/pending">Aprobar</Link>
      </Button>
    </div>
  );
}

export default TransferAlertsWidget;
