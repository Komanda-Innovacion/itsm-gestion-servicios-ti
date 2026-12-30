/**
 * Telemetría de las Edge Functions (OpenTelemetry).
 *
 * Las Edge Functions corren en Deno y no comparten el SDK del navegador, así
 * que aquí se hace una instrumentación equivalente y ligera:
 *  1. Mide la duración de la operación.
 *  2. Deixa un log estructurado con la latencia.
 *  3. Si supera el umbral, persiste el evento en `slow_requests` (tabla que
 *     también usa el navegador) para que aparezca en el dashboard de
 *     monitoreo del rol `owner`.
 *
 * La escritura usa `service_role` porque el llamador puede ser anónimo
 * (cron, webhooks de correo) y, en ese caso, no hay `user_id` que atribuir.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

/** Umbral por defecto (ms) para considerar lenta una Edge Function. */
export const UMBRAL_LENTO_EDGE_MS = 2000;

export interface OpcionesTelemetriaEdge {
  /** Nombre de la operación, por ejemplo `ai-chat`. */
  nombre: string;
  /** Umbral específico de esta función (ms). */
  umbralMs?: number;
  /** Atributos extra que se guardan junto al evento. */
  atributos?: Record<string, unknown>;
}

/**
 * Extrae el `sub` (id de usuario) del JWT presentado, si lo hay.
 *
 * Se ignoran los tokens de `service_role`: su `sub` no corresponde a una fila
 * de `profiles` y rompería la llave foránea de `slow_requests.user_id`.
 */
function usuarioDelToken(req: Request): string | null {
  const cabecera = req.headers.get("Authorization") ?? "";
  const token = cabecera.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;

  const partes = token.split(".");
  if (partes.length !== 3) return null;

  try {
    const base64 = partes[1].replace(/-/g, "+").replace(/_/g, "/");
    const relleno = "=".repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(
      new TextDecoder().decode(Uint8Array.from(atob(base64 + relleno), (c) => c.charCodeAt(0))),
    );
    if (payload?.role === "service_role") return null;
    return typeof payload?.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

/**
 * Persiste el evento lento. Es fire-and-forget: si falla, la telemetría no
 * debe alterar la respuesta de la función.
 */
async function persistirEventoLento(
  req: Request,
  opciones: OpcionesTelemetriaEdge,
  duracionMs: number,
  estado: number,
): Promise<void> {
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const clave = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !clave) return;

    const cliente = createClient(url, clave, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // El id del token sólo se usa si corresponde a un perfil real: la columna
    // `user_id` tiene llave foránea a `public.profiles(id)`.
    let userId: string | null = null;
    const candidato = usuarioDelToken(req);
    if (candidato) {
      const { data: perfil } = await cliente
        .from("profiles")
        .select("id")
        .eq("id", candidato)
        .maybeSingle();
      userId = perfil?.id ?? null;
    }

    const { error } = await cliente.from("slow_requests").insert({
      operation: `edge:${opciones.nombre}`,
      source: "edge_function",
      http_method: req.method,
      http_url: new URL(req.url).pathname,
      http_status_code: estado,
      duration_ms: Math.round(duracionMs),
      threshold_ms: opciones.umbralMs ?? UMBRAL_LENTO_EDGE_MS,
      user_id: userId,
      route: new URL(req.url).pathname,
      user_agent: req.headers.get("user-agent"),
      attributes: opciones.atributos ?? null,
    });

    if (error) {
      console.error("[telemetria] no se pudo guardar el evento lento:", error.message);
    }
  } catch (error) {
    console.error("[telemetria] error al guardar el evento lento:", error);
  }
}

/**
 * Envuelve el manejador de una Edge Function para medirla y registrar las
 * ejecuciones lentas.
 */
export async function conTelemetriaEdge(
  req: Request,
  opciones: OpcionesTelemetriaEdge,
  operacion: () => Promise<Response>,
): Promise<Response> {
  const inicio = Date.now();
  let respuesta: Response;

  try {
    respuesta = await operacion();
  } catch (error) {
    const duracionMs = Date.now() - inicio;
    console.error(
      JSON.stringify({
        evento: "edge_function_error",
        operacion: opciones.nombre,
        duracion_ms: duracionMs,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    await persistirEventoLento(req, opciones, duracionMs, 500);
    throw error;
  }

  const duracionMs = Date.now() - inicio;
  const umbral = opciones.umbralMs ?? UMBRAL_LENTO_EDGE_MS;

  console.log(
    JSON.stringify({
      evento: "edge_function",
      operacion: opciones.nombre,
      duracion_ms: duracionMs,
      estado: respuesta.status,
      lento: duracionMs >= umbral,
    }),
  );

  if (duracionMs >= umbral) {
    await persistirEventoLento(req, opciones, duracionMs, respuesta.status);
  }

  return respuesta;
}
