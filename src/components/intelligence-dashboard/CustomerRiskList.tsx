import { Link } from "react-router-dom";
import { AlertTriangle, ArrowUpRight, FileSearch } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  EVOLUTION_LABEL,
  NIVEL_LABEL,
  SENTIMENT_LABEL,
  type CustomerExperienceRiskTicket,
} from "@/types/customerExperience";
import type { EvidenceDialogData } from "./InteractionEvidenceDialog";

interface Props {
  tickets: CustomerExperienceRiskTicket[];
  isLoading: boolean;
  error?: unknown;
  onRetry?: () => void;
  onOpenEvidence: (data: EvidenceDialogData) => void;
}

function colorRiesgo(nivel: string): string {
  if (nivel === "critical") return "bg-red-600 text-white border-red-600";
  if (nivel === "high") return "bg-orange-500/15 text-orange-700 border-orange-400 dark:text-orange-300";
  if (nivel === "medium") return "bg-amber-500/15 text-amber-700 border-amber-400 dark:text-amber-300";
  return "bg-muted text-muted-foreground";
}

export function CustomerRiskList({ tickets, isLoading, error, onRetry, onOpenEvidence }: Props) {
  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tickets y clientes que requieren seguimiento</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <AlertTriangle className="h-7 w-7 text-amber-500" />
          <p className="text-sm font-medium">No se pudieron cargar los casos en riesgo</p>
          {onRetry && (
            <Button size="sm" variant="outline" onClick={onRetry}>
              Reintentar
            </Button>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Tickets y clientes que requieren seguimiento</CardTitle>
        <CardDescription>
          Ordenados por severidad y señales detectadas. La evidencia y las recomendaciones requieren
          revisión humana; no se ejecutan acciones automáticas.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {tickets.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
            <p className="text-sm font-medium">Sin señales de riesgo en el periodo</p>
            <p className="type-meta max-w-md">
              No hay tickets con frustración alta, sentimiento negativo recurrente, brecha
              comunicativa o conversaciones sin respuesta para los filtros seleccionados.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {tickets.map((t) => {
              const razones = t.risk_reasons ?? [];
              const evidencia = t.last_evidence ?? [];
              const cliente = t.client_name || t.contact_name || "Cliente sin identificar";
              const puedeVerEvidencia = evidencia.length > 0 || Boolean(t.last_recommendation);
              return (
                <div key={t.ticket_id} className="space-y-2 rounded-lg border p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className={colorRiesgo(t.risk_level)}>
                          Riesgo {NIVEL_LABEL[t.risk_level as keyof typeof NIVEL_LABEL] ?? t.risk_level}
                        </Badge>
                        <Link
                          to={`/helpdesk/tickets/${t.ticket_id}`}
                          className="font-semibold text-sm hover:underline"
                        >
                          {t.ticket_number}
                        </Link>
                        <span className="text-sm text-muted-foreground">· {t.ticket_status}</span>
                      </div>
                      <p className="text-sm break-words">{t.ticket_title}</p>
                      <p className="type-meta">
                        {cliente}
                        {t.branch_name ? ` · ${t.branch_name}` : ""}
                        {t.agent_name ? ` · Agente: ${t.agent_name}` : " · Sin agente asignado"}
                      </p>
                    </div>
                    <Button asChild size="sm" variant="outline" className="shrink-0 gap-1">
                      <Link to={`/helpdesk/tickets/${t.ticket_id}`}>
                        Ver ticket
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {razones.map((razon) => (
                      <Badge key={razon} variant="secondary" className="font-normal">
                        {razon}
                      </Badge>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    {t.last_sentiment && (
                      <span>
                        Sentimiento: <strong className="text-foreground">{SENTIMENT_LABEL[t.last_sentiment]}</strong>
                      </span>
                    )}
                    {t.last_frustration && (
                      <span>
                        Frustración: <strong className="text-foreground">{NIVEL_LABEL[t.last_frustration]}</strong>
                      </span>
                    )}
                    <span>
                      Evolución: <strong className="text-foreground">{EVOLUTION_LABEL[t.evolution]}</strong>
                    </span>
                    <span>
                      Interacciones cliente: <strong className="text-foreground">{t.customer_interactions}</strong>{" "}
                      ({t.analyzed_customer} analizadas)
                    </span>
                    {t.negative_count > 0 && (
                      <span>
                        Negativas: <strong className="text-foreground">{t.negative_count}</strong>
                      </span>
                    )}
                  </div>

                  {puedeVerEvidencia && (
                    <div className="pt-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="gap-1.5"
                        onClick={() =>
                          onOpenEvidence({
                            title: `${t.ticket_number} · ${t.ticket_title}`,
                            subtitle: cliente,
                            speakerRole: "customer",
                            occurredAt: t.last_customer_at,
                            sentiment: t.last_sentiment,
                            frustration: t.last_frustration,
                            experienceRisk: t.last_experience_risk,
                            confidence: t.last_confidence,
                            evidence: evidencia,
                            recommendation: t.last_recommendation,
                            description: razones.join(" · "),
                          })
                        }
                      >
                        <FileSearch className="h-3.5 w-3.5" />
                        Ver evidencia y recomendación
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
