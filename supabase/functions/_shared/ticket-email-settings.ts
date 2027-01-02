/**
 * Política de envío de correos de tickets.
 *
 * Vive en `_shared` para que la Edge Function `send-ticket-email` (Deno) y
 * las pruebas de Vitest usen exactamente la misma lógica: qué `type` de
 * correo corresponde a qué categoría (recepción / respuesta / asignación /
 * cierre) y qué bandera de `public.ticket_email_settings` lo habilita.
 *
 * No toca `Deno.*` a nivel de módulo: la lectura de variables de entorno y
 * de la base de datos se hace en la Edge Function, no aquí.
 */

export type CategoriaCorreoTicket =
  | "recepcion"
  | "respuesta"
  | "asignacion"
  | "asignacion_agente"
  | "cierre";

export const CATEGORIAS_CORREO_TICKET: readonly CategoriaCorreoTicket[] = [
  "recepcion",
  "respuesta",
  "asignacion",
  "asignacion_agente",
  "cierre",
];

export interface ConfiguracionCorreosTicket {
  envio_recepcion: boolean;
  envio_respuesta: boolean;
  envio_asignacion: boolean;
  envio_asignacion_agente: boolean;
  envio_cierre: boolean;
}

/** Estado por defecto cuando la configuración aún no está disponible. */
export const CONFIGURACION_CORREOS_TICKET_POR_DEFECTO: ConfiguracionCorreosTicket = {
  envio_recepcion: true,
  envio_respuesta: true,
  envio_asignacion: true,
  envio_asignacion_agente: true,
  envio_cierre: true,
};

/**
 * Traduce el `type` de la Edge Function `send-ticket-email` a su categoría.
 *
 * - `ticket_created` → recepción (acuse de creación).
 * - `comment_added`, `status_changed` → respuesta (avance del ticket).
 * - `ticket_assigned` → asignación (aviso al cliente cuando un agente asigna
 *   o reasigna el ticket).
 * - `agent_ticket_assigned` → asignación al agente (aviso interno al agente
 *   que recibe el ticket).
 * - `ticket_closed` → cierre (incluye la encuesta de satisfacción).
 *
 * Un tipo desconocido (p. ej. `transfer_notification`) no corresponde a
 * ninguna categoría: devuelve null y no se filtra.
 */
export function categoriaDeTipoCorreo(
  type: string | undefined | null,
): CategoriaCorreoTicket | null {
  switch (type) {
    case "ticket_created":
      return "recepcion";
    case "comment_added":
    case "status_changed":
      return "respuesta";
    case "ticket_assigned":
      return "asignacion";
    case "agent_ticket_assigned":
      return "asignacion_agente";
    case "ticket_closed":
      return "cierre";
    default:
      return null;
  }
}

/** ¿Está habilitada la categoría dentro de la configuración leída? */
export function estaHabilitadoEnvioCorreo(
  configuracion: ConfiguracionCorreosTicket | null | undefined,
  categoria: CategoriaCorreoTicket,
): boolean {
  // Fail-open: sin configuración legible se permite el envío (el valor
  // por defecto del sistema es enviar). La ausencia de configuración no
  // debe silenciar al cliente.
  if (!configuracion) return true;
  if (categoria === "recepcion") return configuracion.envio_recepcion !== false;
  if (categoria === "respuesta") return configuracion.envio_respuesta !== false;
  if (categoria === "asignacion") return configuracion.envio_asignacion !== false;
  if (categoria === "asignacion_agente") {
    return configuracion.envio_asignacion_agente !== false;
  }
  return configuracion.envio_cierre !== false;
}

/**
 * ¿Se puede enviar un correo de este `type`? Los tipos sin categoría
 * (correos que no son de tickets) siempre se permiten.
 */
export function permiteEnvioCorreo(
  configuracion: ConfiguracionCorreosTicket | null | undefined,
  type: string | undefined | null,
): boolean {
  const categoria = categoriaDeTipoCorreo(type);
  if (!categoria) return true;
  return estaHabilitadoEnvioCorreo(configuracion, categoria);
}
