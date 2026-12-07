import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  createVapidJwt,
  derivePublicKeyFromPkcs8,
  encryptPayload,
  normalizeVapidPrivateKey,
} from "./crypto.ts";
import { rolDelToken } from "../_shared/jwt-role.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface PushPayload {
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  data?: Record<string, any>;
  userId?: string;
  userIds?: string[];
}

interface ResultadoEnvio {
  success: boolean;
  error?: string;
  status?: number;
  /** La suscripción ya no sirve y se puede borrar de la base. */
  descartable?: boolean;
}

/**
 * Una suscripción que el proveedor rechaza de forma definitiva no volverá a
 * funcionar: 404/410 (caducada) o 403 por VAPID (fue creada con otra pareja de
 * claves). Mantenerla solo infla el total y hace que un envío correcto parezca
 * parcialmente fallido.
 */
function esDefinitivo(status: number, cuerpo: string): boolean {
  if (status === 404 || status === 410) return true;
  return status === 403 && /vapid/i.test(cuerpo);
}

async function sendPush(subscription: any, payload: PushPayload): Promise<ResultadoEnvio> {
  const VAPID_PRIVATE_KEY_B64 = Deno.env.get("VAPID_PRIVATE_KEY_B64");
  const VAPID_EMAIL = Deno.env.get("VAPID_EMAIL") || "sistemas@grupohorizonte.mx";

  if (!VAPID_PRIVATE_KEY_B64) {
    console.error("VAPID private key not configured");
    return { success: false, error: "VAPID private key not configured" };
  }

  let VAPID_PUBLIC_KEY: string;
  try {
    const { format } = normalizeVapidPrivateKey(VAPID_PRIVATE_KEY_B64);
    console.log(`VAPID private key format: ${format}`);
    VAPID_PUBLIC_KEY = await derivePublicKeyFromPkcs8(VAPID_PRIVATE_KEY_B64);
  } catch (deriveErr) {
    console.error("Failed to derive public key:", deriveErr);
    return { success: false, error: "Failed to derive public key" };
  }

  try {
    const endpointUrl = new URL(subscription.endpoint);
    const audience = `${endpointUrl.protocol}//${endpointUrl.host}`;

    const vapidJwt = await createVapidJwt(audience, `mailto:${VAPID_EMAIL}`, VAPID_PRIVATE_KEY_B64);

    const pushData = JSON.stringify({
      title: payload.title,
      body: payload.body,
      icon: payload.icon || "/icons/icon-192.png",
      badge: payload.badge || "/icons/icon-192.png",
      data: payload.data || {},
    });

    const encrypted = await encryptPayload(pushData, subscription.p256dh, subscription.auth);

    const response = await fetch(subscription.endpoint, {
      method: "POST",
      headers: {
        TTL: "86400",
        // RFC 8030: sin esta cabecera el push service puede agrupar el envío y
        // entregarlo minutos después (observado: 5 min 27 s). `high` pide
        // entrega inmediata.
        Urgency: "high",
        "Content-Type": "application/octet-stream",
        "Content-Encoding": "aes128gcm",
        Authorization: `vapid t=${vapidJwt}; k=${VAPID_PUBLIC_KEY}`,
      },
      body: encrypted,
    });

    const responseText = await response.text();

    console.log(`FCM response: status=${response.status}, body=${responseText.substring(0, 200)}`);

    if (!response.ok) {
      console.error(`Push failed: ${response.status} - ${responseText}`);
      if (response.status === 404 || response.status === 410) {
        return {
          success: false,
          error: `Expired: ${response.status}`,
          status: response.status,
          descartable: true,
        };
      }
      return {
        success: false,
        error: `HTTP ${response.status}: ${responseText}`,
        status: response.status,
        descartable: esDefinitivo(response.status, responseText),
      };
    }

    console.log(`Push SUCCESS: ${response.status}`);
    return { success: true };
  } catch (error) {
    console.error("Error sending push notification:", error);
    return { success: false, error: String(error) };
  }
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  // `verify_jwt = true` (config.toml) garantiza que la firma del token es
  // válida, pero NO que el llamador sea una persona: la anon key también es un
  // JWT firmado y es pública (viaja en el bundle del frontend). Sin esta
  // comprobación, cualquiera podría enviar notificaciones arbitrarias con la
  // marca del ITSM. Solo se acepta un usuario autenticado o el backend.
  const rol = rolDelToken(req);
  if (rol !== "authenticated" && rol !== "service_role") {
    console.warn(`[push] Rechazado: rol=${rol ?? "sin token"}`);
    return new Response(JSON.stringify({ error: "No autorizado" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const payload: PushPayload = await req.json();

    const VAPID_PRIVATE_KEY_B64 = Deno.env.get("VAPID_PRIVATE_KEY_B64");
    // No se registra la longitud ni el contenido del secreto.
    console.log("VAPID configurada:", !!VAPID_PRIVATE_KEY_B64);

    if (!VAPID_PRIVATE_KEY_B64) {
      return new Response(JSON.stringify({ error: "VAPID private key not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let userIds: string[] = [];
    if (payload.userId) {
      userIds = [payload.userId];
    } else if (payload.userIds) {
      userIds = payload.userIds.filter(Boolean);
      if (userIds.length === 0) {
        return new Response(JSON.stringify({ success: true, sent: 0, total: 0 }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Sin destinatarios explícitos se envía a todas las suscripciones; ambos
    // caminos comparten el envío y la limpieza para no reportar resultados
    // distintos según cómo se haya llamado.
    const { data: subscriptions, error } =
      userIds.length > 0
        ? await supabase.from("push_subscriptions").select("*").in("user_id", userIds)
        : await supabase.from("push_subscriptions").select("*");

    if (error) {
      console.error("Error fetching subscriptions:", error);
      return new Response(JSON.stringify({ error: "Failed to fetch subscriptions" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const results: ResultadoEnvio[] = [];
    for (const sub of subscriptions || []) {
      const result = await sendPush(sub, payload);
      results.push(result);
    }

    // Limpieza: las suscripciones que el proveedor rechaza de forma definitiva
    // se borran para que el total refleje dispositivos reales.
    const inservibles = (subscriptions || [])
      .filter((_, i) => results[i]?.descartable)
      .map((sub) => sub.id);
    let depuradas = 0;
    if (inservibles.length > 0) {
      const { error: errorLimpieza, count } = await supabase
        .from("push_subscriptions")
        .delete({ count: "exact" })
        .in("id", inservibles);
      if (errorLimpieza) {
        console.error("No se pudieron borrar suscripciones inservibles:", errorLimpieza.message);
      } else {
        depuradas = count ?? inservibles.length;
        console.log(`Suscripciones inservibles eliminadas: ${depuradas}`);
      }
    }

    const successCount = results.filter((r) => r.success).length;
    const hasErrors = results.some((r) => !r.success);
    // H12: no se devuelven los endpoints completos (identifican el dispositivo).
    // Los fallos se agrupan por mensaje para poder diagnosticar.
    const errores = results
      .filter((r) => !r.success && r.error)
      .reduce<Record<string, number>>((acc, r) => {
        const clave = r.error as string;
        acc[clave] = (acc[clave] || 0) + 1;
        return acc;
      }, {});
    return new Response(
      JSON.stringify({
        success: successCount > 0 && !hasErrors,
        sent: successCount,
        total: subscriptions?.length || 0,
        depuradas: depuradas > 0 ? depuradas : undefined,
        failures: hasErrors ? errores : undefined,
      }),
      {
        status: hasErrors && successCount === 0 ? 500 : 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  } catch (error: any) {
    console.error("Error in send-push-notification:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
