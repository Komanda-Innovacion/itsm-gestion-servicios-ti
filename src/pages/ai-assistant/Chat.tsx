import { useState, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, Bot, PanelLeftClose, PanelLeftOpen, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChatMessage } from "@/components/ai-assistant/ChatMessage";
import { ChatInput } from "@/components/ai-assistant/ChatInput";
import { ChatHistory } from "@/components/ai-assistant/ChatHistory";
import { ragService } from "@/services/ai/ragService";
import { feedbackService } from "@/services/ai/feedbackService";
import { queryService } from "@/services/ai/queryService";
import { toast } from "sonner";
import type { ChatMessage as ChatMessageType, ChatConversation } from "@/types/ai-assistant";
import { v4 as uuidv4 } from "uuid";
import "@/components/intelligence-dashboard/intelligence.css";

const SUGGESTED_QUESTIONS = [
  "¿Cómo activar Windows u Office?",
  "¿Cómo reparar Windows desde CMD?",
  "¿Cómo desplegar túneles Cloudflare Zero Trust?",
  "¿Cómo configurar Omada Controller?",
];

export default function AIChat() {
  const [messages, setMessages] = useState<ChatMessageType[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showHistory, setShowHistory] = useState(true);
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeConv, setActiveConv] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const { data: history } = useQuery({
    queryKey: ["ai-query-history"],
    queryFn: () => queryService.fetchHistory(50),
  });

  useEffect(() => {
    if (history && history.length > 0) {
      const convs = history.reduce<ChatConversation[]>((acc, q) => {
        if (q.pregunta && q.respuesta) {
          acc.push({
            id: q.id,
            titulo: q.pregunta.substring(0, 80),
            mensajes: [
              { id: `${q.id}-q`, role: "user", content: q.pregunta, timestamp: q.created_at || "" },
              {
                id: `${q.id}-a`,
                role: "assistant",
                content: q.respuesta,
                timestamp: q.created_at || "",
                confianza: q.confianza_promedio,
              },
            ],
            created_at: q.created_at || "",
            updated_at: q.created_at || "",
          });
        }
        return acc;
      }, []);
      setConversations(convs);
    }
  }, [history]);

  // Throttled scroll para evitar problemas de rendimiento con streaming
  const scrollTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const scrollToBottom = () => {
    if (scrollTimeoutRef.current) {
      clearTimeout(scrollTimeoutRef.current);
    }
    scrollTimeoutRef.current = setTimeout(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    }, 50);
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async (question: string) => {
    const userMsg: ChatMessageType = {
      id: uuidv4(),
      role: "user",
      content: question,
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setNotice(null);
    setIsLoading(true);

    // Crear mensaje de asistente vacío para actualizarlo con los tokens
    const assistantMsgId = uuidv4();
    const initialAssistantMsg: ChatMessageType = {
      id: assistantMsgId,
      role: "assistant",
      content: "",
      timestamp: new Date().toISOString(),
      hay_contexto: true,
    };

    setMessages((prev) => [...prev, initialAssistantMsg]);

    let respuestaAcumulada = "";

    try {
      await ragService.streamChat(
        question,
        (token) => {
          respuestaAcumulada += token;
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMsgId ? { ...msg, content: msg.content + token } : msg,
            ),
          );
        },
        (aviso) => setNotice(aviso),
      );

      if (!respuestaAcumulada.trim()) {
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMsgId
              ? {
                  ...msg,
                  content: "No encontré suficiente información en la Base de Conocimiento.",
                  hay_contexto: false,
                }
              : msg,
          ),
        );
      }
    } catch (error) {
      console.error("Error al procesar la consulta:", error);
      toast.error("Error al procesar la consulta");
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantMsgId
            ? {
                ...msg,
                content: "No encontré suficiente información en la Base de Conocimiento.",
                hay_contexto: false,
              }
            : msg,
        ),
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleFeedback = async (fueUtil: boolean, comentario?: string) => {
    try {
      await feedbackService.submit({ fue_util: fueUtil, comentario });
      toast.success("Gracias por tu retroalimentación");
    } catch {
      toast.error("Error al enviar retroalimentación");
    }
  };

  const handleNewConversation = () => {
    setMessages([]);
    setActiveConv(null);
    setNotice(null);
  };

  const handleSelectConversation = (id: string) => {
    const conv = conversations.find((c) => c.id === id);
    if (conv) {
      setMessages(conv.mensajes);
      setActiveConv(id);
      setNotice(null);
    }
  };

  return (
    <section
      className="ki-surface relative -m-4 flex h-[calc(100vh-6.5rem)] min-h-[520px] overflow-hidden bg-[#0B0E14] text-slate-50 antialiased md:-m-6"
      aria-label="Asistente IA"
    >
      {showHistory && (
        <div className="hidden w-72 shrink-0 flex-col border-r border-white/[0.06] bg-[#0B0E14] md:flex">
          <ChatHistory
            conversations={conversations}
            activeId={activeConv || undefined}
            onSelect={handleSelectConversation}
            onNew={handleNewConversation}
            onDelete={() => {}}
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 border-b border-white/[0.06] px-4 py-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setShowHistory(!showHistory)}
            className="hidden text-slate-400 hover:bg-white/[0.06] hover:text-slate-100 md:flex"
            aria-label={showHistory ? "Ocultar historial" : "Mostrar historial"}
          >
            {showHistory ? (
              <PanelLeftClose className="h-4 w-4" />
            ) : (
              <PanelLeftOpen className="h-4 w-4" />
            )}
          </Button>
          <Bot className="h-5 w-5 text-indigo-400" />
          <h1 className="type-section-title text-slate-50">Asistente IA</h1>
          <Sparkles className="h-4 w-4 text-indigo-400" />
        </div>

        {notice && (
          <div
            role="status"
            className="mx-4 mt-3 flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="min-w-0 flex-1 break-words">{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="rounded p-0.5 text-amber-200/70 transition-colors hover:bg-white/[0.06] hover:text-amber-100"
              aria-label="Cerrar aviso"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div ref={scrollRef} className="flex-1 space-y-5 overflow-y-auto p-4">
          {messages.length === 0 ? (
            <div className="mx-auto flex h-full max-w-xl flex-col items-center justify-center space-y-8 text-center">
              <div className="space-y-2">
                <Bot className="mx-auto h-12 w-12 text-indigo-400/70" />
                <h2 className="type-section-title text-slate-50">¿En qué puedo ayudarte?</h2>
                <p className="type-meta mt-1 text-slate-400">
                  Pregunta sobre procedimientos técnicos, configuraciones y soluciones documentadas.
                </p>
              </div>

              <div className="w-full space-y-2">
                <p className="type-meta text-left text-slate-400">Sugerencias:</p>
                <div className="grid gap-2">
                  {SUGGESTED_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleSend(q)}
                      className="rounded-xl border border-white/[0.06] bg-[#131722] p-3 text-left text-sm text-slate-300 transition-colors hover:border-indigo-500/30 hover:bg-white/[0.04] hover:text-slate-100"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <ChatMessage
                key={msg.id}
                message={msg}
                showFeedback={msg.role === "assistant" && msg.content.trim().length > 0}
                onFeedback={handleFeedback}
              />
            ))
          )}

          {isLoading && (
            <div className="flex gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-indigo-500/20 bg-indigo-500/10 text-indigo-400">
                <Bot className="h-4 w-4" />
              </div>
              <div className="rounded-2xl border border-white/[0.06] bg-[#131722] px-4 py-3">
                <div className="flex gap-1">
                  <div
                    className="h-2 w-2 animate-bounce rounded-full bg-slate-400/60"
                    style={{ animationDelay: "0ms" }}
                  />
                  <div
                    className="h-2 w-2 animate-bounce rounded-full bg-slate-400/60"
                    style={{ animationDelay: "150ms" }}
                  />
                  <div
                    className="h-2 w-2 animate-bounce rounded-full bg-slate-400/60"
                    style={{ animationDelay: "300ms" }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        <ChatInput onSend={handleSend} isLoading={isLoading} />
      </div>
    </section>
  );
}
