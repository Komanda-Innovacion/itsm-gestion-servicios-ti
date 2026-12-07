import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { conTelemetriaEdge } from "../_shared/telemetria.ts";

const OPENROUTER_API_KEY = Deno.env.get("OPENROUTER_API_KEY") || "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const CHAT_URL = "https://openrouter.ai/api/v1/chat/completions";
const EMBEDDING_URL = "https://openrouter.ai/api/v1/embeddings";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function getConfigValue(key: string, config: Record<string, string>, defaultValue: string): string {
  return config[key] || defaultValue;
}

/**
 * Manejador de la Edge Function.
 *
 * La latencia se mide en `conTelemetriaEdge` (ver ../_shared/telemetria.ts).
 * Ojo: en el caso de las respuestas con streaming, la duración medida es el
 * tiempo hasta la primera respuesta (TTFB), no la del stream completo.
 */
async function manejarAiChat(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const startTime = Date.now();

  try {
    const { question, userId } = await req.json();

    if (!question) {
      return new Response(JSON.stringify({ error: "question is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // 1. Obtener configuración
    const { data: configRows, error: configErr } = await supabase
      .from("knowledge_config")
      .select("clave, valor");

    if (configErr) {
      console.error("Config fetch error:", configErr);
    }

    const configMap: Record<string, string> = {};
    if (configRows) {
      for (const row of configRows) {
        configMap[row.clave] = row.valor;
      }
    }

    const model = getConfigValue(configMap, "modelo_openrouter", "tencent/hy3:free");
    const embeddingModel = getConfigValue(
      configMap,
      "modelo_embeddings",
      "openai/text-embedding-3-small",
    );
    const temperature = parseFloat(getConfigValue(configMap, "temperatura", "0.3"));
    const topP = parseFloat(getConfigValue(configMap, "top_p", "0.9"));
    const maxTokens = parseInt(getConfigValue(configMap, "max_tokens", "2048"));
    const systemPrompt = getConfigValue(
      configMap,
      "system_prompt",
      "Eres un asistente técnico experto...",
    );
    const limiteContexto = parseInt(getConfigValue(configMap, "limite_contexto", "5"));
    const confianzaMinima = parseFloat(getConfigValue(configMap, "confianza_minima", "0.5"));

    // 2. Generar embedding de la pregunta (con reintentos y fallback de modelos)
    let queryEmbedding: number[] | null = null;
    const maxEmbedRetries = 3;
    const fallbackEmbedModels = [
      embeddingModel,
      "openai/text-embedding-3-small",
      "text-embedding-3-small",
    ];

    for (const embModel of [...new Set(fallbackEmbedModels)]) {
      for (let attempt = 1; attempt <= maxEmbedRetries; attempt++) {
        try {
          const embeddingResponse = await fetch(EMBEDDING_URL, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${OPENROUTER_API_KEY}`,
              "HTTP-Referer": "https://sistemas.grupohorizonte.mx",
              "X-Title": "ITSM - IT System Manager",
            },
            body: JSON.stringify({
              model: embModel,
              input: question,
            }),
          });

          if (!embeddingResponse.ok) {
            const embedErrText = await embeddingResponse.text();
            console.error(
              `Embedding API error (${embModel}, attempt ${attempt}):`,
              embeddingResponse.status,
              embedErrText,
            );
            if (attempt < maxEmbedRetries) {
              await new Promise((r) => setTimeout(r, 1000 * attempt));
            }
            continue;
          }

          const embeddingData = await embeddingResponse.json();
          queryEmbedding = embeddingData.data?.[0]?.embedding;

          if (queryEmbedding) break;

          console.error(`No embedding in response (${embModel}, attempt ${attempt})`);
          if (attempt < maxEmbedRetries) {
            await new Promise((r) => setTimeout(r, 1000 * attempt));
          }
        } catch (e) {
          console.error(`Embedding fetch error (${embModel}, attempt ${attempt}):`, e);
          if (attempt < maxEmbedRetries) {
            await new Promise((r) => setTimeout(r, 1000 * attempt));
          }
        }
      }
      if (queryEmbedding) break;
      console.error(`All retries failed for model ${embModel}, trying next model...`);
    }

    if (!queryEmbedding) {
      return new Response(
        JSON.stringify({ error: "No se pudo generar el embedding de la consulta" }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    // 3. Buscar fragmentos similares en Supabase
    const { data: chunks, error: searchErr } = await supabase.rpc("search_knowledge_chunks", {
      query_embedding: queryEmbedding,
      match_threshold: confianzaMinima,
      match_count: limiteContexto,
      filter_document_ids: null,
    });

    if (searchErr) {
      console.error("Search RPC error:", searchErr);
      throw new Error(`Search error: ${searchErr.message}`);
    }

    // 3b. Buscar tickets relacionados (búsqueda full-text)
    let tickets: any[] | null = null;
    try {
      const { data: ticketResults, error: ticketErr } = await supabase.rpc(
        "search_tickets_for_ai",
        {
          search_query: question,
          max_results: 3,
        },
      );
      if (!ticketErr) {
        tickets = ticketResults;
      } else {
        console.error("Ticket search RPC error:", ticketErr);
      }
    } catch (e) {
      console.error("Ticket search error:", e);
    }

    // 4. Construir contexto
    let contexto = "";
    const docsUtilizados = new Set<string>();
    const fragmentosUtilizados = (chunks || []).length;
    const ticketsUtilizados = (tickets || []).length;

    if (chunks && chunks.length > 0) {
      contexto = "Contexto de la Base de Conocimiento:\n\n";
      for (let i = 0; i < chunks.length; i++) {
        const c = chunks[i] as any;
        contexto += `[Fragmento ${i + 1}] (Documento: ${c.documento_titulo}, Tipo: ${c.documento_tipo}, Confianza: ${(c.similitud * 100).toFixed(1)}%)\n${c.contenido}\n\n`;
        docsUtilizados.add(c.document_id);
      }
    }

    if (tickets && tickets.length > 0) {
      if (contexto) contexto += "\n";
      contexto += "Tickets de Soporte Relacionados:\n\n";
      for (let i = 0; i < tickets.length; i++) {
        const t = tickets[i] as any;
        contexto += `[Ticket ${i + 1}] (N°: ${t.ticket_number}, Título: ${t.titulo}, Estado: ${t.estado}, Prioridad: ${t.prioridad}, Categoría: ${t.categoria_nombre || "Sin categoría"}, Asignado: ${t.asignado_nombre || "No asignado"})\n`;
        contexto += `Descripción: ${t.descripcion}\n`;
        if (t.comentarios) {
          contexto += `Comentarios:\n${t.comentarios}\n`;
        }
        contexto += "\n";
        docsUtilizados.add(t.ticket_id);
      }
    }

    // 5. Determinar si hay suficiente contexto
    const hayContexto = fragmentosUtilizados > 0 || ticketsUtilizados > 0;

    let respuesta = "";
    const tokensUsados = 0;
    let modeloUsado = model;

    if (!hayContexto) {
      respuesta =
        "No encontré suficiente información en la Base de Conocimiento ni en los tickets de soporte.";
      
      // 7. Calcular confianza promedio
      const confianzaPromedio = 0;
      const tiempoProcesamiento = Date.now() - startTime;

      // 8. Guardar consulta en log
      await supabase
        .from("knowledge_queries")
        .insert({
          pregunta: question,
          respuesta,
          fragmentos_utilizados: fragmentosUtilizados,
          documentos_utilizados: Array.from(docsUtilizados),
          confianza_promedio: confianzaPromedio,
          modelo_utilizado: null,
          tokens_utilizados: 0,
          tiempo_procesamiento_ms: tiempoProcesamiento,
          fue_exitosa: false,
          usuario_id: userId || null,
        })
        .select()
        .single();

      // 9. Retornar respuesta
      const responseData: any = {
        respuesta,
        confianza: confianzaPromedio,
        fragmentos: [],
        modelo: null,
        tokens_usados: 0,
        tiempo_ms: tiempoProcesamiento,
        hay_contexto: false,
      };

      return new Response(JSON.stringify(responseData), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 6. Llamar a OpenRouter solo cuando hay contexto
    const mensajeUsuario = `${contexto}\nPregunta del usuario: ${question}\n\nResponde usando SOLO la información del contexto anterior. Si el contexto no contiene información suficiente para responder, indica que no encontraste suficiente información.`;

    const messages = [
      { role: "system", content: systemPrompt },
      { role: "user", content: mensajeUsuario },
    ];

    let chatResponse: Response | null = null;
    let lastErrorText = "";
    const fallbackModels = [
      "nvidia/nemotron-3-ultra-550b-a55b:free",
      "poolside/laguna-xs-2.1:free",
      "cohere/north-mini-code:free",
    ];
    const modelsToTry = [model, ...fallbackModels.filter((m) => m !== model)];

    for (const tryModel of modelsToTry) {
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const body = JSON.stringify({
            model: tryModel,
            messages,
            max_tokens: maxTokens,
            stream: true,
          });

          chatResponse = await fetch(CHAT_URL, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${OPENROUTER_API_KEY}`,
              "HTTP-Referer": "https://sistemas.grupohorizonte.mx",
              "X-Title": "ITSM - IT System Manager",
            },
            body,
          });

          if (chatResponse.ok) {
            modeloUsado = tryModel;
            break;
          }

          lastErrorText = await chatResponse.text();
          console.error(
            `OpenRouter error (${tryModel}, attempt ${attempt}):`,
            chatResponse.status,
            lastErrorText.substring(0, 300),
          );

          if (attempt < 2) {
            await new Promise((r) =>
              setTimeout(r, chatResponse.status === 429 ? 5000 * attempt : 2000 * attempt),
            );
          }
        } catch (e) {
          console.error(`Chat fetch error (${tryModel}, attempt ${attempt}):`, e);
          if (attempt < 2) await new Promise((r) => setTimeout(r, 2000 * attempt));
        }
      }
      if (chatResponse?.ok) break;
    }

    if (!chatResponse || !chatResponse.ok) {
      const lastStatus = chatResponse?.status || 0;
      throw new Error(
        `Error del modelo de IA (status: ${lastStatus}): ${lastErrorText.substring(0, 200)}`,
      );
    }

    // ----- STREAMING RESPONSE -----
    // En lugar de leer el JSON completo, reenviar el stream de OpenRouter
    const reader = chatResponse.body?.getReader();
    if (!reader) {
      throw new Error("No se pudo obtener el stream de respuesta");
    }

    // Acumular la respuesta completa para guardarla al final
    let fullResponse = "";
    const decoder = new TextDecoder();

    const stream = new ReadableStream({
      async start(controller) {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            
            // Decodificar y acumular
            const chunk = decoder.decode(value, { stream: true });
            fullResponse += chunk;
            
            // Reenviar al cliente
            controller.enqueue(value);
          }
        } catch (e) {
          controller.error(e);
        } finally {
          controller.close();
          
          // Guardar la consulta en la base de datos después de que el stream termine
          const tiempoProcesamiento = Date.now() - startTime;
          
          // Calcular confianza promedio
          let confianzaPromedio = 0;
          if (chunks && chunks.length > 0) {
            confianzaPromedio =
              chunks.reduce((sum: number, c: any) => sum + c.similitud, 0) / chunks.length;
          } else if (tickets && tickets.length > 0) {
            confianzaPromedio = 0.6;
          }

          // Guardar en la base de datos (sin bloquear)
          supabase
            .from("knowledge_queries")
            .insert({
              pregunta: question,
              respuesta: fullResponse,
              fragmentos_utilizados: fragmentosUtilizados,
              documentos_utilizados: Array.from(docsUtilizados),
              confianza_promedio: confianzaPromedio,
              modelo_utilizado: modeloUsado,
              tokens_utilizados: 0, // No disponible en streaming
              tiempo_procesamiento_ms: tiempoProcesamiento,
              fue_exitosa: true,
              usuario_id: userId || null,
            })
            .select()
            .single()
            .catch((err) => console.error("Error guardando consulta:", err));
        }
      },
    });

    return new Response(stream, {
      headers: {
        ...corsHeaders,
        "Content-Type": "text/event-stream",
      },
    });
  } catch (error) {
    console.error("Error:", error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    return new Response(
      JSON.stringify({
        error: errorMessage,
        respuesta:
          "No encontré suficiente información en la Base de Conocimiento ni en los tickets de soporte.",
        hay_contexto: false,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
}

// El umbral es más alto que en el resto de funciones porque aquí se factura
// una llamada a un modelo de lenguaje (embeddings + completions).
serve(async (req) =>
  conTelemetriaEdge(req, { nombre: "ai-chat", umbralMs: 8000 }, () => manejarAiChat(req))
);
