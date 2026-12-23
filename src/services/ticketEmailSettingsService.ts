import { supabase } from "@/integrations/supabase/client";

/**
 * Configuración de envío de correos de tickets.
 *
 * Es la contraparte en el navegador de
 * `supabase/functions/_shared/ticket-email-settings.ts`: laEdge Function
 * `send-ticket-email` aplica el mismo control del lado servidor (que es el
 * autoritativo) y ambas deben coincidir.
 */
export type CategoriaCorreoTicket = "recepcion" | "respuesta" | "cierre";

export const CATEGORIAS_CORREO_TICKET: readonly CategoriaCorreoTicket[] = [
  "recepcion",
  "respuesta",
  "cierre",
];

export interface ConfiguracionCorreosTicket {
  envio_recepcion: boolean;
  envio_respuesta: boolean;
  envio_cierre: boolean;
  actualizado_en?: string | null;
  actualizado_por?: string | null;
}

/**
 * Estado por defecto cuando la configuración aún no está disponible.
 * Coincide con la semilla de la migración: los tres envíos habilitados.
 */
export const CONFIGURACION_CORREOS_TICKET_POR_DEFECTO: ConfiguracionCorreosTicket = {
  envio_recepcion: true,
  envio_respuesta: true,
  envio_cierre: true,
};

/**
 * Traduce el `type` de la Edge Function `send-ticket-email` a su categoría:
 * - `ticket_created` → recepción (acuse de creación).
 * - `comment_added`, `status_changed`, `ticket_assigned` → respuesta.
 * - `ticket_closed` → cierre (lleva la encuesta de satisfacción).
 *
 * Un tipo desconocido devuelve null: no corresponde a un correo de ticket
 * y por tanto no se filtra.
 */
export function categoriaDeTipoCorreo(
  type: string | undefined | null,
): CategoriaCorreoTicket | null {
  switch (type) {
    case "ticket_created":
      return "recepcion";
    case "comment_added":
    case "status_changed":
    case "ticket_assigned":
      return "respuesta";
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
  // Fail-open: sin configuración legible se permite el envío. La ausencia de
  // configuración no debe silenciar al cliente.
  if (!configuracion) return true;
  if (categoria === "recepcion") return configuracion.envio_recepcion !== false;
  if (categoria === "respuesta") return configuracion.envio_respuesta !== false;
  return configuracion.envio_cierre !== false;
}

export const ticketEmailSettingsService = {
  /**
   * Lee la configuración global. Si la fila no existe (migración sin
   * aplicar o tabla vacía) se devuelven los valores por defecto: los tres
   * envíos habilitados.
   */
  async obtener(): Promise<ConfiguracionCorreosTicket> {
    const { data, error } = await supabase
      .from("ticket_email_settings")
      .select("envio_recepcion, envio_respuesta, envio_cierre, actualizado_en, actualizado_por")
      .eq("id", 1)
      .maybeSingle();

    if (error) throw error;
    if (!data) return { ...CONFIGURACION_CORREOS_TICKET_POR_DEFECTO };

    return {
      envio_recepcion: data.envio_recepcion !== false,
      envio_respuesta: data.envio_respuesta !== false,
      envio_cierre: data.envio_cierre !== false,
      actualizado_en: data.actualizado_en ?? null,
      actualizado_por: data.actualizado_por ?? null,
    };
  },

  /**
   * Guarda las tres banderas. La RLS solo permite esta escritura a
   * admin/owner (public.is_admin()).
   */
  async guardar(
    valores: Pick<
      ConfiguracionCorreosTicket,
      "envio_recepcion" | "envio_respuesta" | "envio_cierre"
    >,
    actualizadoPor: string | null,
  ): Promise<void> {
    const { error } = await supabase.from("ticket_email_settings").upsert(
      {
        id: 1,
        envio_recepcion: valores.envio_recepcion,
        envio_respuesta: valores.envio_respuesta,
        envio_cierre: valores.envio_cierre,
        actualizado_por: actualizadoPor,
        actualizado_en: new Date().toISOString(),
      },
      { onConflict: "id" },
    );

    if (error) throw error;
  },
};
