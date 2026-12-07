// Firma server-side para subidas directas del navegador a Cloudinary.
// El plan Free no permite upload presets, así que el frontend sube con firma:
// pide { cloudName, apiKey, timestamp, signature, folder } aquí y hace POST
// directo a https://api.cloudinary.com/v1_1/<cloud>/auto/upload.
// El api_secret nunca sale del servidor.
//
// POST { folder: string, filename?: string } — solo carpetas bajo allowlist:
//   itsm-invoices/* (facturas), itsm-images/* (imágenes inline tickets)
// Si se envía filename, se genera un public_id con el nombre real sanitizado
// (más sufijo corto para evitar colisiones) y se incluye en la firma, para que
// el asset conserve un nombre reconocible en Cloudinary.
// Auth: JWT de usuario autenticado.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const ALLOWED_PREFIXES = ["itsm-invoices/", "itsm-images/"];

async function sha1Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Sanitiza conservando al máximo el nombre real (misma regla que el frontend)
function sanitizeBase(name: string): string {
  const dot = name.lastIndexOf(".");
  const base = (dot > 0 ? name.slice(0, dot) : name)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 80);
  return base || "archivo";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      {
        auth: { autoRefreshToken: false, persistSession: false },
        global: { headers: { Authorization: authHeader } },
      },
    );
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => ({}));
    const folder = String(body.folder || "").replace(/^\/+|\/+$/g, "");
    if (!ALLOWED_PREFIXES.some((p) => folder === p.slice(0, -1) || folder.startsWith(p))) {
      return new Response(JSON.stringify({ error: "Carpeta no permitida" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const cloudName = Deno.env.get("CLOUDINARY_CLOUD_NAME") || "";
    const apiKey = Deno.env.get("CLOUDINARY_API_KEY") || "";
    const apiSecret = Deno.env.get("CLOUDINARY_API_SECRET") || "";
    if (!cloudName || !apiKey || !apiSecret) {
      return new Response(JSON.stringify({ error: "Cloudinary no configurado" }), {
        status: 503,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const timestamp = Math.floor(Date.now() / 1000);
    // public_id con ruta completa (carpeta + nombre real + sufijo anti-colisiones).
    // Se firma access_mode + public_id + timestamp + type (orden alfabético) y el
    // frontend debe enviar EXACTAMENTE esos params (más file y api_key).
    const rawName = String(body.filename || "");
    if (!rawName) {
      return new Response(JSON.stringify({ error: "filename requerido" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const rand = Math.random().toString(36).slice(2, 8);
    const publicId = `${folder}/${sanitizeBase(rawName)}_${rand}`;
    const accessMode = "public";
    const deliveryType = "upload";
    const toSign = `access_mode=${accessMode}&public_id=${publicId}&timestamp=${timestamp}&type=${deliveryType}${apiSecret}`;
    // Firma SHA-1 de params en orden alfabético + api_secret (sin exponerlo)
    const signature = await sha1Hex(toSign);

    return new Response(
      JSON.stringify({
        cloudName,
        apiKey,
        timestamp,
        signature,
        public_id: publicId,
        access_mode: accessMode,
        type: deliveryType,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err: any) {
    console.error("get-cloudinary-signature error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
