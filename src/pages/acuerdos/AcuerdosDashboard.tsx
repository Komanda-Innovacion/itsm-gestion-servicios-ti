import { AcuerdoDashboard } from "@/components/acuerdos/AcuerdoDashboard";
import { GESTION_SURFACE } from "@/components/gestion/gestionStyles";

export default function AcuerdosDashboardPage() {
  return (
    <div className={GESTION_SURFACE}>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
          Dashboard de Acuerdos
        </h1>
        <p className="mt-0.5 text-xs text-slate-400">
          Indicadores y métricas de cumplimiento
        </p>
      </div>
      <AcuerdoDashboard />
    </div>
  );
}
