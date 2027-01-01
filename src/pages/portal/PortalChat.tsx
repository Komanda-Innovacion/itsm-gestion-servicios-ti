import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bot,
  Send,
  Sparkles,
  ThumbsUp,
  ThumbsDown,
  FilePlus2,
  Loader2,
  ChevronDown,
  ArrowLeft,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { portalChatService } from "@/services/portalChatService";
import { usePortalIdentity } from "@/hooks/usePortalIdentity";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { PortalChatMessage } from "@/types/portal";

const SUGERENCIAS = [
  "La impresora no imprime y dice 'sin conexión'",
  "No puedo entrar a mi correo",
  "Windows se reinicia constantemente",
];

export default function PortalChat() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const { isLoading: identityLoading } = usePortalIdentity();

  const [sessionId, setSessionId] = useState<string | null>(params.get("sesion"));
  const [messageText, setMessageText] = useState("");
  const [sending, setSending] = useState(false);
  const [errorSend, setErrorSend] = useState<string | null>(null);
  const [resolutionAsked, setResolutionAsked] = useState(false);
  const [resolutionState, setResolutionState] = useState<"none" | "resolved" | "not_resolved">(
    "none",
  );
  const bottomRef = useRef<HTMLDivElement>(null);

  const { data: messages = [], isLoading: messagesLoading } = useQuery({
    queryKey: ["portal-chat-messages", sessionId],
    queryFn: () => portalChatService.fetchMessages(sessionId!),
    enabled: Boolean(sessionId),
    staleTime: 0,
  });

  useEffect(() => {
    queryClient.invalidateQueries({ queryKey: ["portal-chat-messages", sessionId] });
  }, [sessionId, queryClient]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, sending]);

  async function enviar(texto?: string) {
    const q = (texto ?? messageText).trim();
    if (!q || sending) return;
    setSending(true);
    setErrorSend(null);
    try {
      const { sessionId: sid } = await portalChatService.sendMessage(sessionId ?? "", q);
      if (sid && sid !== sessionId) setSessionId(sid);
      await queryClient.invalidateQueries({ queryKey: ["portal-chat-messages", sid] });
      setMessageText("");
      setResolutionAsked(false);
    } catch (e) {
      setErrorSend(e instanceof Error ? e.message : "El asistente no está disponible.");
    } finally {
      setSending(false);
    }
  }

  async function confirmar(resuelta: boolean) {
    if (!sessionId) return;
    try {
      await portalChatService.confirmResolution(sessionId, resuelta);
      setResolutionState(resuelta ? "resolved" : "not_resolved");
      setResolutionAsked(true);
      toast.success(
        resuelta
          ? "Gracias. Nos ayuda a medir la efectividad del autoservicio."
          : "Entendido. Puedes crear una solicitud con el contexto de la conversación.",
      );
    } catch {
      toast.error("No se pudo registrar tu respuesta");
    }
  }

  if (identityLoading) {
    return (
      <div className="max-w-3xl mx-auto space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto flex flex-col h-[calc(100vh-8rem)] space-y-3">
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 rounded-lg px-2.5 py-1.5 text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-100"
          onClick={() => navigate("/portal")}
        >
          <ArrowLeft className="h-4 w-4 mr-1" /> Portal
        </Button>
        <h1 className="type-section-title flex items-center gap-2">
          <Bot className="h-5 w-5 text-indigo-400" />
          Asistente de soporte
        </h1>
      </div>

      {/* Conversación */}
      <Card className="flex-1 overflow-hidden flex flex-col">
        <CardContent className="flex-1 overflow-y-auto p-4 space-y-4">
          {messagesLoading && sessionId ? (
            <Skeleton className="h-20 w-full" />
          ) : messages.length === 0 ? (
            <div className="space-y-3 py-4 text-center">
              <Sparkles className="h-8 w-8 mx-auto text-indigo-400" />
              <p className="type-meta max-w-md mx-auto">
                Describe tu problema y el asistente te guiará paso a paso con guías del equipo de
                TI. Si no encuentra una solución, podrá preparar una solicitud con el contexto de la
                conversación.
              </p>
            </div>
          ) : (
            messages.map((m) => <MessageBubble key={m.id} message={m} />)
          )}

          {sending && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Analizando fuentes…
            </div>
          )}
          <div ref={bottomRef} />
        </CardContent>

        {/* Confirmación de desenlace (después de al menos 1 respuesta del asistente) */}
        {messages.length > 0 && !sending && !resolutionAsked && (
          <div className="border-t p-3 flex flex-col sm:flex-row items-center gap-2 text-sm">
            <span className="text-muted-foreground flex-1">¿Funcionó la solución?</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => confirmar(true)}>
                <ThumbsUp className="h-3.5 w-3.5 mr-1" /> Sí, funcionó
              </Button>
              <Button variant="outline" size="sm" onClick={() => confirmar(false)}>
                <ThumbsDown className="h-3.5 w-3.5 mr-1" /> No
              </Button>
            </div>
          </div>
        )}

        {resolutionAsked && resolutionState === "not_resolved" && sessionId && (
          <div className="border-t p-3 flex items-center gap-2 text-sm">
            <Button
              size="sm"
              className="bg-indigo-600 text-white hover:bg-indigo-500"
              onClick={() => navigate(`/portal/nueva-solicitud?sesion=${sessionId}`)}
            >
              <FilePlus2 className="h-3.5 w-3.5 mr-1" />
              Crear solicitud con este diagnóstico
            </Button>
          </div>
        )}

        {/* Entrada */}
        <div className="border-t p-3 space-y-2">
          {messages.length === 0 && (
            <div className="flex flex-wrap gap-2">
              {SUGERENCIAS.map((s) => (
                <Button
                  key={s}
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs bg-white/[0.03] hover:bg-white/[0.08] border-white/[0.08] hover:border-indigo-500/40 text-slate-300 hover:text-white transition-colors"
                  onClick={() => enviar(s)}
                  disabled={sending}
                >
                  {s}
                </Button>
              ))}
            </div>
          )}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              enviar();
            }}
          >
            <Input
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder="Describe tu problema…"
              disabled={sending}
              className="focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
            />
            <Button
              type="submit"
              disabled={sending || messageText.trim().length === 0}
              aria-label="Enviar"
              className={cn(
                "transition-colors",
                messageText.trim().length > 0
                  ? "bg-indigo-600 text-white hover:bg-indigo-500"
                  : "bg-white/[0.06] text-slate-400 hover:bg-white/[0.06] hover:text-slate-400",
              )}
            >
              <Send className="h-4 w-4" />
            </Button>
          </form>
          {errorSend && <p className="text-xs text-destructive">{errorSend}</p>}
        </div>
      </Card>
    </div>
  );
}

