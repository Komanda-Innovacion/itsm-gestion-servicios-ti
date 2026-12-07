import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface RegisterPayload {
  asset_id: string;
  rustdesk_id: string;
  rustdesk_password?: string;
  hostname?: string;
  ip_address?: string;
  operating_system?: string;
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const apiKey = Deno.env.get("REGISTER_RUSTDESK_API_KEY");
  const requestApiKey = req.headers.get("x-api-key");

  if (apiKey && requestApiKey !== apiKey) {
    return new Response(JSON.stringify({ error: "API key inválida" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const payload: RegisterPayload = await req.json();

    if (!payload.asset_id || !payload.rustdesk_id) {
      return new Response(JSON.stringify({ error: "asset_id y rustdesk_id son requeridos" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const { error } = await supabase
      .from("assets")
      .update({
        rustdesk_installed: true,
        rustdesk_id: payload.rustdesk_id,
        rustdesk_password: payload.rustdesk_password || null,
        hostname: payload.hostname || null,
        ip_address: payload.ip_address || null,
        operating_system: payload.operating_system || null,
      })
      .eq("id", payload.asset_id);

    if (error) {
      console.error("Error updating asset:", error);
      return new Response(JSON.stringify({ error: "Error al actualizar el activo" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({ success: true, message: "RustDesk registrado exitosamente" }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error: any) {
    console.error("Error in register-rustdesk:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
