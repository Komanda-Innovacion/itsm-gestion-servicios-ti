import { CumplimientoMinutasDashboard } from "@/components/acuerdos/CumplimientoMinutasDashboard";
import { GESTION_SURFACE } from "@/components/gestion/gestionStyles";

export default function AcuerdosCumplimientoMinutas() {
  return (
    <div className={GESTION_SURFACE}>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
          Cumplimiento por Minuta
        </h1>
        <p className="mt-0.5 text-xs text-slate-400">
          Indicadores de cumplimiento de acuerdos agrupados por minuta de origen
        </p>
      </div>
      <CumplimientoMinutasDashboard />
    </div>
  );
}
