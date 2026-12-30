import type { ReactNode } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { AlertTriangle, FileText, ShieldCheck } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  NIVEL_LABEL,
  SENTIMENT_LABEL,
  SPEAKER_LABEL,
  type EvidenceItemIA,
  type NivelIA,
  type SentimentIA,
  type SpeakerRoleIA,
} from "@/types/customerExperience";
import { InfoTooltip } from "./InfoTooltip";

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

function formatearFecha(iso?: string | null): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "d MMM yyyy, HH:mm", { locale: es });
  } catch {
    return iso;
  }
}

function Chip({ children, tono = "neutral" }: { children: ReactNode; tono?: "neutral" | "acento" | "alerta" }) {
  return (
    <span
      className={
        tono === "acento"
          ? "inline-flex items-center rounded-md bg-[#6366F1]/15 px-2 py-1 text-[11px] font-medium text-indigo-200"
          : tono === "alerta"
            ? "inline-flex items-center rounded-md bg-amber-400/10 px-2 py-1 text-[11px] font-medium text-amber-200"
            : "inline-flex items-center rounded-md bg-white/[0.06] px-2 py-1 text-[11px] font-medium text-slate-300"
      }
    >
      {children}
    </span>
  );
}

function FichaTecnica({ data }: { data: EvidenceDialogData }) {
  return (
    <>
      <p className="font-medium text-slate-100">Ficha técnica del análisis</p>
      <p>
        Proveedor: {data.provider || "—"} · Modelo: {data.model || "—"}
      </p>
      {(data.promptVersion || data.schemaVersion) && (
        <p>
          {data.promptVersion ? `Prompt v${data.promptVersion}` : ""}
          {data.promptVersion && data.schemaVersion ? " · " : ""}
          {data.schemaVersion ? `Esquema v${data.schemaVersion}` : ""}
        </p>
      )}
      <p>
        La confianza y la cobertura deben considerarse al interpretar el resultado. Los mensajes
        internos, de sistema y de autor desconocido se excluyen de estos indicadores.
      </p>
    </>
  );
}

export function InteractionEvidenceDialog({ open, onOpenChange, data }: Props) {
  if (!data) return null;

  const evidencia = data.evidence ?? [];
  const confianza =
    typeof data.confidence === "number" ? `${Math.round(data.confidence * 100)}%` : "no disponible";
  const scores = (data.scores ?? []).filter(
    (score): score is { label: string; value: number } =>
      typeof score.value === "number" && Number.isFinite(score.value),
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="ki-portal flex max-h-[90dvh] w-[calc(100vw-2rem)] max-w-2xl flex-col gap-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0B0E14] p-0 text-slate-50 shadow-2xl sm:rounded-2xl sm:p-0">
        <DialogHeader className="shrink-0 space-y-1.5 border-b border-white/[0.06] px-5 py-4 pl-5 pr-12 text-left">
          <DialogTitle className="flex items-start gap-2.5 pr-2 text-base font-semibold leading-snug tracking-tight text-slate-50">
            <FileText className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" aria-hidden="true" />
            <span className="min-w-0 break-words">{data.title}</span>
          </DialogTitle>
          <DialogDescription className="sr-only">
            Evidencia textual y recomendación del análisis para revisión humana.
          </DialogDescription>
          {data.subtitle && <p className="text-xs text-slate-400">{data.subtitle}</p>}
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5">
          <div className="flex flex-wrap gap-1.5">
            {data.speakerRole && <Chip>{SPEAKER_LABEL[data.speakerRole]}</Chip>}
            {data.sentiment && <Chip>{SENTIMENT_LABEL[data.sentiment]}</Chip>}
            {typeof data.sentimentScore === "number" && (
              <Chip tono="acento">Score {Math.round(data.sentimentScore)}/100</Chip>
            )}
            {data.frustration && data.frustration !== "unknown" && (
              <Chip tono={data.frustration === "critical" || data.frustration === "high" ? "alerta" : "neutral"}>
                Frustración {NIVEL_LABEL[data.frustration].toLowerCase()}
              </Chip>
            )}
            {data.urgency && data.urgency !== "unknown" && (
              <Chip>Urgencia {NIVEL_LABEL[data.urgency].toLowerCase()}</Chip>
            )}
            {data.experienceRisk && data.experienceRisk !== "unknown" && (
              <Chip>Riesgo {NIVEL_LABEL[data.experienceRisk].toLowerCase()}</Chip>
            )}
            <Chip>Confianza {confianza}</Chip>
          </div>

          {(data.occurredAt || data.analyzedAt) && (
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400 tabular-nums">
              {data.occurredAt && <span>Interacción: {formatearFecha(data.occurredAt)}</span>}
              {data.analyzedAt && <span>Análisis: {formatearFecha(data.analyzedAt)}</span>}
            </p>
          )}

          {data.insufficientEvidence && (
            <p className="flex items-start gap-2 rounded-xl bg-amber-400/10 p-3 text-xs leading-relaxed text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Evidencia insuficiente: el modelo no encontró sustento suficiente para concluir. Los
              indicadores se muestran como indeterminados o desconocidos.
            </p>
          )}

          {data.description && (
            <p className="text-sm leading-relaxed text-slate-300">{data.description}</p>
          )}

          {scores.length > 0 && (
            <div className="grid gap-x-8 sm:grid-cols-2">
              {scores.map((score) => (
                <div
                  key={score.label}
                  className="flex items-center justify-between gap-3 border-b border-white/[0.05] py-2 text-xs"
                >
                  <span className="text-slate-400">{score.label}</span>
                  <span className="font-medium text-slate-100 tabular-nums">
                    {Math.round(score.value)}/100
                  </span>
                </div>
              ))}
            </div>
          )}

          {data.topics && data.topics.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Temas detectados
              </p>
              <div className="flex flex-wrap gap-1.5">
                {data.topics.map((tema) => (
                  <Chip key={tema}>{tema}</Chip>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2.5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Evidencia textual
            </p>
            {evidencia.length === 0 ? (
              <p className="text-xs text-slate-400">
                No hay extractos verificables registrados para esta interacción.
              </p>
            ) : (
              <div className="space-y-2">
                {evidencia.map((item, indice) => (
                  <blockquote
                    key={`${indice}-${item.excerpt.slice(0, 20)}`}
                    className="rounded-xl bg-white/[0.035] p-3.5"
                  >
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-200">
                      “{item.excerpt}”
                    </p>
                    {(item.category || item.explanation) && (
                      <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                        {item.category || "general"}
                        {item.explanation ? ` · ${item.explanation}` : ""}
                      </p>
                    )}
                  </blockquote>
                ))}
              </div>
            )}
          </div>

          {data.recommendation && (
            <div className="space-y-1.5 rounded-xl bg-[#6366F1]/10 p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-indigo-200">
                Recomendación
              </p>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-100">
                {data.recommendation}
              </p>
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-white/[0.06] px-5 py-3">
          <span className="flex items-center gap-2 text-[11px] text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            Sugerencia para revisión humana
          </span>
          <InfoTooltip label="Ver ficha técnica del análisis" align="end" side="top">
            <FichaTecnica data={data} />
          </InfoTooltip>
        </div>
      </DialogContent>
    </Dialog>
  );
}
