import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import {
  getCloudinaryConfig,
  uploadToCloudinary,
  optimizedImageUrl,
} from "../_shared/cloudinary-upload.ts";
import { slimTicketHtml } from "../_shared/slim-html.ts";
import {
  buildAttachmentStoragePath,
  INBOUND_MAIL_ATTACHMENT_POLICY,
  validateAttachmentBytes,
} from "../_shared/attachment-policy.ts";
import { renderTicketReceivedEmail } from "../_shared/ticket-email.ts";
import { leerNombreOrganizacion } from "../_shared/organizacion.ts";
import {
  CONFIGURACION_CORREOS_TICKET_POR_DEFECTO,
  estaHabilitadoEnvioCorreo,
  type ConfiguracionCorreosTicket,
} from "../_shared/ticket-email-settings.ts";
import { verifyResendWebhookSignature } from "../_shared/resend-webhook.ts";
import { cleanInboundEmailBody } from "../_shared/inbound-email.ts";
import { decodeResponseText, repararMojibakeUtf8 } from "../_shared/text-encoding.ts";

const OPENROUTER_API_KEY = Deno.env.get("OPENROUTER_API_KEY") || "";
const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";

/**
 * Modelo de OpenRouter usado para clasificar el ticket recibido por correo.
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

const ALLOWED_ORIGINS = Deno.env.get("ALLOWED_ORIGINS")?.split(",") || [
  "https://ejemplo.com",
  "https://*.supabase.co",
  "https://*.resend.com",
];

// Helper for fetch with timeout
async function fetchWithTimeout(url: string, options: RequestInit = {}, timeout = 15000): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    return response;
  } finally {
    clearTimeout(id);
  }
}

/**
 * Lee la configuración de envío de correos de tickets.
 *
 * Owner/admin la controla desde Configuración → Correos de tickets. El
 * acuse de recepción del correo entrante es un correo de recepción, así que
 * respeta la misma bandera `envio_recepcion`.
 *
 * Fail-open: si la tabla no existe (migración sin aplicar) o la lectura
 * falla, se usan los valores por defecto (envío habilitado).
 */
async function leerConfiguracionCorreos(
  supabase: any,
): Promise<ConfiguracionCorreosTicket> {
  try {
    const { data, error } = await supabase
      .from("ticket_email_settings")
      .select(
        "envio_recepcion, envio_respuesta, envio_asignacion, envio_asignacion_agente, envio_cierre",
      )
      .eq("id", 1)
      .maybeSingle();

    if (error) throw error;
    if (!data) return { ...CONFIGURACION_CORREOS_TICKET_POR_DEFECTO };

    return {
      envio_recepcion: data.envio_recepcion !== false,
      envio_respuesta: data.envio_respuesta !== false,
      envio_asignacion: data.envio_asignacion !== false,
      envio_asignacion_agente: data.envio_asignacion_agente !== false,
      envio_cierre: data.envio_cierre !== false,
    };
  } catch (error) {
    console.error("[receive-ticket-email] No se pudo leer la configuración de correos:", error);
    return { ...CONFIGURACION_CORREOS_TICKET_POR_DEFECTO };
  }
}

// Function to get CORS headers based on origin
function getCorsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("origin");

  let allowedOrigin = ALLOWED_ORIGINS[0]; // Default

  if (origin) {
    // Check if origin matches any allowed pattern
    for (const allowed of ALLOWED_ORIGINS) {
      if (allowed === origin) {
        allowedOrigin = origin;
        break;
      }
      // Handle wildcard patterns
      if (allowed.includes("*")) {
        const pattern = allowed.replace(/\*/g, ".*");
        const regex = new RegExp(`^${pattern}$`);
        if (regex.test(origin)) {
          allowedOrigin = origin;
          break;
        }
      }
    }
  }

  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  };
}

