import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { AcuerdoForm } from "@/components/acuerdos/AcuerdoForm";
import { acuerdoService } from "@/services/acuerdoService";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  GESTION_EMPTY,
  GESTION_SURFACE,
} from "@/components/gestion/gestionStyles";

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
      <div className={cn(GESTION_SURFACE, "space-y-4")}>
        <Skeleton className="h-8 w-48 bg-white/[0.04]" />
        <Skeleton className="h-64 rounded-2xl bg-white/[0.04]" />
      </div>
    );
  }

  if (!acuerdo) {
    return (
      <div className={GESTION_SURFACE}>
        <div className={GESTION_EMPTY}>
          <p className="text-sm font-medium text-slate-200">Acuerdo no encontrado</p>
        </div>
      </div>
    );
  }

  return (
    <div className={GESTION_SURFACE}>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-50">Editar Acuerdo</h1>
        <p className="mt-0.5 text-xs text-slate-400">
          <span className="tabular-nums">{acuerdo.folio}</span> · {acuerdo.titulo}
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
