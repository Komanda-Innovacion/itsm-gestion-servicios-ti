/**
 * Traducción de errores de Postgres al mensaje que ve el usuario en la
 * pantalla de Pólizas de servicio.
 *
 * Sin esto, cualquier fallo de guardado terminaba en un toast genérico
 * ("Error al guardar la póliza") y el usuario no tenía forma de saber la
 * causa real: por ejemplo, que la sucursal ya tenía una póliza activa que se
 * solapaba en fechas.
 */

/** Traduce el error crudo de Postgres a un mensaje accionable. */
export function describirErrorPoliza(error: unknown, accion: "guardar" | "eliminar"): string {
  const raw = error instanceof Error ? error.message : String(error);

  // Restricción EXCLUDE: una sola póliza ACTIVA por sucursal y rango de fechas.
  if (raw.includes("unique_active_policy_per_branch")) {
    return "Esta sucursal ya tiene una póliza activa en ese periodo. Edítala o márcala como vencida antes de crear otra.";
  }
  if (raw.includes("service_policies_branch_id_fkey")) {
    return "La sucursal seleccionada no existe. Recarga la página e inténtalo de nuevo.";
  }
  if (raw.includes("service_policies_policy_plan_id_fkey")) {
    return "El plan de póliza seleccionado ya no existe. Recarga la página e inténtalo de nuevo.";
  }
  if (raw.includes("violates row-level security") || raw.includes("permission denied")) {
    return "No tienes permisos para modificar pólizas. Se requiere un rol de administrador.";
  }
  if (raw.includes("PGRST116")) {
    return "No se pudo leer la póliza guardada. Revisa que el plan esté activo e inténtalo de nuevo.";
  }
  if (raw.includes("Failed to fetch") || raw.includes("NetworkError")) {
    return "Sin conexión con el servidor. Verifica tu red e inténtalo de nuevo.";
  }

  return accion === "guardar"
    ? "Error al guardar la póliza. Revisa los datos e inténtalo de nuevo."
    : "Error al eliminar la póliza. Inténtalo de nuevo.";
}

/** Mensaje para el error de carga del listado de pólizas. */
export function describirErrorCargaPolizas(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);

  if (raw.includes("violates row-level security") || raw.includes("permission denied")) {
    return "No tienes permisos para consultar las pólizas. Se requiere un rol de administrador.";
  }
  if (raw.includes("Failed to fetch") || raw.includes("NetworkError")) {
    return "Sin conexión con el servidor. Verifica tu red e inténtalo de nuevo.";
  }
  return "No se pudieron cargar las pólizas. Inténtalo de nuevo.";
}
