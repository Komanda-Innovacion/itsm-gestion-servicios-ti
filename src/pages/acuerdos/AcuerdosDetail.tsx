import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AcuerdoDetail } from "@/components/acuerdos/AcuerdoDetail";
import { acuerdoService } from "@/services/acuerdoService";
import { useDetalleUbicacion } from "@/contexts/LocationContext";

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
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Card>
          <CardContent className="p-6">
            <Skeleton className="h-6 w-64 mb-4" />
            <Skeleton className="h-4 w-full mb-2" />
            <Skeleton className="h-4 w-3/4" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error || !acuerdo) {
    return (
      <div className="text-center py-12">
        <h2 className="type-section-title">Acuerdo no encontrado</h2>
        <p className="text-muted-foreground">El acuerdo que buscas no existe o fue eliminado</p>
      </div>
    );
  }

  return <AcuerdoDetail acuerdo={acuerdo} />;
}
