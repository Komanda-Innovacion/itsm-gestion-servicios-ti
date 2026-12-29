import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { Resend } from "https://esm.sh/resend@2.0.0";
import { autorizarLlamada, respuestaNoAutorizado } from "../_shared/edge-auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const ACCIONES_ES: Record<string, string> = {
  CREATE: "Crear",
  READ: "Consultar",
  UPDATE: "Modificar",
  DELETE: "Eliminar",
  LOGIN: "Iniciar sesión",
  LOGOUT: "Cerrar sesión",
  LOGIN_FAILED: "Intento fallido de acceso",
  EXPORT: "Exportar",
  PRINT: "Imprimir",
  ASSIGN: "Asignar",
  APPROVE: "Aprobar",
  REJECT: "Rechazar",
  RESTORE: "Restaurar",
  TRANSFER_REQUESTED: "Transferencia solicitada",
  TRANSFER_APPROVED: "Transferencia aprobada",
  TRANSFER_REJECTED: "Transferencia rechazada",
  TRANSFER_EXECUTED: "Transferencia ejecutada",
  TRANSFER_COMPLETED: "Transferencia completada",
  TRANSFER_CANCELLED: "Transferencia cancelada",
  REVEAL: "Revelar secreto",
  COPY: "Copiar secreto",
  SHARE: "Compartir secreto",
  IMAP_SYNC: "Sincronización IMAP",
  IMAP_SYNC_FAILED: "Error en sincronización IMAP",
  IMAP_CONNECTIVITY_TEST: "Prueba de conexión IMAP",
  IMAP_MESSAGE_ERROR: "Mensaje IMAP con error",
  IMAP_MESSAGE_REJECTED: "Mensaje IMAP rechazado",
};

const MODULOS_ES: Record<string, string> = {
  helpdesk: "Mesa de ayuda",
  toner: "Tóner e impresión",
  purchases: "Compras y facturas",
  inventory: "Inventario y transferencias",
  servicios: "Servicios y suscripciones",
  configuration: "Configuración",
  auth: "Acceso y sesiones",
  system: "Sistema",
  password_vault: "Bóveda de contraseñas",
  usuarios: "Usuarios",
  maintenance: "Mantenimiento",
  management: "Gestión",
  imap: "Correo IMAP",
};

