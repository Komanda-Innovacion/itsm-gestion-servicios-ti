// Borrado server-side de assets en Cloudinary (destroy requiere api_secret,
// que nunca sale del servidor). Usado por el flujo de facturas con unsigned preset.
//
// POST { public_id: string, resource_type?: 'image'|'raw'|'auto' }
// Auth: JWT de usuario autenticado (mismas reglas que invoice_files: authenticated).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { getCloudinaryConfig, destroyCloudinaryAsset } from "../_shared/cloudinary-upload.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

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
    const publicId = String(body.public_id || "");
    const resourceType = String(body.resource_type || "auto");
    if (!publicId) {
      return new Response(JSON.stringify({ error: "public_id requerido" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const cfg = getCloudinaryConfig();
    if (!cfg) {
      return new Response(JSON.stringify({ error: "Cloudinary no configurado" }), {
        status: 503,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const ok = await destroyCloudinaryAsset(cfg, publicId, resourceType);
    return new Response(JSON.stringify({ success: ok }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    console.error("delete-cloudinary-asset error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
