import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { Resend } from "https://esm.sh/resend@2.0.0";
import { autorizarLlamada, respuestaNoAutorizado } from "../_shared/edge-auth.ts";
import {
  agentTicketUrl,
  normalizeTicketTitle,
  renderAgentTicketAssignedEmail,
  supportEmail,
} from "../_shared/ticket-email.ts";
import { leerNombreOrganizacion } from "../_shared/organizacion.ts";
import {
  buildSlackAssignmentMessage,
  cleanTicketNumber,
  resolveProfileEmail,
  ticketAssignmentNotificationMessage,
  ticketAssignmentNotificationTitle,
} from "../_shared/ticket-assignment.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface AssignmentPayload {
  type?: string;
  record?: Record<string, any> | null;
  old_record?: Record<string, any> | null;
  actorId?: string | null;
  actor_id?: string | null;
  ticketId?: string | null;
  ticket_id?: string | null;
  assignedToId?: string | null;
  assigned_to?: string | null;
  /** Uso manual: reenvía únicamente el correo (sin duplicar in-app/Slack). */
  soloCorreo?: boolean;
}

interface ProfileRow {
  id?: string;
  full_name?: string | null;
  username?: string | null;
  email?: string | null;
}

function profileName(profile: ProfileRow | null | undefined, fallback: string): string {
  return (
    String(profile?.full_name ?? "").trim() ||
    String(profile?.username ?? "").trim() ||
    String(profile?.email ?? "").trim() ||
    fallback
  );
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  });
}

/**
 * Respeta la preferencia global de Slack de Configuración → Servicios si
 * existe. Fail-open: si la tabla/registro no existe se permite el envío
 * siempre que SLACK_WEBHOOK_URL esté configurado.
 */
/**
 * Respeta la bandera Configuración → Correos de tickets →
 * "Correo de asignación al agente". Fail-open si la columna/tabla aún no
 * existe para no dejar sin aviso al agente durante un despliegue parcial.
 */
async function agentAssignmentEmailEnabled(supabase: SupabaseClient): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from("ticket_email_settings")
      .select("envio_asignacion_agente")
      .eq("id", 1)
      .maybeSingle();
    if (error || !data) return true;
    return (data as { envio_asignacion_agente?: boolean | null }).envio_asignacion_agente !== false;
  } catch (error) {
    console.warn(
      "[notify-ticket-assignment] No se pudo leer la configuración de correos:",
      error,
    );
    return true;
  }
}

