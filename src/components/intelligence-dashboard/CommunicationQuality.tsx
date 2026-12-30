import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Info } from "lucide-react";
import type { CustomerExperienceOverview } from "@/types/customerExperience";

interface Props {
  calidad: CustomerExperienceOverview["agent_communication"];
  cobertura: CustomerExperienceOverview["coverage"]["agent"];
}

function formatear(valor: number | null | undefined): string {
  return typeof valor === "number" && Number.isFinite(valor) ? `${valor}/100` : "—";
}

export function CommunicationQuality({ calidad, cobertura }: Props) {
  const metricas = [
    { label: "Claridad", value: calidad.avg_clarity },
    { label: "Empatía comunicativa", value: calidad.avg_empathy },
    { label: "Profesionalismo", value: calidad.avg_professionalism },
    { label: "Orientación a la solución", value: calidad.avg_resolution_orientation },
    { label: "Claridad de próximos pasos", value: calidad.avg_next_steps_clarity },
  ];

  return (
    <Card className="h-full">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base">Calidad comunicativa de las respuestas</CardTitle>
            <CardDescription>
              Evaluación observable de la comunicación con el cliente; no evalúa personalidad,
              actitud real ni desempeño laboral.
            </CardDescription>
          </div>
          <Badge variant="outline">
            {calidad.analyzed} respuestas analizadas
            {cobertura.coverage_pct !== null ? ` · ${cobertura.coverage_pct}% cobertura` : ""}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {calidad.analyzed === 0 ? (
          <div className="flex h-[200px] flex-col items-center justify-center gap-2 text-center">
            <p className="text-sm font-medium">Sin respuestas de agente analizadas</p>
            <p className="type-meta max-w-md">
              No hay respuestas destinadas al cliente analizadas en este periodo. Los comentarios
              internos y los mensajes automáticos se excluyen de esta métrica.
            </p>
          </div>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              {metricas.map((m) => (
                <div key={m.label} className="space-y-1.5 rounded-md border p-3">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-muted-foreground">{m.label}</span>
                    <span className="font-semibold tabular-nums">{formatear(m.value)}</span>
                  </div>
                  <Progress value={m.value ?? 0} className="h-1.5" />
                </div>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-md bg-muted/50 p-3">
                <p className="type-meta">Compromiso explícito de seguimiento</p>
                <p className="text-lg font-semibold tabular-nums">
                  {calidad.follow_up_commitment_pct !== null
                    ? `${calidad.follow_up_commitment_pct}%`
                    : "—"}
                </p>
              </div>
              <div className="rounded-md bg-muted/50 p-3">
                <p className="type-meta">Próximos pasos poco claros (&lt;60)</p>
                <p className="text-lg font-semibold tabular-nums">{calidad.low_next_steps}</p>
              </div>
              <div className="rounded-md bg-muted/50 p-3">
                <p className="type-meta">Oportunidades de mejora comunicativa</p>
                <p className="text-lg font-semibold tabular-nums">
                  {calidad.improvement_opportunities}
                </p>
              </div>
            </div>
          </>
        )}

        <div className="flex gap-2 rounded-md border bg-muted/20 p-3 text-xs text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <p>
            Muestra: {calidad.analyzed} respuestas de {cobertura.eligible} elegibles. Los puntajes
            son estimaciones con confianza variable; no deben usarse para rankear agentes ni como
            evaluación automática de desempeño.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
