import { AcuerdoList } from "@/components/acuerdos/AcuerdoList";

export default function AcuerdosListPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Acuerdos y Seguimiento</h1>
        <p className="text-muted-foreground">Administración y monitoreo de compromisos</p>
      </div>
      <AcuerdoList />
    </div>
  );
}
