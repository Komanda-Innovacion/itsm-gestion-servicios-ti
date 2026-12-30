-- ============================================================================
-- Correo de asignación de tickets configurable por separado
--
-- Qué hace:
--   * Agrega la bandera envio_asignacion a public.ticket_email_settings para
--     activar o desactivar por separado el correo que recibe el cliente
--     cuando un agente asigna o reasigna un ticket.
--   * Semilla: nace habilitada (comportamiento vigente: el correo de
--     asignación ya se enviaba como parte de la categoría respuesta).
--   * Ajusta los comentarios de la tabla para reflejar las cuatro categorías:
--     recepción, respuesta, asignación y cierre.
--
-- Idempotente: ADD COLUMN IF NOT EXISTS y COMMENT ON.
-- Revertir:
--   ALTER TABLE public.ticket_email_settings DROP COLUMN IF EXISTS envio_asignacion;
-- ============================================================================

ALTER TABLE public.ticket_email_settings
  ADD COLUMN IF NOT EXISTS envio_asignacion boolean NOT NULL DEFAULT true;

COMMENT ON TABLE public.ticket_email_settings IS
  'Banderas de envío de correos de tickets: recepción, respuesta, asignación y cierre. Solo admin/owner las modifica.';
COMMENT ON COLUMN public.ticket_email_settings.envio_respuesta IS
  'Envía correos de respuesta al cliente: comentarios y cambios de estado.';
COMMENT ON COLUMN public.ticket_email_settings.envio_asignacion IS
  'Envía el correo al cliente cuando un agente asigna o reasigna el ticket.';

NOTIFY pgrst, 'reload schema';
