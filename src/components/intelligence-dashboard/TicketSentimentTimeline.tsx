import { useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { Activity, AlertTriangle, ChevronDown, FileSearch, MessageSquare, Sparkles } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Skeleton } from "@/components/ui/skeleton";
import { useTicketExperienceTimeline } from "@/hooks/useCustomerInteractionAnalysis";
import {
  EVOLUTION_LABEL,
  NIVEL_LABEL,
  SENTIMENT_LABEL,
  SOLUTION_LABEL,
  SPEAKER_LABEL,
  type CustomerExperienceTimelineItem,
  type EvolucionTicket,
  type SentimentIA,
} from "@/types/customerExperience";
import { etiquetaCanal } from "@/types/channels";
import { InteractionEvidenceDialog, type EvidenceDialogData } from "./InteractionEvidenceDialog";
import { InfoTooltip } from "./InfoTooltip";

interface Props {
  ticketId: string;
  canView: boolean;
}

function colorSentimiento(sentiment: SentimentIA | null): string {
  switch (sentiment) {
    case "positive":
      return "bg-green-500";
    case "negative":
      return "bg-red-500";
    case "mixed":
      return "bg-amber-500";
    case "neutral":
      return "bg-slate-400";
    default:
      return "bg-slate-300";
  }
}

function claseSentimiento(sentiment: SentimentIA | null): string {
  switch (sentiment) {
    case "positive":
      return "border-emerald-500/20 bg-emerald-500/10 text-emerald-300";
    case "negative":
      return "border-red-500/20 bg-red-500/10 text-red-300";
    case "mixed":
      return "border-amber-500/20 bg-amber-500/10 text-amber-300";
    default:
      return "border-white/10 bg-white/[0.06] text-slate-300";
  }
}

function fecha(iso?: string | null): string {
  if (!iso) return "—";
  try {
    return format(parseISO(iso), "dd MMM yyyy, HH:mm", { locale: es });
  } catch {
    return iso;
  }
}

export function calcularEvolucion(items: CustomerExperienceTimelineItem[]): EvolucionTicket {
  const puntajes = items
    .filter(
      (i) =>
        i.speaker_role === "customer" &&
        i.analysis_id &&
        typeof i.sentiment_score === "number",
    )
    .sort((a, b) => new Date(a.occurred_at).getTime() - new Date(b.occurred_at).getTime())
    .map((i) => i.sentiment_score as number);
  if (puntajes.length === 0) return "indeterminate";
  if (puntajes.length === 1) return "baseline";
  const diff = puntajes[puntajes.length - 1] - puntajes[0];
  if (diff >= 15) return "improving";
  if (diff <= -15) return "deteriorating";
  return "stable";
}

