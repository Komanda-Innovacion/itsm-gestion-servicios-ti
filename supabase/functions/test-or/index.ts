import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
const KEY = Deno.env.get("OPENROUTER_API_KEY") || "";
const H = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: H });

  const model = "nvidia/nemotron-3-ultra-550b-a55b:free";

  // Test: long system + long context, WITH temp/top_p
  const sysPrompt =
    'Eres un asistente técnico interno del departamento de TI.\n\nINSTRUCCIONES ESTRICTAS:\n- Cuando te pregunten algo, responde DIRECTAMENTE con la información, sin mencionar que usas documentos, contexto, ni base de conocimiento.\n- No digas frases como "Según la información encontrada", "De acuerdo al contexto", "Los documentos indican".\n- Simplemente responde como si tú mismo conocieras el tema.\n- Presenta la información completa: pasos, configuraciones, troubleshooting, fechas, etc.\n- Siempre responde en español.';
  const longContext =
    "Contexto de la Base de Conocimiento:\n\n[Fragmento 1] (Documento: Cierre Ixtapa, Tipo: article, Confianza: 85.0%)\nInventariar y retirar equipos de cómputo, servidores, routers, switches, cámaras y dispositivos de red.\nValidar baja o reasignación de activos tecnológicos.\n\nPregunta del usuario: ¿Qué acciones se requieren para el cierre de Ixtapa?\n\nResponde usando SOLO la información del contexto anterior.";
  const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${KEY}`,
      "HTTP-Referer": "https://sistemas.grupohorizonte.mx",
      "X-Title": "ITSM - IT System Manager",
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: sysPrompt },
        { role: "user", content: longContext },
      ],
      max_tokens: 2048,
      temperature: 0.3,
      top_p: 0.9,
    }),
  });

  return new Response(
    JSON.stringify(
      {
        status: r.status,
        statusText: r.statusText,
        body: await r.text(),
      },
      null,
      2,
    ),
    { headers: { ...H, "Content-Type": "application/json" } },
  );
});
