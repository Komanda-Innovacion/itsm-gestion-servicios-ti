import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { AcuerdoDetail } from "@/components/acuerdos/AcuerdoDetail";
import { acuerdoService } from "@/services/acuerdoService";
import { useDetalleUbicacion } from "@/contexts/LocationContext";
import { GESTION_EMPTY, GESTION_SURFACE } from "@/components/gestion/gestionStyles";
import { Button } from "@/components/ui/button";
import { GESTION_BUTTON_OUTLINE } from "@/components/gestion/gestionStyles";
import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export default function AcuerdosDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const {
    data: acuerdo,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["acuerdo", id],
    queryFn: () => acuerdoService.fetchById(id!),
    enabled: !!id,
  });

  useDetalleUbicacion(
    acuerdo
      ? {
          etiqueta: acuerdo.folio || acuerdo.titulo,
          copiar: acuerdo.folio || acuerdo.id,
        }
      : null,
  );

  if (isLoading) {
    return (
      <div className={cn(GESTION_SURFACE, "space-y-4")}>
        <Skeleton className="h-8 w-48 bg-white/[0.04]" />
        <Skeleton className="h-52 rounded-2xl bg-white/[0.04]" />
        <Skeleton className="h-32 rounded-2xl bg-white/[0.04]" />
      </div>
    );
  }

  if (error || !acuerdo) {
    return (
      <div className={GESTION_SURFACE}>
        <div className={GESTION_EMPTY}>
          <AlertCircle className="h-8 w-8 text-rose-400" />
          <p className="text-sm font-medium text-slate-200">Acuerdo no encontrado</p>
          <p className="text-xs text-slate-400">
            El acuerdo que buscas no existe o fue eliminado
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/gestion/acuerdos")}
            className={cn(GESTION_BUTTON_OUTLINE, "mt-2")}
          >
            Volver
          </Button>
        </div>
      </div>
    );
  }

  return <AcuerdoDetail acuerdo={acuerdo} />;
}
