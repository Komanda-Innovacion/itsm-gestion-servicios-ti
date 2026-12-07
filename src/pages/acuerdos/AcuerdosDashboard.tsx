import { AcuerdoDashboard } from "@/components/acuerdos/AcuerdoDashboard";

export default function AcuerdosDashboardPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Dashboard de Acuerdos</h1>
        <p className="text-muted-foreground">Indicadores y métricas de cumplimiento</p>
      </div>
      <AcuerdoDashboard />
    </div>
  );
}
