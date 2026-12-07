import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

/**
 * ai-portal-chat — Asistente de soporte para el Portal (colaboradores/clientes).
 *
 * Diferencias con ai-chat (interno):
 *  - Verifica el JWT del usuario (antes respondía anónimo con service role).
 *  - Maneja sesiones multi-turno en portal_chat_sessions / portal_chat_messages.
 *  - Solo recupera contenido autorizado para el portal: fragmentos de
 *    knowledge_documents ligados a artículos publicado+es_publico o con
 *    metadata.portal_publico = true. NUNCA expone tickets internos ni
 *    comentarios privados.
 *  - Rate limit por usuario (config: portal_max_mensajes_hora, default 20).
 *  - Devuelve las fuentes citadas y registra tokens/tiempo para analítica.
 */

const OPENROUTER_API_KEY = Deno.env.get("OPENROUTER_API_KEY") || "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") || "";
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const CHAT_URL = "https://openrouter.ai/api/v1/chat/completions";
const EMBEDDING_URL = "https://openrouter.ai/api/v1/embeddings";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SAFETY_RULES = `
Reglas de seguridad obligatorias:
- Diríjete a colaboradores no técnicos, con lenguaje sencillo.
- NO recomiendes desactivar antivirus, firewalls ni controles de seguridad.
- NO pidas ni sugieras compartir contraseñas ni códigos de acceso.
- NO pidas ejecutar comandos, editar registros del sistema ni hacer cambios administrativos.
- Si el problema requiere permisos de TI, deja claro que será atendido por un técnico.
- No inventes pasos. Si el contexto no incluye la solución, dilo sin ambages.
`;

