import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import type { ReportSections } from "@/services/weeklySummaryService";

const SECTION_OPTIONS: Array<{ key: string; label: string; description: string }> = [
  { key: "tickets", label: "Tickets y métricas de Help Desk", description: "Volumen creado y resuelto, backlog, categorías y prioridades." },
  { key: "client_activity", label: "Actividad diaria", description: "Distribución de actividad registrada durante el periodo." },
  { key: "kpis", label: "Desglose y tendencias", description: "Comparativos y evolución del volumen de tickets." },
  { key: "maintenance", label: "Mantenimiento", description: "Mantenimientos ejecutados y programados." },
  { key: "toner", label: "Tóner", description: "Cambios y costos registrados." },
  { key: "purchases", label: "Compras e inventario", description: "Compras y altas de activos." },
];

export function ReportSectionSelector({ sections, disabled, hiddenKeys = [], onChange }: {
  sections: ReportSections;
  disabled?: boolean;
  hiddenKeys?: string[];
  onChange: (next: ReportSections) => void;
}) {
  return (
    <Card className="border-muted">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Contenido del correo</CardTitle>
        <CardDescription>Activa las secciones que deben aparecer en este reporte. Esta configuración es independiente del otro periodo.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2">
        {SECTION_OPTIONS.filter((item) => !hiddenKeys.includes(item.key)).map((item) => (
          <div key={item.key} className="flex items-start justify-between gap-3 rounded-lg border p-3">
            <div className="min-w-0">
              <p className="text-sm font-medium">{item.label}</p>
              <p className="text-xs text-muted-foreground">{item.description}</p>
            </div>
            <Switch checked={sections[item.key] !== false} disabled={disabled} onCheckedChange={(checked) => onChange({ ...sections, [item.key]: checked })} aria-label={item.label} />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
