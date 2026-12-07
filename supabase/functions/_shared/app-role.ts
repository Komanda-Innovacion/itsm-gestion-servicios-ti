/**
 * Validación del rol de aplicación (profiles.role) para Edge Functions.
 *
 * El rol de app NO viaja en el JWT: se resuelve consultando `public.profiles`
 * con el identificador del usuario autenticado. Este módulo encapsula esa
 * consulta de modo que las funciones exclusivas de owner (AI Playground y
 * demás) no repliquen la lógica por su cuenta.
 *
 * Devuelve un error 403 listo para responder si el llamador no tiene el rol
 * requerido, delegando en el mismo patrón que ya usan admin-create-user y
 * admin-update-user-email.
 */

/** Roles válidos de aplicación (debe reflejar la constraint valid_role). */
export type RolApp = "admin" | "tecnico" | "read_only" | "auditor" | "owner";

/** Normaliza la columna role: cualquier valor inesperado cae en read_only. */
export function normalizarRolApp(rol: unknown): RolApp {
  if (typeof rol !== "string") return "read_only";
  switch (rol) {
    case "admin":
    case "tecnico":
    case "auditor":
    case "owner":
      return rol;
    default:
      return "read_only";
  }
}

export interface ClienteModuloPerfiles {
  /** Consulta profiles filtrando por id (p. ej. un cliente supabase-js con el JWT del llamador). */
  consultaPerfilPorId(userId: string): Promise<{ role: unknown } | null>;
}

export interface DatosEmisor {
  userId: string;
}

export type RespuestaOwner =
  | { permitted: true; rol: RolApp }
  | { permitted: false; reason: string };

/** Extrae el userId (`sub`) verificado a partir de un handler de supabase-js. */
export function userIdDeSesion(sesion: { user?: { id?: string } | null } | null): string | null {
  const id = sesion?.user?.id;
  return typeof id === "string" && id.length > 0 ? id : null;
}

/**
 * Determina si el emisor autenticado puede operar algo exclusivo del rol dado.
 * Avalado por el módulo _shared/jwt-role.ts: solo usuarios `authenticated`
 * merecen la verificación (service_role omite RLS y no debe llegar aquí).
 */
export async function autorizacionPorRol(
  emisor: DatosEmisor,
  cliente: ClienteModuloPerfiles,
  requerido: RolApp,
): Promise<RespuestaOwner> {
  if (!emisor.userId) return { permitted: false, reason: "Sesión no autenticada" };

  const perfil = await cliente.consultaPerfilPorId(emisor.userId);
  if (!perfil) return { permitted: false, reason: "Sin perfil asociado al usuario" };

  const rol = normalizarRolApp(perfil.role);
  if (rol !== requerido) {
    return { permitted: false, reason: `No autorizado: se requiere rol ${requerido}` };
  }
  return { permitted: true, rol };
}

/**
 * Definición única de los roles con capacidad de administrar usuarios
 * (crear usuarios, cambiar email y contraseña vía Edge Functions admin-*).
 * Definición alineada con la matriz de permisos de docs/owner-role.md.
 */
export function esRolGestorUsuarios(rol: unknown): boolean {
  const rolNormalizado = normalizarRolApp(rol);
  return rolNormalizado === "admin" || rolNormalizado === "owner";
}
