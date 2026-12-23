import { AcuerdoList } from "@/components/acuerdos/AcuerdoList";

export default function AcuerdosListPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="type-page-title">Acuerdos y Seguimiento</h1>
        <p className="text-muted-foreground">Administración y monitoreo de compromisos</p>
      </div>
      <AcuerdoList />
    </div>
  );
}
