-- ============================================================================
-- Configuración de correos de tickets: banda independiente para el aviso
-- interno al agente asignado (Edge Function notify-ticket-assignment).
--
-- La bandera existente `envio_asignacion` controla el correo al CLIENTE cuando
-- su ticket es asignado. Esta nueva bandera controla el correo al AGENTE que
-- recibe el ticket (asignación o reasignación).
--
-- Semilla: habilitada por defecto para conservar el comportamiento actual.
-- Idempotente y reversible:
--   ALTER TABLE public.ticket_email_settings DROP COLUMN envio_asignacion_agente;
-- ============================================================================

ALTER TABLE public.ticket_email_settings
  ADD COLUMN IF NOT EXISTS envio_asignacion_agente boolean NOT NULL DEFAULT true;

COMMENT ON TABLE public.ticket_email_settings IS
  'Banderas de envío de correos de tickets: recepción, respuesta, asignación al cliente, asignación al agente y cierre. Solo admin/owner las modifica.';
COMMENT ON COLUMN public.ticket_email_settings.envio_asignacion_agente IS
  'Envía el correo interno al agente cuando se le asigna o reasigna un ticket.';

NOTIFY pgrst, 'reload schema';
