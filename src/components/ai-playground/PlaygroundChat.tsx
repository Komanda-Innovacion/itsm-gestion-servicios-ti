import { useState, useRef, useEffect } from "react";
import {
  Bot,
  User,
  Copy,
  X,
  Loader2,
  AlertCircle,
  MessageSquare,
  Send,
  Trash2,
  RefreshCw,
  Download,
  BarChart3,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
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

function ToolResultCard({ tool }: { tool: PlaygroundChatToolResult }) {
  const label = TOOL_LABELS[tool.nombre] || tool.nombre;
  const icon = TOOL_ICONS[tool.nombre] || <Zap className="h-4 w-4" />;
  const isError = !tool.ok;

  return (
    <Card
      className={cn(
        "mt-3 border transition-colors",
        isError
          ? "border-destructive/30 bg-destructive/5"
          : "border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20",
      )}
    >
      <div className="p-3">
        <div
          className={cn(
            "flex items-center gap-2 text-sm font-medium",
            isError ? "text-destructive" : "text-amber-800 dark:text-amber-200",
          )}
        >
          {icon}
          <span>{label}</span>
          <Badge variant={isError ? "destructive" : "default"} className="ml-auto text-xs">
            {isError ? "Error" : "OK"}
          </Badge>
        </div>

        {tool.argumentos && (
          <details className="mt-2">
            <summary
              className={cn(
                "text-xs cursor-pointer hover:underline",
                isError ? "text-destructive/80" : "text-amber-700 dark:text-amber-300",
              )}
            >
              Argumentos enviados
            </summary>
            <pre
              className={cn(
                "mt-1 text-xs p-2 rounded overflow-auto",
                isError ? "bg-destructive/10" : "bg-amber-100 dark:bg-amber-900/30",
              )}
            >
              {JSON.stringify(tool.argumentos, null, 2)}
            </pre>
          </details>
        )}

        {isError && tool.error && (
          <div className="mt-2 text-sm text-red-700 dark:text-red-300">{tool.error}</div>
        )}
      </div>
    </Card>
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
    <div className={cn("flex gap-3 transition-all duration-200", isUser ? "flex-row-reverse" : "")}>
      <div
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors",
          isUser ? "bg-primary text-primary-foreground" : "bg-muted/30 group-hover:bg-muted/50",
        )}
      >
        {isUser ? <User className="h-4 w-4" /> : <Bot className="h-5 w-4" />}
      </div>

      <div className={cn("flex flex-col gap-2 max-w-[80%]", isUser ? "items-end" : "")}>
        <div
          className={cn(
            "rounded-2xl px-4 py-3 transition-shadow",
            isUser
              ? "bg-primary text-primary-foreground shadow-md"
              : "bg-muted/30 border hover:shadow-sm",
          )}
        >
          <div className="prose prose-sm dark:prose-invert max-w-none prose-code:before:content-none prose-code:after:content-none prose-code:bg-muted prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded prose-pre:bg-muted prose-pre:border">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                code: ({ children, ...props }) => (
                  <code {...props} className="bg-muted px-1.5 py-0.5 rounded text-sm">
                    {String(children).replace(/\n$/, "")}
                  </code>
                ),
                pre: ({ children, ...props }) => (
                  <pre {...props} className="bg-muted border p-3 rounded overflow-x-auto">
                    {children}
                  </pre>
                ),
              }}
            >
              {message.content}
            </ReactMarkdown>
          </div>
        </div>

        {!isUser && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            {message.modelo && (
              <Badge variant="secondary" className="gap-1">
                <MessageSquare className="h-3 w-3" />
                <span className="hidden sm:inline">{message.modelo}</span>
                <span className="sm:hidden">{message.modelo.split("/").pop()}</span>
              </Badge>
            )}
            {message.latencia_ms && (
              <Badge variant="outline" className="gap-1">
                <Loader2 className="h-3 w-3" />
                {formatDuration(message.latencia_ms)}
              </Badge>
            )}
            {formattedTime && <time dateTime={message.timestamp}>{formattedTime}</time>}
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => onCopy(message.content)}
                    className="p-1 rounded-md hover:bg-muted transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                    title="Copiar respuesta"
                    aria-label="Copiar respuesta"
                  >
                    <Copy className="h-4 w-4" />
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
            <Separator className="my-2" />
            <p className="text-xs font-medium text-muted-foreground flex items-center gap-1">
              <Zap className="h-3.5 w-3.5" />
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
          <div className="flex items-center gap-2 text-sm text-destructive">
            <AlertCircle className="h-4 w-4" />
            <span>{message.error}</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => window.location.reload()}
              className="hover:bg-destructive/10"
            >
              <RefreshCw className="h-3 w-3 mr-1" />
              Reintentar
            </Button>
          </div>
        )}

        {isUser && formattedTime && (
          <time dateTime={message.timestamp} className="text-xs text-muted-foreground opacity-70">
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
    <div className="space-y-3 animate-in fade-in-0 zoom-in-95 duration-300">
      <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <Zap className="h-4 w-4 text-primary" />
        <span>Preguntas sugeridas</span>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {questions.map((q, i) => (
          <Card
            key={i}
            className={cn(
              "p-3 cursor-pointer transition-all duration-200 hover:shadow-md",
              isLoading
                ? "opacity-50 cursor-not-allowed"
                : "hover:border-primary/40 hover:-translate-y-0.5",
            )}
            onClick={() => {
              if (!isLoading) {
                onSelect(q.texto);
              }
            }}
          >
            <p className="text-sm font-medium leading-tight">{q.texto}</p>
            {q.descripcion && (
              <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{q.descripcion}</p>
            )}
          </Card>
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
                  className="hover:bg-accent/50"
                >
                  <Download className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="end">
                <p>Exportar conversación</p>
              </TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowConfirmOpen(true)}
                  className="hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="end">
                <p>Limpiar conversación</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>

          <Dialog open={showConfirmOpen} onOpenChange={setShowConfirmOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>¿Estás seguro?</DialogTitle>
                <DialogDescription>
                  Se eliminarán todos los mensajes de esta conversación. Esta acción no se puede
                  deshacer.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => setShowConfirmOpen(false)}>
                  Cancelar
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => {
                    onClear();
                    setShowConfirmOpen(false);
                  }}
                >
                  Limpiar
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
    setMessages([]);
    setShowSuggestions(true);
    setInputValue("");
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
    <div className={cn("flex h-full flex-col", className)}>
      {/* Header */}
      <div className="flex items-center justify-between border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
            <Bot className="h-6 w-6 text-primary" />
          </div>
          <div>
            <h2 className="text-lg font-semibold">AI Playground</h2>
            <p className="text-sm text-muted-foreground">
              Consulta datos del ITSM con lenguaje natural
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Badge variant={isLoading ? "default" : "secondary"} className="gap-1.5">
            {isLoading ? (
              <>
                <Loader2 className="h-3 w-3 animate-spin" />
                <span className="hidden sm:inline">Procesando...</span>
                <span className="sm:hidden">Procesando</span>
              </>
            ) : (
              <>
                <Zap className="h-3 w-3" />
                <span className="hidden sm:inline">Listo</span>
              </>
            )}
          </Badge>
          <HeaderActions messages={messages} onClear={handleClear} onExport={handleExport} />
        </div>
      </div>

      {/* Conversation area */}
      <div className="flex-1 overflow-hidden">
        <ScrollArea className="h-full">
          <div ref={scrollRef} className="px-4 py-6 space-y-1">
            {messages.length === 0 && showSuggestions ? (
              <div className="flex flex-col items-center justify-center min-h-[calc(100vh-300px)] text-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-primary/10 mb-6">
                  <Bot className="h-10 w-10 text-primary/60" />
                </div>
                <h3 className="text-2xl font-bold mb-2">AI Playground</h3>
                <p className="text-muted-foreground max-w-md mb-8 text-center">
                  Haz preguntas en lenguaje natural sobre los datos del ITSM. La IA consultará los
                  datos reales y te responderá con métricas, tablas y referencias a tickets.
                </p>
                <SuggestedQuestions onSelect={setInputValue} isLoading={isLoading} />
              </div>
            ) : (
              <>
                {messages.map((msg) => (
                  <MessageBubble key={msg.id} message={msg} onCopy={copyToClipboard} />
                ))}

                {isLoading && (
                  <div className="flex gap-3 animate-in fade-in-0 zoom-in-95 duration-200">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted/30">
                      <Bot className="h-5 w-4" />
                    </div>
                    <div className="flex flex-col gap-2 max-w-[80%]">
                      <div className="rounded-2xl bg-muted/30 border px-4 py-3">
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Analizando datos del ITSM...</span>
                        </div>
                        <div className="mt-2 flex items-center gap-1">
                          <div className="h-1.5 w-1.5 rounded-full bg-muted-foreground/40 animate-pulse" />
                          <div className="h-1.5 w-1.5 rounded-full bg-muted-foreground/40 animate-pulse delay-75" />
                          <div className="h-1.5 w-1.5 rounded-full bg-muted-foreground/40 animate-pulse delay-150" />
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
      <div className="border-t bg-background/95 p-4">
        <div className="flex gap-3 items-end">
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
                "w-full min-h-[50px] max-h-[160px] resize-none text-sm",
                "transition-all duration-200",
                "border-input focus:border-primary/50 focus:ring-1 focus:ring-primary/20",
              )}
              rows={2}
              maxLength={1000}
            />
            <div className="flex justify-between items-center mt-1">
              <p className="text-xs text-muted-foreground">
                <kbd className="px-1.5 py-0.5 bg-muted rounded text-[10px]">Enter</kbd> enviar ·{" "}
                <kbd className="px-1.5 py-0.5 bg-muted rounded text-[10px]">Shift+Enter</kbd> nueva
                línea
              </p>
              <p className="text-xs text-muted-foreground">{inputValue.length}/1000</p>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Button
              onClick={handleSend}
              disabled={!canSend}
              className="h-10 w-10 p-0"
              size="icon"
              aria-label={isLoading ? "Enviando..." : "Enviar pregunta"}
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
            {isLoading && (
              <Button
                variant="outline"
                size="icon"
                onClick={handleStop}
                className={cn("h-10 w-10 transition-all", isStopping && "scale-90 opacity-50")}
                aria-label="Detener generación"
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
