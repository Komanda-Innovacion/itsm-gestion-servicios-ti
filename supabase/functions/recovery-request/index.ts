import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";
import { Resend } from "npm:resend@4.0.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const resendApiKey = Deno.env.get("RESEND_API_KEY");
const EMAIL_FROM = Deno.env.get("EMAIL_FROM") || "soporte@grupohorizonte.mx";

const supabaseAdmin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY!, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const resend = resendApiKey ? new Resend(resendApiKey) : null;

function isValidEmail(email: string) {
  return /.+@.+\..+/.test(email);
}

function generateCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }

  try {
    const body = await req.json();
    const email = (body?.email ?? "").toString().trim();

    if (!email || !isValidEmail(email)) {
      return new Response(JSON.stringify({ error: "Email inválido" }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    if (!resend) {
      return new Response(JSON.stringify({ error: "Servicio de email no configurado" }), {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const {
      data: { users },
      error: usersError,
    } = await supabaseAdmin.auth.admin.listUsers();
    if (usersError) throw usersError;

    const user = users?.find((u) => u.email === email);
    if (!user) {
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const userId = user.id;

    const { data: recent } = await supabaseAdmin
      .from("password_reset_codes")
      .select("id, created_at")
      .eq("user_id", userId)
      .eq("used", false)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (recent) {
      const createdAt = new Date(recent.created_at).getTime();
      if (Date.now() - createdAt < 60 * 1000) {
        return new Response(JSON.stringify({ ok: true, throttled: true }), {
          status: 200,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        });
      }
    }

    const code = generateCode();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    await supabaseAdmin
      .from("password_reset_codes")
      .update({ used: true })
      .eq("user_id", userId)
      .eq("used", false);

    const { data: inserted, error: insertError } = await supabaseAdmin
      .from("password_reset_codes")
      .insert({
        user_id: userId,
        email,
        code,
        expires_at: expiresAt,
      })
      .select("id, created_at")
      .single();
    if (insertError) throw insertError;

    const { error: sendErr } = await resend.emails.send({
      from: EMAIL_FROM,
      to: [email],
      subject: "Tu código de recuperación - Grupo Horizonte",
      html: `
        <div style="font-family: Arial, sans-serif; color:#111827">
          <h2>Recuperación de contraseña</h2>
          <p>Has solicitado restablecer tu contraseña. Tu código de verificación es:</p>
          <p style="font-size: 32px; letter-spacing: 6px; font-weight: bold; text-align: center; padding: 16px; background: #f3f4f6; border-radius: 8px;">${code}</p>
          <p>Este código expira en <strong>10 minutos</strong>.</p>
          <p>Si no solicitaste este cambio, puedes ignorar este mensaje.</p>
          <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 16px 0;" />
          <p style="color: #6b7280; font-size: 12px;">Grupo Horizonte - Gestión de Inventario y Activos IT</p>
        </div>
      `,
    });
    if (sendErr) {
      if (inserted?.id) {
        await supabaseAdmin.from("password_reset_codes").delete().eq("id", inserted.id);
      }
      return new Response(JSON.stringify({ error: "No se pudo enviar el código por email" }), {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  } catch (err: any) {
    console.error("recovery-request error:", err?.message || err);
    return new Response(JSON.stringify({ error: "Error interno" }), {
      status: 500,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
});
