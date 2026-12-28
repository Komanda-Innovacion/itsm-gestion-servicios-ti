import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import type { ReportSections } from "@/services/weeklySummaryService";

const SECTION_OPTIONS: Array<{ key: string; label: string; description: string }> = [
  { key: "executive_summary", label: "Resumen ejecutivo", description: "Lectura general del periodo y puntos relevantes." },
  { key: "kpis", label: "Indicadores principales", description: "Métricas generales del servicio." },
  { key: "tickets", label: "Tickets creados y resueltos", description: "Volumen de solicitudes atendidas." },
  { key: "backlog", label: "Backlog", description: "Casos que permanecen abiertos." },
  { key: "sla", label: "Cumplimiento de SLA", description: "Indicadores de nivel de servicio." },
  { key: "response_times", label: "Tiempos de atención", description: "Tiempos de primera respuesta y solución." },
  { key: "priority_distribution", label: "Categorías y prioridades", description: "Distribución de solicitudes por tipo y prioridad." },
  { key: "client_activity", label: "Actividad por cliente", description: "Actividad agrupada por cliente o unidad cuando exista información." },
  { key: "aging", label: "Antigüedad de pendientes", description: "Edad de los casos abiertos." },
  { key: "recurring_incidents", label: "Incidencias recurrentes", description: "Temas repetitivos identificables en los datos." },
  { key: "maintenance", label: "Mantenimiento", description: "Mantenimientos ejecutados y programados." },
  { key: "toner", label: "Tóner", description: "Cambios y costos registrados." },
  { key: "purchases", label: "Compras e inventario", description: "Compras y altas de activos." },
  { key: "csat", label: "Satisfacción (CSAT)", description: "Calificaciones de usuarios y encuestas." },
  { key: "agreements", label: "Acuerdos y acciones", description: "Puntos de seguimiento disponibles." },
];

export function ReportSectionSelector({ sections, disabled, onChange }: {
  sections: ReportSections;
  disabled?: boolean;
  onChange: (next: ReportSections) => void;
}) {
  return (
    <Card className="border-muted">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Contenido del correo</CardTitle>
        <CardDescription>Activa las secciones que deben aparecer en este reporte. Esta configuración es independiente del otro periodo.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2">
        {SECTION_OPTIONS.map((item) => (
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
