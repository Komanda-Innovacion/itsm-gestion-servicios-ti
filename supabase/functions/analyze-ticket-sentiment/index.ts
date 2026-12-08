import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { conTelemetriaEdge } from "../_shared/telemetria.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const OPENROUTER_API_KEY = Deno.env.get("OPENROUTER_API_KEY") || "";
const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";
const MODELO = Deno.env.get("OPENROUTER_MODEL") || "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free";
const PROMPT_VERSION = "v1.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SENTIMENT_VALUES = ["positive", "neutral", "negative", "indeterminate"];
const EMOTION_VALUES = ["frustration","anger","concern","dissatisfaction","urgency","calm","satisfaction","confusion","indeterminate"];
const INTENSITY_VALUES = ["low","medium","high","indeterminate"];
const IMPACT_VALUES = ["low","medium","high","critical","indeterminate"];
const RISK_VALUES = ["low","medium","high"];

// Valida el JSON del modelo contra el contrato estricto y devuelve el análisis.
function validateAnalysis(json: any): any | null {
  if (!json || typeof json !== "object") return null;
  if (!SENTIMENT_VALUES.includes(json.sentiment)) return null;
  if (!EMOTION_VALUES.includes(json.emotion)) return null;
  if (!INTENSITY_VALUES.includes(json.intensity)) return null;
  if (!IMPACT_VALUES.includes(json.perceived_impact)) return null;
  if (!RISK_VALUES.includes(json.dissatisfaction_risk)) return null;
  if (typeof json.confidence !== "number" || json.confidence < 0 || json.confidence > 1) return null;
  if (typeof json.summary !== "string" || typeof json.recommended_action !== "string") return null;
  return json;
}

// Obtiene el texto (descripción o comentario) del ticket o comentario.
async function getTicketContent(ticketId: string, sourceType: string, sourceId: string | null): Promise<string | null> {
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  if (sourceType === "initial_description") {
    const { data, error } = await supabase
      .from("tickets")
      .select("title, description, description_html")
      .eq("id", ticketId)
      .single();
    if (error || !data) return null;
    return (data.description_html || data.description || "").trim();
  } else {
    const { data, error } = await supabase
      .from("ticket_comments")
      .select("comment")
      .eq("id", sourceId!)
      .single();
    if (error || !data) return null;
    return data.comment.trim();
  }
}

// Persiste (o reintenta) el resultado del análisis.
async function persistAnalysis(params: {
  ticketId: string;
  sourceType: "initial_description" | "comment";
  sourceId: string | null;
  analysis: any | null;
  errorMessage: string | null;
}): Promise<void> {
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const { ticketId, sourceType, sourceId, analysis, errorMessage } = params;
  const row = {
    ticket_id: ticketId,
    source_type: sourceType,
    source_id: sourceId,
    sentiment: analysis ? analysis.sentiment : "indeterminate",
    emotion: analysis ? analysis.emotion : "indeterminate",
    intensity: analysis ? analysis.intensity : "indeterminate",
    perceived_impact: analysis ? analysis.perceived_impact : "indeterminate",
    dissatisfaction_risk: analysis ? analysis.dissatisfaction_risk : "low",
    confidence: analysis ? analysis.confidence : 0,
    summary: analysis ? analysis.summary : "Análisis no disponible",
    recommended_action: analysis ? analysis.recommended_action : "Reintento pendiente",
    model: analysis ? analysis.model : MODELO,
    prompt_version: analysis ? analysis.prompt_version : PROMPT_VERSION,
    status: (errorMessage ? "failed" : "completed") as any,
    error_message: errorMessage,
  };
  let error;
  if (sourceType === "initial_description") {
    const { data: existing, error: lookupError } = await supabase
      .from("ticket_sentiment_analysis")
      .select("id")
      .eq("ticket_id", ticketId)
      .eq("source_type", sourceType)
      .is("source_id", null)
      .maybeSingle();
    if (lookupError) {
      error = lookupError;
    } else if (existing) {
      ({ error } = await supabase
        .from("ticket_sentiment_analysis")
        .update(row)
        .eq("id", existing.id));
    } else {
      ({ error } = await supabase.from("ticket_sentiment_analysis").insert(row));
    }
  } else {
    ({ error } = await supabase
      .from("ticket_sentiment_analysis")
      .upsert(row, { onConflict: "ticket_id,source_type,source_id" }));
  }
  if (error) console.error("Error persistiendo análisis:", error.message);
}

// Continuación del handler en el siguiente paso.
async function handlerStub() {}

async function manejar(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  try {
    const { ticket_id, source_type, source_id } = await req.json();
    if (!ticket_id || !source_type || !["initial_description", "comment"].includes(source_type)) {
      return new Response(JSON.stringify({ error: "Datos inválidos" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (source_type === "comment" && !source_id) {
      return new Response(JSON.stringify({ error: "source_id requerido para comentarios" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const texto = await getTicketContent(ticket_id, source_type, source_id);
    if (!texto) {
      return new Response(JSON.stringify({ error: "Contenido no encontrado" }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Construir prompt
    const prompt = `Analiza el siguiente texto como parte de un ticket de soporte. Extrae solo las siguientes señales:
- sentiment: positivo | neutral | negativo | indeterminado
- emotion: frustration | anger | concern | dissatisfaction | urgency | calm | satisfaction | confusion | indeterminado
- intensity: low | medium | high | indeterminado
- perceived_impact: low | medium | high | critical | indeterminado
- dissatisfaction_risk: low | medium | high
- confidence: número entre 0 y 1
- summary: breve explicación de las señales encontradas
- recommended_action: recomendación concreta para el técnico
- model: "${MODELO}"
- prompt_version: "${PROMPT_VERSION}"
Texto: ${texto}
Responde SOLO con un JSON válido con los campos exactos. No inventes información.`;

    const openResponse = await fetch(OPENROUTER_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENROUTER_API_KEY}`,
        "HTTP-Referer": "https://ejemplo.com",
        "X-Title": "ITSM - Gestión de Servicios de TI",
      },
      body: JSON.stringify({
        model: MODELO,
        messages: [{ role: "user", content: prompt }],
        temperature: 0.1,
        max_tokens: 500,
      }),
    });
    if (!openResponse.ok) {
      await persistAnalysis({
        ticketId: ticket_id,
        sourceType: source_type,
        sourceId: source_id,
        analysis: null,
        errorMessage: `OpenRouter error ${openResponse.status}`,
      });
      return new Response(JSON.stringify({ error: "OpenRouter error" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let raw: any;
    try {
      raw = await openResponse.json();
    } catch {
      await persistAnalysis({
        ticketId: ticket_id, sourceType: source_type, sourceId: source_id,
        analysis: null, errorMessage: "Respuesta JSON inválida",
      });
      return new Response(JSON.stringify({ error: "Respuesta JSON inválida" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const analysis = validateAnalysis(raw);
    if (!analysis) {
      await persistAnalysis({
        ticketId: ticket_id, sourceType: source_type, sourceId: source_id,
        analysis: null, errorMessage: "JSON no cumple el esquema",
      });
      return new Response(JSON.stringify({ error: "JSON no cumple el esquema" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    await persistAnalysis({
      ticketId: ticket_id, sourceType: source_type, sourceId: source_id,
      analysis, errorMessage: null,
    });

    return new Response(JSON.stringify({ success: true, analysis }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error en analyze-ticket-sentiment:", error);
    return new Response(JSON.stringify({ error: "Error interno" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
}

serve(async (req) =>
  conTelemetriaEdge(req, { nombre: "analyze-ticket-sentiment", umbralMs: 8000 }, () =>
    manejar(req),
  )
);
