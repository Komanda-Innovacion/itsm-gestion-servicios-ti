import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const OPENROUTER_API_KEY = Deno.env.get("OPENROUTER_API_KEY") || "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const EMBEDDING_URL = "https://openrouter.ai/api/v1/embeddings";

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

const FALLBACK_EMBED_MODELS = [
  "openai/text-embedding-3-small",
  "text-embedding-3-small",
  "openai/text-embedding-ada-002",
];

async function generateEmbedding(text: string): Promise<number[] | null> {
  for (const model of FALLBACK_EMBED_MODELS) {
    try {
      const response = await fetch(EMBEDDING_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${OPENROUTER_API_KEY}`,
          "HTTP-Referer": "https://sistemas.grupohorizonte.mx",
          "X-Title": "ITSM - IT System Manager",
        },
        body: JSON.stringify({ model, input: text }),
      });

      if (!response.ok) {
        const errText = await response.text();
        console.error(`Embedding API error (${model}):`, response.status, errText.slice(0, 200));
        continue;
      }

      const data = await response.json();
      const embedding = data.data?.[0]?.embedding;
      if (embedding) return embedding;

      console.error(`No embedding in response for model ${model}`);
    } catch (e) {
      console.error(`Embedding error (${model}):`, e);
    }
  }
  return null;
}

async function indexDocument(
  supabase: ReturnType<typeof createClient>,
  docId: string,
  content: string,
): Promise<number> {
  await supabase.from("knowledge_chunks").delete().eq("document_id", docId);

  const chunks = splitIntoChunks(content);
  let indexed = 0;

  for (const chunk of chunks) {
    const embedding = await generateEmbedding(chunk.text);
    if (!embedding) continue;

    const { error } = await supabase.from("knowledge_chunks").insert({
      document_id: docId,
      contenido: chunk.text,
      embedding,
      orden: chunk.index,
    });

    if (!error) indexed++;
  }

  return indexed;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const startTime = Date.now();
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const result = {
    articles_imported: 0,
    articles_skipped: 0,
    news_imported: 0,
    newsletters_imported: 0,
    chunks_created: 0,
    errors: [] as string[],
    duration_ms: 0,
  };

  try {
    // ====================================================================
    // 0. Sync ticket_categories → knowledge_categories
    // ====================================================================
    const { data: ticketCats } = await supabase
      .from("ticket_categories")
      .select("id, name, description, color");

    const catMap = new Map<string, string>(); // ticket_cat_id → knowledge_cat_id

    if (ticketCats) {
      for (const tc of ticketCats) {
        const { data: kc } = await supabase
          .from("knowledge_categories")
          .select("id")
          .eq("nombre", tc.name)
          .maybeSingle();

        if (kc) {
          catMap.set(tc.id, kc.id);
        } else {
          const { data: newCat } = await supabase
            .from("knowledge_categories")
            .insert({ nombre: tc.name, descripcion: tc.description, color: tc.color } as any)
            .select()
            .single();

          if (newCat) {
            catMap.set(tc.id, (newCat as any).id);
          }
        }
      }
    }

    // ====================================================================
    // 1. INDEXAR knowledge_articles publicados
    // ====================================================================
    const { data: articles, error: artErr } = await supabase
      .from("knowledge_articles")
      .select("id, title, content, category_id, author_id, created_at")
      .eq("published", true);

    if (artErr) {
      result.errors.push(`Error fetching articles: ${artErr.message}`);
    } else if (articles) {
      for (const article of articles) {
        try {
          const { data: existing } = await supabase
            .from("knowledge_documents")
            .select("id")
            .eq("knowledge_article_id", article.id)
            .maybeSingle();

          let docId: string;
          const mappedCatId = article.category_id ? catMap.get(article.category_id) : null;

          if (existing) {
            docId = existing.id;
            await supabase
              .from("knowledge_documents")
              .update({
                titulo: article.title,
                contenido_texto: article.content,
                categoria_id: mappedCatId || null,
              } as any)
              .eq("id", docId);
          } else {
            const { data: doc, error: docErr } = await supabase
              .from("knowledge_documents")
              .insert({
                titulo: article.title,
                contenido_texto: article.content,
                tipo: "articulo",
                knowledge_article_id: article.id,
                categoria_id: mappedCatId || null,
                creado_por: article.author_id,
                estado: "activo",
              } as any)
              .select()
              .single();

            if (docErr || !doc) {
              result.errors.push(
                `Error creating doc for article ${article.id}: ${docErr?.message}`,
              );
              result.articles_skipped++;
              continue;
            }
            docId = doc.id;
          }

          const count = await indexDocument(supabase, docId, article.content);
          result.chunks_created += count;
          result.articles_imported++;
        } catch (e: any) {
          result.errors.push(`Error indexing article ${article.id}: ${e.message}`);
          result.articles_skipped++;
        }
      }
    }

    // ====================================================================
    // 2. INDEXAR helpdesk_news
    // ====================================================================
    const { data: news, error: newsErr } = await supabase
      .from("helpdesk_news")
      .select("id, title, content, author_id, created_at");

    if (newsErr) {
      result.errors.push(`Error fetching news: ${newsErr.message}`);
    } else if (news) {
      for (const item of news) {
        try {
          const { data: doc, error: docErr } = await supabase
            .from("knowledge_documents")
            .insert({
              titulo: item.title,
              contenido_texto: item.content,
              tipo: "noticia",
              metadata: { helpdesk_news_id: item.id } as any,
              creado_por: item.author_id,
              estado: "activo",
            } as any)
            .select()
            .single();

          if (docErr || !doc) {
            result.errors.push(`Error creating doc for news ${item.id}: ${docErr?.message}`);
            continue;
          }

          const count = await indexDocument(supabase, doc.id, item.content);
          result.chunks_created += count;
          result.news_imported++;
        } catch (e: any) {
          result.errors.push(`Error indexing news ${item.id}: ${e.message}`);
        }
      }
    }

    // ====================================================================
    // 3. INDEXAR newsletters enviados (usa solo content, content_html puede no existir)
    // ====================================================================
    const { data: newsletters, error: nlErr } = await supabase
      .from("newsletters")
      .select("id, title, content, author_id, created_at")
      .eq("status", "sent");

    if (nlErr) {
      result.errors.push(`Error fetching newsletters: ${nlErr.message}`);
    } else if (newsletters) {
      for (const nl of newsletters) {
        try {
          const { data: doc, error: docErr } = await supabase
            .from("knowledge_documents")
            .insert({
              titulo: nl.title,
              contenido_texto: nl.content,
              tipo: "noticia",
              metadata: { newsletter_id: nl.id } as any,
              creado_por: nl.author_id,
              estado: "activo",
            } as any)
            .select()
            .single();

          if (docErr || !doc) {
            result.errors.push(`Error creating doc for newsletter ${nl.id}: ${docErr?.message}`);
            continue;
          }

          const count = await indexDocument(supabase, doc.id, nl.content);
          result.chunks_created += count;
          result.newsletters_imported++;
        } catch (e: any) {
          result.errors.push(`Error indexing newsletter ${nl.id}: ${e.message}`);
        }
      }
    }

    result.duration_ms = Date.now() - startTime;

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    console.error("Fatal error:", error);
    result.errors.push(`Fatal: ${error.message}`);
    result.duration_ms = Date.now() - startTime;

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