export function TicketSentimentTimeline({ ticketId, canView }: Props) {
  const { data, isLoading, error, refetch } = useTicketExperienceTimeline(ticketId, canView);
  const [evidencia, setEvidencia] = useState<EvidenceDialogData | null>(null);
  const [dialogoAbierto, setDialogoAbierto] = useState(false);
  const [expandida, setExpandida] = useState(false);

  const items = useMemo(
    () =>
      (data ?? [])
        .filter((i) => i.speaker_role === "customer" || i.speaker_role === "agent")
        .sort((a, b) => new Date(a.occurred_at).getTime() - new Date(b.occurred_at).getTime()),
    [data],
  );
  const evolucion = useMemo(() => calcularEvolucion(items), [items]);
  const puntajeInicial = useMemo(
    () =>
      items.find(
        (i) =>
          i.speaker_role === "customer" &&
          i.analysis_id &&
          typeof i.sentiment_score === "number",
      ) ?? null,
    [items],
  );
  const analizadas = items.filter((i) => Boolean(i.analysis_id)).length;

  if (!canView) return null;

  const abrirEvidencia = (item: CustomerExperienceTimelineItem) => {
    setEvidencia({
      title: `${SPEAKER_LABEL[item.speaker_role]} · ${etiquetaCanal(item.channel)}`,
      ticketId,
      subtitle: fecha(item.occurred_at),
      speakerRole: item.speaker_role,
      occurredAt: item.occurred_at,
      analyzedAt: item.analyzed_at,
      sentiment: item.sentiment,
      sentimentScore: item.sentiment_score,
      frustration: item.frustration_level,
      urgency: item.urgency_level,
      experienceRisk: item.experience_risk,
      confidence: item.confidence,
      provider: item.provider,
      model: item.model,
      promptVersion: item.prompt_version,
      schemaVersion: item.schema_version,
      insufficientEvidence: item.insufficient_evidence,
      evidence: item.evidence,
      recommendation: item.recommendation,
      topics: item.topics,
      scores:
        item.speaker_role === "agent"
          ? [
              { label: "Claridad", value: item.clarity_score },
              { label: "Empatía comunicativa", value: item.empathy_score },
              { label: "Profesionalismo", value: item.professionalism_score },
              { label: "Orientación a solución", value: item.resolution_orientation_score },
              { label: "Claridad de próximos pasos", value: item.next_steps_clarity_score },
            ]
          : undefined,
    });
    setDialogoAbierto(true);
  };

  return (
    <>
      <Collapsible open={expandida} onOpenChange={setExpandida}>
        <Card className="border border-white/[0.06] bg-[#131722] text-slate-100 shadow-none">
          <CardHeader className="p-0">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <CollapsibleTrigger asChild>
                  <button
                    type="button"
                    aria-expanded={expandida}
                    className="ki-focus-ring flex min-w-0 items-center gap-2 rounded-lg text-left transition-colors hover:text-slate-50"
                  >
                    <Sparkles className="h-4 w-4 shrink-0 text-indigo-300" aria-hidden="true" />
                    <CardTitle className="truncate text-sm font-medium text-slate-100">
                      Evolución de experiencia del ticket
                    </CardTitle>
                  </button>
                </CollapsibleTrigger>
                <InfoTooltip label="Explicar evolución de experiencia del ticket">
                  <p className="font-medium text-slate-100">Timeline de experiencia</p>
                  <p>
                    Timeline cronológico de mensajes de cliente y respuestas de agente analizadas.
                    Mensajes internos, de sistema y de autor desconocido se excluyen.
                  </p>
                </InfoTooltip>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Badge
                  variant="outline"
                  className="whitespace-nowrap border-white/10 bg-white/[0.06] text-[11px] font-medium text-slate-300"
                >
                  {analizadas} de {items.length} analizadas
                </Badge>
                {evolucion === "baseline" && puntajeInicial && (
                  <Badge
                    variant="outline"
                    className="whitespace-nowrap border-white/10 bg-white/[0.06] text-[11px] font-medium text-slate-300"
                  >
                    Sentimiento inicial:{" "}
                    {puntajeInicial.sentiment
                      ? SENTIMENT_LABEL[puntajeInicial.sentiment]
                      : "Sin dato"}
                    {typeof puntajeInicial.sentiment_score === "number"
                      ? ` · ${Math.round(puntajeInicial.sentiment_score)}/100`
                      : ""}
                  </Badge>
                )}
                <Badge
                  variant="secondary"
                  className="whitespace-nowrap border-white/10 bg-white/[0.06] text-[11px] font-medium text-slate-300"
                >
                  Evolución: {EVOLUTION_LABEL[evolucion]}
                </Badge>
                <CollapsibleTrigger asChild>
                  <button
                    type="button"
                    aria-label={
                      expandida
                        ? "Colapsar evolución de experiencia"
                        : "Expandir evolución de experiencia"
                    }
                    className="ki-focus-ring inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-100"
                  >
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 transition-transform ${
                        expandida ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                </CollapsibleTrigger>
              </div>
            </div>
          </CardHeader>
          <CollapsibleContent>
            <CardContent className="border-t border-white/[0.06] pt-4">
          {evolucion === "baseline" && (
            <p className="mb-3 text-xs text-slate-400">
              Solo hay una interacción del cliente analizada; se muestra como línea base y aún no
              hay tendencia.
            </p>
          )}
          {isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          ) : error ? (
            <div className="flex flex-col items-center gap-2 py-6 text-center">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              <p className="type-meta">No se pudo cargar la evolución de experiencia.</p>
              <Button size="sm" variant="outline" onClick={() => refetch()}>
                Reintentar
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-8 text-center">
              <MessageSquare className="h-6 w-6 text-muted-foreground" />
              <p className="text-sm font-medium">Sin interacciones analizables</p>
              <p className="type-meta max-w-md">
                Este ticket aún no tiene mensajes públicos de cliente o agente registrados para
                analizar. Los análisis se ejecutan de forma asíncrona.
              </p>
            </div>
          ) : (
            <div className="space-y-0">
              {items.map((item, index) => {
                const esCliente = item.speaker_role === "customer";
                const analizado = Boolean(item.analysis_id);
                const pendiente =
                  !analizado &&
                  (item.processing_status === "pending" ||
                    item.processing_status === "processing");
                return (
                  <div key={item.interaction_id} className="relative flex gap-3 pb-5 last:pb-0">
                    <div className="relative flex w-5 shrink-0 justify-center">
                      <span
                        className={`mt-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-background ${
                          analizado ? colorSentimiento(item.sentiment) : "bg-muted-foreground/40"
                        }`}
                      />
                      {index < items.length - 1 && (
                        <span className="absolute bottom-[-1.25rem] top-4 w-px bg-white/[0.08]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-2 rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant={esCliente ? "secondary" : "outline"}
                            className="border-white/10 bg-white/[0.06] text-[11px] font-medium text-slate-300"
                          >
                            {SPEAKER_LABEL[item.speaker_role]}
                          </Badge>
                          <span className="text-xs text-slate-400">
                            {etiquetaCanal(item.channel)} · {fecha(item.occurred_at)}
                          </span>
                        </div>
                        {analizado ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {item.sentiment && (
                              <Badge variant="outline" className={claseSentimiento(item.sentiment)}>
                                {SENTIMENT_LABEL[item.sentiment]}
                                {typeof item.sentiment_score === "number"
                                  ? ` · ${Math.round(item.sentiment_score)}/100`
                                  : ""}
                              </Badge>
                            )}
                            {item.experience_risk && item.experience_risk !== "unknown" && (
                              <Badge
                                variant="outline"
                                className="border-white/10 bg-white/[0.06] text-slate-300"
                              >
                                Riesgo {NIVEL_LABEL[item.experience_risk]}
                              </Badge>
                            )}
                          </div>
                        ) : pendiente ? (
                          <Badge variant="outline" className="border-white/10 bg-white/[0.06] text-slate-400">Análisis pendiente</Badge>
                        ) : (
                          <Badge variant="outline" className="border-white/10 bg-white/[0.06] text-slate-400">Análisis no disponible</Badge>
                        )}
                      </div>

                      {analizado && item.insufficient_evidence && (
                        <p className="flex items-start gap-1.5 rounded-md border border-amber-500/20 bg-amber-500/10 p-2 text-xs text-amber-200">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                          Evidencia insuficiente para concluir sobre este mensaje.
                        </p>
                      )}

                      {analizado && (
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
                          {esCliente && item.frustration_level && (
                            <span>
                              Frustración:{" "}
                              <strong className="text-slate-100">
                                {NIVEL_LABEL[item.frustration_level]}
                              </strong>
                            </span>
                          )}
                          {esCliente && item.urgency_level && (
                            <span>
                              Urgencia:{" "}
                              <strong className="text-slate-100">
                                {NIVEL_LABEL[item.urgency_level]}
                              </strong>
                            </span>
                          )}
                          {esCliente && item.customer_effort && (
                            <span>
                              Esfuerzo del cliente:{" "}
                              <strong className="text-slate-100">
                                {NIVEL_LABEL[item.customer_effort]}
                              </strong>
                            </span>
                          )}
                          {esCliente && item.solution_perception && (
                            <span>
                              Solución percibida:{" "}
                              <strong className="text-slate-100">
                                {SOLUTION_LABEL[item.solution_perception]}
                              </strong>
                            </span>
                          )}
                          {!esCliente && item.next_steps_clarity_score !== null && (
                            <span>
                              Próximos pasos:{" "}
                              <strong className="text-slate-100">
                                {Math.round(item.next_steps_clarity_score)}/100
                              </strong>
                            </span>
                          )}
                          {!esCliente && item.clarity_score !== null && (
                            <span>
                              Claridad:{" "}
                              <strong className="text-slate-100">
                                {Math.round(item.clarity_score)}/100
                              </strong>
                            </span>
                          )}
                          {!esCliente && item.follow_up_commitment !== null && (
                            <span>
                              Compromiso de seguimiento:{" "}
                              <strong className="text-slate-100">
                                {item.follow_up_commitment ? "Sí" : "No"}
                              </strong>
                            </span>
                          )}
                          {typeof item.confidence === "number" && (
                            <span>
                              Confianza:{" "}
                              <strong className="text-slate-100">
                                {Math.round(item.confidence * 100)}%
                              </strong>
                            </span>
                          )}
                        </div>
                      )}

                      {analizado && item.evidence && item.evidence.length > 0 && (
                        <blockquote className="rounded-md border-l-2 border-indigo-400/50 bg-white/[0.04] p-2 text-xs text-slate-300">
                          “{item.evidence[0].excerpt}”
                        </blockquote>
                      )}

                      {analizado && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 gap-1.5 px-2 text-xs text-indigo-300 hover:bg-white/[0.05] hover:text-indigo-200"
                          onClick={() => abrirEvidencia(item)}
                        >
                          <FileSearch className="h-3.5 w-3.5" />
                          Ver evidencia y detalle
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {items.length > 0 && (
            <p className="mt-3 flex items-start gap-1.5 text-xs text-slate-500">
              <Activity className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Los indicadores son estimaciones asistidas por IA con nivel de confianza variable. No
              sustituyen la revisión del caso ni constituyen evaluación de desempeño laboral.
            </p>
          )}
            </CardContent>
          </CollapsibleContent>
        </Card>
      </Collapsible>

      <InteractionEvidenceDialog
        open={dialogoAbierto}
        onOpenChange={setDialogoAbierto}
        data={evidencia}
      />
    </>
  );
}