interface AuditEntry {
  id: number;
  timestamp: string;
  username: string;
  user_role: string;
  action: string;
  module: string;
  entity_type: string;
  entity_id: string | null;
  entity_description: string | null;
  change_reason: string | null;
  severity: string;
  correlation_id: string | null;
  user_ip: string | null;
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function construirMensaje(entry: AuditEntry): string {
  const accion = ACCIONES_ES[entry.action] ?? entry.action;
  const modulo = MODULOS_ES[entry.module] ?? entry.module;
  const lineas = [
    "Evento crítico de auditoría",
    `Acción realizada: ${accion}`,
    `Módulo: ${modulo}`,
    `Persona: ${entry.username}`,
  ];
  if (entry.entity_description) lineas.push(`Detalle: ${entry.entity_description}`);
  if (entry.change_reason) lineas.push(`Motivo: ${entry.change_reason}`);
  lineas.push(`Fecha: ${new Date(entry.timestamp).toLocaleString("es-MX")}`);
  return lineas.join("\n");
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const auth = await autorizarLlamada(req).catch(() => ({
    autorizado: false,
    rol: "anon" as const,
  }));
  if (!auth.autorizado) return respuestaNoAutorizado(corsHeaders);

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  try {
    const body = await req.json();
    const entryId = Number(body?.entry?.id ?? body?.entryId ?? 0);
    if (!Number.isInteger(entryId) || entryId <= 0) {
      return new Response(JSON.stringify({ error: "Evento de auditoría inválido" }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    // El evento se lee desde la base para evitar alertas falsificadas desde el navegador.
    const { data: entry, error: entryError } = await supabase
      .from("audit_log")
      .select(
        "id,timestamp,username,user_role,action,module,entity_type,entity_id,entity_description,change_reason,severity,correlation_id,user_ip",
      )
      .eq("id", entryId)
      .maybeSingle();

    if (entryError || !entry) {
      return new Response(JSON.stringify({ error: "El evento de auditoría no existe" }), {
        status: 404,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const { data: config } = await supabase
      .from("audit_config")
      .select("alert_email, slack_webhook_url")
      .eq("id", 1)
      .maybeSingle();

    const mensaje = construirMensaje(entry as AuditEntry);
    let slackEnviado = false;
    let correoEnviado = false;

    const webhook = (config?.slack_webhook_url ?? "").trim();
    if (webhook) {
      try {
        const response = await fetch(webhook, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: `🚨 *${mensaje.replace(/\n/g, "\n• ")}` }),
          signal: AbortSignal.timeout(10000),
        });
        slackEnviado = response.ok;
      } catch (error) {
        console.warn("No se pudo enviar alerta a Slack:", error);
      }
    }

    const destino = (config?.alert_email ?? "").trim();
    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (destino && resendKey) {
      try {
        const resend = new Resend(resendKey);
        const from =
          Deno.env.get("AUDIT_ALERT_FROM") ||
          Deno.env.get("EMAIL_FROM") ||
          Deno.env.get("FROM_EMAIL") ||
          "Auditoría <soporte@komanda.mx>";
        const html = `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 640px; margin: 0 auto;">
            <div style="background: #b91c1c; color: white; padding: 16px; border-radius: 8px 8px 0 0;">
              <h1 style="margin: 0; font-size: 18px;">Evento crítico de auditoría</h1>
            </div>
            <div style="background: #f9fafb; padding: 20px; border: 1px solid #e5e7eb; border-top: none;">
              <p style="margin-top: 0;"><strong>${escapeHtml(entry.entity_description ?? ACCIONES_ES[entry.action] ?? entry.action)}</strong></p>
              <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
                <tr><td style="padding: 4px 0; color: #6b7280;">Acción:</td><td style="padding: 4px 0;">${escapeHtml(ACCIONES_ES[entry.action] ?? entry.action)}</td></tr>
                <tr><td style="padding: 4px 0; color: #6b7280;">Módulo:</td><td style="padding: 4px 0;">${escapeHtml(MODULOS_ES[entry.module] ?? entry.module)}</td></tr>
                <tr><td style="padding: 4px 0; color: #6b7280;">Persona:</td><td style="padding: 4px 0;">${escapeHtml(entry.username)}</td></tr>
                <tr><td style="padding: 4px 0; color: #6b7280;">Motivo:</td><td style="padding: 4px 0;">${escapeHtml(entry.change_reason ?? "No especificado")}</td></tr>
                <tr><td style="padding: 4px 0; color: #6b7280;">Fecha:</td><td style="padding: 4px 0;">${escapeHtml(new Date(entry.timestamp).toLocaleString("es-MX"))}</td></tr>
              </table>
              <p style="margin-top: 20px; font-size: 12px; color: #6b7280;">
                Revisa el detalle completo en Configuración → Auditoría.
              </p>
            </div>
          </div>
        `;
        const respuesta = await resend.emails.send({
          from,
          to: [destino],
          subject: `Evento crítico: ${entry.entity_description ?? ACCIONES_ES[entry.action] ?? "Auditoría"}`,
          html,
        });
        correoEnviado = !respuesta.error;
      } catch (error) {
        console.warn("No se pudo enviar alerta por correo:", error);
      }
    }

    return new Response(
      JSON.stringify({ ok: true, slack: slackEnviado, email: correoEnviado }),
      {
        status: 200,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      },
    );
  } catch (error) {
    console.error("Audit alert error:", error);
    return new Response(
      JSON.stringify({ error: "No se pudo procesar la alerta de auditoría" }),
      {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      },
    );
  }
};

serve(handler);
