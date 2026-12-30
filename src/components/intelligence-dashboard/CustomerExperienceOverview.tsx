import {
  AlertTriangle,
  Clock,
  Info,
  MessageSquare,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { CustomerExperienceOverview as OverviewData } from "@/types/customerExperience";

interface Props {
  overview?: OverviewData;
  isLoading: boolean;
  error?: unknown;
  onRetry?: () => void;
}

function pct(valor: number | null | undefined): string {
  return typeof valor === "number" && Number.isFinite(valor) ? `${valor}%` : "—";
}

function horas(valor: number | null | undefined): string {
  return typeof valor === "number" && Number.isFinite(valor) ? `${valor} h` : "—";
}

export function CustomerExperienceOverview({ overview, isLoading, error, onRetry }: Props) {
  if (isLoading) {
    return (
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-32 w-full" />
        ))}
      </div>
    );
  }

  if (error || !overview) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center gap-3 py-10 text-center">
          <AlertTriangle className="h-8 w-8 text-amber-500" />
          <div>
            <p className="font-medium">No se pudieron cargar los indicadores de experiencia</p>
            <p className="type-meta">
              Verifica que las migraciones de inteligencia estén aplicadas y que tu sesión tenga
              acceso de staff.
            </p>
          </div>
          {onRetry && (
            <Button variant="outline" size="sm" onClick={onRetry}>
              Reintentar
            </Button>
          )}
        </CardContent>
      </Card>
    );
  }

  const {
    coverage,
    customer_sentiment: sentimiento,
    experience,
    correlations,
    data_quality: calidadDatos,
  } = overview;
  const clientes = coverage.customer;
  const agentes = coverage.agent;

  const tarjetas = [
    {
      titulo: "Sentimiento del cliente",
      icono: MessageSquare,
      valor: `${sentimiento.analyzed} analizadas`,
      detalle: [
        `Positivo ${sentimiento.distribution.positive} · Negativo ${sentimiento.distribution.negative} · Mixto ${sentimiento.distribution.mixed}`,
        `Score promedio ${sentimiento.avg_sentiment_score ?? "—"}/100`,
      ],
      badge: `Cobertura ${pct(clientes.coverage_pct)}`,
      color: "text-sky-600",
    },
    {
      titulo: "Clientes y tickets en riesgo",
      icono: ShieldAlert,
      valor: `${experience.risky_tickets} tickets`,
      detalle: [
        `${experience.clients_at_risk} clientes con señales de riesgo`,
        `${sentimiento.high_frustration} mensajes con frustración alta/crítica`,
      ],
      badge: `Índice frustración ${pct(sentimiento.frustration_index)}`,
      color: "text-red-600",
    },
    {
      titulo: "Evolución de experiencia",
      icono: TrendingUp,
      valor: `${experience.tickets_with_evolution} tickets con evolución`,
      detalle: [
        `${experience.tickets_improving} mejoran · ${experience.tickets_deteriorating} se deterioran`,
        `${experience.closed_without_confirmation} cerrados sin confirmación suficiente`,
      ],
      badge: `${experience.unanswered_conversations} sin respuesta`,
      color: "text-amber-600",
    },
    {
      titulo: "Cobertura del análisis",
      icono: Users,
      valor: `Cliente ${pct(clientes.coverage_pct)}`,
      detalle: [
        `Cliente: ${clientes.analyzed}/${clientes.eligible} elegibles`,
        `Agente: ${agentes.analyzed}/${agentes.eligible} respuestas (${pct(agentes.coverage_pct)})`,
      ],
      badge: `${experience.alerts_open} alertas abiertas`,
      color: "text-emerald-600",
    },
  ];

  return (
    <div className="space-y-4">
      {calidadDatos && (
        <div className="flex gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div className="space-y-0.5">
            <p className="font-medium">
              {calidadDatos.period_precedes_capture
                ? "Periodo con cobertura histórica parcial"
                : "Cobertura basada en interacciones capturadas"}
            </p>
            <p className="type-meta">
              {calidadDatos.note ??
                "Las métricas solo incluyen interacciones capturadas desde la activación del módulo."}
              {calidadDatos.capture_started_at
                ? ` Captura iniciada: ${new Date(calidadDatos.capture_started_at).toLocaleString("es-MX")}.`
                : " Aún no hay interacciones capturadas."}
            </p>
          </div>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {tarjetas.map((t) => {
          const Icono = t.icono;
          return (
            <Card key={t.titulo}>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center justify-between gap-2 text-sm font-medium">
                  <span className="flex items-center gap-2">
                    <Icono className={`h-4 w-4 ${t.color}`} />
                    {t.titulo}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="text-xl font-semibold tabular-nums">{t.valor}</div>
                {t.detalle.map((linea) => (
                  <p key={linea} className="type-meta">
                    {linea}
                  </p>
                ))}
                <Badge variant="secondary" className="font-normal">
                  {t.badge}
                </Badge>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium">
              <Clock className="h-4 w-4 text-muted-foreground" />
              Cobertura y calidad del dato
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p className="type-meta">
              Periodo: {new Date(overview.period.from).toLocaleDateString("es-MX")} —{" "}
              {new Date(overview.period.to).toLocaleDateString("es-MX")}
            </p>
            <p>
              Interacciones de cliente: <strong>{clientes.analyzed}</strong> analizadas de{" "}
              <strong>{clientes.eligible}</strong> elegibles ({pct(clientes.coverage_pct)}) ·{" "}
              {clientes.insufficient_evidence} con evidencia insuficiente.
            </p>
            <p>
              Respuestas de agente: <strong>{agentes.analyzed}</strong> analizadas de{" "}
              <strong>{agentes.eligible}</strong> elegibles ({pct(agentes.coverage_pct)}) ·{" "}
              {agentes.insufficient_evidence} con evidencia insuficiente.
            </p>
            <p className="type-meta">
              Última actualización del análisis:{" "}
              {overview.last_updated_at
                ? new Date(overview.last_updated_at).toLocaleString("es-MX")
                : "sin análisis todavía"}
            </p>
            <p className="type-meta">
              Los porcentajes usan denominadores propios (mensajes de cliente vs respuestas de
              agente) y solo cuentan interacciones capturadas por el módulo. Una cobertura parcial
              no representa necesariamente a todos los clientes ni toda la actividad histórica.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium">
              <Info className="h-4 w-4 text-muted-foreground" />
              Correlaciones exploratorias (descriptivas)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-md border p-2.5">
                <p className="type-meta">SLA respuesta vs sentimiento negativo</p>
                <p className="mt-1">
                  Con SLA vencido: <strong>{pct(correlations.sla_vs_sentiment.breached_negative_pct)}</strong>{" "}
                  ({correlations.sla_vs_sentiment.breached_negative ?? 0}/
                  {correlations.sla_vs_sentiment.breached_analyzed} con análisis)
                </p>
                <p className="type-meta">
                  Con SLA cumplido: {pct(correlations.sla_vs_sentiment.ok_negative_pct)} (
                  {correlations.sla_vs_sentiment.ok_negative ?? 0}/
                  {correlations.sla_vs_sentiment.ok_analyzed})
                </p>
              </div>
              <div className="rounded-md border p-2.5">
                <p className="type-meta">Tiempo de resolución vs sentimiento negativo</p>
                <p className="mt-1">
                  Tickets con sentimiento negativo: <strong>{horas(correlations.resolution_vs_sentiment.negative_avg_hours)}</strong>{" "}
                  ({correlations.resolution_vs_sentiment.negative_closed} tickets cerrados)
                </p>
                <p className="type-meta">
                  Otros: {horas(correlations.resolution_vs_sentiment.other_avg_hours)} (
                  {correlations.resolution_vs_sentiment.other_closed} tickets cerrados)
                </p>
              </div>
            </div>
            <p className="flex gap-1.5 text-xs text-muted-foreground">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {correlations.note} La muestra es solo de tickets con análisis de sentimiento en el
              periodo; no mezclar con el total de tickets del servicio.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
