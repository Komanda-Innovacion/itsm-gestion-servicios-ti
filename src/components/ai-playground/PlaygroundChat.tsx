import { useState, useRef, useEffect } from "react";
import {
  ArrowUpRight,
  Bot,
  User,
  Copy,
  X,
  Loader2,
  AlertCircle,
  MessageSquare,
  Send,
  RotateCcw,
  Download,
  BarChart3,
  Zap,
} from "lucide-react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { playgroundService } from "@/services/ai/playgroundService";
import { toast as sonner } from "sonner";
import type { PlaygroundMessage, PlaygroundChatToolResult } from "@/types/ai-playground";
import { PLAYGROUND_SUGGESTED_QUESTIONS } from "@/types/ai-playground";
import { v4 as uuidv4 } from "uuid";
import { format } from "date-fns";
import { es } from "date-fns/locale";

interface PlaygroundChatProps {
  className?: string;
}

const TOOL_LABELS: Record<string, string> = {
  get_ticket_summary: "Resumen de tickets",
};

const TOOL_ICONS: Record<string, React.ReactNode> = {
  get_ticket_summary: <BarChart3 className="h-4 w-4" />,
};

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

const COMPONENTES_MARKDOWN: Components = {
  p: ({ children }) => (
    <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-200 [&:not(:first-child)]:mt-2">
      {children}
    </p>
  ),
  strong: ({ children }) => <strong className="font-semibold text-white">{children}</strong>,
  em: ({ children }) => <em className="italic text-slate-200">{children}</em>,
  ul: ({ children }) => (
    <ul className="my-2 list-disc space-y-1.5 pl-4 text-sm leading-relaxed text-slate-200 marker:text-slate-500 [&:first-child]:mt-0 [&:last-child]:mb-0">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="my-2 list-decimal space-y-1.5 pl-4 text-sm leading-relaxed text-slate-200 marker:text-slate-500 [&:first-child]:mt-0 [&:last-child]:mb-0">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="whitespace-pre-wrap pl-0.5">{children}</li>,
  h1: ({ children }) => (
    <h4 className="mb-1 mt-3 text-sm font-semibold text-white first:mt-0">{children}</h4>
  ),
  h2: ({ children }) => (
    <h4 className="mb-1 mt-3 text-sm font-semibold text-white first:mt-0">{children}</h4>
  ),
  h3: ({ children }) => (
    <h4 className="mb-1 mt-3 text-sm font-semibold text-white first:mt-0">{children}</h4>
  ),
  h4: ({ children }) => (
    <h4 className="mb-1 mt-3 text-sm font-semibold text-white first:mt-0">{children}</h4>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-2 rounded-lg border-l-2 border-indigo-500/40 bg-white/[0.04] px-3 py-2 text-slate-300">
      {children}
    </blockquote>
  ),
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      className="text-indigo-300 underline underline-offset-2 hover:text-indigo-200"
    >
      {children}
    </a>
  ),
  code: ({ className, children }) => (
    <code
      className={cn(
        "rounded bg-white/[0.06] px-1 py-0.5 font-mono text-[12px] text-slate-100",
        className,
      )}
    >
      {children}
    </code>
  ),
  pre: ({ children }) => (
    <pre className="my-2 overflow-x-auto rounded-lg border border-white/[0.06] bg-[#0B0E14] p-3 text-xs leading-relaxed [&>code]:bg-transparent [&>code]:p-0">
      {children}
    </pre>
  ),
  hr: () => <hr className="my-3 border-white/[0.08]" />,
  table: ({ children }) => (
    <div className="my-2 overflow-x-auto rounded-lg border border-white/[0.06]">
      <table className="w-full border-collapse text-left text-xs tabular-nums">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border-b border-white/[0.08] bg-white/[0.03] px-3 py-2 font-medium text-slate-300 tabular-nums">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border-b border-white/[0.05] px-3 py-2 text-slate-200 tabular-nums [tr:last-child_&]:border-b-0">
      {children}
    </td>
  ),
};

