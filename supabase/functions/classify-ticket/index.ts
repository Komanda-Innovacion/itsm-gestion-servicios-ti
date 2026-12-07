import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { conTelemetriaEdge } from "../_shared/telemetria.ts";

const OPENROUTER_API_KEY = Deno.env.get("OPENROUTER_API_KEY") || "";
const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";

/**
 * Modelo de OpenRouter usado para clasificar tickets.
 *
 * `google/gemini-2.0-flash-exp:free` se retiró del catálogo y devolvía 404.
 * Ahora se usa Nemotron 3 Nano Omni de NVIDIA (gratuito, 256 k de contexto).
 */
const MODELO_CLASIFICACION = "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free";

/**
 * Presupuesto de tokens de la respuesta.
 *
 * Es un modelo de razonamiento: parte del presupuesto se consume en el
 * razonamiento antes de emitir el JSON final, así que 200 tokens (el valor
 * anterior) lo truncaban. 1000 tokens dejan margen suficiente para el JSON.
 */
const MAX_TOKENS_CLASIFICACION = 1000;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

/**
 * Manejador de la Edge Function. La latencia se mide en
 * `conTelemetriaEdge` (ver ../_shared/telemetria.ts).
 */
async function manejarClasificacion(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { prompt } = await req.json();

    if (!prompt) {
      return new Response(JSON.stringify({ error: "prompt is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const response = await fetch(OPENROUTER_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENROUTER_API_KEY}`,
        "HTTP-Referer": "https://sistemas.grupohorizonte.mx",
        "X-Title": "ITSM - IT System Manager",
      },
      body: JSON.stringify({
        model: MODELO_CLASIFICACION,
        messages: [{ role: "user", content: prompt }],
        temperature: 0.1,
        max_tokens: MAX_TOKENS_CLASIFICACION,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("OpenRouter API error:", response.status, errorText);
      return new Response(JSON.stringify({ error: `OpenRouter API error: ${response.status}` }), {
        status: response.status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = await response.json();

    return new Response(JSON.stringify(data), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error:", error);
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
}

// Umbral alto: la clasificación delega en un modelo de lenguaje.
serve(async (req) =>
  conTelemetriaEdge(req, { nombre: "classify-ticket", umbralMs: 5000 }, () =>
    manejarClasificacion(req),
  )
);
