/**
 * ai-provider-test — Prueba de conexión de un proveedor de IA desde
 * Configuración → Proveedores IA (botón "Probar" de la UI).
 *
 * Seguridad:
 *  - `verify_jwt = true` + rol de aplicación admin/owner verificado
 *    contra `profiles` en cada solicitud (nunca desde el cuerpo).
 *  - La API key del cuerpo (si el admin la tecleó y aún no guardó) se
 *    usa solo en memoria para esta llamada: jamás se registra ni se
 *    devuelve. Si no viene, se usa la guardada en knowledge_config o
 *    la variable de entorno del proveedor.
 *  - La respuesta es mínima: proveedor, modelo, latencia y una muestra
 *    corta. En caso de fallo, el motivo del proveedor sin la clave.
 */

import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { autorizarLlamada } from "../_shared/edge-auth.ts";
import {
  esRolGestorUsuarios,
  normalizarRolApp,
} from "../_shared/app-role.ts";
import {
  esProveedorIA,
  mensajeSinApiKey,
  probarConexionIA,
  resolverProveedorIA,
} from "../_shared/ai-proveedores.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") || "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function respuestaJson(estatus: number, cuerpo: unknown): Response {
  return new Response(JSON.stringify(cuerpo), {
    status: estatus,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function clienteAdmin() {
  return createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // ── 1. Autenticación + rol admin/owner (profiles, no JWT).
    const autorizacion = await autorizarLlamada(req);
    if (!autorizacion.autorizado) {
      return respuestaJson(401, { ok: false, error: "No autorizado" });
    }
    if (autorizacion.rol === "authenticated") {
      const clienteSesion = createClient(
        Deno.env.get("SUPABASE_URL") ?? "",
        Deno.env.get("SUPABASE_ANON_KEY") ?? "",
        {
          auth: { autoRefreshToken: false, persistSession: false },
          global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
        },
      );
      const { data: perfil } = await clienteSesion
        .from("profiles")
        .select("role")
        .eq("id", autorizacion.userId ?? "")
        .single();
      if (!perfil || !esRolGestorUsuarios(normalizarRolApp(perfil.role))) {
        return respuestaJson(403, {
          ok: false,
          error: "Solo admin u owner pueden probar proveedores de IA.",
        });
      }
    }
    // service_role: llamador interno del backend, autorizado por el gateway.

    // ── 2. Validación del cuerpo (proveedor obligatorio y conocido).
    let cuerpo: Record<string, unknown>;
    try {
      cuerpo = (await req.json()) as Record<string, unknown>;
    } catch (_error) {
      return respuestaJson(400, { ok: false, error: "Solicitud inválida: se espera JSON." });
    }
    const proveedor = cuerpo.proveedor;
    if (!esProveedorIA(proveedor)) {
      return respuestaJson(400, {
        ok: false,
        error: "Proveedor inválido: usa openai, anthropic u openrouter.",
      });
    }
    const modelo = typeof cuerpo.modelo === "string" ? cuerpo.modelo.trim().slice(0, 200) : "";
    const apiKeyDigitada =
      typeof cuerpo.apiKey === "string" ? cuerpo.apiKey.trim().slice(0, 500) : "";
    const baseUrlDigitada =
      typeof cuerpo.baseUrl === "string" ? cuerpo.baseUrl.trim().slice(0, 500) : "";

    // ── 3. Config efectiva: lo guardado, con lo tecleado encima si vino.
    const supabaseAdmin = clienteAdmin();
    const { data: filas } = await supabaseAdmin.from("knowledge_config").select("clave, valor");
    const mapa: Record<string, string> = {};
    for (const fila of (filas ?? []) as Array<{ clave: string; valor: string }>) {
      mapa[fila.clave] = fila.valor;
    }
    mapa["ia_proveedor_activo"] = proveedor;
    if (modelo) mapa[`ia_modelo_${proveedor}`] = modelo;
    if (baseUrlDigitada) mapa[`ia_base_url_${proveedor}`] = baseUrlDigitada;
    if (apiKeyDigitada) mapa[`ia_api_key_${proveedor}`] = apiKeyDigitada;

    const cfg = resolverProveedorIA(mapa, "asistente");
    if (!cfg.apiKey) {
      return respuestaJson(400, {
        ok: false,
        proveedor: cfg.proveedor,
        modelo: cfg.modelo,
        error: mensajeSinApiKey(cfg.proveedor),
      });
    }

    // ── 4. Prueba mínima contra el proveedor (sin WAL de secretos).
    const t0 = Date.now();
    const resultado = await probarConexionIA(cfg);
    const latenciaMs = Date.now() - t0;

    if (!resultado.ok) {
      return respuestaJson(200, {
        ok: false,
        proveedor: cfg.proveedor,
        modelo: cfg.modelo,
        latencia_ms: latenciaMs,
        status_proveedor: resultado.status ?? null,
        error: resultado.motivo,
      });
    }

    return respuestaJson(200, {
      ok: true,
      proveedor: cfg.proveedor,
      modelo: cfg.modelo,
      latencia_ms: latenciaMs,
      muestra: resultado.muestra,
    });
  } catch (error) {
    console.error("ai-provider-test: error no controlado:", error);
    return respuestaJson(500, { ok: false, error: "Error interno del servidor." });
  }
});
