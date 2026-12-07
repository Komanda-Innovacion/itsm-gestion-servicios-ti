import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const OPENROUTER_API_KEY = Deno.env.get("OPENROUTER_API_KEY") || "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const EMBEDDING_URL = "https://openrouter.ai/api/v1/embeddings";

const FALLBACK_MODELS = [
  "openai/text-embedding-3-small",
  "text-embedding-3-small",
  "openai/text-embedding-ada-002",
];

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function splitIntoChunks(text: string, chunkSize = 800, overlap = 150) {
  if (!text || text.trim().length === 0) return [];
  const chunks: { text: string; index: number }[] = [];
  const sentences = text.match(/[^.!?\n]+[.!?\n]+/g) || [text];
  let currentChunk = "";
  let index = 0;

  for (const sentence of sentences) {
    if ((currentChunk + sentence).length > chunkSize && currentChunk.length > 0) {
      chunks.push({ text: currentChunk.trim(), index });
      index++;
      const words = currentChunk.split(" ");
      const overlapText = words.slice(-30).join(" ");
      currentChunk = overlapText + " " + sentence;
    } else {
      currentChunk += sentence;
    }
  }
  if (currentChunk.trim().length > 0) {
    chunks.push({ text: currentChunk.trim(), index });
  }
  return chunks;
}


// Helper for fetch with timeout
async function fetchWithTimeout(url: string, options: RequestInit = {}, timeout = 20000): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    return response;
  } finally {
    clearTimeout(id);
  }
}

async function tryEmbedding(
  text: string,
  model: string,
): Promise<{ embedding: number[]; model: string }> {
  const response = await fetchWithTimeout(EMBEDDING_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${OPENROUTER_API_KEY}`,
      "HTTP-Referer": "https://sistemas.grupohorizonte.mx",
      "X-Title": "ITSM - IT System Manager",
    },
    body: JSON.stringify({ model, input: text }),
  }, 20000);

  if (!response.ok) {
    const errorText = await response.text();
    console.error(`OpenRouter embedding error (${model}):`, response.status, errorText);
    throw new Error(
      `Embedding API error (${model}): ${response.status} - ${errorText.slice(0, 200)}`,
    );
  }

  const data = await response.json();
  const embedding = data.data?.[0]?.embedding;
  if (!embedding) {
    throw new Error(`No embedding in response for model ${model}`);
  }
  return { embedding, model };
}

async function generateEmbeddingWithFallback(
  text: string,
  preferredModel?: string,
): Promise<number[] | null> {
  const modelsToTry = preferredModel
    ? [preferredModel]
    : Deno.env.get("EMBEDDING_MODEL")
      ? [Deno.env.get("EMBEDDING_MODEL")!]
      : FALLBACK_MODELS;

  for (const m of modelsToTry) {
    try {
      const result = await tryEmbedding(text, m);
      return result.embedding;
    } catch (e) {
      console.error(`Fallback model ${m} failed:`, e instanceof Error ? e.message : String(e));
    }
  }
  return null;
}

async function handleChunkAndIndex(
  supabase: ReturnType<typeof createClient>,
  documentId: string,
  text: string,
  model?: string,
): Promise<{ chunks_created: number; errors: string[] }> {
  const errors: string[] = [];

  const chunks = splitIntoChunks(text);
  if (chunks.length === 0) {
    return { chunks_created: 0, errors: ["No chunks generated from text"] };
  }

  const { error: deleteError } = await supabase
    .from("knowledge_chunks")
    .delete()
    .eq("document_id", documentId);

  if (deleteError) {
    errors.push(`Error deleting old chunks: ${deleteError.message}`);
  }

  const chunksToInsert: any[] = [];

  for (const chunk of chunks) {
    const embedding = await generateEmbeddingWithFallback(chunk.text, model);
    if (!embedding) {
      errors.push(`Failed to generate embedding for chunk ${chunk.index}`);
      continue;
    }

    chunksToInsert.push({
      document_id: documentId,
      contenido: chunk.text,
      embedding,
      orden: chunk.index,
    });
  }

  if (chunksToInsert.length > 0) {
    const { error: insertError } = await supabase.from("knowledge_chunks").insert(chunksToInsert);

    if (insertError) {
      errors.push(`Error inserting chunks: ${insertError.message}`);
    }
  }

  return {
    chunks_created: chunksToInsert.length,
    errors,
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const { text, model, action, document_id, documentId } = body;
    const resolvedDocId = document_id || documentId;

    if (action === "chunk_and_index") {
      if (!resolvedDocId) {
        return new Response(
          JSON.stringify({ error: "document_id is required for chunk_and_index action" }),
          {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          },
        );
      }

      if (!text || typeof text !== "string" || text.trim().length === 0) {
        return new Response(JSON.stringify({ error: "text is required and must be non-empty" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
      const result = await handleChunkAndIndex(supabase, resolvedDocId, text, model);

      return new Response(
        JSON.stringify({
          success: result.errors.length === 0,
          document_id: resolvedDocId,
          chunks_created: result.chunks_created,
          errors: result.errors,
        }),
        {
          status: result.errors.length > 0 ? 207 : 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    if (!text) {
      return new Response(JSON.stringify({ error: "text is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (typeof text !== "string" || text.trim().length === 0) {
      return new Response(JSON.stringify({ error: "text must be a non-empty string" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const embedding = await generateEmbeddingWithFallback(text, model);

    if (!embedding) {
      return new Response(JSON.stringify({ error: "All embedding models failed" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({
        embedding,
        model: model || FALLBACK_MODELS[0],
        dimensions: embedding.length,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("Fatal error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
