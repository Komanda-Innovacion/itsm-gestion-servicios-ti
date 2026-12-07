import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "https://esm.sh/resend@2.0.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface FacturaEmailRequest {
  facturaId: string;
}

const APP_URL = Deno.env.get("APP_URL") || "https://sistemas.grupohorizonte.mx";

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { facturaId }: FacturaEmailRequest = await req.json();
    console.log("Processing factura notification request for:", facturaId);

    // Initialize Supabase client
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Fetch factura details with related data
    const { data: factura, error: facturaError } = await supabase
      .from("facturas")
      .select(`
        *,
        factura_estados(nombre),
        purchases(invoice, suppliers(name))
      `)
      .eq("id", facturaId)
      .single();

    if (facturaError || !factura) {
      console.error("Error fetching factura:", facturaError);
      return new Response(JSON.stringify({ error: "Factura no encontrada" }), {
        status: 404,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    // Get active email recipients
    const { data: destinatarios, error: destinatariosError } = await supabase
      .from("factura_email_destinatarios")
      .select("*")
      .eq("activo", true);

    if (destinatariosError || !destinatarios || destinatarios.length === 0) {
      console.error("Error fetching destinatarios:", destinatariosError);
      return new Response(JSON.stringify({ error: "No hay destinatarios configurados" }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    // Generate confirmation token
    const confirmationToken = crypto.randomUUID();

    // Build email HTML with inline button
    const confirmationUrl = `${APP_URL}/facturas/confirmar?token=${confirmationToken}&facturaId=${facturaId}`;

    const html = `
<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
      body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; }
      .container { max-width: 600px; margin: 0 auto; padding: 20px; }
      .header { background: linear-gradient(135deg, #10B981 0%, #059669 100%); color: white; padding: 30px; text-align: center; border-radius: 12px 12px 0 0; }
      .content { background-color: #f9fafb; padding: 30px; border: 1px solid #e5e7eb; border-top: none; }
      .factura-info { background-color: white; padding: 20px; border-radius: 8px; margin: 20px 0; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
      .factura-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #f3f4f6; }
      .factura-row:last-child { border-bottom: none; }
      .factura-label { color: #6b7280; font-size: 14px; }
      .factura-value { font-weight: 600; color: #111827; }
      .button-container { text-align: center; margin: 30px 0; padding: 20px; background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%); border-radius: 8px; }
      .button { display: inline-block; background-color: #10B981; color: white; padding: 14px 32px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 16px; box-shadow: 0 4px 6px rgba(16, 185, 129, 0.3); }
      .button:hover { background-color: #059669; }
      .fallback { margin-top: 20px; padding: 15px; background-color: #fef3c7; border-radius: 8px; font-size: 14px; color: #92400e; }
      .fallback a { color: #d97706; }
      .footer { text-align: center; padding: 20px; color: #9ca3af; font-size: 12px; }
    </style>
  </head>
  <body>
    <div class="container">
      <div class="header">
        <h1 style="margin: 0; font-size: 24px;">📄 Nueva Factura Registrada</h1>
        <p style="margin: 10px 0 0 0; opacity: 0.9;">Sistemas Grupo Horizonte</p>
      </div>
      <div class="content">
        <p>Estimado equipo de Administración,</p>
        <p>Se ha registrado una nueva factura que requiere confirmación de recepción:</p>
        
        <div class="factura-info">
          <div class="factura-row">
            <span class="factura-label">Folio:</span>
            <span class="factura-value">${factura.folio}</span>
          </div>
          <div class="factura-row">
            <span class="factura-label">Número de Factura:</span>
            <span class="factura-value">${factura.numero_factura}</span>
          </div>
          <div class="factura-row">
            <span class="factura-label">Proveedor:</span>
            <span class="factura-value">${factura.proveedor}</span>
          </div>
          <div class="factura-row">
            <span class="factura-label">Fecha:</span>
            <span class="factura-value">${new Date(factura.fecha_factura).toLocaleDateString("es-MX", { timeZone: "America/Mazatlan" })}</span>
          </div>
          <div class="factura-row">
            <span class="factura-label">Monto:</span>
            <span class="factura-value">$${factura.monto.toLocaleString("es-MX", { minimumFractionDigits: 2 })} MXN</span>
          </div>
          <div class="factura-row">
            <span class="factura-label">Tipo de Compra:</span>
            <span class="factura-value">${factura.tipo_compra}</span>
          </div>
          ${
            factura.purchases
              ? `
          <div class="factura-row">
            <span class="factura-label">Compra Vinculada:</span>
            <span class="factura-value">${factura.purchases.invoice || "N/A"}</span>
          </div>
          `
              : ""
          }
        </div>

        <div class="button-container">
          <p style="margin: 0 0 15px 0; font-weight: bold; color: #065f46;">Por favor confirma la recepción de esta factura:</p>
          <a href="${confirmationUrl}" class="button">✓ Confirmar Recepción</a>
        </div>

        <div class="fallback">
          <strong>¿No puedes hacer clic?</strong><br>
          Copia y pega este enlace en tu navegador:<br>
          <a href="${confirmationUrl}">${confirmationUrl}</a>
        </div>

        <p style="margin-top: 30px;">Este correo fue enviado automáticamente por Sistemas Grupo Horizonte. Por favor no responder directamente a este correo.</p>
      </div>
      <div class="footer">
        <p>© ${new Date().getFullYear()} Sistemas Grupo Horizonte</p>
      </div>
    </div>
  </body>
</html>
    `;

    // Send emails to all recipients
    const emailPromises = destinatarios.map((destinatario: any) =>
      resend.emails.send({
        from: `Sistemas Grupo Horizonte <${Deno.env.get("FROM_EMAIL") || "soporte@grupohorizonte.mx"}>`,
        to: [destinatario.email],
        subject: `📄 Nueva Factura Pendiente de Confirmación - Folio: ${factura.folio}`,
        html: html,
      }),
    );

    const emailResults = await Promise.all(emailPromises);
    console.log("Emails sent successfully:", emailResults);

    // Store confirmation token in database (optional: could use a separate table)
    // For now, we'll verify by factura ID directly in the confirmation endpoint

    return new Response(
      JSON.stringify({
        success: true,
        message: `Notificaciones enviadas a ${destinatarios.length} destinatario(s)`,
        destinatarios: destinatarios.map((d: any) => d.email),
      }),
      { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } },
    );
  } catch (error: any) {
    console.error("Error in send-factura-notification function:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
};

serve(handler);
