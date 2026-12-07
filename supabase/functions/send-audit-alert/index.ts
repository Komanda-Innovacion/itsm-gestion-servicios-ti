import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "https://esm.sh/resend@2.0.0";

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface AuditAlertRequest {
  to: string;
  entry: {
    id: number;
    timestamp: string;
    username: string;
    user_role: string;
    action: string;
    module: string;
    entity_type: string;
    entity_id: number | null;
    entity_description: string | null;
    change_reason: string | null;
    severity: string;
    correlation_id: string | null;
    user_ip: string | null;
  };
  message: string;
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { to, entry, message }: AuditAlertRequest = await req.json();

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: #dc2626; color: white; padding: 16px; border-radius: 8px 8px 0 0;">
          <h1 style="margin: 0; font-size: 18px;">🚨 Evento CRÍTICO de Auditoría</h1>
        </div>
        <div style="background: #f9fafb; padding: 20px; border: 1px solid #e5e7eb; border-top: none;">
          <pre style="font-family: monospace; font-size: 13px; white-space: pre-wrap; background: white; padding: 12px; border-radius: 4px;">${message}</pre>

          <h3 style="margin-top: 20px;">Detalles</h3>
          <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
            <tr><td style="padding: 4px 0; color: #6b7280;">ID:</td><td style="padding: 4px 0;">#${entry.id}</td></tr>
            <tr><td style="padding: 4px 0; color: #6b7280;">Acción:</td><td style="padding: 4px 0;"><b>${entry.action}</b></td></tr>
            <tr><td style="padding: 4px 0; color: #6b7280;">Módulo:</td><td style="padding: 4px 0;">${entry.module}</td></tr>
            <tr><td style="padding: 4px 0; color: #6b7280;">Entidad:</td><td style="padding: 4px 0;">${entry.entity_type}#${entry.entity_id ?? "N/A"}</td></tr>
            <tr><td style="padding: 4px 0; color: #6b7280;">Usuario:</td><td style="padding: 4px 0;">${entry.username} (${entry.user_role})</td></tr>
            <tr><td style="padding: 4px 0; color: #6b7280;">IP:</td><td style="padding: 4px 0;">${entry.user_ip ?? "N/A"}</td></tr>
            <tr><td style="padding: 4px 0; color: #6b7280;">Correlación:</td><td style="padding: 4px 0; font-family: monospace; font-size: 11px;">${entry.correlation_id ?? "N/A"}</td></tr>
            <tr><td style="padding: 4px 0; color: #6b7280;">Fecha:</td><td style="padding: 4px 0;">${new Date(entry.timestamp).toLocaleString("es-MX")}</td></tr>
          </table>

          <p style="margin-top: 20px; font-size: 12px; color: #6b7280;">
            Revisa el log de auditoría completo en el dashboard para más contexto.
          </p>
        </div>
      </div>
    `;

    const emailResponse = await resend.emails.send({
      from: "Auditoría Grupo Horizonte <auditoria@grupohorizonte.mx>",
      to: [to],
      subject: `🚨 [CRITICAL] ${entry.action} en ${entry.module} por ${entry.username}`,
      html,
    });

    return new Response(JSON.stringify({ success: true, email: emailResponse }), {
      status: 200,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  } catch (error: any) {
    console.error("Audit alert error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
};

serve(handler);
