import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Bot, User, FileText, Tag, BarChart3, ThumbsUp, ThumbsDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import type { ChatMessage as ChatMessageType, AISearchResult } from "@/types/ai-assistant";

interface ChatMessageProps {
  message: ChatMessageType;
  showFeedback?: boolean;
  onFeedback?: (fueUtil: boolean, comentario?: string) => void;
}

interface PayloadHistorial {
  respuesta?: unknown;
  error?: unknown;
  choices?: Array<{
    delta?: { content?: unknown };
    message?: { content?: unknown };
    text?: unknown;
  }>;
}

function extraerTextoHistorial(data: PayloadHistorial): string {
  if (typeof data.respuesta === "string") return data.respuesta;
  const choice = Array.isArray(data.choices) ? data.choices[0] : undefined;
  const contenido = choice?.delta?.content ?? choice?.message?.content ?? choice?.text;
  return typeof contenido === "string" ? contenido : "";
}

/** Evita renderizar sobres JSON crudos en la burbuja del asistente. */
function normalizarContenido(content: string): string {
  const limpio = content.trim();
  if (!limpio) return content;

  if (limpio.startsWith("{") && limpio.endsWith("}")) {
    try {
      const data = JSON.parse(limpio) as PayloadHistorial;
      if (typeof data.error === "string" && data.error.trim()) {
        console.error("ai-chat:", data.error.trim());
      }
      const texto = extraerTextoHistorial(data);
      if (texto.trim()) return texto;
      if (typeof data.error === "string" && data.error.trim()) {
        return "No se pudo obtener una respuesta del asistente.";
      }
    } catch {
      // No es un objeto JSON válido: se conserva el texto original.
    }
  }

  // Algunas respuestas históricas se guardaron como stream SSE crudo.
  if (limpio.startsWith("data:")) {
    let texto = "";
    let esSse = false;
    for (const linea of limpio.split(/\r?\n/)) {
      const actual = linea.trim();
      if (!actual.startsWith("data:")) continue;
      esSse = true;
      const payload = actual.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const data = JSON.parse(payload) as PayloadHistorial;
        if (typeof data.error === "string" && data.error.trim()) {
          console.error("ai-chat:", data.error.trim());
        }
        texto += extraerTextoHistorial(data);
      } catch {
        // Evento SSE inválido: se omite para no mostrar JSON crudo.
      }
    }
    if (esSse && texto.trim()) return texto;
  }

  return content;
}

