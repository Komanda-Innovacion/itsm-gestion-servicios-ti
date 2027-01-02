import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import type { ReportSections } from "@/services/weeklySummaryService";

const SECTION_OPTIONS: Array<{ key: string; label: string; description: string }> = [
  { key: "executive_summary", label: "Resumen ejecutivo", description: "Vista rápida de la operación con los principales indicadores." },
  { key: "kpis", label: "KPI principales", description: "Tasa de resolución, SLA, primera respuesta y MTTR." },
  { key: "tickets", label: "Tickets creados/resueltos", description: "Volumen de trabajo del periodo." },
  { key: "backlog", label: "Movimiento del backlog", description: "Backlog inicial, creados, resueltos y variación neta." },
  { key: "sla", label: "SLA", description: "Cumplimiento de primera respuesta y resolución por póliza." },
  { key: "response_times", label: "Primera respuesta y MTTR", description: "Tiempo promedio de primera respuesta y de resolución." },
  { key: "priority_distribution", label: "Prioridad y categoría", description: "Distribución por prioridad y categorías principales." },
  { key: "client_activity", label: "Actividad por cliente", description: "Clientes con mayor demanda de tickets." },
  { key: "overdue", label: "Tickets vencidos", description: "Tickets abiertos con SLA vencido." },
  { key: "aging", label: "Antigüedad de pendientes", description: "Distribución por antigüedad y tickets más antiguos." },
  { key: "recurring_incidents", label: "Incidencias recurrentes", description: "Equipos o títulos que se repiten en el periodo." },
  { key: "daily_activity", label: "Actividad diaria", description: "Mapa de tickets creados por día." },
  { key: "maintenance", label: "Mantenimiento", description: "Mantenimientos ejecutados y programados." },
  { key: "toner", label: "Tóner", description: "Cambios y costos registrados." },
  { key: "purchases", label: "Compras e inventario", description: "Compras y altas de activos." },
];

export function ReportSectionSelector({
  sections,
  disabled,
  hiddenKeys = [],
  overrides = {},
  onChange,
}: {
  sections: ReportSections;
  disabled?: boolean;
  hiddenKeys?: string[];
  overrides?: Record<string, { label?: string; description?: string }>;
  onChange: (next: ReportSections) => void;
}) {
  const visibles = SECTION_OPTIONS.filter((item) => !hiddenKeys.includes(item.key)).map(
    (item) => ({
      ...item,
      label: overrides[item.key]?.label ?? item.label,
      description: overrides[item.key]?.description ?? item.description,
    }),
  );
  return (
    <Card className="border-muted">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Contenido del correo</CardTitle>
        <CardDescription>
          Activa las secciones que deben aparecer en este reporte. Esta configuración es independiente del otro periodo.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2">
        {visibles.map((item) => (
          <div key={item.key} className="flex items-start justify-between gap-3 rounded-lg border p-3">
            <div className="min-w-0">
              <p className="text-sm font-medium">{item.label}</p>
              <p className="text-xs text-muted-foreground">{item.description}</p>
            </div>
            <Switch
              checked={sections[item.key] !== false}
              className="data-[state=checked]:bg-indigo-600"
              disabled={disabled}
              onCheckedChange={(checked) => onChange({ ...sections, [item.key]: checked })}
              aria-label={item.label}
            />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
