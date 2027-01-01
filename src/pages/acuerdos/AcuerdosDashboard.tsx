import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { AcuerdoDashboard } from "@/components/acuerdos/AcuerdoDashboard";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  GESTION_BUTTON_OUTLINE,
  GESTION_SURFACE,
} from "@/components/gestion/gestionStyles";

export default function AcuerdosDashboardPage() {
  const queryClient = useQueryClient();
  const isFetching = useIsFetching({ queryKey: ["acuerdos-dashboard"] }) > 0;

  const handleRefresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["acuerdos-dashboard"] });
  };

  return (
    <div className={GESTION_SURFACE}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
            Dashboard de Acuerdos
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Indicadores ejecutivos y operativos de cumplimiento
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleRefresh}
          disabled={isFetching}
          className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
        >
          <RefreshCw className={cn("h-3.5 w-3.5", isFetching && "animate-spin")} />
          Actualizar
        </Button>
      </div>
      <AcuerdoDashboard />
    </div>
  );
}
