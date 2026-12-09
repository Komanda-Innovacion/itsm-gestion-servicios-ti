-- ============================================================================
-- Reparación del Help Desk en el proyecto provisionado sin bootstrap
--
-- El proyecto de Supabase quedó con parte del historial aplicado (sin
-- `supabase/bootstrap.sql`), por lo que faltaban columnas que el frontend ya
-- consulta y los privilegios de tabla para `anon`/`authenticated`.
--
-- Síntomas que corrige:
--   * GET/POST /rest/v1/ticket_categories → 400 (column keywords does not exist)
--   * 403/401 en helpdesk_clients, business_units, equipment_types, etc.
--   * El rol `owner` no puede administrar categorías (is_admin solo veía admin)
--
-- Idempotente: se puede reaplicar sin efectos destructivos.
-- ============================================================================

-- 1. Columnas faltantes de categorías de tickets
ALTER TABLE public.ticket_categories
  ADD COLUMN IF NOT EXISTS keywords text[] DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS requires_asset boolean DEFAULT true;

-- 2. Columnas faltantes en tickets usadas por el Help Desk
ALTER TABLE public.tickets
  ADD COLUMN IF NOT EXISTS asset_id uuid REFERENCES public.assets(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS sender_email text,
  ADD COLUMN IF NOT EXISTS sender_name text,
  ADD COLUMN IF NOT EXISTS channel text DEFAULT 'manual';

ALTER TABLE public.helpdesk_clients
  ADD COLUMN IF NOT EXISTS has_global_asset_access boolean DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_tickets_asset_id
  ON public.tickets(asset_id) WHERE asset_id IS NOT NULL;

-- 3. Paridad owner = admin (la política de escritura de ticket_categories usa is_admin)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role IN ('admin', 'owner')
  );
$$;

-- 4. Privilegios de tabla estándar de Supabase (todas las tablas tienen RLS)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- 5. Que las tablas nuevas del proyecto también nazcan con privilegios
DO $$
BEGIN
  EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated';
  EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated';
EXCEPTION
  WHEN insufficient_privilege THEN
    NULL;
END $$;

-- 6. Invalidar caché de esquema de PostgREST
NOTIFY pgrst, 'reload schema';
