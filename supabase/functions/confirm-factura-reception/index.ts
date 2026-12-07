import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const APP_URL = Deno.env.get("APP_URL") || "https://sistemas.grupohorizonte.mx";

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const facturaId = url.searchParams.get("facturaId");
    const token = url.searchParams.get("token");

    if (!facturaId) {
      const redirectUrl = `${APP_URL}/facturas/confirmar?error=no_id`;
      return new Response(null, {
        status: 302,
        headers: { Location: redirectUrl, ...corsHeaders },
      });
    }

    console.log("Processing factura confirmation for:", facturaId);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { data: factura, error: facturaError } = await supabase
      .from("facturas")
      .select(`*, factura_estados(nombre), folio`)
      .eq("id", facturaId)
      .single();

    if (facturaError || !factura) {
      console.error("Error fetching factura:", facturaError);
      const redirectUrl = `${APP_URL}/facturas/confirmar?error=not_found`;
      return new Response(null, {
        status: 302,
        headers: { Location: redirectUrl, ...corsHeaders },
      });
    }

    if (factura.factura_estados?.nombre === "confirmada") {
      const redirectUrl = `${APP_URL}/facturas/confirmar?facturaId=${facturaId}&folio=${factura.folio}&status=already_confirmed&message=La+factura+ya+ fue+confirmada`;
      return new Response(null, {
        status: 302,
        headers: { Location: redirectUrl, ...corsHeaders },
      });
    }

    const { data: estados } = await supabase
      .from("factura_estados")
      .select("*")
      .in("nombre", ["entregada", "confirmada"]);

    const estadoEntregada = estados?.find((e: any) => e.nombre === "entregada");
    const estadoConfirmada = estados?.find((e: any) => e.nombre === "confirmada");

    if (!estadoEntregada || !estadoConfirmada) {
      console.error("Estados no encontrados");
      const redirectUrl = `${APP_URL}/facturas/confirmar?error=config_error`;
      return new Response(null, {
        status: 302,
        headers: { Location: redirectUrl, ...corsHeaders },
      });
    }

    const currentState = factura.factura_estados?.nombre;
    if (currentState !== "entregada" && currentState !== "pendiente_entrega") {
      const redirectUrl = `${APP_URL}/facturas/confirmar?facturaId=${facturaId}&folio=${factura.folio}&status=error&message=Estado+no+valido`;
      return new Response(null, {
        status: 302,
        headers: { Location: redirectUrl, ...corsHeaders },
      });
    }

    const { error: updateError } = await supabase
      .from("facturas")
      .update({
        estado_actual_id: estadoConfirmada.id,
        updated_at: new Date().toISOString(),
      })
      .eq("id", facturaId);

    if (updateError) {
      console.error("Error updating factura:", updateError);
      const redirectUrl = `${APP_URL}/facturas/confirmar?error=update_error`;
      return new Response(null, {
        status: 302,
        headers: { Location: redirectUrl, ...corsHeaders },
      });
    }

    // Set fecha_recepcion on the entrega record
    const now = new Date().toISOString();
    await (supabase as any)
      .from("factura_entregas")
      .update({ fecha_recepcion: now })
      .eq("factura_id", facturaId);

    await supabase.from("factura_historial").insert({
      factura_id: facturaId,
      estado_anterior_id: estadoEntregada?.id || null,
      estado_nuevo_id: estadoConfirmada.id,
      usuario_id: null,
      accion: "confirmada_email",
      comentario: "Factura confirmada vía enlace de correo electrónico",
    });

    console.log("Factura confirmada exitosamente:", facturaId);

    const redirectUrl = `${APP_URL}/facturas/confirmar?facturaId=${facturaId}&folio=${factura.folio}&status=success&message=Factura+confirmada+exitosamente`;
    return new Response(null, { status: 302, headers: { Location: redirectUrl, ...corsHeaders } });
  } catch (error: any) {
    console.error("Error in confirm-factura-reception function:", error);
    const redirectUrl = `${APP_URL}/facturas/confirmar?error=server_error`;
    return new Response(null, { status: 302, headers: { Location: redirectUrl, ...corsHeaders } });
  }
};

function getHtmlResponse(success: boolean, message: string, redirectUrl: string): string {
  const icon = success ? "✅" : "❌";
  const bgColor = success ? "#10B981" : "#EF4444";

  return `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Confirmación de Factura</title>
  <style>
    body { 
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; 
      display: flex; 
      justify-content: center; 
      align-items: center; 
      min-height: 100vh; 
      margin: 0; 
      background: linear-gradient(135deg, #f3f4f6 0%, #e5e7eb 100%);
    }
    .container { 
      background: white; 
      padding: 40px; 
      border-radius: 16px; 
      box-shadow: 0 10px 40px rgba(0,0,0,0.1); 
      text-align: center; 
      max-width: 500px;
    }
    .icon { font-size: 64px; margin-bottom: 20px; }
    h1 { color: ${bgColor}; margin: 0 0 15px 0; font-size: 24px; }
    p { color: #6b7288; margin: 0 0 30px 0; font-size: 16px; line-height: 1.6; }
    .button { 
      display: inline-block; 
      background-color: ${bgColor}; 
      color: white; 
      padding: 14px 32px; 
      text-decoration: none; 
      border-radius: 8px; 
      font-weight: 600; 
      font-size: 16px;
      transition: background-color 0.2s;
    }
    .button:hover { background-color: ${success ? "#059669" : "#DC2626"}; }
  </style>
  <meta http-equiv="refresh" content="5;url=${redirectUrl}">
</head>
<body>
  <div class="container">
    <div class="icon">${icon}</div>
    <h1>${success ? "Confirmación Exitosa" : "Error"}</h1>
    <p>${message}</p>
    <p style="font-size: 14px; color: #9ca3af;">Serás redirigido automáticamente en 5 segundos...</p>
    <a href="${redirectUrl}" class="button">Ir a la Factura</a>
  </div>
</body>
</html>
  `;
}

serve(handler);
