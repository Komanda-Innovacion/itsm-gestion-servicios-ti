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

// POST /endpoint-enroll  { enroll_token, agent_id, hostname, ...identidad }
// Auth: enroll_token de un solo uso generado por un admin (tabla endpoint_enroll_tokens).
// Emite device_secret (mostrar una sola vez) y guarda su hash.
serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  try {
    const body = await req.json();
    // Normalizar: recortar espacios y corchetes accidentales al copiar/pegar
    const rawToken = String(body?.enroll_token ?? "")
      .trim()
      .replace(/^<+|>+$/g, "")
      .trim();
    const { agent_id, hostname, system_uuid, serial_number, manufacturer, model } = body ?? {};
    const enroll_token = rawToken;
    if (!enroll_token || !agent_id || !hostname) {
      return json({ error: "enroll_token, agent_id y hostname son requeridos" }, 400);
    }
    if (String(agent_id).length > 64 || String(hostname).length > 128) {
      return json({ error: "Identificadores inválidos" }, 400);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const tokenHash = await sha256Hex(String(enroll_token));

    const { data: token, error: tokenErr } = await supabase
      .from("endpoint_enroll_tokens")
      .select("*")
      .eq("token_hash", tokenHash)
      .single();
    if (tokenErr || !token) return json({ error: "Token inválido" }, 401);
    if (token.used_at) return json({ error: "Token ya utilizado" }, 401);
    if (token.expires_at && new Date(token.expires_at) < new Date())
      return json({ error: "Token expirado" }, 401);

    // Reconciliación: mismo equipo no se duplica (agent_id > system_uuid > serial+hostname)
    let endpointId: string | null = null;
    const { data: byAgent } = await supabase
      .from("endpoints")
      .select("id")
      .eq("agent_id", String(agent_id))
      .maybeSingle();
    if (byAgent) endpointId = byAgent.id;
    if (!endpointId && system_uuid) {
      const { data: byUuid } = await supabase
        .from("endpoints")
        .select("id")
        .eq("system_uuid", String(system_uuid))
        .maybeSingle();
      if (byUuid) endpointId = byUuid.id;
    }
    if (!endpointId && serial_number) {
      const { data: bySerial } = await supabase
        .from("endpoints")
        .select("id, hostname")
        .eq("serial_number", String(serial_number))
        .limit(5);
      if (bySerial && bySerial.length === 1) endpointId = bySerial[0].id;
      else if (bySerial && bySerial.length > 1) {
        // Ambigüedad: crear en revisión administrativa
        const { data: created } = await supabase
          .from("endpoints")
          .insert({
            agent_id: String(agent_id),
            system_uuid: system_uuid ?? null,
            serial_number: serial_number ?? null,
            hostname: String(hostname),
            manufacturer: manufacturer ?? null,
            model: model ?? null,
            business_unit_id: token.business_unit_id ?? null,
            needs_review: true,
            review_reason: "Serial duplicado: requiere conciliación manual",
            agent_status: "active",
          })
          .select("id")
          .single();
        endpointId = created?.id ?? null;
      }
    }

    if (endpointId) {
      await supabase
        .from("endpoints")
        .update({
          agent_id: String(agent_id),
          hostname: String(hostname),
          system_uuid: system_uuid ?? null,
          serial_number: serial_number ?? null,
          manufacturer: manufacturer ?? undefined,
          model: model ?? undefined,
          agent_status: "active",
        })
        .eq("id", endpointId);
    } else if (!endpointId) {
      const { data: created, error: cErr } = await supabase
        .from("endpoints")
        .insert({
          agent_id: String(agent_id),
          system_uuid: system_uuid ?? null,
          serial_number: serial_number ?? null,
          hostname: String(hostname),
          manufacturer: manufacturer ?? null,
          model: model ?? null,
          business_unit_id: token.business_unit_id ?? null,
          agent_status: "active",
        })
        .select("id")
        .single();
      if (cErr) throw cErr;
      endpointId = created.id;
    }

    const deviceSecret = crypto.randomUUID() + "-" + crypto.randomUUID().replace(/-/g, "");
    const secretHash = await sha256Hex(deviceSecret);
    await supabase.from("endpoint_secrets").upsert({
      endpoint_id: endpointId,
      secret_hash: secretHash,
      issued_at: new Date().toISOString(),
      revoked: false,
      fail_count: 0,
    });
    await supabase
      .from("endpoint_enroll_tokens")
      .update({
        used_at: new Date().toISOString(),
        used_by_endpoint: endpointId,
      })
      .eq("id", token.id);

    return json({ endpoint_id: endpointId, device_secret: deviceSecret });
  } catch (e) {
    console.error("endpoint-enroll:", e);
    return json({ error: "Error interno" }, 500);
  }
});
