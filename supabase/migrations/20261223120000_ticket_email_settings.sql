-- ============================================================================
-- Configuración de envío de correos de tickets (recepción, respuesta, cierre)
--
-- Qué hace:
--   * Crea public.ticket_email_settings con una única fila (id = 1) y tres
--     banderas: envio_recepcion, envio_respuesta y envio_cierre.
--   * Semilla: los tres nacen habilitados, que es el comportamiento actual
--     del sistema (no se pierde ningún correo al aplicar la migración).
--   * RLS: lectura para cualquier usuario autenticado (la app y la Edge
--     Function necesitan conocer el estado antes de enviar);
--     INSERT/UPDATE solo para admin/owner vía public.is_admin().
--   * Sin DELETE: la fila es singleton y siempre existe.
--
-- Alcance global (una sola instancia del sistema, igual que
-- platform_identity y module_settings): no hay columna de organización/tenant.
--
-- Idempotente: CREATE TABLE IF NOT EXISTS + INSERT ... ON CONFLICT
-- DO NOTHING + DROP POLICY IF EXISTS antes de cada CREATE POLICY.
--
-- Revertir: DROP TABLE public.ticket_email_settings;
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.ticket_email_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  envio_recepcion boolean NOT NULL DEFAULT true,
  envio_respuesta boolean NOT NULL DEFAULT true,
  envio_cierre boolean NOT NULL DEFAULT true,
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_por uuid REFERENCES public.profiles (id) ON DELETE SET NULL
);

COMMENT ON TABLE public.ticket_email_settings IS
  'Banderas de envío de correos de tickets: recepción, respuesta y cierre. Solo admin/owner las modifica.';
COMMENT ON COLUMN public.ticket_email_settings.envio_recepcion IS
  'Envía el correo de acuse de recepción al crear un ticket.';
COMMENT ON COLUMN public.ticket_email_settings.envio_respuesta IS
  'Envía correos de respuesta al cliente: comentarios, cambios de estado y asignación.';
COMMENT ON COLUMN public.ticket_email_settings.envio_cierre IS
  'Envía el correo de cierre del ticket (incluye la encuesta de satisfacción).';

-- Semilla: los tres envíos nacen habilitados (comportamiento vigente).
INSERT INTO public.ticket_email_settings
  (id, envio_recepcion, envio_respuesta, envio_cierre)
VALUES (1, true, true, true)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.ticket_email_settings ENABLE ROW LEVEL SECURITY;

-- Privilegios: sin acceso anónimo y sin DELETE para authenticated.
REVOKE ALL ON public.ticket_email_settings FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.ticket_email_settings TO authenticated;

-- La Edge Function (service_role) lee la tabla para decidir si envía.
GRANT SELECT ON public.ticket_email_settings TO service_role;

-- Lectura: cualquier usuario autenticado necesita el estado para evitar
-- preparar un correo que la configuración tiene desactivado.
-- Los nombres se mantienen cortos: Postgres trunca a 63 caracteres.
DROP POLICY IF EXISTS "Correos de tickets: lectura para autenticados"
  ON public.ticket_email_settings;
CREATE POLICY "Correos de tickets: lectura para autenticados"
  ON public.ticket_email_settings FOR SELECT
  TO authenticated
  USING (true);

-- Alta (upsert defensivo si faltara la fila): solo admin/owner.
DROP POLICY IF EXISTS "Correos de tickets: solo admin crea"
  ON public.ticket_email_settings;
CREATE POLICY "Correos de tickets: solo admin crea"
  ON public.ticket_email_settings FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

-- Cambio de estado: solo admin/owner (is_admin cubre ambos roles).
DROP POLICY IF EXISTS "Correos de tickets: solo admin gestiona"
  ON public.ticket_email_settings;
CREATE POLICY "Correos de tickets: solo admin gestiona"
  ON public.ticket_email_settings FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

NOTIFY pgrst, 'reload schema';