function SourceCard({ fragmento }: { fragmento: AISearchResult }) {
  return (
    <div className="space-y-1 rounded-xl border border-white/[0.06] bg-[#0B0E14]/60 p-3 text-sm text-slate-200">
      <div className="flex items-center gap-2 font-medium">
        <FileText className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
        <span className="truncate">{fragmento.documento_titulo}</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Badge
          variant="secondary"
          className="border border-white/10 bg-white/[0.06] text-xs text-slate-300"
        >
          {fragmento.documento_tipo}
        </Badge>
        {fragmento.categoria && (
          <Badge
            variant="outline"
            className="border-white/10 bg-transparent text-xs text-slate-400"
          >
            {fragmento.categoria}
          </Badge>
        )}
        <Badge
          variant="outline"
          className="flex items-center gap-1 border-white/10 bg-transparent text-xs tabular-nums text-slate-400"
        >
          <BarChart3 className="h-3 w-3" />
          {(fragmento.similitud * 100).toFixed(0)}%
        </Badge>
      </div>
      {fragmento.etiquetas && fragmento.etiquetas.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {fragmento.etiquetas.map((tag, i) => (
            <span key={i} className="inline-flex items-center gap-1 text-xs text-slate-500">
              <Tag className="h-3 w-3" />
              {tag}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function FeedbackButtons({
  onFeedback,
}: {
  onFeedback?: (fueUtil: boolean, comentario?: string) => void;
}) {
  const [selected, setSelected] = useState<"yes" | "no" | null>(null);
  const [comentario, setComentario] = useState("");
  const [showComment, setShowComment] = useState(false);

  if (!onFeedback) return null;

  const handleFeedback = (fueUtil: boolean) => {
    setSelected(fueUtil ? "yes" : "no");
    if (fueUtil) {
      onFeedback(true);
    } else {
      setShowComment(true);
    }
  };

  const submitComment = () => {
    onFeedback(false, comentario);
    setShowComment(false);
  };

  if (selected) {
    return (
      <div className="text-sm text-slate-400">
        {selected === "yes"
          ? "Gracias por tu retroalimentación"
          : "Gracias, tu comentario nos ayuda a mejorar"}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm text-slate-400">
        <span>¿Te fue útil esta respuesta?</span>
        <button
          type="button"
          onClick={() => handleFeedback(true)}
          className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-emerald-500/10 hover:text-emerald-300"
          title="Sí, me ayudó"
          aria-label="Sí, me ayudó"
        >
          <ThumbsUp className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => handleFeedback(false)}
          className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-rose-500/10 hover:text-rose-300"
          title="No resolvió mi duda"
          aria-label="No resolvió mi duda"
        >
          <ThumbsDown className="w-3.5 h-3.5" />
        </button>
      </div>
      {showComment && (
        <div className="flex gap-2">
          <input
            type="text"
            value={comentario}
            onChange={(e) => setComentario(e.target.value)}
            placeholder="¿Qué información te faltó?"
            className="flex h-9 w-full rounded-lg border border-white/[0.08] bg-[#0B0E14] px-3 py-1 text-sm text-slate-200 shadow-sm placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            autoFocus
          />
          <button
            type="button"
            onClick={submitComment}
            className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-3 py-1 text-sm text-white transition-colors hover:bg-indigo-500"
          >
            Enviar
          </button>
        </div>
      )}
    </div>
  );
}

export function ChatMessage({ message, showFeedback, onFeedback }: ChatMessageProps) {
  const isUser = message.role === "user";
  const contenido = isUser ? message.content : normalizarContenido(message.content);

  return (
    <div className={`flex gap-3 ${isUser ? "flex-row-reverse" : ""}`}>
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
          isUser
            ? "bg-indigo-600 text-white"
            : "border border-indigo-500/20 bg-indigo-500/10 text-indigo-400"
        }`}
      >
        {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
      </div>

      <div className={`flex max-w-[80%] flex-col gap-2 ${isUser ? "items-end" : ""}`}>
        <div
          className={`rounded-2xl px-4 py-3 ${
            isUser
              ? "bg-indigo-600 text-white"
              : "border border-white/[0.06] bg-[#131722] text-slate-100"
          }`}
        >
          <div className="prose prose-sm dark:prose-invert max-w-none prose-code:rounded prose-code:bg-white/[0.08] prose-code:px-1.5 prose-code:py-0.5 prose-code:before:content-none prose-code:after:content-none prose-pre:border prose-pre:border-white/[0.08] prose-pre:bg-[#0B0E14]">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{contenido}</ReactMarkdown>
          </div>
        </div>

        {!isUser && message.fragmentos && message.fragmentos.length > 0 && (
          <div className="w-full space-y-2">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <BarChart3 className="h-3.5 w-3.5" />
              <span>Confianza: {(message.confianza! * 100).toFixed(0)}%</span>
              {message.modelo && (
                <>
                  <span>·</span>
                  <span>Modelo: {message.modelo}</span>
                </>
              )}
            </div>

            <Separator className="bg-white/[0.06]" />

            <div className="space-y-1.5">
              <p className="flex items-center gap-1 text-xs font-medium text-slate-400">
                <FileText className="h-3.5 w-3.5" />
                Fuentes utilizadas ({message.fragmentos.length})
              </p>
              <div className="grid gap-1.5">
                {message.fragmentos.map((f, i) => (
                  <SourceCard key={i} fragmento={f} />
                ))}
              </div>
            </div>
          </div>
        )}

        {!isUser && showFeedback && onFeedback && (
          <div className="px-1">
            <FeedbackButtons onFeedback={onFeedback} />
          </div>
        )}
      </div>
    </div>
  );
}