async function slackPreferenceEnabled(supabase: SupabaseClient): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from("subscription_settings")
      .select("canal_slack")
      .eq("id", 1)
      .maybeSingle();
    if (error || !data) return true;
    return (data as { canal_slack?: boolean | null }).canal_slack !== false;
  } catch (error) {
    console.warn("[notify-ticket-assignment] No se pudo leer preferencia Slack:", error);
    return true;
  }
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const auth = await autorizarLlamada(req).catch((error) => {
    console.warn("[notify-ticket-assignment] Error autorizando:", error);
    return { autorizado: false, rol: null as any };
  });
  if (!auth.autorizado) return respuestaNoAutorizado(corsHeaders);

  try {
    const payload = (await req.json()) as AssignmentPayload;
    const record = (payload.record ?? {}) as Record<string, any>;
    const ticketId = String(record.id ?? payload.ticketId ?? payload.ticket_id ?? "").trim();

    if (!ticketId) {
      return jsonResponse({ error: "Payload sin ticket id" }, 400);
    }

    const assignedToIdRaw =
      record.assigned_to ?? payload.assignedToId ?? payload.assigned_to ?? null;
    const assignedToId = assignedToIdRaw ? String(assignedToIdRaw) : null;
    if (!assignedToId) {
      return jsonResponse({ ok: true, skipped: true, reason: "sin_asignado" });
    }

    const actorIdRaw =
      payload.actorId ??
      payload.actor_id ??
      (payload.type === "INSERT" ? record.created_by : null) ??
      null;
    const actorId = actorIdRaw ? String(actorIdRaw) : null;

    // Auto-notificación: el propio agente asignado realizó la asignación.
    if (actorId && actorId === assignedToId) {
      return jsonResponse({ ok: true, skipped: true, reason: "auto_asignacion" });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Datos vigentes del ticket (si ya no existiera, se usa el snapshot).
    const { data: ticketRow } = await supabase
      .from("tickets")
      .select(
        "id, ticket_number, title, priority, status, sla_due_at, assigned_to, client_id, branch_id, contact_id, created_by, sender_name",
      )
      .eq("id", ticketId)
      .maybeSingle();

    const ticket = (ticketRow ?? record) as Record<string, any>;
    const ticketNumber = cleanTicketNumber(ticket.ticket_number ?? record.ticket_number);
    const ticketTitle = normalizeTicketTitle(ticket.title ?? record.title ?? "");
    const priority = ticket.priority ?? record.priority ?? "media";
    const slaDueAt = ticket.sla_due_at ?? record.sla_due_at ?? null;
    const clientId = ticket.client_id ?? record.client_id ?? null;
    const branchId = ticket.branch_id ?? record.branch_id ?? null;
    const contactId = ticket.contact_id ?? record.contact_id ?? null;

    // Perfiles del agente Y (destinatario) y del actor X (asignador).
    // `public.profiles` NO tiene columna `email`: el correo real vive en
    // auth.users y se obtiene con la Admin API (service_role).
    const agentAuthPromise = supabase.auth.admin.getUserById(assignedToId).catch((error) => {
      console.warn("[notify-ticket-assignment] No se pudo leer auth.users del agente:", error);
      return { data: { user: null }, error };
    });

    const [agentResult, actorResult, contactResult, clientResult, branchResult, agentAuth] =
      await Promise.all([
        supabase
          .from("profiles")
          .select("id, full_name, username")
          .eq("id", assignedToId)
          .maybeSingle(),
        actorId
          ? supabase
              .from("profiles")
              .select("id, full_name, username")
              .eq("id", actorId)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        contactId
          ? supabase.from("contacts").select("full_name").eq("id", contactId).maybeSingle()
          : Promise.resolve({ data: null }),
        clientId
          ? supabase
              .from("helpdesk_clients")
              .select("full_name, business_unit_id")
              .eq("id", clientId)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        branchId
          ? supabase.from("branches").select("name").eq("id", branchId).maybeSingle()
          : Promise.resolve({ data: null }),
        agentAuthPromise,
      ]);

    const agent = (agentResult.data ?? null) as ProfileRow | null;
    const actor = (actorResult.data ?? null) as ProfileRow | null;
    const agentAuthEmail =
      (agentAuth?.data as { user?: { email?: string | null } | null } | null)?.user?.email ?? null;
    const contact = (contactResult.data ?? null) as { full_name?: string | null } | null;
    const client = (clientResult.data ?? null) as {
      full_name?: string | null;
      business_unit_id?: string | null;
    } | null;
    const branch = (branchResult.data ?? null) as { name?: string | null } | null;

    let branchName = String(branch?.name ?? "").trim();
    if (!branchName) {
      const businessUnitId = client?.business_unit_id ?? null;
      if (businessUnitId) {
        const { data: unit } = await supabase
          .from("business_units")
          .select("name")
          .eq("id", businessUnitId)
          .maybeSingle();
        branchName = String((unit as { name?: string | null } | null)?.name ?? "").trim();
      }
    }

    const clientName =
      String(contact?.full_name ?? "").trim() ||
      String(client?.full_name ?? "").trim() ||
      String(ticket.sender_name ?? record.sender_name ?? "").trim() ||
      "Sin cliente";
    if (!branchName) branchName = "Sin sucursal";

    const agentEmail = resolveProfileEmail(agentAuthEmail, agent?.username);
    const agentName =
      String(agent?.full_name ?? "").trim() ||
      String(agent?.username ?? "").trim() ||
      String(agent?.email ?? "").trim() ||
      agentEmail ||
      "Agente";
    const actorName = actorId ? profileName(actor, "Sistema") : "Sistema";
    const ticketUrl = agentTicketUrl(ticketId, Deno.env.get("APP_URL"));

    const notificationTitle = ticketAssignmentNotificationTitle(ticketNumber);
    const notificationMessage = ticketAssignmentNotificationMessage(ticketTitle, actorName);

    // ── Canal 1: notificación in-app (campana de la Topbar) ────────────────
    const notifyInApp = async () => {
      const baseRow = {
        ticket_id: ticketId,
        user_id: assignedToId,
        type: "assigned",
        title: notificationTitle,
        message: notificationMessage,
        metadata: {
          ticket_number: ticketNumber,
          link: `/helpdesk/tickets/${ticketId}`,
          actor_id: actorId,
          actor_name: actorName,
          assigned_to: assignedToId,
          priority,
        },
      };
      const { error } = await supabase.from("ticket_notifications").insert(baseRow);
      if (error) {
        // Compatibilidad defensiva si la columna `title` aún no existe.
        if (/title/i.test(error.message ?? "")) {
          const { title: _omit, ...legacyRow } = baseRow;
          const retry = await supabase.from("ticket_notifications").insert(legacyRow);
          if (retry.error) throw retry.error;
          return { channel: "in_app", ok: true };
        }
        throw error;
      }
      return { channel: "in_app", ok: true };
    };

    // ── Canal 2: correo al Agente Y (Resend + layout unificado) ────────────
    const sendAgentEmail = async () => {
      if (!(await agentAssignmentEmailEnabled(supabase))) {
        return {
          channel: "email",
          ok: false,
          skipped: true,
          reason: "preferencia_desactivada",
        };
      }
      const apiKey = Deno.env.get("RESEND_API_KEY");
      if (!apiKey) {
        console.warn("[notify-ticket-assignment] RESEND_API_KEY no configurada; se omite correo");
        return { channel: "email", ok: false, skipped: true };
      }
      if (!agentEmail) {
        console.warn(
          `[notify-ticket-assignment] Agente ${assignedToId} sin email; se omite correo`,
        );
        return { channel: "email", ok: false, skipped: true };
      }

      const organizacion = await leerNombreOrganizacion();
      const html = renderAgentTicketAssignedEmail({
        agentName,
        ticketNumber,
        ticketId,
        ticketTitle,
        clientName,
        branchName,
        priority,
        slaDueAt,
        assignedBy: actorName,
        ticketUrl,
        organizacion,
      });
      const resend = new Resend(apiKey);
      const response = await resend.emails.send({
        from: `Soporte Komanda <${Deno.env.get("FROM_EMAIL") || supportEmail()}>`,
        to: [agentEmail],
        subject: `Ticket #${ticketNumber} asignado · ${ticketTitle}`,
        html,
        reply_to: Deno.env.get("REPLY_TO_EMAIL") || undefined,
      });
      if (response.error) {
        throw new Error(response.error.message || "Resend rechazó el correo");
      }
      return { channel: "email", ok: true };
    };

    // ── Canal 3: Slack ────────────────────────────────────────────────────
    const sendSlack = async () => {
      const webhook = Deno.env.get("SLACK_WEBHOOK_URL");
      if (!webhook) {
        console.warn("[notify-ticket-assignment] SLACK_WEBHOOK_URL no configurada; se omite Slack");
        return { channel: "slack", ok: false, skipped: true };
      }
      if (!(await slackPreferenceEnabled(supabase))) {
        return { channel: "slack", ok: false, skipped: true, reason: "preferencia_desactivada" };
      }

      const message = buildSlackAssignmentMessage({
        ticketNumber,
        ticketTitle,
        clientName,
        branchName,
        priority,
        assignedToName: agentName,
        assignedToEmail: agentEmail,
        assignedByName: actorName,
        ticketUrl,
      });
      const response = await fetch(webhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(message),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) {
        throw new Error(`Slack respondió ${response.status}: ${await response.text()}`);
      }
      return { channel: "slack", ok: true };
    };

    // Email y Slack no bloquean entre sí ni tumban la notificación in-app.
    const soloCorreo = payload.soloCorreo === true;
    const tasks = soloCorreo
      ? [sendAgentEmail()]
      : [notifyInApp(), sendAgentEmail(), sendSlack()];
    const channelNames = soloCorreo ? ["email"] : ["in_app", "email", "slack"];
    const settled = await Promise.allSettled(tasks);
    const results = settled.map((result, index) => {
      const channel = channelNames[index];
      if (result.status === "fulfilled") return result.value;
      console.error(`[notify-ticket-assignment] Falló ${channel}:`, result.reason);
      return { channel, ok: false, error: String(result.reason) };
    });

    return jsonResponse({
      ok: true,
      ticketId,
      ticketNumber,
      assignedTo: assignedToId,
      actorId,
      soloCorreo,
      channels: results,
    });
  } catch (error) {
    console.error("[notify-ticket-assignment] Error:", error);
    return jsonResponse({ error: String(error) }, 500);
  }
});
