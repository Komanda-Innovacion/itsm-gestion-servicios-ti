import { supabase } from "@/integrations/supabase/client";
import type { AIChatResponse, AISearchResult } from "@/types/ai-assistant";

export const ragService = {
  async streamChat(
    question: string,
    onToken: (token: string) => void
  ): Promise<AIChatResponse | null> {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const functionUrl = `${supabase.functions.url}/ai-chat`;
    const response = await fetch(functionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${await supabase.auth.getSession().then(s => s.data.session?.access_token)}`,
      },
      body: JSON.stringify({ question, userId: user?.id }),
    });

    if (!response.body) return null;

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let fullResponse = "";

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        // La Edge Function ya envía el stream de texto directamente
        const chunk = decoder.decode(value, { stream: true });
        if (chunk) {
          onToken(chunk);
          fullResponse += chunk;
        }
      }
    } catch (e) {
      console.error("Error reading stream", e);
    }
    
    // Devolver un objeto AIChatResponse simulado con la respuesta completa
    return {
      respuesta: fullResponse,
      confianza: 0, // No disponible en streaming
      fragmentos: [], // No disponible en streaming
      modelo: "",
      tokens_usados: 0,
      tiempo_ms: 0,
      hay_contexto: true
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
