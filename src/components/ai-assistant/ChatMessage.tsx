import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Bot, User, FileText, Tag, BarChart3 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import type { ChatMessage as ChatMessageType, AISearchResult } from "@/types/ai-assistant";

interface ChatMessageProps {
  message: ChatMessageType;
  showFeedback?: boolean;
  onFeedback?: (fueUtil: boolean, comentario?: string) => void;
}

function SourceCard({ fragmento }: { fragmento: AISearchResult }) {
  return (
    <div className="rounded-lg border bg-muted/30 p-3 text-sm space-y-1">
      <div className="flex items-center gap-2 font-medium">
        <FileText className="h-3.5 w-3.5 text-primary" />
        <span className="truncate">{fragmento.documento_titulo}</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Badge variant="secondary" className="text-xs">
          {fragmento.documento_tipo}
        </Badge>
        {fragmento.categoria && (
          <Badge variant="outline" className="text-xs">
            {fragmento.categoria}
          </Badge>
        )}
        <Badge variant="outline" className="text-xs flex items-center gap-1">
          <BarChart3 className="h-3 w-3" />
          {(fragmento.similitud * 100).toFixed(0)}%
        </Badge>
      </div>
      {fragmento.etiquetas && fragmento.etiquetas.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {fragmento.etiquetas.map((tag, i) => (
            <span key={i} className="inline-flex items-center gap-1 text-xs text-muted-foreground">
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
      <div className="text-sm text-muted-foreground">
        {selected === "yes"
          ? "Gracias por tu retroalimentación"
          : "Gracias, tu comentario nos ayuda a mejorar"}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <span>¿Te fue útil esta respuesta?</span>
        <button
          onClick={() => handleFeedback(true)}
          className="p-1.5 rounded-md hover:bg-green-100 hover:text-green-700 dark:hover:bg-green-900/30 transition-colors"
          title="Sí, me ayudó"
        >
          👍
        </button>
        <button
          onClick={() => handleFeedback(false)}
          className="p-1.5 rounded-md hover:bg-red-100 hover:text-red-700 dark:hover:bg-red-900/30 transition-colors"
          title="No resolvió mi duda"
        >
          👎
        </button>
      </div>
      {showComment && (
        <div className="flex gap-2">
          <input
            type="text"
            value={comentario}
            onChange={(e) => setComentario(e.target.value)}
            placeholder="¿Qué información te faltó?"
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
            autoFocus
          />
          <button
            onClick={submitComment}
            className="inline-flex items-center justify-center rounded-md bg-primary px-3 py-1 text-sm text-primary-foreground hover:bg-primary/90"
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

  return (
    <div className={`flex gap-3 ${isUser ? "flex-row-reverse" : ""}`}>
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
          isUser ? "bg-primary text-primary-foreground" : "bg-muted"
        }`}
      >
        {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
      </div>

      <div className={`flex flex-col gap-2 max-w-[80%] ${isUser ? "items-end" : ""}`}>
        <div
          className={`rounded-2xl px-4 py-3 ${
            isUser ? "bg-primary text-primary-foreground" : "bg-muted/50 border"
          }`}
        >
          <div className="prose prose-sm dark:prose-invert max-w-none prose-code:before:content-none prose-code:after:content-none prose-code:bg-muted prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded prose-pre:bg-muted prose-pre:border">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
          </div>
        </div>

        {!isUser && message.fragmentos && message.fragmentos.length > 0 && (
          <div className="w-full space-y-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <BarChart3 className="h-3.5 w-3.5" />
              <span>Confianza: {(message.confianza! * 100).toFixed(0)}%</span>
              {message.modelo && (
                <>
                  <span>·</span>
                  <span>Modelo: {message.modelo}</span>
                </>
              )}
            </div>

            <Separator />

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground flex items-center gap-1">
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
