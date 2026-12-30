/**
 * Lectura del rol declarado en un JWT.
 *
 * No verifica la firma: eso lo hace el gateway de Supabase al exigir
 * `verify_jwt = true`. Si esa garantía no existiera, este decodificado no sería
 * suficiente por sí solo.
 *
 * Vive en un módulo sin dependencias externas para poder probarlo con Vitest
 * (las Edge Functions se ejecutan en Deno, el resto del proyecto en Node).
 */

export type RolLlamador = "service_role" | "authenticated" | "anon" | null;

const ROLES_CONOCIDOS = new Set(["service_role", "authenticated", "anon"]);

/** Rol declarado en el JWT presentado, o null si no hay token con forma válida. */
export function rolDelToken(req: Request): RolLlamador {
  const cabecera = req.headers.get("Authorization") ?? "";
  const token = cabecera.replace(/^Bearer\s+/i, "").trim();
  return rolDelJwt(token);
}

export function rolDelJwt(token: string): RolLlamador {
  if (!token) return null;

  const partes = token.split(".");
  if (partes.length !== 3) return null;

  try {
    const base64 = partes[1].replace(/-/g, "+").replace(/_/g, "/");
    const relleno = "=".repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(
      new TextDecoder().decode(Uint8Array.from(atob(base64 + relleno), (c) => c.charCodeAt(0))),
    );
    const rol = payload?.role;
    return typeof rol === "string" && ROLES_CONOCIDOS.has(rol) ? (rol as RolLlamador) : null;
  } catch {
    return null;
  }
}
