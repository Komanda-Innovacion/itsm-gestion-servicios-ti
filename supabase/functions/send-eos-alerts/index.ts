import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface EnvioAlertasRequest {
  trigger?: "cron" | "manual";
  alertIds?: string[];
}

interface EosAlertaRow {
  id: string;
  tipo: string;
  titulo: string;
  mensaje: string;
  owner_id: string | null;
  metrica_id: string | null;
  rock_id: string | null;
  semana_inicio: string | null;
}

async function requireAdmin(
  req: Request,
  supabaseAdmin: ReturnType<typeof createClient>,
): Promise<string | null> {
  const auth = req.headers.get("Authorization") ?? "";
  const token = auth.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseAnon = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("ANON_KEY") ?? "";
  if (!supabaseAnon) return null;
  const userClient = createClient(supabaseUrl, supabaseAnon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: userData } = await userClient.auth.getUser();
  const userId = userData?.user?.id;
  if (!userId) return null;
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .single();
  const role = (profile as { role?: string } | null)?.role;
  if (role !== "admin" && role !== "owner") return null;
  return userId;
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    let body: EnvioAlertasRequest = {};
    try {
      body = (await req.json()) as EnvioAlertasRequest;
    } catch {
      body = { trigger: "cron" };
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    if (body.trigger === "manual") {
      const adminId = await requireAdmin(req, supabase);
      if (!adminId) {
        return new Response(
          JSON.stringify({
            success: false,
            error: "No autorizado: se requiere rol admin u owner.",
          }),
          {
            status: 403,
            headers: { "Content-Type": "application/json", ...corsHeaders },
          },
        );
      }
    }

    let query = supabase
      .from("eos_alertas")
      .select("id, tipo, titulo, mensaje, owner_id, metrica_id, rock_id, semana_inicio")
      .is("enviada_en", null)
      .order("created_at", { ascending: true })
      .limit(100);

    if (body.alertIds && body.alertIds.length > 0) {
      query = query.in("id", body.alertIds.filter(Boolean));
    }

    const { data: alertas, error } = await query;
    if (error) {
      console.error("Error leyendo alertas EOS:", error);
      return new Response(JSON.stringify({ success: false, error: error.message }), {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const rows = (alertas ?? []) as unknown as EosAlertaRow[];
    let sent = 0;
    let failed = 0;
    let skipped = 0;

    for (const alerta of rows) {
      if (!alerta.owner_id) {
        skipped++;
        await supabase
          .from("eos_alertas")
          .update({
            enviada_en: new Date().toISOString(),
            error_envio: "Sin dueño asignado",
          })
          .eq("id", alerta.id);
        continue;
      }

      try {
        const response = await fetch(`${supabaseUrl}/functions/v1/send-push-notification`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${supabaseServiceKey}`,
            apikey: supabaseServiceKey,
          },
          body: JSON.stringify({
            userId: alerta.owner_id,
            title: alerta.titulo,
            body: alerta.mensaje,
            data: {
              alertaId: alerta.id,
              tipo: alerta.tipo,
              metricaId: alerta.metrica_id,
              rockId: alerta.rock_id,
              semana: alerta.semana_inicio,
            },
          }),
        });
        const resultado = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error((resultado as { error?: string })?.error ?? `HTTP ${response.status}`);
        }
        sent++;
        await supabase
          .from("eos_alertas")
          .update({ enviada_en: new Date().toISOString(), error_envio: null })
          .eq("id", alerta.id);
      } catch (err) {
        failed++;
        const mensaje = err instanceof Error ? err.message : String(err);
        await supabase.from("eos_alertas").update({ error_envio: mensaje }).eq("id", alerta.id);
      }
    }

    return new Response(
      JSON.stringify({
        success: failed === 0,
        sent,
        failed,
        skipped,
        total: rows.length,
      }),
      {
        headers: { "Content-Type": "application/json", ...corsHeaders },
      },
    );
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : String(error);
    console.error("Error en send-eos-alerts:", error);
    return new Response(JSON.stringify({ success: false, error: mensaje }), {
      status: 500,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
};

serve(handler);
