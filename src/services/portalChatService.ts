import { supabase } from "@/integrations/supabase/client";
import type { PortalChatMessage, PortalChatSession } from "@/types/portal";

export interface ChatTurn {
  role: "user" | "assistant";
  contenido: string;
}

/** Borrador de ticket derivado del contexto de la conversación (editable en UI). */
export interface TicketDraft {
  asunto: string;
  descripcion: string;
  tema: string | null;
}

export const portalChatService = {
  async fetchSessions(): Promise<PortalChatSession[]> {
    const { data, error } = await supabase
      .from("portal_chat_sessions")
      .select("*")
      .order("updated_at", { ascending: false })
      .limit(50);
    if (error) throw error;
    return (data ?? []) as unknown as PortalChatSession[];
  },

  async fetchSession(sessionId: string): Promise<PortalChatSession | null> {
    const { data, error } = await supabase
      .from("portal_chat_sessions")
      .select("*")
      .eq("id", sessionId)
      .single();
    if (error) return null;
    return data as unknown as PortalChatSession;
  },

  async fetchMessages(sessionId: string): Promise<PortalChatMessage[]> {
    const { data, error } = await supabase
      .from("portal_chat_messages")
      .select("*")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: true });
    if (error) throw error;
    return (data ?? []) as unknown as PortalChatMessage[];
  },

  /** Llama al edge function del asistente (RAG filtrado + límites en servidor). */
  async sendMessage(
    sessionId: string,
    question: string,
  ): Promise<{ sessionId: string; messages: PortalChatMessage[] }> {
    const { data, error } = await supabase.functions.invoke("ai-portal-chat", {
      body: { session_id: sessionId, question },
    });
    if (error) {
      const message =
        (error as { context?: { error?: string } }).context?.error ||
        error.message ||
        "El asistente no está disponible en este momento.";
      throw new Error(message);
    }
    const payload = data as {
      session_id: string;
      messages: PortalChatMessage[];
      error?: string;
    };
    if (payload?.error && (!payload.messages || payload.messages.length === 0)) {
      throw new Error(payload.error);
    }
    return { sessionId: payload.session_id, messages: payload.messages };
  },

  /** Registra el desenlace declarado por el usuario: ¿funcionó la solución? */
  async confirmResolution(sessionId: string, resuelta: boolean, tema?: string) {
    const { error } = await supabase
      .from("portal_chat_sessions")
      .update({
        estado: resuelta ? "resuelta" : "activa",
        resolucion_confirmada: resuelta,
        ...(tema ? { tema } : {}),
      })
      .eq("id", sessionId);
    if (error) throw error;
  },

  /** Abandona explícitamente (usuario cierra la conversación sin resolver). */
  async closeSession(sessionId: string) {
    const { error } = await supabase
      .from("portal_chat_sessions")
      .update({ estado: "activa" })
      .eq("id", sessionId);
    if (error) throw error;
  },

  /** Relaciona la sesión con el ticket creado al escalar. */
  async linkTicket(sessionId: string, ticketId: string, ticketNumber: string, tema?: string) {
    const { error } = await supabase
      .from("portal_chat_sessions")
      .update({
        estado: "escalada",
        ticket_id: ticketId,
        resolucion_confirmada: false,
        ...(tema ? { tema } : {}),
      })
      .eq("id", sessionId);

    // Comentario visible en el ticket para el técnico
    if (!error) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      await supabase.from("ticket_comments").insert({
        ticket_id: ticketId,
        user_id: user?.id ?? null,
        comment: `🤖 Solicitud creada desde la conversación con el asistente de soporte.`,
        is_internal: false,
      });
      // ticketNumber sin uso práctico aquí (el folio se muestra tras el alta)
      void ticketNumber;
    }
  },

  /**
   * Construye el borrador de ticket a partir de los mensajes del usuario de la
   * sesión (última pregunta completa + preguntas previas como contexto).
   */
  buildTicketDraft(sessionId: string, messages: PortalChatMessage[]): TicketDraft {
    const userMsgs = messages.filter((m) => m.role === "user");
    const ultima = userMsgs.at(-1)?.contenido ?? "";
    const prioras = userMsgs.slice(0, -1).map((m) => `• ${m.contenido}`);

    const descripcion = [
      "Problema reportado:",
      ultima || "(sin descripción)",
      "",
      "Contexto del asistente:",
      ...(prioras.length > 0 ? prioras : ["• (sin consultas previas)"]),
    ].join("\n");

    const primera = (userMsgs[0]?.contenido ?? "").split("\n")[0] ?? "";
    const asunto = (primera.length <= 80 ? primera : `${primera.slice(0, 77)}...`) || "Soporte TI";

    return { asunto, descripcion, tema: null };
  },
};
