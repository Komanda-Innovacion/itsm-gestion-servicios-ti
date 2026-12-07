import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { AcuerdoForm } from "@/components/acuerdos/AcuerdoForm";
import { acuerdoService } from "@/services/acuerdoService";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function AcuerdosEditPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [open, setOpen] = useState(true);

  const { data: acuerdo, isLoading } = useQuery({
    queryKey: ["acuerdo", id],
    queryFn: () => acuerdoService.fetchById(id!),
    enabled: !!id,
  });

  const handleClose = () => {
    setOpen(false);
    navigate("/gestion/acuerdos");
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Card>
          <CardContent className="p-6">
            <Skeleton className="h-64 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!acuerdo) {
    return <div className="text-center py-12 text-muted-foreground">Acuerdo no encontrado</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Editar Acuerdo</h1>
        <p className="text-muted-foreground">
          {acuerdo.folio} — {acuerdo.titulo}
        </p>
      </div>
      <AcuerdoForm
        open={open}
        onOpenChange={handleClose}
        editId={id}
        onSuccess={() => navigate("/gestion/acuerdos")}
        defaultValues={{
          titulo: acuerdo.titulo,
          descripcion: acuerdo.descripcion || "",
          responsable_principal: acuerdo.responsable_principal || "",
          area: acuerdo.area || "",
          prioridad: acuerdo.prioridad,
          origen: acuerdo.origen,
          fecha_compromiso: acuerdo.fecha_compromiso ? acuerdo.fecha_compromiso.split("T")[0] : "",
          observaciones: acuerdo.observaciones || "",
          proyecto: acuerdo.proyecto || "",
          unidad_negocio_id: acuerdo.unidad_negocio_id || "",
          participantes: (acuerdo.participantes || []).map((p) => p.user_id),
        }}
      />
    </div>
  );
}
