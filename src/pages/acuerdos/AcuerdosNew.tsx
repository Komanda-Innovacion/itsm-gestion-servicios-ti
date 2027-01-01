import { useNavigate, useLocation } from "react-router-dom";
import { AcuerdoForm } from "@/components/acuerdos/AcuerdoForm";
import { useState } from "react";
import { GESTION_SURFACE } from "@/components/gestion/gestionStyles";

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
    <div className={GESTION_SURFACE}>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-50">Nuevo Acuerdo</h1>
        <p className="mt-0.5 text-xs text-slate-400">
          {state?.origen === "minuta"
            ? "Acuerdo vinculado a una minuta de origen"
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