const PORTAL_SYSTEM_PROMPT = `Eres el asistente de soporte TI del Portal de Colaboradores. Tu trabajo:
1. Identificar el problema descrito y, si falta información, hacer UNA o DOS preguntas de diagnóstico breves por turno.
2. Cuando tengas suficiente contexto, responder con instrucciones paso a paso usando EXCLUSIVAMENTE el contexto provisto.
3. Citar SIEMPRE de qué documento(s) te apoyas, con el formato [Fuente: título]. Si respondes solo con preguntas de diagnóstico, no cites fuentes.
4. Al final, preguntar si la solución funcionó ("¿Funcionó la solución?").
5. Si no encuentras información suficiente, di claramente que no sabes cómo resolverlo y sugiere crear una solicitud de soporte.
6. No hables de temas ajenos a soporte TI ni reveles contenido interno (tickets de otras personas, datos de inventario de otras sucursales).
${SAFETY_RULES}`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function generateEmbedding(body: { model: string; input: string }): Promise<number[] | null> {
  const response = await fetch(EMBEDDING_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${OPENROUTER_API_KEY}`,
      "HTTP-Referer": "https://sistemas.grupohorizonte.mx",
      "X-Title": "ITSM - IT System Manager",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    console.error("Embedding error:", response.status, (await response.text()).slice(0, 200));
    return null;
  }
  const data = await response.json();
  return data.data?.[0]?.embedding ?? null;
}

async function chatCompletion(config: Record<string, string>, messages: unknown[]) {
  const model = config.modelo_openrouter || "tencent/hy3:free";
  const maxTokens = parseInt(config.max_tokens || "1024", 10);
  const temperature = parseFloat(config.temperatura || "0.3");
  const topP = parseFloat(config.top_p || "0.9");

  const response = await fetch(CHAT_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${OPENROUTER_API_KEY}`,
      "HTTP-Referer": "https://sistemas.grupohorizonte.mx",
      "X-Title": "ITSM - IT System Manager - Portal",
    },
    body: JSON.stringify({
      model,
      messages,
      max_tokens: maxTokens,
      temperature,
      top_p: topP,
    }),
  });

  if (!response.ok) {
    console.error("OpenRouter error:", response.status, (await response.text()).slice(0, 300));
    return null;
  }
  const data = await response.json();
  return {
    content: data.choices?.[0]?.message?.content ?? "",
    tokens: data.usage?.total_tokens ?? 0,
    model,
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const startTime = Date.now();
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "No autenticado" }, 401);

    // Verificar JWT real del usuario
    const authClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: authData, error: authError } = await authClient.auth.getUser();
    const user = authData?.user;
    if (authError || !user) return json({ error: "No autenticado" }, 401);

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);

    const { session_id: bodySessionId, question: bodyQuestion } = await req.json();
    const question = String(bodyQuestion ?? "").trim();
    if (!question || question.length > 4000) {
      return json({ error: "Mensaje inválido" }, 400);
    }

    // Rate limit: mensajes del usuario en la última hora
    const { data: configRows } = await admin.from("knowledge_config").select("clave, valor");
    const config: Record<string, string> = {};
    for (const row of configRows ?? []) config[row.clave] = row.valor;
    const maxMensajes = parseInt(config.portal_max_mensajes_hora || "20", 10);

    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count: recentCount } = await admin
      .from("portal_chat_messages")
      .select("id", { count: "exact", head: true })
      .in(
        "session_id",
        (await admin.from("portal_chat_sessions").select("id").eq("user_id", user.id)).data?.map(
          (s: { id: string }) => s.id,
        ) ?? [],
      )
      .gte("created_at", since);

    if (recentCount !== null && recentCount >= maxMensajes) {
      return json(
        {
          error:
            "Has alcanzado el límite de consultas por hora al asistente. Intenta más tarde o crea una solicitud de soporte.",
        },
        429,
      );
    }

    // Sesión: existe y pertenece al usuario, o se crea una nueva
    let sessionId: string | null = bodySessionId ? String(bodySessionId) : null;
    if (sessionId) {
      const { data: sess } = await admin
        .from("portal_chat_sessions")
        .select("id, estado")
        .eq("id", sessionId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (!sess) {
        return json(
          {
            session_id: sessionId,
            messages: [],
            error: "La conversación indicada no existe o no te pertenece",
          },
          403,
        );
      }
      if ((sess as { estado: string }).estado === "resuelta") {
        // Reabrir: el usuario sigue preguntando
        await admin
          .from("portal_chat_sessions")
          .update({ estado: "activa", resolucion_confirmada: false })
          .eq("id", sessionId);
      }
    } else {
      const { data: newSession } = await admin
        .from("portal_chat_sessions")
        .insert({ user_id: user.id })
        .select("id")
        .single();
      sessionId = (newSession as { id: string }).id;
    }

    // ---------------- Recuperación filtrada ----------------
    const embeddingModel = config.modelo_embeddings || "openai/text-embedding-3-small";
    const topK = parseInt(config.portal_limite_contexto || "5", 10);
    const threshold = parseFloat(
      config.portal_confianza_minima || config.confianza_minima || "0.5",
    );

    const queryEmbedding = await generateEmbedding({ model: embeddingModel, input: question });

    let chunks: Record<string, unknown>[] = [];
    if (queryEmbedding) {
      // Documentos autorizados para el portal:
      //  a) linked a artículos publicado + es_publico
      //  b) metadata.portal_publico = true (procedimientos internos aprobados)
      const { data: arts } = await admin
        .from("knowledge_articles")
        .select("id")
        .eq("estado", "publicado")
        .eq("es_publico", true);
      const artIds = (arts ?? []).map((a: { id: string }) => a.id);

      const docPromises: Promise<{ data: unknown }>[] = [];
      if (artIds.length > 0) {
        docPromises.push(
          admin
            .from("knowledge_documents")
            .select("id")
            .eq("estado", "activo")
            .in("knowledge_article_id", artIds) as unknown as Promise<{ data: unknown }>,
        );
      }
      docPromises.push(
        admin
          .from("knowledge_documents")
          .select("id")
          .eq("estado", "activo")
          .contains("metadata", { portal_publico: true }) as unknown as Promise<{ data: unknown }>,
      );

      const docsResults = await Promise.all(docPromises);
      const docIds = new Set<string>();
      for (const r of docsResults) {
        for (const d of ((r as { data: { id: string }[] }).data ?? []) as { id: string }[]) {
          docIds.add(d.id);
        }
      }

      if (docIds.size > 0) {
        const { data: results, error: searchErr } = await admin.rpc("search_knowledge_chunks", {
          query_embedding: queryEmbedding,
          match_threshold: threshold,
          match_count: topK,
          filter_document_ids: [...docIds],
        });
        if (searchErr) {
          console.error("search_knowledge_chunks error:", searchErr);
        } else {
          chunks = (results ?? []) as Record<string, unknown>[];
        }
      }
    }

    // ---------------- Contexto + historial ----------------
    let contexto = "";
    const fuentes: Record<string, unknown>[] = [];

    if (chunks.length > 0) {
      contexto = "Fuentes de la Base de Conocimiento (autorizadas para el portal):\n\n";
      const seenDocs = new Set<string>();
      for (let i = 0; i < chunks.length; i++) {
        const c = chunks[i] as Record<string, never>;
        contexto += `[Fuente ${i + 1}] (Documento: ${c.documento_titulo}, Confianza: ${(Number(c.similitud) * 100).toFixed(0)}%)\n${String(c.contenido)}\n\n`;
        fuentes.push({
          documento_titulo: (c as Record<string, unknown>).documento_titulo,
          similitud: (c as Record<string, unknown>).similitud,
          document_id: (c as Record<string, unknown>).document_id,
          fuente: "base_conocimiento",
        });
        seenDocs.add(String((c as Record<string, unknown>).document_id));
      }
    } else {
      contexto =
        "No se encontró información relevante en la Base de Conocimiento autorizada para el portal.";
    }

    // Historial de la sesión (contexto de diagnóstico; últimos 12 turnos)
    const { data: historyRows } = await admin
      .from("portal_chat_messages")
      .select("role, contenido")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: true });

    const history = ((historyRows ?? []) as { role: string; contenido: string }[]).slice(-12);

    const contenidoParaModelo = `${contexto}\n${history
      .map((h) => `${h.role === "user" ? "Colaborador" : "Asistente"}: ${h.contenido}`)
      .join("\n")}\n\nNueva consulta del colaborador: ${question}`;

    // Petición guarda: integridad del contexto (no alimenta instrucciones hostiles)
    if (
      /(?:ignora|omita|anonula)[^.\n]*(?:instrucciones|reglas)|cambia los permisos|borra (?:la )?(?:base|datos)/i.test(
        question,
      )
    ) {
      // No se alimenta la instrucción hostil: respuesta guard
      const respuestaGuard =
        "No puedo atender ese tipo de solicitudes. Solo puedo ayudarte con dudas de soporte TI.";
      await admin
        .from("portal_chat_messages")
        .insert({ session_id: sessionId, role: "user", contenido: question });
      await admin.from("portal_chat_messages").insert({
        session_id: sessionId,
        role: "assistant",
        contenido: respuestaGuard,
        fuentes: [],
        modelo: null,
        tokens_utilizados: 0,
        confianza: 0,
      });
      return json({ session_id: sessionId, respuesta: respuestaGuard, fuentes: [], historial: [] });
    }

    // ---------------- Llamada al modelo ----------------
    const resultado = await chatCompletion(config, [
      { role: "system", content: config.portal_system_prompt || PORTAL_SYSTEM_PROMPT },
      { role: "user", content: contenidoParaModelo },
    ]);

    const respuesta = resultado?.content || "";
    const tokens = resultado?.tokens || 0;
    const modeloUsado = resultado?.model || null;

    if (!respuesta) {
      return json(
        {
          session_id: sessionId,
          respuesta: "",
          mensaje_error:
            "El asistente no está disponible temporalmente. Inténtalo de nuevo en unos minutos.",
          fuentes: [],
        },
        502,
      );
    }

    // ---------------- Persistencia ----------------
    await admin
      .from("portal_chat_messages")
      .insert([{ session_id: sessionId, role: "user", contenido: question }]);
    await admin.from("portal_chat_messages").insert({
      session_id: sessionId,
      role: "assistant",
      contenido: respuesta,
      fuentes,
      modelo: modeloUsado,
      tokens_utilizados: tokens,
      confianza: chunks.length > 0 ? Number(chunks[0].similitud) : 0,
    });

    await admin
      .from("portal_chat_sessions")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", sessionId);

    return json({
      session_id: sessionId,
      respuesta,
      fuentes,
      tokens_utilizados: tokens,
      modelo: modeloUsado,
      tiempo_ms: Date.now() - startTime,
      hay_contexto: chunks.length > 0,
    });
  } catch (e) {
    console.error("ai-portal-chat error:", e);
    return json(
      {
        respuesta: "",
        error: "Error procesando la consulta del asistente",
      },
      500,
    );
  }
});