function ToolResultCard({ tool }: { tool: PlaygroundChatToolResult }) {
  const label = TOOL_LABELS[tool.nombre] || tool.nombre;
  const icon = TOOL_ICONS[tool.nombre] || <Zap className="h-4 w-4" />;
  const isError = !tool.ok;

  return (
    <div
      className={cn(
        "mt-3 rounded-xl border p-3 transition-colors",
        isError
          ? "border-rose-500/20 bg-rose-500/[0.06]"
          : "border-white/[0.06] bg-white/[0.02]",
      )}
    >
      <div
        className={cn(
          "flex items-center gap-2 text-sm font-medium",
          isError ? "text-rose-300" : "text-slate-200",
        )}
      >
        <span className={isError ? "text-rose-400" : "text-indigo-400"}>{icon}</span>
        <span>{label}</span>
        <Badge
          variant="outline"
          className={cn(
            "ml-auto text-[10px] font-medium",
            isError
              ? "border border-rose-500/20 bg-rose-500/10 text-rose-300"
              : "border border-emerald-500/20 bg-emerald-500/10 text-emerald-400",
          )}
        >
          {isError ? "Error" : "OK"}
        </Badge>
      </div>

      {tool.argumentos && (
        <details className="mt-2">
          <summary
            className={cn(
              "cursor-pointer text-xs hover:underline",
              isError ? "text-rose-300/80" : "text-slate-400 hover:text-slate-200",
            )}
          >
            Argumentos enviados
          </summary>
          <pre
            className={cn(
              "mt-1 overflow-auto rounded-lg border border-white/[0.06] p-2 text-xs",
              isError ? "bg-rose-500/[0.06] text-rose-200" : "bg-[#0B0E14] text-slate-300",
            )}
          >
            {JSON.stringify(tool.argumentos, null, 2)}
          </pre>
        </details>
      )}

      {isError && tool.error && (
        <div className="mt-2 text-sm text-rose-300">{tool.error}</div>
      )}
    </div>
  );
}

function MessageBubble({
  message,
  onCopy,
}: {
  message: PlaygroundMessage;
  onCopy: (text: string) => void;
}) {
  const isUser = message.role === "user";
  const formattedTime = message.timestamp
    ? format(new Date(message.timestamp), "HH:mm", { locale: es })
    : null;

  return (
    <div className={cn("flex gap-3 transition-all duration-200", isUser ? "flex-row-reverse" : "items-start")}>
      <div
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-colors",
          isUser
            ? "border-indigo-500/30 bg-indigo-600 text-white"
            : "border-indigo-500/20 bg-indigo-500/10 text-indigo-400",
        )}
      >
        {isUser ? (
          <User className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Bot className="h-4 w-4" aria-hidden="true" />
        )}
      </div>

      <div
        className={cn(
          "flex min-w-0 max-w-[85%] flex-col gap-2",
          isUser ? "items-end" : "items-start",
        )}
      >
        {(isUser || message.content) && (
          <div
            className={cn(
              "rounded-2xl px-4 py-3",
              isUser
                ? "bg-indigo-600 text-white shadow-md"
                : "w-full border border-white/[0.06] bg-[#131722] text-slate-100",
            )}
          >
            {isUser ? (
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                {message.content}
              </p>
            ) : (
              <div className="min-w-0 text-sm leading-relaxed text-slate-200">
                <ReactMarkdown remarkPlugins={[remarkGfm]} components={COMPONENTES_MARKDOWN}>
                  {message.content}
                </ReactMarkdown>
              </div>
            )}
          </div>
        )}

        {!isUser && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular-nums">
            {message.modelo && (
              <Badge
                variant="outline"
                className="gap-1 border border-white/[0.06] bg-white/[0.04] text-[10px] font-medium text-slate-300"
              >
                <MessageSquare className="h-3 w-3" aria-hidden="true" />
                <span className="hidden sm:inline">{message.modelo}</span>
                <span className="sm:hidden">{message.modelo.split("/").pop()}</span>
              </Badge>
            )}
            {message.latencia_ms && (
              <Badge
                variant="outline"
                className="gap-1 border border-white/[0.06] bg-white/[0.04] text-[10px] font-medium text-slate-300 tabular-nums"
              >
                <Loader2 className="h-3 w-3" aria-hidden="true" />
                {formatDuration(message.latencia_ms)}
              </Badge>
            )}
            {formattedTime && <time dateTime={message.timestamp}>{formattedTime}</time>}
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => onCopy(message.content)}
                    className="rounded-md p-1 text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30"
                    title="Copiar respuesta"
                    aria-label="Copiar respuesta"
                  >
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" align="center">
                  <p>Copiar al portapapeles</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
        )}

        {!isUser && message.herramientas && message.herramientas.length > 0 && (
          <div className="w-full space-y-2">
            <Separator className="my-2 bg-white/[0.06]" />
            <p className="flex items-center gap-1 text-xs font-medium text-slate-400">
              <Zap className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
              Herramientas utilizadas ({message.herramientas.filter((t) => t.ok).length} /{" "}
              {message.herramientas.length})
            </p>
            <div className="space-y-1.5">
              {message.herramientas.map((t, i) => (
                <ToolResultCard key={i} tool={t} />
              ))}
            </div>
          </div>
        )}

        {message.error && (
          <div className="flex items-center gap-2 text-sm text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{message.error}</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => window.location.reload()}
              className="text-rose-300 hover:bg-rose-500/10 hover:text-rose-200"
            >
              <RotateCcw className="mr-1 h-3 w-3" aria-hidden="true" />
              Reintentar
            </Button>
          </div>
        )}

        {isUser && formattedTime && (
          <time dateTime={message.timestamp} className="text-xs text-slate-500 tabular-nums">
            {formattedTime}
          </time>
        )}
      </div>
    </div>
  );
}

