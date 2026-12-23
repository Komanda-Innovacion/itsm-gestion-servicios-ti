import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";
import { Resend } from "npm:resend@4.0.0";

/**
 * Solicitud del código de acceso por correo (login OTP).
 *
 * Por qué existe esta función (fix permanente): `supabase.auth.signInWithOtp`
 * envía magic link por defecto y el tipo de correo lo decide la plantilla
 * «Magic Link» guardada en el proyecto remoto. Esa plantilla se revirtió dos
 * veces al enlace de fábrica, dejando el login sin código. Esta función evita
 * depender de esa plantilla:
 *  - `auth.admin.generateLink({ type: "magiclink" })` genera el OTP de Auth
 *    SIN enviar el correo predeterminado de Supabase; devuelve `email_otp`.
 *  - El código se envía SOLO por Resend, sin ningún enlace.
 *  - La verificación no cambia: el frontend usa `verifyOtp({ type: "email" })`.
 *
 * Endpoint público (`verify_jwt = false` en config.toml, igual que
 * `recovery-request`): quien abre sesión aún no tiene JWT. No revela si el
 * correo existe (responde `{ ok: true }` también para correos desconocidos).
 * La cadencia de reenvío visible al usuario (60 s) la impone el frontend.
 */
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const resendApiKey = Deno.env.get("RESEND_API_KEY") || "";
const emailFrom =
  Deno.env.get("AUTH_EMAIL_FROM") ||
  Deno.env.get("EMAIL_FROM") ||
  Deno.env.get("FROM_EMAIL") ||
  "onboarding@resend.dev";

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

/** Busca el usuario por correo paginando `listUsers` (sin enumerar en la respuesta). */
async function buscarUsuarioPorCorreo(email: string) {
  const perPage = 1000;
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    const usuario = data.users.find((item) => item.email?.toLowerCase() === email);
    if (usuario) return usuario;
    if (data.users.length < perPage) return null;
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return respuesta({ error: "Método no permitido" }, 405);

  try {
    const body = await req.json();
    const email = String(body?.email || "").trim().toLowerCase();

    if (!esCorreoValido(email)) return respuesta({ error: "Correo electrónico inválido" }, 400);
    if (!resend) return respuesta({ error: "Servicio de correo no configurado" }, 500);

    const usuario = await buscarUsuarioPorCorreo(email);

    // No revelar si un correo existe o no. Tampoco se crean cuentas: el
    // acceso es solo para usuarios registrados (equivale a shouldCreateUser:false).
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
      subject: "Tu código de acceso",
      html: `
        <div style="font-family:Arial,Helvetica,sans-serif;color:#111827;max-width:560px;margin:auto">
          <h2>Código de acceso</h2>
          <p>Usa el siguiente código para ingresar a la plataforma:</p>
          <p style="font-size:32px;font-weight:700;letter-spacing:8px;text-align:center;padding:18px;background:#f3f4f6;border-radius:10px">${codigo}</p>
          <p>El código es de un solo uso y expira en 10 minutos.</p>
          <p style="color:#6b7280;font-size:12px">Si no solicitaste este acceso, ignora este correo: nadie podrá entrar sin el código. No lo compartas con nadie, ni siquiera con personal de soporte.</p>
        </div>
      `,
    });

    if (correoError) throw correoError;
    return respuesta({ ok: true });
  } catch (error) {
    // Solo el mensaje de error: nunca el correo, el código ni datos personales.
    console.error("auth-request-code error:", error instanceof Error ? error.message : error);
    return respuesta({ error: "No se pudo enviar el código" }, 500);
  }
});
