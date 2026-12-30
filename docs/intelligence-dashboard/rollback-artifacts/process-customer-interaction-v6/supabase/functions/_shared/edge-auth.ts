import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { rolDelToken, type RolLlamador } from "./jwt-role.ts";

/**
 * Autorización para Edge Functions invocadas desde la app o desde el backend.
 *
 * Contexto: `verify_jwt = true` solo garantiza que la firma del token es
 * válida, no que el llamador sea una persona. La anon key también es un JWT
 * firmado y es pública (viaja en el bundle del frontend), así que por sí sola
 * no protege nada: hay que mirar el rol.
 *
 * El payload se decodifica sin verificar la firma a propósito: el gateway ya la
 * verificó al exigir `verify_jwt = true`. Para el rol `authenticated` además se
 * valida el usuario contra Supabase Auth, de modo que un token revocado o de
 * una sesión cerrada no sirve.
 */

export interface ResultadoAutorizacion {
  autorizado: boolean;
  rol: RolLlamador;
  userId?: string;
}

/**
 * Autoriza la llamada. Acepta al backend (`service_role`) o a un usuario con
 * sesión válida. Rechaza la anon key: es pública y equivale a "cualquiera".
 */
export async function autorizarLlamada(
  req: Request,
  opciones: { permitirAnon?: boolean } = {},
): Promise<ResultadoAutorizacion> {
  const rol = rolDelToken(req);

  if (rol === "service_role") {
    return { autorizado: true, rol };
  }

  if (rol === "anon") {
    return { autorizado: opciones.permitirAnon === true, rol };
  }

  if (rol !== "authenticated") {
    return { autorizado: false, rol };
  }

  // `getUser()` consulta Auth con el token del llamador: detecta tokens
  // revocados o de sesiones cerradas, que el decodificado no vería.
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !anonKey) {
    // Fallo de configuración, no de permisos: se distingue para no diagnosticar
    // un 401 como "token inválido" cuando en realidad falta una variable.
    throw new Error("Falta SUPABASE_URL o SUPABASE_ANON_KEY en el entorno");
  }
  const cliente = createClienteConToken(supabaseUrl, anonKey, req);

  const { data, error } = await cliente.auth.getUser();
  if (error || !data?.user) {
    return { autorizado: false, rol };
  }

  return { autorizado: true, rol, userId: data.user.id };
}

function createClienteConToken(url: string, anonKey: string, req: Request) {
  return createClient(url, anonKey, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    auth: { persistSession: false },
  });
}

/** Respuesta estándar de rechazo, sin filtrar detalles del motivo. */
export function respuestaNoAutorizado(corsHeaders: Record<string, string>): Response {
  return new Response(JSON.stringify({ error: "No autorizado" }), {
    status: 401,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
