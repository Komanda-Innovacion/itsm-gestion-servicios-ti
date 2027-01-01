import { supabase } from "@/integrations/supabase/client";
import type { AIChatResponse, AISearchResult } from "@/types/ai-assistant";

interface PayloadChat {
  respuesta?: unknown;
  error?: unknown;
  choices?: Array<{
    delta?: { content?: unknown };
    message?: { content?: unknown };
    text?: unknown;
  }>;
}

const MENSAJE_ERROR_ASISTENTE =
  "No se pudo consultar la base de conocimiento en este momento. Intenta nuevamente en unos minutos.";

function extraerTexto(payload: PayloadChat): string {
  if (typeof payload.respuesta === "string") return payload.respuesta;

  const choice = Array.isArray(payload.choices) ? payload.choices[0] : undefined;
  const contenido = choice?.delta?.content ?? choice?.message?.content ?? choice?.text;
  return typeof contenido === "string" ? contenido : "";
}

function manejarPayload(
  payload: unknown,
  emitir: (texto: string) => void,
  avisar: (mensaje: string) => void,
): void {
  if (!payload || typeof payload !== "object") return;

  const datos = payload as PayloadChat;
  if (typeof datos.error === "string" && datos.error.trim()) {
    // El detalle técnico solo va a consola; la UI recibe un mensaje amigable.
    console.error("ai-chat:", datos.error.trim());
    avisar(MENSAJE_ERROR_ASISTENTE);
  }

  const texto = extraerTexto(datos);
  if (texto) emitir(texto);
}

export const ragService = {
  async streamChat(
    question: string,
    onToken: (token: string) => void,
    onNotice?: (mensaje: string) => void,
  ): Promise<AIChatResponse | null> {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const supabaseUrl =
      import.meta.env.VITE_SUPABASE_URL || "https://TU_PROYECTO.supabase.co";
    const functionUrl = `${supabaseUrl}/functions/v1/ai-chat`;
    const accessToken = await supabase.auth
      .getSession()
      .then((s) => s.data.session?.access_token);

    const response = await fetch(functionUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ question, userId: user?.id }),
    });

    const avisar = (mensaje: string) => {
      if (mensaje.trim()) onNotice?.(mensaje.trim());
    };

    if (!response.ok) {
      const texto = await response.text();
      let detalleTecnico = `HTTP ${response.status}`;
      try {
        const data = JSON.parse(texto) as PayloadChat;
        if (typeof data.error === "string" && data.error.trim()) {
          detalleTecnico = data.error.trim();
        } else if (typeof data.respuesta === "string" && data.respuesta.trim()) {
          detalleTecnico = data.respuesta.trim();
        }
      } catch {
        // Respuesta no JSON: el cuerpo crudo no se muestra al usuario.
      }
      console.error("ai-chat HTTP error:", response.status, detalleTecnico);
      avisar(MENSAJE_ERROR_ASISTENTE);
      throw new Error(MENSAJE_ERROR_ASISTENTE);
    }

    if (!response.body) return null;

    let fullResponse = "";
    const emitir = (texto: string) => {
      if (!texto) return;
      fullResponse += texto;
      onToken(texto);
    };

    const contentType = (response.headers.get("content-type") ?? "").toLowerCase();

    if (contentType.includes("application/json")) {
      const texto = await response.text();
      try {
        manejarPayload(JSON.parse(texto), emitir, avisar);
      } catch (e) {
        console.error("Respuesta JSON inválida de ai-chat:", e);
        avisar("No se pudo interpretar la respuesta del asistente.");
      }
    } else if (contentType.includes("text/event-stream")) {
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      const procesarLinea = (linea: string) => {
        const limpia = linea.trim();
        if (!limpia.startsWith("data:")) return;
        const contenido = limpia.slice(5).trim();
        if (!contenido || contenido === "[DONE]") return;
        if (contenido.startsWith("{") || contenido.startsWith("[")) {
          try {
            manejarPayload(JSON.parse(contenido), emitir, avisar);
          } catch {
            console.error("Evento SSE inválido recibido de ai-chat");
          }
        } else {
          emitir(contenido);
        }
      };

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let corte: number;
          while ((corte = buffer.indexOf("\n")) >= 0) {
            const linea = buffer.slice(0, corte).replace(/\r$/, "");
            buffer = buffer.slice(corte + 1);
            procesarLinea(linea);
          }
        }
        buffer += decoder.decode();
        if (buffer.trim()) procesarLinea(buffer);
      } catch (e) {
        console.error("Error reading stream", e);
        avisar("La respuesta del asistente se interrumpió.");
      }
    } else {
      const texto = (await response.text()).trim();
      if (!texto) {
        // Sin contenido que mostrar.
      } else if (texto.startsWith("{") || texto.startsWith("[")) {
        try {
          manejarPayload(JSON.parse(texto), emitir, avisar);
        } catch (e) {
          console.error("Respuesta no interpretable de ai-chat:", e);
          avisar("No se pudo interpretar la respuesta del asistente.");
        }
      } else {
        emitir(texto);
      }
    }

    return {
      respuesta: fullResponse,
      confianza: 0, // No disponible en streaming
      fragmentos: [], // No disponible en streaming
      modelo: "",
      tokens_usados: 0,
      tiempo_ms: 0,
      hay_contexto: true,
    };
  },

  async searchSimilar(query: string, limit: number = 5): Promise<AISearchResult[]> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Usuario no autenticado");

    const { data: embeddingData, error: embeddingError } = await supabase.functions.invoke(
      "ai-embedding",
      {
        body: { text: query },
      },
    );

    if (embeddingError || !embeddingData?.embedding) {
      console.error("Embedding error:", embeddingError);
      return [];
    }

    const { data: chunks, error: searchError } = await supabase.rpc("search_knowledge_chunks", {
      query_embedding: embeddingData.embedding,
      match_threshold: 0.5,
      match_count: limit,
      filter_document_ids: null,
    });

    if (searchError) {
      console.error("Search error:", searchError);
      return [];
    }

    return (chunks || []).map((c: any) => ({
      chunk_id: c.chunk_id,
      document_id: c.document_id,
      contenido: c.contenido,
      similitud: c.similitud,
      documento_titulo: c.documento_titulo,
      documento_tipo: c.documento_tipo,
      categoria: c.documento_categoria_nombre,
      etiquetas: c.documento_etiquetas || [],
    }));
  },
};
