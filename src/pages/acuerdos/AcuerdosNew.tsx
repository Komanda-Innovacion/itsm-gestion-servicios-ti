import { useNavigate, useLocation } from "react-router-dom";
import { AcuerdoForm } from "@/components/acuerdos/AcuerdoForm";
import { useState } from "react";

interface LocationState {
  origen?: string;
  origen_id?: string;
  titulo_sugerido?: string;
}

export default function AcuerdosNewPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as LocationState | null;
  const [open, setOpen] = useState(true);

  const handleClose = () => {
    setOpen(false);
    navigate("/gestion/acuerdos", { replace: true });
  };

  const defaultValues = state?.origen
    ? {
        origen: state.origen as any,
        origen_id: state.origen_id || null,
        titulo: state.titulo_sugerido || "",
      }
    : undefined;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Nuevo Acuerdo</h1>
        <p className="text-muted-foreground">
          {state?.origen === "minuta"
            ? "Generar acuerdo desde minuta — el origen se registrará automáticamente"
            : "Registrar un nuevo compromiso"}
        </p>
      </div>
      <AcuerdoForm
        open={open}
        onOpenChange={handleClose}
        onSuccess={() => navigate("/gestion/acuerdos")}
        defaultValues={defaultValues}
      />
    </div>
  );
}
