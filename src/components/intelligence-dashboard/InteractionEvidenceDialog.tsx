import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { AlertTriangle, ArrowUpRight, Check, Copy, FileText, ShieldCheck } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { InfoTooltip } from "./InfoTooltip";

export interface EvidenceDialogData {
  title: string;
  ticketId?: string | null;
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

type TonoChip = "neutral" | "acento" | "alerta" | "negativo" | "positivo";

const CLASES_CHIP: Record<TonoChip, string> = {
  neutral: "bg-white/[0.06] text-slate-300",
  acento: "bg-[#6366F1]/15 text-indigo-200",
  alerta: "border border-amber-400/20 bg-amber-400/10 text-amber-200",
  negativo: "border border-red-500/20 bg-red-500/10 text-red-400",
  positivo: "border border-emerald-400/20 bg-emerald-400/10 text-emerald-300",
};

function Chip({ children, tono = "neutral" }: { children: ReactNode; tono?: TonoChip }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-1 text-[11px] font-medium",
        CLASES_CHIP[tono],
      )}
    >
      {children}
    </span>
  );
}

function tonoSentimiento(sentimiento: SentimentIA): TonoChip {
  if (sentimiento === "negative") return "negativo";
  if (sentimiento === "positive") return "positivo";
  if (sentimiento === "mixed") return "alerta";
  return "neutral";
}

function tonoRiesgo(nivel: NivelIA): TonoChip {
  if (nivel === "high" || nivel === "critical") return "negativo";
  if (nivel === "medium") return "alerta";
  return "neutral";
}

function tonoFrustracion(nivel: NivelIA): TonoChip {
  if (nivel === "critical") return "negativo";
  if (nivel === "high") return "alerta";
  return "neutral";
}

function tonoUrgencia(nivel: NivelIA): TonoChip {
  if (nivel === "critical") return "negativo";
  if (nivel === "high") return "alerta";
  return "neutral";
}

async function copiarAlPortapapeles(texto: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    // Se intenta el fallback con selección temporal.
  }
  try {
    const area = document.createElement("textarea");
    area.value = texto;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const copiado = document.execCommand("copy");
    document.body.removeChild(area);
    return copiado;
  } catch {
    return false;
  }
}

function EvidenciaFooter({
  data,
  onOpenChange,
}: {
  data: EvidenceDialogData;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    setCopiado(false);
  }, [data.recommendation]);

  useEffect(() => {
    if (!copiado) return;
    const temporizador = window.setTimeout(() => setCopiado(false), 2000);
    return () => window.clearTimeout(temporizador);
  }, [copiado]);

  const copiar = async () => {
    if (!data.recommendation) return;
    const ok = await copiarAlPortapapeles(data.recommendation);
    if (ok) setCopiado(true);
  };

  const abrirTicket = () => {
    if (!data.ticketId) return;
    onOpenChange(false);
    navigate(`/helpdesk/tickets/${data.ticketId}`);
  };

  return (
    <div className="mt-4 flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] px-5 pb-4 pt-4">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => void copiar()}
        disabled={!data.recommendation}
        className="ki-focus-ring h-9 gap-2 rounded-lg border-white/[0.08] bg-white/[0.03] px-3 text-xs font-medium text-slate-200 shadow-none hover:bg-white/[0.06] hover:text-slate-50"
      >
        {copiado ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            Copiado
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            Copiar recomendación
          </>
        )}
      </Button>
      <Button
        type="button"
        size="sm"
        onClick={abrirTicket}
        disabled={!data.ticketId}
        title={!data.ticketId ? "Ticket no disponible" : undefined}
        className="ki-focus-ring h-9 gap-2 rounded-lg bg-[#6366F1] px-3 text-xs font-medium text-white shadow-none hover:bg-[#7C7FF5] focus-visible:ring-0 disabled:bg-white/[0.06] disabled:text-slate-400"
      >
        Abrir ticket
        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
    </div>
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
            {data.sentiment && (
              <Chip tono={tonoSentimiento(data.sentiment)}>{SENTIMENT_LABEL[data.sentiment]}</Chip>
            )}
            {typeof data.sentimentScore === "number" && (
              <Chip tono="acento">Score {Math.round(data.sentimentScore)}/100</Chip>
            )}
            {data.frustration && data.frustration !== "unknown" && (
              <Chip tono={tonoFrustracion(data.frustration)}>
                Frustración {NIVEL_LABEL[data.frustration].toLowerCase()}
              </Chip>
            )}
            {data.urgency && data.urgency !== "unknown" && (
              <Chip tono={tonoUrgencia(data.urgency)}>
                Urgencia {NIVEL_LABEL[data.urgency].toLowerCase()}
              </Chip>
            )}
            {data.experienceRisk && data.experienceRisk !== "unknown" && (
              <Chip tono={tonoRiesgo(data.experienceRisk)}>
                Riesgo {NIVEL_LABEL[data.experienceRisk].toLowerCase()}
              </Chip>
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
            <div className="space-y-1.5 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.06] p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-indigo-200">
                Recomendación
              </p>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-100">
                {data.recommendation}
              </p>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 text-[11px] text-slate-400">
            <span className="flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
              Sugerencia para revisión humana
            </span>
            <InfoTooltip label="Ver ficha técnica del análisis" align="end" side="top">
              <FichaTecnica data={data} />
            </InfoTooltip>
          </div>
        </div>

        <EvidenciaFooter data={data} onOpenChange={onOpenChange} />
      </DialogContent>
    </Dialog>
  );
}
