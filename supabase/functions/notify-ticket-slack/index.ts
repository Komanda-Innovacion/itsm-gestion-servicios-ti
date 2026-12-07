import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const priorityEmojis: Record<string, string> = {
  baja: "🟢",
  media: "🟡",
  alta: "🟠",
  critica: "🔴",
};

const priorityLabels: Record<string, string> = {
  baja: "Baja",
  media: "Media",
  alta: "Alta",
  critica: "Crítica",
};

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const payload = await req.json();
    console.log("Webhook payload received:", JSON.stringify(payload));

    const record = payload.record;
    if (!record) {
      return new Response(JSON.stringify({ error: "No record in payload" }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Fetch related data
    const [clientResult, categoryResult, creatorResult] = await Promise.all([
      record.client_id
        ? supabase
            .from("helpdesk_clients")
            .select("full_name, email, business_units(name)")
            .eq("id", record.client_id)
            .single()
        : Promise.resolve({ data: null }),
      record.category_id
        ? supabase.from("ticket_categories").select("name").eq("id", record.category_id).single()
        : Promise.resolve({ data: null }),
      record.created_by
        ? supabase
            .from("profiles")
            .select("full_name, username")
            .eq("id", record.created_by)
            .single()
        : Promise.resolve({ data: null }),
    ]);

    const client = clientResult.data as any;
    const category = categoryResult.data as any;
    const creator = creatorResult.data as any;
    const priority = record.priority || "media";

    const slackWebhookUrl = Deno.env.get("SLACK_WEBHOOK_URL");
    if (!slackWebhookUrl) {
      console.error("SLACK_WEBHOOK_URL not configured");
      return new Response(JSON.stringify({ error: "Slack webhook not configured" }), {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const ticketUrl = `https://sistemas.grupohorizonte.mx/helpdesk/tickets/${record.id}`;

    const slackMessage = {
      blocks: [
        {
          type: "header",
          text: {
            type: "plain_text",
            text: `🎫 Nuevo Ticket: ${record.ticket_number}`,
            emoji: true,
          },
        },
        {
          type: "section",
          fields: [
            {
              type: "mrkdwn",
              text: `*Título:*\n${record.title}`,
            },
            {
              type: "mrkdwn",
              text: `*Prioridad:*\n${priorityEmojis[priority] || "⚪"} ${priorityLabels[priority] || priority}`,
            },
            {
              type: "mrkdwn",
              text: `*Cliente:*\n${client?.full_name || "Sin cliente"}`,
            },
            {
              type: "mrkdwn",
              text: `*Categoría:*\n${category?.name || "Sin categoría"}`,
            },
            {
              type: "mrkdwn",
              text: `*Unidad de Negocio:*\n${client?.business_units?.name || "N/A"}`,
            },
            {
              type: "mrkdwn",
              text: `*Creado por:*\n${creator?.full_name || creator?.username || "Sistema"}`,
            },
          ],
        },
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: `*Descripción:*\n${(record.description || "Sin descripción").substring(0, 300)}${(record.description || "").length > 300 ? "..." : ""}`,
          },
        },
        {
          type: "actions",
          elements: [
            {
              type: "button",
              text: {
                type: "plain_text",
                text: "Ver Ticket",
                emoji: true,
              },
              url: ticketUrl,
              style: "primary",
            },
          ],
        },
      ],
    };

    const slackResponse = await fetch(slackWebhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(slackMessage),
    });

    if (!slackResponse.ok) {
      const errorText = await slackResponse.text();
      console.error("Slack webhook error:", errorText);
      throw new Error(`Slack webhook failed: ${errorText}`);
    }

    console.log("Slack notification sent for ticket:", record.ticket_number);

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  } catch (error: any) {
    console.error("Error in notify-ticket-slack:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
});
