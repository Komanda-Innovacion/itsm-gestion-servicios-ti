import { useState } from "react";
import { Link } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { toast } from "sonner";
import { BellRing, Check, FileSearch, Loader2, X } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useUpdateCustomerExperienceAlert } from "@/hooks/useCustomerExperienceAlerts";
import {
  ALERT_STATUS_LABEL,
  ALERT_TYPE_LABEL,
  NIVEL_LABEL,
  type CustomerExperienceAlert,
} from "@/types/customerExperience";
import type { EvidenceDialogData } from "./InteractionEvidenceDialog";

interface Props {
  alerts: CustomerExperienceAlert[];
  isLoading: boolean;
  error?: unknown;
  onRetry?: () => void;
  canManage: boolean;
  onOpenEvidence: (data: EvidenceDialogData) => void;
}

function fechaCorta(iso: string): string {
  try {
    return format(parseISO(iso), "dd MMM yyyy, HH:mm", { locale: es });
  } catch (_error) {
    return iso;
  }
}

function colorSeveridad(sev: string): string {
  if (sev === "critical") return "bg-red-600 text-white";
  if (sev === "high") return "bg-orange-500 text-white";
  if (sev === "medium") return "bg-amber-500/20 text-amber-800 dark:text-amber-200";
  return "bg-muted text-muted-foreground";
}

export function ExperienceAlerts({
  alerts,
  isLoading,
  error,
  onRetry,
  canManage,
  onOpenEvidence,
}: Props) {
  const [soloAbiertas, setSoloAbiertas] = useState(true);
  const mutation = useUpdateCustomerExperienceAlert();

  const visibles = alerts.filter((a) =>
    soloAbiertas ? ["new", "acknowledged", "in_progress"].includes(a.status) : true,
  );

  const cambiarEstado = async (
    alertId: string,
    status: CustomerExperienceAlert["status"],
  ) => {
    try {
      await mutation.mutateAsync({ alertId, status });
      toast.success(`Alerta marcada como ${ALERT_STATUS_LABEL[status].toLowerCase()}`);
    } catch (_error) {
      toast.error("No se pudo actualizar la alerta");
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <BellRing className="h-4 w-4 text-primary" />
              Centro de alertas de experiencia
            </CardTitle>
            <CardDescription>
              Alertas generadas por señales de comunicación. Toda alerta requiere revisión humana;
              ninguna acción se ejecuta automáticamente.
            </CardDescription>
          </div>
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant={soloAbiertas ? "secondary" : "ghost"}
              onClick={() => setSoloAbiertas(true)}
            >
              Abiertas
            </Button>
            <Button
              size="sm"
              variant={!soloAbiertas ? "secondary" : "ghost"}
              onClick={() => setSoloAbiertas(false)}
            >
              Todas
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
        ) : error ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <p className="text-sm font-medium">No se pudieron cargar las alertas</p>
            {onRetry && (
              <Button size="sm" variant="outline" onClick={onRetry}>
                Reintentar
              </Button>
            )}
          </div>
        ) : visibles.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
            <p className="text-sm font-medium">
              {soloAbiertas ? "Sin alertas abiertas" : "Sin alertas registradas"}
            </p>
            <p className="type-meta max-w-md">
              Las alertas aparecen cuando el análisis confiable detecta frustración alta, sentimiento
              negativo, deterioro, brechas de comunicación o cierres sin confirmación.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {visibles.map((alerta) => {
              const ticket = alerta.tickets;
              const cliente =
                ticket?.helpdesk_clients?.full_name || ticket?.contacts?.full_name || null;
              const evidencia = alerta.evidence ?? [];
              const ocupada = mutation.isPending;
              return (
                <div key={alerta.id} className="space-y-2 rounded-lg border p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge className={colorSeveridad(alerta.severity)} variant="outline">
                          {NIVEL_LABEL[alerta.severity as keyof typeof NIVEL_LABEL] ?? alerta.severity}
                        </Badge>
                        <Badge variant="secondary" className="font-normal">
                          {ALERT_TYPE_LABEL[alerta.alert_type] ?? alerta.alert_type}
                        </Badge>
                        <Badge variant="outline" className="font-normal">
                          {ALERT_STATUS_LABEL[alerta.status]}
                        </Badge>
                      </div>
                      <p className="text-sm font-semibold break-words">{alerta.title}</p>
                      <p className="type-meta">
                        {ticket?.ticket_number ? (
                          <Link
                            to={`/helpdesk/tickets/${alerta.ticket_id}`}
                            className="font-medium text-foreground hover:underline"
                          >
                            {ticket.ticket_number}
                          </Link>
                        ) : (
                          "Ticket"
                        )}
                        {cliente ? ` · ${cliente}` : ""}
                        {ticket?.title ? ` · ${ticket.title}` : ""}
                        {` · ${fechaCorta(alerta.created_at)}`}
                      </p>
                    </div>
                  </div>

                  <p className="type-body text-sm break-words">{alerta.description}</p>

                  {alerta.recommendation && (
                    <p className="rounded-md bg-muted/40 p-2 text-xs break-words">
                      <strong>Recomendación:</strong> {alerta.recommendation}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {evidencia.length > 0 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="gap-1.5"
                        onClick={() =>
                          onOpenEvidence({
                            title: alerta.title,
                            subtitle: ticket?.ticket_number
                              ? `${ticket.ticket_number}${cliente ? ` · ${cliente}` : ""}`
                              : cliente,
                            occurredAt: alerta.created_at,
                            evidence: evidencia,
                            recommendation: alerta.recommendation,
                            description: alerta.description,
                          })
                        }
                      >
                        <FileSearch className="h-3.5 w-3.5" />
                        Ver evidencia
                      </Button>
                    )}
                    {canManage && alerta.status === "new" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={ocupada}
                        onClick={() => cambiarEstado(alerta.id, "acknowledged")}
                      >
                        {ocupada ? (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        Reconocer
                      </Button>
                    )}
                    {canManage && alerta.status === "acknowledged" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={ocupada}
                        onClick={() => cambiarEstado(alerta.id, "in_progress")}
                      >
                        En seguimiento
                      </Button>
                    )}
                    {canManage && ["acknowledged", "in_progress"].includes(alerta.status) && (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={ocupada}
                        onClick={() => cambiarEstado(alerta.id, "resolved")}
                      >
                        Resolver
                      </Button>
                    )}
                    {canManage && ["new", "acknowledged", "in_progress"].includes(alerta.status) && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={ocupada}
                        onClick={() => cambiarEstado(alerta.id, "dismissed")}
                      >
                        <X className="mr-1.5 h-3.5 w-3.5" />
                        Descartar
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