function MessageBubble({ message }: { message: PortalChatMessage }) {
  const isAssistant = message.role === "assistant";
  const fuentes = Array.isArray(message.fuentes) ? message.fuentes : [];

  return (
    <div className={`flex ${isAssistant ? "justify-start" : "justify-end"}`}>
      <div
        className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm space-y-2 ${
          isAssistant ? "bg-muted" : "bg-indigo-600 text-white"
        }`}
      >
        <div className="prose prose-sm dark:prose-invert max-w-none [&_p]:m-0 [&_ol]:my-2 [&_ul]:my-2">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.contenido}</ReactMarkdown>
        </div>

        {isAssistant && fuentes.length > 0 && (
          <Collapsible className="w-full">
            <CollapsibleTrigger asChild>
              <Button variant="ghost" size="sm" className="h-6 -ml-1 text-xs">
                <ChevronDown className="h-3 w-3 mr-1" />
                Fuentes ({fuentes.length})
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="space-y-1 mt-1">
                {fuentes.map((f, i) => (
                  <div key={i} className="text-[11px] text-muted-foreground space-y-0.5">
                    <p className="flex items-center gap-1">
                      <Sparkles className="h-3 w-3 text-indigo-300" />
                      {f.documento_titulo}
                      {f.similitud != null && (
                        <span>· {Math.round(Number(f.similitud) * 100)}%</span>
                      )}
                    </p>
                  </div>
                ))}
              </div>
            </CollapsibleContent>
          </Collapsible>
        )}
      </div>
    </div>
  );
}