const STOPWORDS = new Set([
  "para",
  "con",
  "por",
  "las",
  "los",
  "que",
  "del",
  "una",
  "como",
  "mas",
  "pero",
  "esta",
  "este",
  "ello",
  "ella",
  "ante",
  "todo",
  "tiene",
  "cada",
  "muy",
  "asi",
  "aun",
  "sin",
  "entre",
  "cuando",
  "donde",
  "quien",
  "cual",
  "tanto",
  "poco",
  "mucho",
  "gran",
  "este",
  "esta",
  "eso",
  "esa",
  "ser",
  "para",
  "puede",
  "hace",
  "dice",
  "ser",
  "sido",
  "han",
  "sus",
  "segun",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[\s,.;:!?¡¿()]+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
}

function keywordDetectFromDb(
  categories: { id: string; name: string; keywords: string[] | null }[],
  subject: string,
  body: string,
): { categoryId: string | null; categoryName: string; priority: string } {
  const tokens = tokenize(`${subject} ${body}`);

  let bestId: string | null = null;
  let bestName = "";
  let bestScore = 0;

  for (const cat of categories) {
    const kwList = cat.keywords || [];
    let score = 0;
    for (const kw of kwList) {
      const kwLower = kw.toLowerCase();
      if (tokens.some((t) => t.includes(kwLower))) {
        score += 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestId = cat.id;
      bestName = cat.name;
    }
  }

  const priority = bestName.toLowerCase().includes("incidente") ? "alta" : "media";

  // If nothing matched, use the first category from DB as default
  if (!bestId && categories.length > 0) {
    const fallback = categories[0];
    return { categoryId: fallback.id, categoryName: fallback.name, priority: "media" };
  }

  return { categoryId: bestId, categoryName: bestName, priority };
}

// Fetch few-shot examples from corrections
async function fetchFewShotExamples(supabase: any): Promise<string> {
  try {
    const { data: corrections, error } = await supabase
      .from("ticket_category_corrections")
      .select(`
        ticket_id,
        categoria_sugerida_id,
        categoria_corregida_id,
        tickets ( title )
      `)
      .not("categoria_sugerida_id", "is", null)
      .not("categoria_corregida_id", "is", null)
      .order("fecha_correccion", { ascending: false })
      .limit(5);

    if (error || !corrections || corrections.length === 0) return "";

    const ids = new Set<string>();
    corrections.forEach((c: any) => {
      if (c.categoria_sugerida_id) ids.add(c.categoria_sugerida_id);
      if (c.categoria_corregida_id) ids.add(c.categoria_corregida_id);
    });

    const { data: categories } = await supabase
      .from("ticket_categories")
      .select("id, name")
      .in("id", [...ids]);

    const catMap = new Map((categories || []).map((c: any) => [c.id, c.name]));

    return corrections
      .map((c: any) => {
        const title_ = c.tickets?.title || "Sin título";
        const corrected = catMap.get(c.categoria_corregida_id) || "?";
        return `- Ticket: "${title_}" → Categoría correcta: ${corrected}`;
      })
      .join("\n");
  } catch {
    return "";
  }
}

// Classify ticket using AI (OpenRouter)
async function classifyWithAI(
  supabase: any,
  subject: string,
  body: string,
): Promise<{
  categoryId: string | null;
  categoryName: string;
  priority: string;
  confidence: number;
  method: string;
}> {
  try {
    // Get categories from database
    const { data: categories, error: catError } = await supabase
      .from("ticket_categories")
      .select("id, name, color, keywords")
      .order("name");

    if (catError || !categories || categories.length === 0) {
      console.log("AI: No categories found in DB, returning null");
      return {
        categoryId: null,
        categoryName: "",
        priority: "media",
        confidence: 0,
        method: "keyword_fallback",
      };
    }

    // Build categories list for prompt
    const categoriesList = categories
      .map((cat: any) => {
        const keywords = cat.keywords?.join(", ") || "sin keywords";
        return `- ${cat.name} (keywords: ${keywords})`;
      })
      .join("\n");

    const fewShotExamples = await fetchFewShotExamples(supabase);
    const examplesSection = fewShotExamples
      ? `\nEjemplos de clasificaciones correctas (basados en correcciones anteriores):\n${fewShotExamples}\n`
      : "\n";

    const prompt = `Eres un asistente de helpdesk experto en clasificar tickets de soporte técnico.

Categorías disponibles:
${categoriesList}
${examplesSection}
Título del ticket: ${subject}
Descripción: ${body.substring(0, 1000)}

Responde ONLY con un JSON en este formato exacto (sin texto adicional):
{
  "category_name": "nombre de la categoría",
  "confidence": 0.95
}

IMPORTANTE:
- Basa tu respuesta en el contenido del ticket y las keywords de cada categoría.
- Asigna un confidence alto (0.8+) solo si estás muy seguro.
- El valor de "category_name" debe coincidir EXACTAMENTE con una de las categorías listadas arriba.`;

    // Call OpenRouter API
    const response = await fetchWithTimeout(OPENROUTER_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENROUTER_API_KEY}`,
        "HTTP-Referer": "https://ejemplo.com",
        "X-Title": "ITSM - Gestión de Servicios de TI",
      },
      body: JSON.stringify({
        model: MODELO_CLASIFICACION,
        messages: [{ role: "user", content: prompt }],
        temperature: 0.1,
        max_tokens: MAX_TOKENS_CLASIFICACION,
      }),
    }, 20000); // 20s timeout for AI

    if (!response.ok) {
      const errorText = await response.text();
      console.log("AI classification failed:", response.status, errorText);
      const fallback = keywordDetectFromDb(categories, subject, body);
      return { ...fallback, confidence: 0, method: "keyword_fallback" };
    }

    const data = await response.json();

    // Extract content from response - handle different formats
    let aiResponse = "";
    if (data.choices?.[0]?.message?.content) {
      aiResponse = data.choices[0].message.content;
    } else if (data.choices?.[0]?.message?.reasoning) {
      aiResponse = data.choices[0].message.reasoning;
    } else if (data.output?.text) {
      aiResponse = data.output.text;
    } else if (data.reasoning) {
      aiResponse = data.reasoning;
    }

    if (!aiResponse) {
      console.log("AI: No content extracted from response");
      const fallback = keywordDetectFromDb(categories, subject, body);
      return { ...fallback, confidence: 0, method: "keyword_fallback" };
    }

    // Parse JSON from response
    let parsed: any = null;
    const jsonMatch = aiResponse.match(/\{[\s\S]*"category_name"[\s\S]*\}/i);
    if (jsonMatch) {
      try {
        parsed = JSON.parse(jsonMatch[0]);
      } catch {
        console.log("AI: Could not parse JSON");
      }
    }

    // If no JSON, try to find category name in text
    if (!parsed) {
      for (const cat of categories) {
        if (aiResponse.toLowerCase().includes(cat.name.toLowerCase())) {
          parsed = { category_name: cat.name, confidence: 0.6 };
          break;
        }
      }
    }

    if (!parsed) {
      console.log("AI: Could not extract category from response");
      const fallback = keywordDetectFromDb(categories, subject, body);
      return { ...fallback, confidence: 0, method: "keyword_fallback" };
    }

    // Find matching category (exact match first, then fuzzy contains)
    let matchedCategory = categories.find(
      (cat: any) => cat.name.toLowerCase() === parsed.category_name.toLowerCase(),
    );
    if (!matchedCategory) {
      matchedCategory = categories.find(
        (cat: any) =>
          cat.name.toLowerCase().includes(parsed.category_name.toLowerCase()) ||
          parsed.category_name.toLowerCase().includes(cat.name.toLowerCase()),
      );
    }

    if (!matchedCategory) {
      console.log("AI: Category not matched:", parsed.category_name);
      const fallback = keywordDetectFromDb(categories, subject, body);
      return { ...fallback, confidence: 0, method: "keyword_fallback" };
    }

    // Determine priority based on category
    let priority = "media";
    if (
      matchedCategory.name.toLowerCase().includes("incidente") ||
      matchedCategory.name.toLowerCase().includes("urgente")
    ) {
      priority = "alta";
    }

    console.log(`AI classified: ${matchedCategory.name} (confidence: ${parsed.confidence || 0.5})`);

    return {
      categoryId: matchedCategory.id,
      categoryName: matchedCategory.name,
      priority: priority,
      confidence: parsed.confidence || 0.5,
      method: "ai",
    };
  } catch (error) {
    console.log("AI classification error:", error);
    return {
      categoryId: null,
      categoryName: "",
      priority: "media",
      confidence: 0,
      method: "keyword_fallback",
    };
  }
}

// Folio del ticket (ticket_number)
// -------------------------------------------------------------------------
// El folio lo asigna el trigger de Postgres `generate_ticket_number_trigger`
// a partir de la secuencia `ticket_number_seq`: es la ÚNICA fuente de folios
// del helpdesk (la usan el Portal, el frontend y esta función de email).
//
// Antes esta Edge Function calculaba su propio folio con MAX(folio)+1 sobre
// el último ticket creado y lo enviaba en el INSERT. Eso tenía dos fallos:
//   1. Condición de carrera: dos correos entrantes (o un correo y un alta del
//      Portal) al mismo tiempo podían calcular el mismo folio y una de las
//      altas se perdía con una violación de la clave única
//      `tickets_ticket_number_key`.
//   2. Doble fuente de folios: el trigger reasignaba el valor, de modo que el
//      folio notificado por email/push podía no ser el realmente registrado.
//
// Ahora el INSERT se hace sin folio y se toma el valor real de la fila
// devuelta (`newTicket.ticket_number`), que es exactamente el que se
// notifica por email, push y Slack.

// Extract name from email address (fallback when the From header has no display name)
function extractNameFromEmail(email: string): string {
  const localPart = email.split("@")[0];
  return localPart
    .replace(/[._-]/g, " ")
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

// Parse a From header value like "Juan Perez <juan@example.com>" into { name, email }
function parseFromAddress(fromHeader: string): { name: string; email: string } {
  if (!fromHeader) return { name: "", email: "" };
  const trimmed = fromHeader.trim();

  // Pattern: "Name" <email>
  const match = trimmed.match(/^"?([^"<]+?)"?\s*<([^>]+)>$/i);
  if (match) {
    const name = match[1].trim();
    const email = match[2].trim().toLowerCase();
    return { name, email };
  }

  // Plain email
  if (trimmed.includes("@")) {
    const email = trimmed.match(/<([^>]+)>/)?.[1] || trimmed;
    return { name: extractNameFromEmail(email), email: email.toLowerCase() };
  }

  return { name: trimmed, email: "" };
}

async function leerJsonConCharset(response: Response): Promise<any> {
  const contentType = response.headers.get("content-type");
  const bytes = new Uint8Array(await response.arrayBuffer());
  return JSON.parse(decodeResponseText(bytes, contentType));
}

// Clean HTML from email body - removes VML, CSS, Office-specific code
function cleanEmailBody(html: string): string {
  if (!html) return "";

  let cleaned = html;

  // Remove VML declarations (Microsoft Office/Outlook)
  cleaned = cleaned.replace(/v\\?:\*\s*\{[^}]*\}/gi, "");
  cleaned = cleaned.replace(/o\\?:\*\s*\{[^}]*\}/gi, "");
  cleaned = cleaned.replace(/w\\?:\*\s*\{[^}]*\}/gi, "");
  cleaned = cleaned.replace(/\.shape\s*\{[^}]*\}/gi, "");

  // Remove all style tags and their content
  cleaned = cleaned.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "");

  // Remove XML declarations
  cleaned = cleaned.replace(/<\?xml[^>]*\?>/gi, "");

  // Remove Office-specific XML namespaces
  cleaned = cleaned.replace(/<o:[^>]*>[\s\S]*?<\/o:[^>]*>/gi, "");
  cleaned = cleaned.replace(/<w:[^>]*>[\s\S]*?<\/w:[^>]*>/gi, "");
  cleaned = cleaned.replace(/<v:[^>]*>[\s\S]*?<\/v:[^>]*>/gi, "");
  cleaned = cleaned.replace(/<m:[^>]*>[\s\S]*?<\/m:[^>]*>/gi, "");

  // Remove conditional comments (IE/Office)
  cleaned = cleaned.replace(/<!--\[if[^\]]*\]>[\s\S]*?<!\[endif\]-->/gi, "");
  cleaned = cleaned.replace(/<!--\[if[^\]]*\][\s\S]*?<!\[endif\]-->/gi, "");

  // Remove script tags
  cleaned = cleaned.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "");

  // Remove head tag content
  cleaned = cleaned.replace(/<head[^>]*>[\s\S]*?<\/head>/gi, "");

  // Remove CSS behavior declarations that might appear in text
  cleaned = cleaned.replace(/behavior\s*:\s*url\([^)]*\)\s*;?/gi, "");

  // Remove inline CSS declarations patterns
  cleaned = cleaned.replace(/[a-z-]+\s*:\s*[^;{}]+;/gi, (match) => {
    // Keep the match if it looks like regular text (no common CSS properties)
    if (match.includes("behavior") || match.includes("#default") || match.includes("VML")) {
      return "";
    }
    return match;
  });

  // Remove VML/CSS patterns that might appear as plain text
  cleaned = cleaned.replace(/v\\\*\s*\{behavior:url\(#default#VML\);\}/gi, "");
  cleaned = cleaned.replace(/o\\\*\s*\{behavior:url\(#default#VML\);\}/gi, "");
  cleaned = cleaned.replace(/w\\\*\s*\{behavior:url\(#default#VML\);\}/gi, "");
  cleaned = cleaned.replace(/\.shape\s*\{behavior:url\(#default#VML\);\}/gi, "");

  // More aggressive pattern for escaped backslashes
  cleaned = cleaned.replace(/[vow]\\?:\*\s*\{[^}]*\}/gi, "");

  // Remove HTML tags
  cleaned = cleaned.replace(/<[^>]*>/g, "");

  // Remove email metadata HTML comments (e.g. <!-- email_id:... -->)
  cleaned = cleaned.replace(/<!--[\s\S]*?-->/g, "");

  // Decode HTML entities
  cleaned = cleaned.replace(/&nbsp;/g, " ");
  cleaned = cleaned.replace(/&/g, "&");
  cleaned = cleaned.replace(/</g, "<");
  cleaned = cleaned.replace(/>/g, ">");
  cleaned = cleaned.replace(/"/g, '"');
  cleaned = cleaned.replace(/&#39;/g, "'");
  cleaned = cleaned.replace(/'/g, "'");

  // Remove URLs (http/https/www)
  cleaned = cleaned.replace(/https?:\/\/[^\s]+/gi, "");
  cleaned = cleaned.replace(/\bwww\.[^\s]+/gi, "");

  // Remove email addresses mentioned in the body
  cleaned = cleaned.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, "");

  // Remove mobile email signatures (common patterns in Spanish/English)
  cleaned = cleaned.replace(
    /(?:obten|obtén|descarga|descargá|get|download)\s+(?:bluemail|blue\s?mail|gmail|outlook)[^\n]*\b(?:móvil|movil|mobile|android|ios|iphone)?[^\n]*/gi,
    "",
  );
  cleaned = cleaned.replace(
    /enviado desde (?:mi |mi\s+)?(?:iphone|android|blackberry|mi\s+ témvil|mi\s+ celular)[^\n]*/gi,
    "",
  );
  cleaned = cleaned.replace(
    /sent from (?:my|my\s+)?(?:iphone|android|blackberry|mobile|cellphone)[^\n]*/gi,
    "",
  );

  // Remove standard email quote/forward headers
  cleaned = cleaned.replace(
    /(?:el\s+)?(?:\d{1,2}[\s/-]\w+[\s/-]\d{2,4},?\s+\d{1,2}:\d{2}(?:\s*[ap]\.?m\.?)?),\s+[^<\n]+<[^>]+>\s*(?:escribió|wrote|wrote:):/gi,
    "",
  );
  cleaned = cleaned.replace(
    /(?:on|el\s+día)\s+\w+[\s,]+\d{1,2}[\s,]+\w+[\s,]+\d{4}\s+[^<\n]+<[^>]+>\s*(?:wrote|escribió):/gi,
    "",
  );

  // Remove "De:", "Para:", "Asunto:", "Enviado:" header lines (quoted replies)
  cleaned = cleaned.replace(/^(?:de|para|asunto|enviado el|fecha|cc|cco|reply-to):\s.+$/gim, "");

  // Remove generic "Recibido por correo de:" prefix added by our own code
  cleaned = cleaned.replace(/\*{0,2}recibido por correo de:\*{0,2}\s*[^\n]*/gi, "");

  // Clean up multiple whitespaces and newlines
  cleaned = cleaned.replace(/\s+/g, " ");

  // Remove any remaining VML-like patterns in plain text
  cleaned = cleaned.replace(/\s*[vow]:\*\s*\{[^}]*\}\s*/gi, " ");
  cleaned = cleaned.replace(/\s*\.shape\s*\{[^}]*\}\s*/gi, " ");

  return cleaned.trim();
}

// --- Cloudinary / inline images -------------------------------------------
// Las imágenes inline (data: URIs de firmas/logos/screenshots) son la causa
// del TOAST de ~283MB en tickets.description_html. Ver _shared/slim-html.ts.

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: getCorsHeaders(req) });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    // Read the raw body BEFORE any JSON parsing for signature verification
    const rawBody = await req.text();

    // Verify Resend webhook signature (Svix HMAC-SHA-256)
    const webhookSecret = Deno.env.get("RESEND_WEBHOOK_SECRET");
    if (!webhookSecret) {
      // Si no hay secret configurado, rechazar todo cerrado (401)
      return new Response(JSON.stringify({ error: "Webhook signature verification disabled: no RESEND_WEBHOOK_SECRET configured" }), {
        status: 401,
        headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }

    const headers = new Headers(req.headers);
    const signatureValid = await verifyResendWebhookSignature(rawBody, headers, webhookSecret);
    if (!signatureValid) {
      // Firma inválida o headers incompletos: rechazar cerrado (401)
      return new Response(JSON.stringify({ error: "Invalid webhook signature" }), {
        status: 401,
        headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }

    // Parse the inbound email from Resend webhook (after signature verification)
    const webhookPayload = JSON.parse(rawBody);
    console.log("Received inbound email:", JSON.stringify(webhookPayload, null, 2));

    // Resend webhook structure: { created_at, data: { ... }, type }
    const emailData = webhookPayload.data || webhookPayload;

    // Log all available fields for debugging
    console.log("Event type:", webhookPayload.type || emailData.type || "unknown");
    console.log("Email data keys:", Object.keys(emailData));
    console.log("HTML body:", emailData.html ? "Present" : "Missing");
    console.log("Text body:", emailData.text ? "Present" : "Missing");
    console.log("Body field:", emailData.body ? "Present" : "Missing");

    // Only process real inbound emails (avoid sent/delivered notifications)
    const eventType = webhookPayload.type || emailData.type;
    if (eventType && eventType !== "email.received") {
      console.log(`Ignoring non-inbound event type: ${eventType}`);
      return new Response(JSON.stringify({ success: true, skipped: true, reason: "not_inbound" }), {
        status: 200,
        headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }

    // Get unique identifier to prevent duplicate processing
    const emailId = emailData.email_id || emailData.message_id || null;

    // ----- Fase 1A (continuación): Registro de ausencia de emailId -----
    // El sistema usa email_id para detectar correos duplicados.
    // Si no viene en el webhook, la prevención de duplicados no aplica
    // y cada entrega se tratará como un nuevo ticket (posible duplicada).
    // Esto solo es registro de auditoría; no interrumpe el flujo.
    if (!emailId) {
      console.log(
        "[Fase 1A] emailId ausente en webhook: no se aplicará prevención de duplicados por emailId",
      );
    }
    // ----------------------------------------------------------------

    if (emailId) {
      // Check if this email was already processed by looking for it in ticket descriptions
      const { data: existingTicket } = await supabase
        .from("tickets")
        .select("id")
        .ilike("description", `%email_id:${emailId}%`)
        .limit(1);

      if (existingTicket && existingTicket.length > 0) {
        console.log(`Email ${emailId} already processed, skipping duplicate`);
        return new Response(
          JSON.stringify({ success: true, message: "Duplicate email, already processed" }),
          {
            status: 200,
            headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
          },
        );
      }
    }

    // ----- Fase F6: identidad canónica del mensaje y reclamación (channel=resend) -----
    // Identidad: si hay Message-ID en las cabeceras se usa ese; si no, y hay email_id,
    // se usa "resend:<email_id>". Esto permite detectar duplicados cross-canal (IMAP
    // y Resend sobre el mismo Message-ID) mediante inbound_message_claims.
    const messageIdHeader =
      emailData.headers &&
      (emailData.headers["message-id"] ||
        emailData.headers["Message-ID"] ||
        null);
    const inboundClaimId = messageIdHeader
      ? String(messageIdHeader).toLowerCase()
      : emailId
      ? `resend:${emailId}`
      : null;

    if (inboundClaimId) {
      const { data: claimResult_raw } = await supabase.rpc("claim_inbound_message", {
        p_message_id: inboundClaimId,
        p_channel: "resend",
        p_stale_seconds: 900,
      });
      let claimResult = claimResult_raw;
      if (Array.isArray(claimResult)) claimResult = claimResult[0];
      if (claimResult && !claimResult.claimed) {
        return new Response(
          JSON.stringify({
            success: true,
            message: "Duplicate inbound message",
          }),
          {
            status: 200,
            headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
          },
        );
      }
    }

    const fromEmail = emailData.from || emailData.envelope?.from;
    const subject = repararMojibakeUtf8(String(emailData.subject || "Sin asunto"));

    // Prefer webhook content, and enrich with Resend API if available
    let htmlBody = repararMojibakeUtf8(String(emailData.html || ""));
    let textBody =
      repararMojibakeUtf8(String(emailData.text || "")) || cleanEmailBody(htmlBody);
    let emailAttachments: any[] = [];

    const resendApiKey = Deno.env.get("RESEND_API_KEY");

    if (resendApiKey && emailId) {
      const headers = {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      };

      // Fetch body (best effort) and list attachments (canonical way)
      const [emailContentResponse, attachmentsListResponse] = await Promise.all([
        fetchWithTimeout(`https://api.resend.com/emails/receiving/${emailId}`, { method: "GET", headers }),
        fetchWithTimeout(`https://api.resend.com/emails/receiving/${emailId}/attachments`, {
          method: "GET",
          headers,
        }),
      ]);

      if (emailContentResponse.ok) {
        const emailContent = await leerJsonConCharset(emailContentResponse);
        console.log("Inbound email content fetched successfully");
        const apiHtml =
          typeof emailContent.html === "string"
            ? repararMojibakeUtf8(emailContent.html)
            : "";
        const apiText =
          typeof emailContent.text === "string"
            ? repararMojibakeUtf8(emailContent.text)
            : "";
        htmlBody = apiHtml || apiText || htmlBody;
        textBody = cleanEmailBody(apiHtml) || apiText || textBody;
        console.log("Body length:", textBody.length, "chars");
      } else {
        const errorText = await emailContentResponse.text();
        console.error("Error fetching inbound email content:", errorText);
      }

      if (attachmentsListResponse.ok) {
        const attachmentsList = await leerJsonConCharset(attachmentsListResponse);
        const list = attachmentsList?.data || [];
        emailAttachments = Array.isArray(list) ? list : [];
        console.log(`Found ${emailAttachments.length} attachments via /attachments list`);
      } else {
        const errorText = await attachmentsListResponse.text();
        console.error("Error listing inbound email attachments:", errorText);
      }
    }

    // Merge attachments from webhook if present (some providers include base64 content)
    const webhookAttachments = emailData.attachments || [];
    if (webhookAttachments.length > 0) {
      console.log(`Found ${webhookAttachments.length} attachments in webhook data`);
      emailAttachments = [...emailAttachments, ...webhookAttachments];
    }

    if (!fromEmail) {
      console.error(
        "No sender email found in webhook payload. Available keys:",
        Object.keys(emailData),
      );
      return new Response(JSON.stringify({ error: "No sender email" }), {
        status: 400,
        headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }

    // Skip emails from the system's own sender address (to avoid creating tickets from notifications)
    const systemEmails = (
      Deno.env.get("SYSTEM_EMAILS") ||
      "soporte@komanda.mx,noreply@komanda.mx,no-reply@komanda.mx"
    ).split(",");
    const senderEmail = fromEmail.toLowerCase();
    const isFromSystem = systemEmails.some((email) => senderEmail.includes(email));

    if (isFromSystem) {
      console.log(`Skipping email from system address: ${fromEmail}`);
      return new Response(
        JSON.stringify({ success: true, message: "Email from system address, skipped" }),
        {
          status: 200,
          headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
        },
      );
    }

    // Threading: un correo que referencia un TCK existente (p. ej. la respuesta
    // del cliente al correo de confirmación "Re: ... - Ticket TCK-000123")
    // debe hilarse al ticket en vez de descartarse o duplicarse.
    // Solo se descarta como notificación de sistema cuando NO hay TCK
    // referenciado (el remitente sistema ya se filtró arriba).
    const subjectLower = subject.toLowerCase();
    const ticketRefMatch = subject.match(/TCK-(\d{4,10})/i);
    const referencedTicketNumber = ticketRefMatch ? `TCK-${ticketRefMatch[1]}` : null;

    const isSystemNotification =
      subjectLower.includes("ticket tck-") &&
      (subjectLower.includes("asignado") ||
        subjectLower.includes("actualizado") ||
        subjectLower.includes("cerrado") ||
        subjectLower.includes("nuevo comentario"));

    if (
      !referencedTicketNumber &&
      ((subjectLower.startsWith("re:") && subjectLower.includes("ticket tck-")) ||
        isSystemNotification)
    ) {
      console.log(`Skipping system/reply email without threadable ticket: ${subject}`);
      return new Response(
        JSON.stringify({ success: true, message: "System notification or reply email, skipped" }),
        {
          status: 200,
          headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
        },
      );
    }

    console.log(`Processing email from: ${fromEmail}, subject: ${subject}, emailId: ${emailId}`);

    // Parse the From header to separate display name and email address.
    // emailData.from may be "Juan Perez <juan@example.com>" or just "juan@example.com".
    const parsedFrom = parseFromAddress(fromEmail);
    const normalizedFromEmail = parsedFrom.email || fromEmail.trim().toLowerCase();
    const parsedFromName = parsedFrom.name || extractNameFromEmail(normalizedFromEmail);

    // ----- Fase 1A: Registro de firma webhook (solo observación, sin bloqueo) -----
    // Resend adjunta tres cabeceras firmadas al webhook entrante:
    //   X-Resend-Signature, X-Resend-Timestamp, X-Resend-Id.
    // Las registramos en consola para auditoría; no interferimos en el flujo.
    const hasResendSignature =
      req.headers.has("x-resend-signature") ||
      req.headers.has("x-resend-timestamp") ||
      req.headers.has("x-resend-id");
    console.log(`[Fase 1A] Webhook Resend signature present: ${hasResendSignature}`);
    // ----------------------------------------------------------------

    // Check if client exists (case-insensitive email match)
    const { data: existingClient, error: clientError } = await supabase
      .from("helpdesk_clients")
      .select("id, full_name, email")
      .ilike("email", normalizedFromEmail)
      .maybeSingle();

    let clientId: string | null = null;
    let clientName = parsedFromName;

    if (existingClient && !clientError) {
      clientId = existingClient.id;
      clientName = existingClient.full_name;
      console.log(`Found existing client: ${clientName} (${clientId})`);
    } else {
      console.log(
        `Client not found for email: ${normalizedFromEmail}. Ticket will be created without client. Sender name: ${parsedFromName}`,
      );
    }

    // Hilo de respuesta: si el asunto referencia un ticket existente, el correo
    // se agrega como comentario a ese ticket en vez de crear uno nuevo.
    // - Ticket abierto/no cerrado: solo comentario.
    // - Ticket cerrado hace ≤30 días: comentario + reapertura (cerrado → abierto).
    // - Ticket cerrado hace >30 días: NO se reabre; se sigue al flujo de
    //   creación con referencia al ticket previo.
    const REOPEN_WINDOW_DAYS = 30;
    let previousTicketRef: string | null = null;
    if (referencedTicketNumber) {
      const { data: threadedTicket } = await supabase
        .from("tickets")
        .select("id, ticket_number, title, status, closed_at, updated_at")
        .eq("ticket_number", referencedTicketNumber)
        .maybeSingle();

      if (threadedTicket) {
        const cleanedEmail = cleanInboundEmailBody(textBody || "");
        const replyBody =
          cleanedEmail.cleanReply.slice(0, 5000) ||
          "(respuesta por correo sin contenido de texto)";
        const effectiveEmailId = cleanedEmail.emailId ?? emailId ?? null;
        const commentMetadata = {
          origen: "email",
          origin: "email",
          canal: "email-inbound",
          sender_email: normalizedFromEmail,
          email_id: effectiveEmailId,
          quoted_text: cleanedEmail.quotedText,
        };
        const { data: threadedComment, error: threadCommentError } = await supabase
          .from("ticket_comments")
          .insert({
            ticket_id: (threadedTicket as any).id,
            user_id: null,
            comment: replyBody,
            is_internal: false,
            metadata: commentMetadata,
          })
          .select("id")
          .single();

        if (!threadCommentError) {
          try {
            await supabase.from("ticket_history").insert({
              ticket_id: (threadedTicket as any).id,
              user_id: null,
              actor_nombre: normalizedFromEmail,
              actor_tipo: "email",
              accion: "comentario",
              detalle: `Respuesta por correo de ${normalizedFromEmail}: ${replyBody.slice(0, 140)}`,
              comment_id: (threadedComment as { id?: string } | null)?.id ?? null,
              metadata: commentMetadata,
            });
          } catch (histError) {
            console.error("Error registrando historial de respuesta por correo:", histError);
          }

          if ((threadedTicket as any).status === "cerrado") {
            const closedRef =
              (threadedTicket as any).closed_at ?? (threadedTicket as any).updated_at ?? null;
            let daysClosed = 0;
            try {
              daysClosed = closedRef
                ? Math.floor((Date.now() - new Date(closedRef).getTime()) / (1000 * 60 * 60 * 24))
                : 0;
            } catch {
              daysClosed = 0;
            }

            if (daysClosed <= REOPEN_WINDOW_DAYS) {
              await supabase
                .from("tickets")
                .update({ status: "abierto", closed_at: null })
                .eq("id", (threadedTicket as any).id);
              try {
                await supabase.from("ticket_history").insert({
                  ticket_id: (threadedTicket as any).id,
                  user_id: null,
                  actor_nombre: normalizedFromEmail,
                  actor_tipo: "email",
                  accion: "reapertura",
                  detalle: `Ticket reabierto por respuesta por correo (cerrado → abierto)`,
                  campo: "status",
                  valor_anterior: "cerrado",
                  valor_nuevo: "abierto",
                  metadata: {
                    canal: "email-inbound",
                    origen: "email",
                    email_id: effectiveEmailId,
                    days_closed: daysClosed,
                  },
                });
              } catch (histError) {
                console.error("Error registrando reapertura por correo:", histError);
              }
              console.log(
                `Ticket ${(threadedTicket as any).ticket_number} reabierto por correo (cerrado hace ${daysClosed}d)`,
              );
              return new Response(
                JSON.stringify({
                  success: true,
                  threaded: true,
                  reopened: true,
                  ticket_number: (threadedTicket as any).ticket_number,
                  ticket_id: (threadedTicket as any).id,
                }),
                {
                  status: 200,
                  headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
                },
              );
            }

            console.log(
              `Ticket ${(threadedTicket as any).ticket_number} cerrado hace ${daysClosed}d (>30d): no se reabre, se creará ticket nuevo`,
            );
            previousTicketRef = (threadedTicket as any).ticket_number;
          } else {
            console.log(
              `Respuesta por correo hilada a ticket ${(threadedTicket as any).ticket_number} (estado ${(threadedTicket as any).status})`,
            );
            return new Response(
              JSON.stringify({
                success: true,
                threaded: true,
                reopened: false,
                ticket_number: (threadedTicket as any).ticket_number,
                ticket_id: (threadedTicket as any).id,
              }),
              {
                status: 200,
                headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
              },
            );
          }
        } else {
          console.error("Error insertando comentario hilado por correo:", threadCommentError);
        }
      }
    }

    // Detect category using AI
    const classificationResult = await classifyWithAI(supabase, subject, textBody);
    const { categoryId, categoryName, priority, confidence, method } = classificationResult;
    console.log(
      `Detected category: ${categoryName} (id: ${categoryId ?? "null"}), priority: ${priority}, method: ${method}, confidence: ${confidence}`,
    );

    // Resolver contexto B2B (contacto/sucursal/póliza) para que el ticket
    // herede la prioridad y el SLA de la póliza activa (p. ej. VIP 24/7).
    // Sin esto el ticket queda en prioridad "media" y "sin póliza".
    const severityByPriority: Record<string, string> = {
      critica: "critical",
      alta: "high",
      media: "medium",
      baja: "low",
    };
    const incidentSeverity = severityByPriority[String(priority)] || "medium";

    let contactId: string | null = null;
    let branchId: string | null = null;
    let calculatedFields: Record<string, unknown> = {};

    try {
      const { data: contactMatch } = await supabase
        .from("contacts")
        .select("id, account_id")
        .ilike("email", normalizedFromEmail)
        .eq("is_active", true)
        .limit(1)
        .maybeSingle();

      if (contactMatch?.id) {
        contactId = contactMatch.id as string;

        // Sucursales accesibles del contacto (activas/en producción).
        const { data: contactBranches } = await supabase
          .from("contact_branches")
          .select("branch_id, branches!inner(id, name, operational_status)")
          .eq("contact_id", contactId);

        const candidateBranchIds = ((contactBranches || []) as any[])
          .map((row) => row.branch_id as string)
          .filter(Boolean);

        let chosenBranchId: string | null = null;

        if (candidateBranchIds.length === 1) {
          chosenBranchId = candidateBranchIds[0];
        } else if (candidateBranchIds.length > 1) {
          // Varias sucursales: elegir la que tenga póliza activa con mayor peso.
          const { data: policies } = await supabase
            .from("service_policies")
            .select("branch_id, start_date, policy_plans!inner(code, priority_weight, is_active)")
            .in("branch_id", candidateBranchIds)
            .eq("status", "active")
            .order("start_date", { ascending: false });

          const activePolicies = ((policies || []) as any[]).filter(
            (p) => p.policy_plans?.is_active !== false,
          );

          if (activePolicies.length > 0) {
            activePolicies.sort(
              (a, b) =>
                (b.policy_plans?.priority_weight ?? 0) - (a.policy_plans?.priority_weight ?? 0),
            );
            chosenBranchId = activePolicies[0].branch_id as string;
          } else {
            // Sin póliza activa distinguible: usar la primera sucursal accesible.
            chosenBranchId = candidateBranchIds[0];
          }
        }

        if (chosenBranchId) {
          branchId = chosenBranchId;
          const { data: priorityCalc, error: priorityError } = await supabase.rpc(
            "calculate_ticket_priority",
            {
              p_branch_id: branchId,
              p_incident_severity: incidentSeverity,
            },
          );

          if (priorityError) {
            console.warn("No se pudo calcular prioridad B2B para ticket por correo:", priorityError);
          } else {
            const calc = Array.isArray(priorityCalc) ? priorityCalc[0] : priorityCalc;
            if (calc) {
              calculatedFields = {
                calculated_priority: calc.calculated_priority,
                sla_due_at: calc.sla_due_at,
                requires_admin_clearance: calc.requires_admin_clearance,
                policy_tier_snapshot: calc.policy_tier,
                incident_severity: incidentSeverity,
              };
              console.log(
                `Prioridad B2B calculada por correo: ${calc.calculated_priority} (póliza ${calc.policy_tier}, sucursal ${branchId})`,
              );
            }
          }
        } else {
          console.log(`Contacto ${contactId} encontrado por correo, pero sin sucursal accesible para calcular póliza`);
        }
      } else {
        console.log(`Sin contacto B2B para ${normalizedFromEmail}; el ticket se creará sin póliza/prioridad calculada`);
      }
    } catch (b2bError) {
      console.warn("Error resolviendo contexto B2B para ticket por correo:", b2bError);
    }

    // Create the ticket with email_id for duplicate detection
    // Store both plain text (description) and HTML (description_html) for proper signature/image rendering
    // Always store sender_email/sender_name for traceability of the original external sender, even
    // when a client was matched (they may be useful for replies from a different address).
    // El folio NO se envía: lo asigna el trigger `generate_ticket_number_trigger`
    // desde la secuencia `ticket_number_seq` (fuente única) y se lee de la fila
    // insertada (`newTicket.ticket_number`).
    const ticketData: any = {
      title: subject,
      description: `${previousTicketRef ? `**Referencia a ticket previo:** ${previousTicketRef} (cerrado hace >30 días, no se reabre automáticamente)\n\n` : ""}**Recibido por correo de:** ${normalizedFromEmail}\n\n${textBody}${emailId ? `\n\n<!-- email_id:${emailId} -->` : ""}`,
      description_html: htmlBody || null,
      status: "nuevo",
      priority: priority as any,
      category_id: categoryId,
      categoria_sugerida_id: categoryId,
      channel: "email",
      sender_email: normalizedFromEmail,
      sender_name: parsedFromName,
      ...calculatedFields,
    };

    // Only add client_id if we found a client
    if (clientId) {
      ticketData.client_id = clientId;
    }

    // Vincular contacto/sucursal B2B cuando se resolvieron
    if (contactId) {
      ticketData.contact_id = contactId;
    }
    if (branchId) {
      ticketData.branch_id = branchId;
    }

    const { data: newTicket, error: ticketError } = await supabase
      .from("tickets")
      .insert(ticketData)
      .select()
      .single();

    if (ticketError) {
      console.error("Error creating ticket:", ticketError);
      return new Response(JSON.stringify({ error: ticketError.message }), {
        status: 500,
        headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }

    // Folio real asignado por el trigger `generate_ticket_number_trigger`
    // (secuencia `ticket_number_seq`): es el valor que quedó registrado en
    // la fila y el único que debe notificarse por email, push y Slack.
    const ticketNumber: string = newTicket.ticket_number;

    console.log(`Ticket created: ${ticketNumber}`);

    // Historial: apertura por canal email (actor sistema/email, sin backfill previo)
    try {
      await supabase.from("ticket_history").insert({
        ticket_id: newTicket.id,
        user_id: null,
        actor_nombre: normalizedFromEmail,
        actor_tipo: "email",
        accion: "creado",
        detalle: `Ticket ${newTicket.ticket_number} creado por correo de ${normalizedFromEmail}`,
        metadata: {
          canal: "email-inbound",
          email_id: emailId ?? null,
          priority,
          category: categoryName,
          referencia_ticket_previo: previousTicketRef,
        },
      });
    } catch (histError) {
      console.error("Error registrando historial creado:", histError);
    }

    // ----- Fase F6: completar reclamación del mensaje -----
    // Si el mensaje fue reclamado por Resend, marcarlo como procesado con el ticket_id
    if (inboundClaimId) {
      await supabase.rpc("complete_inbound_message", {
        p_message_id: inboundClaimId,
        p_channel: "resend",
        p_ticket_id: newTicket.id,
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const { data: admins } = await supabase
      .from("profiles")
      .select("id")
      .in("role", ["admin", "owner"]);

    if (admins && admins.length > 0) {
      try {
        const pushPayload = {
          userIds: admins.map((a: any) => a.id),
          title: `🆕 Nuevo ticket: ${ticketNumber}`,
          body: subject,
          data: { ticketId: newTicket.id, ticketNumber: ticketNumber },
        };

        const pushResponse = await fetchWithTimeout(`${supabaseUrl}/functions/v1/send-push-notification`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${supabaseServiceKey}`,
            apikey: supabaseServiceKey,
          },
          body: JSON.stringify(pushPayload),
        }, 10000); // 10s timeout

        const pushResult = await pushResponse.json();
        console.log("Push notification result:", pushResult);
      } catch (pushError) {
        console.error("Error sending push notification:", pushError);
      }
    }

    // Process email attachments if present (use merged attachments from API and webhook)
    // Destino preferido: Cloudinary (con fallback a Supabase Storage si no está
    // configurado o falla — nunca se pierde un correo por Cloudinary caído).
    console.log(`Processing ${emailAttachments.length} attachments`);
    const cldCfg = getCloudinaryConfig();
    console.log(
      `Cloudinary backend: ${cldCfg ? "enabled" : "disabled (Supabase Storage fallback)"}`,
    );
    // Mapa content-id/filename (lowercase) -> URL optimizada en Cloudinary, para <img src="cid:...">
    const cidToUrl = new Map<string, string>();
    // Adjuntos para la confirmación al remitente (base64 en memoria, tope 30MB)
    const confirmFiles: { filename: string; content: string }[] = [];
    let confirmBytes = 0;

    for (const attachment of emailAttachments) {
      try {
        // Handle different attachment formats from Resend
        const fileName = attachment.filename || attachment.name || `attachment-${Date.now()}`;
        const contentType =
          attachment.content_type ||
          attachment.type ||
          attachment.contentType ||
          "application/octet-stream";
        let content = attachment.content || attachment.data;

        // If no embedded content but has download_url, fetch the content
        if (!content && attachment.download_url) {
          console.log(`Fetching attachment ${fileName} from download_url`);
          try {
            const downloadResponse = await fetchWithTimeout(attachment.download_url, {}, 30000); // 30s timeout for large files
            if (downloadResponse.ok) {
              const arrayBuffer = await downloadResponse.arrayBuffer();
              // Convert to base64 properly
              const bytes = new Uint8Array(arrayBuffer);
              let binary = "";
              for (let i = 0; i < bytes.length; i++) {
                binary += String.fromCharCode(bytes[i]);
              }
              content = btoa(binary);
              console.log(`Downloaded ${fileName}: ${arrayBuffer.byteLength} bytes`);
            } else {
              console.error(`Failed to download ${fileName}: ${downloadResponse.status}`);
              continue;
            }
          } catch (downloadError) {
            console.error(`Error downloading ${fileName}:`, downloadError);
            continue;
          }
        }

        // Sanitize filename
        const sanitizedFileName = fileName
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[^a-zA-Z0-9._-]/g, "_");

        console.log(
          `Processing attachment: ${fileName} -> ${sanitizedFileName}, type: ${contentType}`,
        );

        if (content) {
          // Decode base64 content
          let binaryContent: Uint8Array;
          try {
            binaryContent = Uint8Array.from(atob(content), (c) => c.charCodeAt(0));
          } catch (decodeError) {
            console.error(`Error decoding base64 for ${fileName}:`, decodeError);
            continue;
          }

          // Política compartida con la ruta IMAP (perfil de correo entrante):
          // MIME, tamaño, extensión y firma del contenido. Esta vía no
          // validaba nada, de modo que un ejecutable enviado por correo
          // entraba al bucket tal cual.
          const veredicto = validateAttachmentBytes(
            fileName,
            contentType,
            binaryContent,
            INBOUND_MAIL_ATTACHMENT_POLICY,
          );
          if (!veredicto.ok) {
            console.warn(
              `[receive-ticket-email] Adjunto bloqueado por política: ${fileName} (${veredicto.code})`,
            );
            continue;
          }

          // Ruta construida por el servidor (UUID): el remitente no controla
          // la clave del objeto.
          const filePath = buildAttachmentStoragePath(
            newTicket.id,
            crypto.randomUUID(),
            fileName,
          );

          // Destino preferido: Cloudinary. Fallback: Supabase Storage (comportamiento anterior).
          let backend: "supabase" | "cloudinary" = "supabase";
          let externalUrl: string | null = null;
          let cldPublicId: string | null = null;
          if (cldCfg) {
            const up = await uploadToCloudinary(
              cldCfg,
              `itsm-images/tickets/${newTicket.id}`,
              sanitizedFileName,
              binaryContent,
              contentType,
            );
            if (up) {
              backend = "cloudinary";
              externalUrl = up.publicUrl;
              cldPublicId = up.publicId;
              console.log(
                `Attachment uploaded to Cloudinary: ${fileName} (${binaryContent.length} bytes)`,
              );
            } else {
              console.warn(
                `Cloudinary upload failed for ${fileName}, falling back to Supabase Storage`,
              );
            }
          }

          if (backend === "supabase") {
            // Upload to storage
            const { error: uploadError } = await supabase.storage
              .from("ticket-attachments")
              .upload(filePath, binaryContent, {
                contentType: contentType,
                upsert: false,
              });

            if (uploadError) {
              console.error(`Error uploading attachment ${sanitizedFileName}:`, uploadError);
              continue;
            }
          }

          // Save metadata with original filename for display
          const { error: metaError } = await supabase.from("ticket_attachments").insert({
            ticket_id: newTicket.id,
            file_path: backend === "cloudinary" ? cldPublicId : filePath,
            file_name: fileName, // Keep original name for display
            file_type: contentType,
            file_size: binaryContent.length,
            storage_backend: backend,
            external_url: externalUrl,
          });

          if (metaError) {
            console.error(`Error saving attachment metadata for ${fileName}:`, metaError);
          } else {
            try {
              await supabase.from("ticket_history").insert({
                ticket_id: newTicket.id,
                user_id: null,
                actor_nombre: normalizedFromEmail,
                actor_tipo: "email",
                accion: "adjunto",
                detalle: `Adjunto por correo: ${fileName} (${binaryContent.length} bytes)`,
                metadata: {
                  canal: "email-inbound",
                  file_name: fileName,
                  file_size: binaryContent.length,
                  backend: backend,
                },
              });
            } catch (histError) {
              console.error("Error registrando historial adjunto:", histError);
            }
            console.log(
              `Attachment saved successfully: ${fileName} (${binaryContent.length} bytes, backend=${backend})`,
            );
            // Para adjuntar de vuelta en la confirmación (tope 10MB c/u, 30MB total)
            if (
              content &&
              binaryContent.length <= 10 * 1024 * 1024 &&
              confirmBytes + binaryContent.length <= 30 * 1024 * 1024
            ) {
              confirmFiles.push({ filename: fileName, content });
              confirmBytes += binaryContent.length;
            }
            // Registrar content-ids para resolver <img src="cid:..."> del HTML
            // (URL optimizada para render inline)
            if (externalUrl) {
              const cidCandidates = [
                attachment.content_id,
                attachment.contentId,
                attachment.contentID,
                attachment.cid,
                fileName,
              ]
                .filter(Boolean)
                .map((v: string) => String(v).toLowerCase().replace(/[<>]/g, ""));
              for (const cid of cidCandidates) cidToUrl.set(cid, optimizedImageUrl(externalUrl));
            }
          }
        } else {
          console.log(`Attachment ${fileName} has no content to process`);
        }
      } catch (attachError) {
        console.error(`Error processing attachment:`, attachError);
      }
    }

    // Extraer imágenes inline del HTML a Cloudinary (data: URIs y cid:) y reescribir el HTML.
    // Sin esto, cada firma/logo/screenshot inline (2-5MB en base64) queda en
    // tickets.description_html y satura la BD.
    if (htmlBody) {
      try {
        const slim = await slimTicketHtml(supabase, newTicket.id, htmlBody, cidToUrl);
        console.log(
          `HTML size: ${htmlBody.length} -> ${slim.html.length} chars, inline images: ${slim.inlineCount}`,
        );
        if (slim.changed) {
          const { error: htmlUpdateError } = await supabase
            .from("tickets")
            .update({ description_html: slim.html })
            .eq("id", newTicket.id);
          if (htmlUpdateError) console.error("Error updating slim HTML:", htmlUpdateError);
        }
      } catch (slimError) {
        console.error("Error slimming inline HTML (keeping original):", slimError);
      }
    }

    // Send confirmation email to sender
    // El acuse de recepción es un correo de recepción: si owner/admin lo
    // desactivó en Configuración → Correos de tickets, no se envía.
    const configCorreos = await leerConfiguracionCorreos(supabase);
    const enviarConfirmacion =
      resendApiKey &&
      normalizedFromEmail &&
      estaHabilitadoEnvioCorreo(configCorreos, "recepcion");

    if (!enviarConfirmacion && resendApiKey && normalizedFromEmail) {
      console.log(
        "[receive-ticket-email] Acuse de recepción omitido: envío de recepción desactivado.",
      );
    }

    if (enviarConfirmacion) {
      try {
        // Nombre de la organización configurada en la plataforma. Se resuelve
        // aquí y no lo manda el cliente: este webhook no tiene sesión de
        // usuario, así que el nombre debe salir de la configuración.
        const organizacion = await leerNombreOrganizacion();
        const emailResponse = await fetchWithTimeout("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: `Soporte Komanda <${Deno.env.get("FROM_EMAIL") || "soporte@komanda.mx"}>`,
            to: [normalizedFromEmail],
            subject: `Ticket ${ticketNumber} recibido | ${subject}`,
            // Reply-To → Resend Inbound: la respuesta del cliente vuelve al
            // pipeline y se hila al ticket (mismo criterio que send-ticket-email).
            reply_to: Deno.env.get("REPLY_TO_EMAIL") || "soporte@inbound.komanda.mx",
            html: renderTicketReceivedEmail({
              clientName,
              ticketNumber,
              ticketId: newTicket.id,
              subject,
              categoryName,
              priority,
              receivedAt: newTicket.created_at,
              organizacion,
            }),
            ...(confirmFiles.length > 0 ? { attachments: confirmFiles } : {}),
          }),
        }, 15000); // 15s timeout

        if (emailResponse.ok) {
          console.log("Confirmation email sent to:", fromEmail);
        } else {
          const errorText = await emailResponse.text();
          console.error("Error sending confirmation email:", errorText);
        }
      } catch (emailError) {
        console.error("Error sending confirmation email:", emailError);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        ticket_number: newTicket.ticket_number,
        ticket_id: newTicket.id,
      }),
      {
        status: 200,
        headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      },
    );
  } catch (error: any) {
    console.error("Error processing inbound email:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
    });
  }
});
