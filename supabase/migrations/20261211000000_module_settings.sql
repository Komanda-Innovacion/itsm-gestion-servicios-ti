-- ============================================================================
-- Módulos configurables del sistema (habilitar / deshabilitar desde
-- Configuración por owner/admin)
--
-- Qué hace:
--   * Crea public.module_settings con una fila por módulo configurable y la
--     columna `habilitado` (semilla: todos habilitados).
--   * RLS: lectura para cualquier usuario autenticado (el menú lateral y el
--     guardián de rutas necesitan saber qué módulos están activos);
--     INSERT/UPDATE solo para admin/owner vía public.is_admin().
--   * Sin DELETE: los módulos no se eliminan, se deshabilitan.
--
-- Decisiones:
--   * Los módulos núcleo (panel principal y la propia Configuración) NO
--     tienen fila: no se pueden deshabilitar, para que un administrador
--     nunca se quede sin acceso a la pantalla que los reactiva.
--   * Alcance global (una sola instancia del sistema, igual que
--     platform_identity): no hay columna de organización/tenant.
--   * Idempotente: CREATE TABLE IF NOT EXISTS + INSERT ... ON CONFLICT
--     DO NOTHING + DROP POLICY IF EXISTS antes de cada CREATE POLICY.
--
-- Revertir: DROP TABLE public.module_settings;
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.module_settings (
  module_key text PRIMARY KEY
    CHECK (module_key IN (
      'inventario', 'compras', 'toner', 'facturas', 'mantenimiento',
      'endpoints', 'portal', 'helpdesk', 'asistente-ia', 'minutas',
      'acuerdos', 'reportes', 'trivias', 'servicios', 'boveda',
      'herramientas-owner'
    )),
  habilitado boolean NOT NULL DEFAULT true,
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_por uuid REFERENCES public.profiles (id) ON DELETE SET NULL
);

-- Semilla: todos los módulos nacen habilitados.
INSERT INTO public.module_settings (module_key, habilitado)
VALUES
  ('inventario', true),
  ('compras', true),
  ('toner', true),
  ('facturas', true),
  ('mantenimiento', true),
  ('endpoints', true),
  ('portal', true),
  ('helpdesk', true),
  ('asistente-ia', true),
  ('minutas', true),
  ('acuerdos', true),
  ('reportes', true),
  ('trivias', true),
  ('servicios', true),
  ('boveda', true),
  ('herramientas-owner', true)
ON CONFLICT (module_key) DO NOTHING;

ALTER TABLE public.module_settings ENABLE ROW LEVEL SECURITY;

-- Privilegios: sin acceso anónimo y sin DELETE para authenticated.
REVOKE ALL ON public.module_settings FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.module_settings TO authenticated;

-- Lectura: cualquier usuario autenticado necesita el estado de los módulos
-- para ocultar entradas del menú y bloquear rutas deshabilitadas. Los datos
-- no son sensibles (solo clave + bandera).
DROP POLICY IF EXISTS "Los módulos son de lectura para autenticados"
  ON public.module_settings;
CREATE POLICY "Los módulos son de lectura para autenticados"
  ON public.module_settings FOR SELECT
  TO authenticated
  USING (true);

-- Alta (upsert defensivo si faltara una fila): solo admin/owner.
DROP POLICY IF EXISTS "Solo administradores crean módulos"
  ON public.module_settings;
CREATE POLICY "Solo administradores crean módulos"
  ON public.module_settings FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

-- Cambio de estado: solo admin/owner (is_admin cubre ambos roles).
DROP POLICY IF EXISTS "Solo administradores gestionan los módulos"
  ON public.module_settings;
CREATE POLICY "Solo administradores gestionan los módulos"
  ON public.module_settings FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

NOTIFY pgrst, 'reload schema';
