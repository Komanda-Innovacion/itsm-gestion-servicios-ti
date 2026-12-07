import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-device-id, x-device-secret",
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
async function sha256Hex(text: string): Promise<string> {
  const data = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(data)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// GET /endpoint-config — el agente consulta intervalos y versión mínima.
// Auth: x-device-id + x-device-secret (solo lectura de lo permitido).
serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const deviceId = req.headers.get("x-device-id") ?? "";
  const deviceSecret = req.headers.get("x-device-secret") ?? "";
  if (!deviceId || !deviceSecret) return json({ error: "No autorizado" }, 401);

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const { data: endpoint } = await supabase
    .from("endpoints")
    .select("id,agent_status")
    .eq("id", deviceId)
    .single();
  if (!endpoint || endpoint.agent_status === "revoked")
    return json({ error: "No autorizado" }, 401);
  const { data: secret } = await supabase
    .from("endpoint_secrets")
    .select("*")
    .eq("endpoint_id", deviceId)
    .maybeSingle();
  if (!secret || secret.revoked || (await sha256Hex(deviceSecret)) !== secret.secret_hash) {
    return json({ error: "No autorizado" }, 401);
  }
  const { data: releases } = await supabase
    .from("endpoint_agent_releases")
    .select("version")
    .eq("min_supported", true)
    .order("released_at", { ascending: false })
    .limit(1);

  return json({
    report_interval_hours: 4,
    update_scan_interval_hours: 24,
    min_agent_version: releases?.[0]?.version ?? "1.0.0",
    // v1 es solo lectura: no se emiten comandos remotos.
    allowed_commands: [],
  });
});
