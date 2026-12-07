import { CumplimientoMinutasDashboard } from "@/components/acuerdos/CumplimientoMinutasDashboard";

export default function AcuerdosCumplimientoMinutas() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Cumplimiento por Minuta</h1>
        <p className="text-muted-foreground">
          Indicadores de cumplimiento de acuerdos agrupados por minuta de origen
        </p>
      </div>
      <CumplimientoMinutasDashboard />
    </div>
  );
}
