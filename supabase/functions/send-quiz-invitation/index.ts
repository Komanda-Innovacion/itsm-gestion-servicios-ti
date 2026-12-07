import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "https://esm.sh/resend@2.0.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface SendQuizInvitationRequest {
  gameId: string;
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const fromAddress =
      Deno.env.get("QUIZ_FROM") ||
      Deno.env.get("NEWSLETTER_FROM") ||
      "Mesa de Ayuda TI <noreply@resend.dev>";
    const baseUrl = Deno.env.get("PUBLIC_SITE_URL") || "https://sistemas.grupohorizonte.mx";

    const { gameId }: SendQuizInvitationRequest = await req.json();
    if (!gameId) {
      throw new Error("gameId es requerido");
    }

    // Juego publicado con audiencia que incluya clientes
    const { data: game, error: gameError } = await supabase
      .from("quiz_games")
      .select("id, title, description, game_type, status, closes_at, audience")
      .eq("id", gameId)
      .single();

    if (gameError || !game) {
      throw new Error(`Actividad no encontrada: ${gameError?.message}`);
    }
    if (game.status !== "published") {
      throw new Error("La actividad debe estar publicada antes de invitar clientes.");
    }
    if (!["all", "clients"].includes(game.audience)) {
      throw new Error("La audiencia de esta actividad no incluye a clientes.");
    }

    // Invitaciones pendientes (sin email enviado o sin completar)
    const { data: invitations, error: invitationsError } = await supabase
      .from("quiz_client_invitations")
      .select("id, token, emailed_at, completed_at, helpdesk_clients(full_name, email)")
      .eq("game_id", gameId);

    if (invitationsError) {
      throw new Error(`No se pudieron leer las invitaciones: ${invitationsError.message}`);
    }

    const pending = (invitations ?? []).filter((inv) => !inv.emailed_at || !inv.completed_at);

    if (!pending || pending.length === 0) {
      return new Response(JSON.stringify({ success: true, sent: 0, failed: 0 }), {
        status: 200,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const typeLabel = game.game_type === "trivia" ? "Trivia" : "Encuesta";
    let sent = 0;
    let failed = 0;

    for (const inv of pending) {
      const client = Array.isArray(inv.helpdesk_clients)
        ? inv.helpdesk_clients[0]
        : inv.helpdesk_clients;
      if (!client?.email) {
        failed++;
        continue;
      }

      const inviteUrl = `${baseUrl}/trivia-publica?t=${inv.token}`;
      const closesAtText = game.closes_at
        ? new Date(game.closes_at).toLocaleDateString("es-MX", {
            dateStyle: "long",
          })
        : null;

      try {
        const emailResponse = await resend.emails.send({
          from: fromAddress,
          to: [client.email],
          subject: `${typeLabel}: ${game.title}`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto;">
              <div style="background: linear-gradient(135deg, #4f46e5, #9333ea); color: white; padding: 28px; border-radius: 12px 12px 0 0; text-align: center;">
                <h1 style="margin: 0; font-size: 22px;">${typeLabel}: ${game.title}</h1>
              </div>
              <div style="border: 1px solid #e2e8f0; border-top: none; padding: 24px; border-radius: 0 0 12px 12px;">
                <p>Hola${client.full_name ? ` ${client.full_name}` : ""},</p>
                <p>Estás invitado a participar en nuestra ${
                  game.game_type === "trivia"
                    ? "trivia. Responde rápido para ganar más puntos"
                    : "encuesta. Tu opinión es muy importante"
                }.</p>
                ${game.description ? `<p style="color:#475569;">${game.description}</p>` : ""}
                ${closesAtText ? `<p><strong>Disponible hasta:</strong> ${closesAtText}</p>` : ""}
                <p style="text-align: center; margin: 28px 0;">
                  <a href="${inviteUrl}"
                     style="background: #4f46e5; color: white; padding: 14px 32px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block;">
                    Participar ahora
                  </a>
                </p>
                <p style="font-size: 13px; color: #64748b;">
                  Tu enlace es personal e intransferible. No necesitas cuenta ni contraseña.
                </p>
              </div>
            </div>`,
        });

        if (emailResponse.error) {
          console.error(`Resend error para ${client.email}:`, emailResponse.error);
          failed++;
          continue;
        }

        await supabase
          .from("quiz_client_invitations")
          .update({ emailed_at: new Date().toISOString() })
          .eq("id", inv.id);
        sent++;
      } catch (emailError) {
        console.error(`Error enviando a ${client.email}:`, emailError);
        failed++;
      }
    }

    return new Response(JSON.stringify({ success: true, sent, failed }), {
      status: 200,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error desconocido";
    console.error("send-quiz-invitation error:", message);
    return new Response(JSON.stringify({ error: message, sent: 0, failed: 0 }), {
      status: 500,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
};

serve(handler);
