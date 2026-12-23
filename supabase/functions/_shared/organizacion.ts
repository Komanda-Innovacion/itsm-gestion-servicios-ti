// Identidad organizacional para las Edge Functions.
//
// El nombre de la organización se configura en la app (Configuración del
// sistema → Identidad de la plataforma) y vive en `platform_identity`. Las
// plantillas de correo lo necesitan para no imprimir el literal de relleno
// "la organización".
//
// Decisión: la lectura es SERVER-SIDE y no un parámetro del cliente. Así:
//  - `receive-ticket-email` (webhook de Resend, sin sesión de usuario) también
//    obtiene el nombre configurado.
//  - Cada cambio guardado en la configuración se refleja en los correos
//    siguientes sin tocar código ni recargar el frontend.
//
// El módulo no toca Deno.* a nivel de módulo (la lectura de variables de
// entorno es perezosa) para que siga siendo importable desde Node en los
// tests unitarios.

type EnvLike = { env?: { get(name: string): string | undefined } };

function readEnv(name: string): string | undefined {
  try {
    const deno = (globalThis as unknown as { Deno?: EnvLike }).Deno;
    return deno?.env?.get(name);
  } catch {
    return undefined;
  }
}

/**
 * Nombre usado cuando la organización no está configurada o no se pudo leer.
 * Es el mismo texto que la migración inserta por defecto, para que un fallo de
 * red no cambie el aspecto del correo.
 */
export const NOMBRE_ORGANIZACION_POR_DEFECTO = "la organización";

/**
 * Normaliza el nombre-configurado: recorta, colapsa espacios y limita la
 * longitud. La columna de BD admite hasta 100 caracteres, pero el nombre
 * aparece en el encabezado del correo (tipografía en mayúsculas): un texto
 * desmedido rompe la maqueta.
 */
export function normalizarNombreOrganizacion(valor: string | null | undefined): string {
  const limpio = String(valor ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (!limpio) return NOMBRE_ORGANIZACION_POR_DEFECTO;
  return limpio.length > 100 ? limpio.slice(0, 100).trim() : limpio;
}

/**
 * Cache en memoria del nombre de la organización.
 *
 * Las funciones edge son instancias efímeras que atienden varias peticiones:
 * sin cache, cada envío de correo abriría una consulta a la BD. La cache se
 * invalida por TTL corto para que un cambio de nombre se refleje en los
 * correos siguientes sin esperar un redeploy.
 */
const TTL_CACHE_MS = 60_000;
let cache: { valor: string; expires: number } | null = null;

/** Invalida la cache (usado por los tests). */
export function invalidarCacheOrganizacion(): void {
  cache = null;
}

/**
 * Lee el nombre de la organización desde `platform_identity`.
 *
 * Nunca lanza: un fallo al leer la configuración no debe impedir el envío de
 * un correo. En ese caso se devuelve el nombre por defecto.
 */
export async function leerNombreOrganizacion(): Promise<string> {
  const ahora = Date.now();
  if (cache && cache.expires > ahora) return cache.valor;

  const url = readEnv("SUPABASE_URL");
  // La anon key basta: `platform_identity` tiene GRANT SELECT a anon y una
  // policy de lectura pública (el nombre de la organización no es un dato
  // por tenant). Se prefiere al service role por menor privilegio.
  const key = readEnv("SUPABASE_ANON_KEY") || readEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return NOMBRE_ORGANIZACION_POR_DEFECTO;

  try {
    const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2.49.4");
    const supabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data, error } = await supabase
      .from("platform_identity")
      .select("nombre_organizacion")
      .eq("id", true)
      .maybeSingle();

    if (error) {
      console.warn("[organizacion] No se pudo leer platform_identity:", error.message);
      return NOMBRE_ORGANIZACION_POR_DEFECTO;
    }

    const valor = normalizarNombreOrganizacion(
      (data as { nombre_organizacion?: string | null } | null)?.nombre_organizacion,
    );
    cache = { valor, expires: ahora + TTL_CACHE_MS };
    return valor;
  } catch (error) {
    console.warn("[organizacion] Fallo al resolver la identidad:", error);
    return NOMBRE_ORGANIZACION_POR_DEFECTO;
  }
}

/**
 * Variante síncrona para las plantillas: recibe el nombre ya resuelto por la
 * función que arma el correo y, si no se pasó, usa el valor por defecto.
 *
 * Se mantiene la resolución en la función edge (async) y el formateo en la
 * plantilla (síncrono) para que `ticket-email.ts` siga siendo importable desde
 * Node sin esperar I/O.
 */
export function nombreOrganizacion(override?: string | null): string {
  const limpio = String(override ?? "").trim();
  return limpio ? normalizarNombreOrganizacion(limpio) : NOMBRE_ORGANIZACION_POR_DEFECTO;
}
