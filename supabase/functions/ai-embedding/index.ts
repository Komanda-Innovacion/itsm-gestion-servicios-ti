import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import {
  generarEmbeddingIA,
  resolverEmbedding,
  type ConfigEmbeddingResuelta,
} from "../_shared/ai-proveedores.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

function modelosFallbackEmbedding(cfg: ConfigEmbeddingResuelta): string[] {
  return cfg.proveedor === "openrouter"
    ? [cfg.modelo, "openai/text-embedding-3-small"]
    : [cfg.modelo, "text-embedding-3-small"];
}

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


async function tryEmbedding(
  text: string,
  model: string,
  cfg: ConfigEmbeddingResuelta,
): Promise<{ embedding: number[]; model: string }> {
  try {
    const embedding = await generarEmbeddingIA({ ...cfg, modelo: model }, text);
    return { embedding, model };
  } catch (error) {
    const detalle = error instanceof Error ? error.message : String(error);
    console.error(`Embedding error (${cfg.proveedor}/${model}):`, detalle);
    throw new Error(`Embedding API error (${model}): ${detalle.slice(0, 200)}`);
  }
}

async function generateEmbeddingWithFallback(
  text: string,
  cfg: ConfigEmbeddingResuelta,
  preferredModel?: string,
): Promise<number[] | null> {
  const envModel = Deno.env.get("EMBEDDING_MODEL");
  const modelsToTry = preferredModel
    ? [preferredModel]
    : envModel
      ? [envModel]
      : modelosFallbackEmbedding(cfg);

  for (const m of modelsToTry) {
    try {
      const result = await tryEmbedding(text, m, cfg);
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
  cfg: ConfigEmbeddingResuelta,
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
    const embedding = await generateEmbeddingWithFallback(chunk.text, cfg, model);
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

    // Proveedor de embeddings desde Configuración → Proveedores IA
    // (knowledge_config leída con service_role); el `model` del cuerpo,
    // si viene, tiene prioridad y se normaliza según el proveedor.
    const supabaseConfig = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const { data: configRows } = await supabaseConfig
      .from("knowledge_config")
      .select("clave, valor");
    const mapaConfig: Record<string, string> = {};
    for (const fila of (configRows ?? []) as Array<{ clave: string; valor: string }>) {
      mapaConfig[fila.clave] = fila.valor;
    }
    const cfgEmbedding =
      typeof model === "string" && model.trim().length > 0
        ? resolverEmbedding({ ...mapaConfig, modelo_embeddings: model })
        : resolverEmbedding(mapaConfig);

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
      const result = await handleChunkAndIndex(supabase, resolvedDocId, text, cfgEmbedding, model);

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

    const embedding = await generateEmbeddingWithFallback(text, cfgEmbedding, model);

    if (!embedding) {
      return new Response(JSON.stringify({ error: "All embedding models failed" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({
        embedding,
        model: cfgEmbedding.modelo,
        proveedor: cfgEmbedding.proveedor,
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