function SuggestedQuestions({
  onSelect,
  isLoading,
}: {
  onSelect: (q: string) => void;
  isLoading: boolean;
}) {
  const questions = PLAYGROUND_SUGGESTED_QUESTIONS.filter((q) => q.habilitada);

  if (questions.length === 0) return null;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-3 animate-in fade-in-0 zoom-in-95 duration-300">
      <div className="flex items-center gap-2 text-sm font-medium text-slate-300">
        <Zap className="h-4 w-4 text-indigo-400" aria-hidden="true" />
        <span>Preguntas sugeridas</span>
      </div>
      <div className="mx-auto grid max-w-4xl gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {questions.map((q, i) => (
          <button
            key={i}
            type="button"
            disabled={isLoading}
            onClick={() => {
              if (!isLoading) {
                onSelect(q.texto);
              }
            }}
            className={cn(
              "group relative text-left flex flex-col justify-between p-4 rounded-xl bg-[#131722] border border-white/[0.06] hover:border-indigo-500/40 hover:bg-white/[0.03] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30",
              isLoading ? "cursor-not-allowed opacity-50" : "cursor-pointer",
            )}
          >
            <ArrowUpRight
              className="absolute right-3.5 top-3.5 w-3.5 h-3.5 text-slate-500 transition-colors group-hover:text-indigo-400"
              aria-hidden="true"
            />
            <p className="pr-5 text-sm font-medium leading-snug text-slate-100">{q.texto}</p>
            {q.descripcion && (
              <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-400">
                {q.descripcion}
              </p>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

function HeaderActions({
  messages,
  onClear,
  onExport,
}: {
  messages: PlaygroundMessage[];
  onClear: () => void;
  onExport: () => void;
}) {
  const [showConfirmOpen, setShowConfirmOpen] = useState(false);

  const handleExport = () => {
    const conversation = {
      generado_en: new Date().toISOString(),
      mensajes: messages.map((m) => ({
        role: m.role,
        content: m.content,
        timestamp: m.timestamp,
        modelo: m.modelo,
        latencia_ms: m.latencia_ms,
      })),
    };
    const blob = new Blob([JSON.stringify(conversation, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `playground-conversation-${format(new Date(), "yyyy-MM-dd-HHmm")}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onExport();
  };

  return (
    <div className="flex items-center gap-2">
      {messages.length > 0 && (
        <>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleExport}
                  aria-label="Exportar conversación"
                  className="h-8 w-8 p-0 text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="end">
                <p>Exportar conversación</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowConfirmOpen(true)}
            className="h-8 gap-1.5 border border-white/[0.06] px-2.5 text-xs text-slate-300 hover:bg-white/[0.06] hover:text-slate-100"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Nueva consulta</span>
            <span className="sm:hidden">Limpiar chat</span>
          </Button>

          <Dialog open={showConfirmOpen} onOpenChange={setShowConfirmOpen}>
            <DialogContent className="ki-portal rounded-2xl border border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
              <DialogHeader>
                <DialogTitle className="text-slate-100">¿Iniciar una nueva consulta?</DialogTitle>
                <DialogDescription className="text-slate-400">
                  Se limpiará la conversación actual y volverás a la pantalla de preguntas
                  sugeridas. Esta acción no se puede deshacer.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setShowConfirmOpen(false)}
                  className="border-white/[0.08] bg-transparent text-slate-300 hover:bg-white/[0.06] hover:text-slate-100"
                >
                  Cancelar
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => {
                    onClear();
                    setShowConfirmOpen(false);
                  }}
                >
                  Limpiar chat
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
}

export function PlaygroundChat({ className }: PlaygroundChatProps) {
  const [messages, setMessages] = useState<PlaygroundMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(true);
  const [isStopping, setIsStopping] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<{ cancelled: boolean }>({ cancelled: false });

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      sonner.success("Copiado al portapapeles");
    } catch {
      sonner.error("No se pudo copiar");
    }
  };

  const handleSend = async () => {
    const pregunta = inputValue.trim();
    if (!pregunta || isLoading) return;

    setShowSuggestions(false);

    const userMsg: PlaygroundMessage = {
      id: uuidv4(),
      role: "user",
      content: pregunta,
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputValue("");
    setIsLoading(true);
    abortRef.current.cancelled = false;

    try {
      const response = await playgroundService.chat(pregunta);

      if (abortRef.current.cancelled) return;

      const assistantMsg: PlaygroundMessage = {
        id: uuidv4(),
        role: "assistant",
        content: response.respuesta,
        timestamp: new Date().toISOString(),
        herramientas: response.herramientas,
        modelo: response.modelo_usado,
        latencia_ms: response.latencia_ms,
        error: response.incompleto
          ? "La respuesta quedó incompleta (límite de pasos alcanzado)"
          : undefined,
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (error) {
      if (abortRef.current.cancelled) return;

      const errorMsg = error instanceof Error ? error.message : "Error desconocido";

      setMessages((prev) => [
        ...prev,
        {
          id: uuidv4(),
          role: "assistant",
          content: "",
          timestamp: new Date().toISOString(),
          error: errorMsg,
        },
      ]);
      sonner.error("No se pudo consultar el Playground");
    } finally {
      setIsLoading(false);
    }
  };

  const handleStop = () => {
    abortRef.current.cancelled = true;
    setIsLoading(false);
    setIsStopping(true);
    setTimeout(() => setIsStopping(false), 1000);
  };

  const handleClear = () => {
    abortRef.current.cancelled = true;
    setIsLoading(false);
    setMessages([]);
    setShowSuggestions(true);
    setInputValue("");
  };

  const handleSelectSuggestion = (pregunta: string) => {
    setInputValue(pregunta);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const handleExport = () => {
    sonner.success("Conversación exportada correctamente");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputValue(e.target.value);
    // Reset height to allow shrink
    e.target.style.height = "auto";
    e.target.style.height = `${e.target.scrollHeight}px`;
  };

  const canSend = inputValue.trim().length > 0 && !isLoading;

  return (
    <div
      className={cn(
        "flex h-full flex-col overflow-hidden rounded-2xl border border-white/[0.06] bg-[#0B0E14] text-slate-100",
        className,
      )}
    >
      {/* Header */}
      <header className="flex items-center justify-between gap-3 border-b border-white/[0.06] bg-[#0B0E14]/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-[#0B0E14]/80">
        <div className="min-w-0">
          <h2 className="type-section-title flex items-center gap-2 text-slate-100">
            <Bot className="h-5 w-5 shrink-0 text-indigo-400" aria-hidden="true" />
            AI Playground
          </h2>
          <p className="type-meta mt-1 text-slate-400">
            Consulta datos del ITSM con lenguaje natural
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            className={cn(
              "gap-1.5 shadow-none",
              isLoading
                ? "bg-indigo-500/10 text-indigo-400 border border-indigo-500/20"
                : "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20",
            )}
          >
            {isLoading ? (
              <>
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                <span className="hidden sm:inline">Procesando...</span>
                <span className="sm:hidden">Procesando</span>
              </>
            ) : (
              <>
                <Zap className="h-3 w-3" aria-hidden="true" />
                <span>Listo</span>
              </>
            )}
          </Badge>
          <HeaderActions messages={messages} onClear={handleClear} onExport={handleExport} />
        </div>
      </header>

      {/* Conversation area */}
      <div className="min-h-0 flex-1 overflow-hidden">
        <ScrollArea className="h-full">
          <div ref={scrollRef} className="space-y-4 px-4 py-6">
            {messages.length === 0 && showSuggestions ? (
              <div className="flex min-h-[calc(100vh-300px)] flex-col items-center justify-center px-2 text-center">
                <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-2xl border border-indigo-500/20 bg-indigo-500/10 text-indigo-400">
                  <Bot className="h-10 w-10" aria-hidden="true" />
                </div>
                <h3 className="type-section-title mb-2 text-slate-100">AI Playground</h3>
                <p className="type-meta mb-8 max-w-md text-center text-slate-400">
                  Haz preguntas en lenguaje natural sobre los datos del ITSM. La IA consultará los
                  datos reales y te responderá con métricas, tablas y referencias a tickets.
                </p>
                <SuggestedQuestions onSelect={handleSelectSuggestion} isLoading={isLoading} />
              </div>
            ) : (
              <>
                {messages.map((msg) => (
                  <MessageBubble key={msg.id} message={msg} onCopy={copyToClipboard} />
                ))}

                {isLoading && (
                  <div className="flex items-start gap-3 animate-in fade-in-0 zoom-in-95 duration-200">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-indigo-500/20 bg-indigo-500/10 text-indigo-400">
                      <Bot className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="max-w-[85%]">
                      <div className="rounded-2xl border border-white/[0.06] bg-[#131722] px-4 py-3">
                        <div className="flex items-center gap-2 text-sm text-slate-400">
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          <span>Analizando datos del ITSM...</span>
                        </div>
                        <div className="mt-2 flex items-center gap-1">
                          <div className="h-1.5 w-1.5 rounded-full bg-slate-500/60 animate-pulse" />
                          <div className="h-1.5 w-1.5 rounded-full bg-slate-500/60 animate-pulse delay-75" />
                          <div className="h-1.5 w-1.5 rounded-full bg-slate-500/60 animate-pulse delay-150" />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </ScrollArea>
      </div>

      {/* Input area */}
      <div className="border-t border-white/[0.06] bg-[#0B0E14] p-4">
        <div className="flex items-end gap-3">
          <div className="flex-1">
            <Textarea
              ref={textareaRef}
              value={inputValue}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              placeholder={
                isLoading ? "Procesando..." : "Escribe tu pregunta sobre los datos del ITSM..."
              }
              disabled={isLoading}
              className={cn(
                "w-full min-h-[50px] max-h-[160px] resize-none rounded-xl text-sm",
                "border-white/[0.08] bg-white/[0.03] text-slate-100 placeholder:text-slate-500",
                "transition-all duration-200",
                "focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20",
                "focus-visible:border-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0",
              )}
              rows={2}
              maxLength={1000}
            />
            <div className="mt-1 flex items-center justify-between">
              <p className="type-meta text-slate-500">
                <kbd className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-slate-300">
                  Enter
                </kbd>{" "}
                enviar ·{" "}
                <kbd className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-slate-300">
                  Shift+Enter
                </kbd>{" "}
                nueva línea
              </p>
              <p className="type-meta text-slate-500 tabular-nums">{inputValue.length}/1000</p>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Button
              onClick={handleSend}
              disabled={!canSend}
              className="h-10 w-10 rounded-xl bg-indigo-600 p-0 text-white hover:bg-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0 disabled:bg-white/[0.06] disabled:text-slate-500"
              size="icon"
              aria-label={isLoading ? "Enviando..." : "Enviar pregunta"}
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>
            {isLoading && (
              <Button
                variant="outline"
                size="icon"
                onClick={handleStop}
                className={cn(
                  "h-10 w-10 rounded-xl border-white/[0.08] bg-transparent text-slate-300 transition-all hover:bg-white/[0.06] hover:text-slate-100",
                  isStopping && "scale-90 opacity-50",
                )}
                aria-label="Detener generación"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
