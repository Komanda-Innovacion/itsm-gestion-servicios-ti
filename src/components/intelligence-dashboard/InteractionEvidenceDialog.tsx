import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { AlertTriangle, FileText, Info } from "lucide-react";
import {
  NIVEL_LABEL,
  SENTIMENT_LABEL,
  SPEAKER_LABEL,
  type EvidenceItemIA,
  type NivelIA,
  type SentimentIA,
  type SpeakerRoleIA,
} from "@/types/customerExperience";

export interface EvidenceDialogData {
  title: string;
  subtitle?: string;
  speakerRole?: SpeakerRoleIA | null;
  occurredAt?: string | null;
  analyzedAt?: string | null;
  sentiment?: SentimentIA | null;
  sentimentScore?: number | null;
  frustration?: NivelIA | null;
  urgency?: NivelIA | null;
  experienceRisk?: NivelIA | null;
  confidence?: number | null;
  provider?: string | null;
  model?: string | null;
  promptVersion?: string | null;
  schemaVersion?: string | null;
  insufficientEvidence?: boolean | null;
  evidence?: EvidenceItemIA[] | null;
  recommendation?: string | null;
  topics?: string[] | null;
  scores?: Array<{ label: string; value: number | null }>;
  description?: string | null;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: EvidenceDialogData | null;
}

function formatFecha(iso?: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("es-MX", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch (_error) {
    return iso;
  }
}

export function InteractionEvidenceDialog({ open, onOpenChange, data }: Props) {
  if (!data) return null;
  const evidencia = data.evidence ?? [];
  const confianza =
    typeof data.confidence === "number" ? `${Math.round(data.confidence * 100)}%` : "no disponible";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
            <FileText className="h-5 w-5 shrink-0 text-primary" />
            <span className="break-words">{data.title}</span>
          </DialogTitle>
          <DialogDescription>
            Evidencia y metodología del análisis comunicativo. Es una estimación asistida por IA,
            no una verdad objetiva ni una evaluación de desempeño laboral.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {data.speakerRole && (
              <Badge variant="outline">{SPEAKER_LABEL[data.speakerRole]}</Badge>
            )}
            {data.sentiment && (
              <Badge variant="secondary">Sentimiento: {SENTIMENT_LABEL[data.sentiment]}</Badge>
            )}
            {typeof data.sentimentScore === "number" && (
              <Badge variant="outline">Score: {Math.round(data.sentimentScore)}/100</Badge>
            )}
            {data.frustration && data.frustration !== "unknown" && (
              <Badge variant="outline">Frustración: {NIVEL_LABEL[data.frustration]}</Badge>
            )}
            {data.urgency && data.urgency !== "unknown" && (
              <Badge variant="outline">Urgencia: {NIVEL_LABEL[data.urgency]}</Badge>
            )}
            {data.experienceRisk && (
              <Badge variant="outline">Riesgo: {NIVEL_LABEL[data.experienceRisk]}</Badge>
            )}
            <Badge variant="outline">Confianza: {confianza}</Badge>
          </div>

          {data.occurredAt && (
            <p className="type-meta">Interacción registrada: {formatFecha(data.occurredAt)}</p>
          )}
          {data.analyzedAt && (
            <p className="type-meta">Análisis generado: {formatFecha(data.analyzedAt)}</p>
          )}

          {data.insufficientEvidence && (
            <div className="flex gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Evidencia insuficiente: el modelo no encontró sustento suficiente para concluir.
                Los indicadores se muestran como indeterminados/desconocidos.
              </span>
            </div>
          )}

          {data.description && <p className="type-body">{data.description}</p>}

          {data.scores && data.scores.some((s) => s.value !== null) && (
            <div className="grid gap-2 sm:grid-cols-2">
              {data.scores
                .filter((s) => s.value !== null)
                .map((s) => (
                  <div key={s.label} className="rounded-md border p-2.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">{s.label}</span>
                      <span className="font-medium tabular-nums">{Math.round(s.value as number)}/100</span>
                    </div>
                  </div>
                ))}
            </div>
          )}

          {data.topics && data.topics.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-sm font-medium">Temas detectados</p>
              <div className="flex flex-wrap gap-1.5">
                {data.topics.map((tema) => (
                  <Badge key={tema} variant="secondary">
                    {tema}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          <Separator />

          <div className="space-y-2">
            <p className="text-sm font-medium">Evidencia textual</p>
            {evidencia.length === 0 ? (
              <p className="type-meta">
                No hay extractos verificables registrados para esta interacción.
              </p>
            ) : (
              <div className="space-y-2">
                {evidencia.map((item, index) => (
                  <blockquote
                    key={`${index}-${item.excerpt.slice(0, 20)}`}
                    className="rounded-md border-l-2 border-primary/60 bg-muted/40 p-3 text-sm"
                  >
                    <p className="whitespace-pre-wrap break-words">“{item.excerpt}”</p>
                    <p className="type-meta mt-1.5">
                      {item.category || "general"}
                      {item.explanation ? ` · ${item.explanation}` : ""}
                    </p>
                  </blockquote>
                ))}
              </div>
            )}
          </div>

          {data.recommendation && (
            <div className="space-y-1.5 rounded-md border bg-muted/30 p-3">
              <p className="text-sm font-medium">Recomendación</p>
              <p className="type-body whitespace-pre-wrap">{data.recommendation}</p>
              <p className="type-meta">
                Sugerencia para revisión humana. El sistema no ejecuta acciones automáticamente.
              </p>
            </div>
          )}

          <div className="flex gap-2 rounded-md border bg-muted/20 p-3 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <div className="space-y-0.5">
              <p>
                Proveedor: {data.provider || "—"} · Modelo: {data.model || "—"}
                {data.promptVersion ? ` · Prompt v${data.promptVersion}` : ""}
                {data.schemaVersion ? ` · Esquema v${data.schemaVersion}` : ""}
              </p>
              <p>
                El nivel de confianza y la cobertura deben considerarse al interpretar el resultado.
                Los mensajes internos, de sistema y de autor desconocido se excluyen de estos
                indicadores.
              </p>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
