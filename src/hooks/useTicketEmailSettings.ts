import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CONFIGURACION_CORREOS_TICKET_POR_DEFECTO,
  categoriaDeTipoCorreo,
  estaHabilitadoEnvioCorreo,
  ticketEmailSettingsService,
  type CategoriaCorreoTicket,
  type ConfiguracionCorreosTicket,
} from "@/services/ticketEmailSettingsService";

export const TICKET_EMAIL_SETTINGS_QUERY_KEY = ["ticket-email-settings"] as const;

/**
 * Estado global de la configuración de correos de tickets.
 *
 * Mientras carga o si la lectura falla se devuelven los valores por
 * defecto (los tres envíos habilitados): ante la duda no se deja de
 * notificar al cliente. La Edge Function `send-ticket-email` aplica
 * además el control del lado servidor, que es el autoritativo.
 */
export function useTicketEmailSettings() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: TICKET_EMAIL_SETTINGS_QUERY_KEY,
    queryFn: () => ticketEmailSettingsService.obtener(),
    staleTime: 60 * 1000,
    retry: 1,
  });

  const configuracion = useMemo<ConfiguracionCorreosTicket>(
    () => data ?? { ...CONFIGURACION_CORREOS_TICKET_POR_DEFECTO },
    [data],
  );

  const estaActivo = useCallback(
    (categoria: CategoriaCorreoTicket) => estaHabilitadoEnvioCorreo(configuracion, categoria),
    [configuracion],
  );

  /** ¿Se puede enviar un correo de este `type` de `send-ticket-email`? */
  const permiteTipo = useCallback(
    (type: string | undefined | null) => {
      const categoria = categoriaDeTipoCorreo(type);
      if (!categoria) return true;
      return estaActivo(categoria);
    },
    [estaActivo],
  );

  return {
    configuracion,
    cargando: isLoading,
    error: isError,
    estaActivo,
    permiteTipo,
    refetch,
  };
}
