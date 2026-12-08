import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";
import { Resend } from "npm:resend@4.0.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const resendApiKey = Deno.env.get("RESEND_API_KEY") || "";
const emailFrom = Deno.env.get("AUTH_EMAIL_FROM") || Deno.env.get("EMAIL_FROM") || "onboarding@resend.dev";

const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const resend = resendApiKey ? new Resend(resendApiKey) : null;

function respuesta(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  });
}

function esCorreoValido(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return respuesta({ error: "Método no permitido" }, 405);

  try {
    const body = await req.json();
    const email = String(body?.email || "").trim().toLowerCase();

    if (!esCorreoValido(email)) return respuesta({ error: "Correo electrónico inválido" }, 400);
    if (!resend) return respuesta({ error: "Servicio de correo no configurado" }, 500);

    const { data: usuarios, error: usuariosError } = await supabaseAdmin.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    if (usuariosError) throw usuariosError;

    const usuario = usuarios.users.find((item) => item.email?.toLowerCase() === email);

    // No revelar si un correo existe o no.
    if (!usuario) return respuesta({ ok: true });

    // Genera el OTP de Auth sin enviar el correo predeterminado de Supabase.
    const { data: enlace, error: enlaceError } = await supabaseAdmin.auth.admin.generateLink({
      type: "magiclink",
      email,
    });
    if (enlaceError) throw enlaceError;

    const codigo = enlace.properties?.email_otp;
    if (!codigo) throw new Error("Supabase no devolvió el código OTP");

    const { error: correoError } = await resend.emails.send({
      from: emailFrom,
      to: [email],
      subject: "Tu código de acceso | ITSM Komanda",
      html: `
        <div style="font-family:Arial,sans-serif;color:#172033;max-width:560px;margin:auto">
          <h2>Código de acceso</h2>
          <p>Usa el siguiente código para ingresar a la plataforma:</p>
          <p style="font-size:32px;font-weight:700;letter-spacing:8px;text-align:center;padding:18px;background:#f1f5f9;border-radius:10px">${codigo}</p>
          <p>El código es de un solo uso y expira en pocos minutos.</p>
          <p style="color:#64748b;font-size:12px">Si no solicitaste este acceso, ignora este correo.</p>
        </div>
      `,
    });

    if (correoError) throw correoError;
    return respuesta({ ok: true });
  } catch (error) {
    console.error("auth-request-code error:", error instanceof Error ? error.message : error);
    return respuesta({ error: "No se pudo enviar el código" }, 500);
  }
});
