import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useTicketSentimentAnalysis } from "@/services/ticketSentimentService";
import { useAuth } from "@/contexts/AuthContext";

interface TicketSentimentAnalysisProps {
  ticketId: string;
  sourceType: "initial_description" | "comment";
  sourceId?: string;
}

// Visualización de análisis de sentimiento para el detalle del ticket.
// No bloquea el ticket; muestra estados pendiente/procesado/completado/fallido.
export const TicketSentimentAnalysis = ({ ticketId, sourceType, sourceId }: TicketSentimentAnalysisProps) => {
  const { isAdmin, isTechnician } = useAuth();
  const canRetry = isAdmin || isTechnician;

  const { data: analysis, isLoading, isError, error } = useTicketSentimentAnalysis(ticketId, sourceType, sourceId);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
        <p>Error al cargar análisis: {error?.message}</p>
      </div>
    );
  }

  if (!analysis) {
    return null;
  }

  // Estados
  if (analysis.status === "pending" || analysis.status === "processing") {
    return (
      <div className="rounded-lg border border-gray-200 bg-muted/30 p-4">
        <Badge variant="secondary">Análisis en curso</Badge>
      </div>
    );
  }

  if (analysis.status === "failed") {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
        <p>El análisis falló. {analysis.error_message || ""}</p>
        {canRetry && (
          <button className="btn-primary mt-2">Reintentar</button>
        )}
      </div>
    );
  }

  // Completed
  const sentimentClass: Record<string, string> = {
    positive: "bg-green-100 text-green-800",
    neutral: "bg-gray-100 text-gray-800",
    negative: "bg-red-100 text-red-800",
    indeterminate: "bg-gray-100 text-gray-800",
  };
  const intensityClass: Record<string, string> = {
    low: "bg-green-100 text-green-800",
    medium: "bg-yellow-100 text-yellow-800",
    high: "bg-red-100 text-red-800",
    indeterminate: "bg-gray-100 text-gray-800",
  };
  const impactClass: Record<string, string> = {
    low: "bg-green-100 text-green-800",
    medium: "bg-yellow-100 text-yellow-800",
    high: "bg-red-100 text-red-800",
    critical: "bg-red-600 text-white",
    indeterminate: "bg-gray-100 text-gray-800",
  };
  const riskClass: Record<string, string> = {
    low: "bg-green-100 text-green-800",
    medium: "bg-yellow-100 text-yellow-800",
    high: "bg-red-100 text-red-800",
  };

  return (
    <div className="rounded-lg border bg-white p-4 shadow-sm space-y-3">
      <div className="flex items-center gap-2">
        <span className="font-semibold">Análisis de sentimiento</span>
        <Badge className={sentimentClass[analysis.sentiment]}>{analysis.sentiment}</Badge>
        <Badge className={analysis.emotion}>{analysis.emotion}</Badge>
      </div>
      <div className="flex flex-wrap gap-2 text-sm text-muted-foreground">
        <span>Intensidad: {analysis.intensity}</span>
        <span>Impacto percibido: {analysis.perceived_impact}</span>
        <span>Riesgo de insatisfacción: {analysis.dissatisfaction_risk}</span>
        <span>Confianza: {(analysis.confidence * 100).toFixed(0)}%</span>
      </div>
      <p>{analysis.summary}</p>
      <p className="text-sm text-muted-foreground">Acción recomendada: {analysis.recommended_action}</p>
      <div className="text-xs text-muted-foreground">
        Modelo: {analysis.model} | Versión: {analysis.prompt_version} | Analizado: {new Date(analysis.analyzed_at).toLocaleDateString()}
      </div>
    </div>
  );
};
