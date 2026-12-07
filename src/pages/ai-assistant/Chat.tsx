import { useState, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bot, MessageSquare, Sparkles, PanelLeftOpen, PanelLeftClose } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChatMessage } from "@/components/ai-assistant/ChatMessage";
import { ChatInput } from "@/components/ai-assistant/ChatInput";
import { ChatHistory } from "@/components/ai-assistant/ChatHistory";
import { ragService } from "@/services/ai/ragService";
import { feedbackService } from "@/services/ai/feedbackService";
import { queryService } from "@/services/ai/queryService";
import { toast } from "sonner";
import type { ChatMessage as ChatMessageType, ChatConversation } from "@/types/ai-assistant";
import { v4 as uuidv4 } from "uuid";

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
    setIsLoading(true);

    // Crear mensaje de asistente vacío para actualizarlo con los tokens
    const assistantMsgId = uuidv4();
    const initialAssistantMsg: ChatMessageType = {
      id: assistantMsgId,
      role: "assistant",
      content: "",
      timestamp: new Date().toISOString(),
      hay_contexto: true
    };

    setMessages((prev) => [...prev, initialAssistantMsg]);

    try {
      await ragService.streamChat(question, (token) => {
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMsgId
              ? { ...msg, content: msg.content + token }
              : msg
          )
        );
      });
    } catch {
      toast.error("Error al procesar la consulta");
      setMessages((prev) => [
        ...prev,
        {
          id: uuidv4(),
          role: "assistant",
          content: "No encontré suficiente información en la Base de Conocimiento.",
          timestamp: new Date().toISOString(),
          hay_contexto: false,
        },
      ]);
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
  };

  const handleSelectConversation = (id: string) => {
    const conv = conversations.find((c) => c.id === id);
    if (conv) {
      setMessages(conv.mensajes);
      setActiveConv(id);
    }
  };

  return (
    <div className="flex h-[calc(100vh-5rem)] gap-0">
      {showHistory && (
        <div className="w-72 border-r hidden md:flex flex-col bg-muted/20">
          <ChatHistory
            conversations={conversations}
            activeId={activeConv || undefined}
            onSelect={handleSelectConversation}
            onNew={handleNewConversation}
            onDelete={() => {}}
          />
        </div>
      )}

      <div className="flex-1 flex flex-col">
        <div className="flex items-center gap-2 p-4 border-b">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setShowHistory(!showHistory)}
            className="hidden md:flex"
          >
            {showHistory ? (
              <PanelLeftClose className="h-4 w-4" />
            ) : (
              <PanelLeftOpen className="h-4 w-4" />
            )}
          </Button>
          <Bot className="h-5 w-5 text-primary" />
          <h1 className="text-lg font-semibold">Asistente IA</h1>
          <Sparkles className="h-4 w-4 text-yellow-500" />
        </div>

        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-6">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center max-w-xl mx-auto space-y-8">
              <div className="space-y-2">
                <Bot className="h-12 w-12 mx-auto text-primary/50" />
                <h2 className="text-xl font-semibold">¿En qué puedo ayudarte?</h2>
                <p className="text-sm text-muted-foreground">
                  Pregunta sobre procedimientos técnicos, configuraciones y soluciones documentadas.
                </p>
              </div>

              <div className="w-full space-y-2">
                <p className="text-xs text-muted-foreground text-left">Sugerencias:</p>
                <div className="grid gap-2">
                  {SUGGESTED_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      onClick={() => handleSend(q)}
                      className="text-left p-3 rounded-lg border hover:bg-muted/50 transition-colors text-sm"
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
                showFeedback={msg.role === "assistant"}
                onFeedback={handleFeedback}
              />
            ))
          )}

          {isLoading && (
            <div className="flex gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted">
                <Bot className="h-4 w-4" />
              </div>
              <div className="rounded-2xl px-4 py-3 bg-muted/50 border">
                <div className="flex gap-1">
                  <div
                    className="h-2 w-2 rounded-full bg-foreground/30 animate-bounce"
                    style={{ animationDelay: "0ms" }}
                  />
                  <div
                    className="h-2 w-2 rounded-full bg-foreground/30 animate-bounce"
                    style={{ animationDelay: "150ms" }}
                  />
                  <div
                    className="h-2 w-2 rounded-full bg-foreground/30 animate-bounce"
                    style={{ animationDelay: "300ms" }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        <ChatInput onSend={handleSend} isLoading={isLoading} />
      </div>
    </div>
  );
}
