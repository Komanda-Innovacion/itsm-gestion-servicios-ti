-- ============================================================================
-- Stub del esquema para las pruebas AISLADAS de la política de adjuntos
-- (P0.8 ETAPA 3.4). Solo pruebas: no se conecta a producción ni replica
-- datos reales.
--
-- Reproduce lo mínimo para que la migración REAL
-- `20261228120000_cerrar_escritura_directa_adjuntos.sql` pueda aplicarse y
-- evaluarse:
--   · los roles de Supabase (anon, authenticated, service_role con BYPASSRLS);
--   · el esquema `storage` (buckets, objects con RLS y `storage.foldername`);
--   · el esquema `auth` con `auth.uid()` y `auth.jwt()` (claims por GUC);
--   · `public.profiles`, `public.tickets`, `public.helpdesk_clients`;
--   · `public.ticket_attachments` con sus columnas reales;
--   · los helpers del Portal de Soporte, copiados literalmente de las
--     migraciones reales (`portal_client_id`, `portal_is_support_staff`,
--     `portal_ticket_id_from_path`, `portal_can_view_ticket`,
--     `portal_can_view_attachment_path`).
--
-- Las políticas se aplican en `10_politicas_previas.sql` (estado previo real)
-- y se evalúan en `20_acceptance.sql`.
-- ============================================================================

\set ON_ERROR_STOP on

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN;
  END IF;
END $$;

-- En Supabase, service_role omite RLS: de ahí que las Edge Functions puedan
-- escribir sin depender de las políticas.
ALTER ROLE service_role BYPASSRLS;

-- ── Esquema auth ────────────────────────────────────────────────────────────
CREATE SCHEMA IF NOT EXISTS auth;

CREATE TABLE IF NOT EXISTS auth.users (
  id uuid PRIMARY KEY
);

CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION auth.jwt()
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(NULLIF(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
$$;

-- ── Esquema storage ────────────────────────────────────────────────────────
CREATE SCHEMA IF NOT EXISTS storage;

CREATE TABLE IF NOT EXISTS storage.buckets (
  id text PRIMARY KEY,
  name text,
  owner uuid,
  public boolean NOT NULL DEFAULT false,
  file_size_limit bigint,
  allowed_mime_types text[]
);

CREATE TABLE IF NOT EXISTS storage.objects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket_id text REFERENCES storage.buckets(id),
  name text,
  owner uuid,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION storage.foldername(name text)
RETURNS text[]
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT string_to_array(coalesce(name, ''), '/')
$$;

-- Supabase concede a `authenticated` y `anon` acceso a la API de Storage; el
-- control real es la política. Por eso el stub reproduce esos privilegios:
-- así se comprueba que el rechazo viene de RLS y no de un privilegio.
GRANT USAGE ON SCHEMA storage TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO anon, authenticated, service_role;
GRANT SELECT ON storage.buckets TO anon, authenticated, service_role;

-- ── Tablas de aplicación ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY,
  role text NOT NULL DEFAULT 'tecnico',
  email text
);

CREATE TABLE IF NOT EXISTS public.helpdesk_clients (
  id uuid PRIMARY KEY,
  email text
);

CREATE TABLE IF NOT EXISTS public.tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number text UNIQUE,
  title text,
  status text,
  client_id uuid,
  sender_email text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ticket_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID REFERENCES public.tickets(id) ON DELETE CASCADE NOT NULL,
  file_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  storage_backend TEXT NOT NULL DEFAULT 'supabase',
  external_url TEXT
);

ALTER TABLE public.ticket_attachments ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX IF NOT EXISTS ticket_attachments_ticket_path_uniq
  ON public.ticket_attachments (ticket_id, file_path);

-- Privilegios reales (migración 20261224000000_helpdesk_service_role_grants.sql)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticket_attachments TO service_role;
GRANT SELECT ON public.tickets TO service_role;
GRANT SELECT ON public.profiles TO service_role;
GRANT SELECT ON public.helpdesk_clients TO service_role;

-- En producción, `authenticated` conserva TODOS los privilegios sobre las
-- tablas de `public` (migración 20261209153052) y `anon` los pierde
-- (20261224203006). Se replica esa situación a propósito: así el rechazo de
-- A8 lo causa la POLÍTICA (RLS) y no un privilegio, que es exactamente lo
-- que hay que demostrar.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticket_attachments TO authenticated;
GRANT SELECT ON public.tickets TO authenticated;
GRANT SELECT ON public.profiles TO authenticated;
REVOKE ALL ON public.ticket_attachments FROM anon;

-- ── Helpers del Portal de Soporte (copiados de las migraciones reales) ──────
-- Fuente: 20261022000001_portal_de_soporte.sql (líneas 71-150),
--          20261029000006_fix_helpers_y_listas_owner.sql (líneas 22-56) y
--          20261224203005_imap_cutover_p01_correcciones.sql (is_admin).
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role IN ('admin', 'owner')
  );
$$;

CREATE OR REPLACE FUNCTION public.portal_client_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT c.id
  FROM helpdesk_clients c
  WHERE c.email = COALESCE(auth.jwt() ->> 'email', '')
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.portal_is_support_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND role IN ('admin', 'owner', 'tecnico', 'auditor')
  );
$$;

CREATE OR REPLACE FUNCTION public.portal_ticket_id_from_path(p_name text)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN split_part(p_name, '/', 2) ~ '^[0-9a-fA-F-]{36}$'
    THEN split_part(p_name, '/', 2)::uuid
  END;
$$;

CREATE OR REPLACE FUNCTION public.portal_can_view_ticket(p_ticket_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((
    public.portal_is_support_staff()
    OR EXISTS (
      SELECT 1 FROM tickets t
      WHERE t.id = p_ticket_id
        AND (
          (t.client_id IS NOT NULL AND t.client_id = public.portal_client_id())
          OR (
            t.sender_email IS NOT NULL
            AND t.sender_email = COALESCE(auth.jwt() ->> 'email', '')
          )
        )
    )
  ), false);
$$;

CREATE OR REPLACE FUNCTION public.portal_can_view_attachment_path(p_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.portal_is_support_staff()
    OR public.portal_can_view_ticket(public.portal_ticket_id_from_path(p_name));
$$;

-- ── Harness de aserciones ──────────────────────────────────────────────────
CREATE SCHEMA IF NOT EXISTS test;

CREATE OR REPLACE FUNCTION test.afirmar(p_condicion boolean, p_mensaje text)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  IF p_condicion IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'FALLO: %', p_mensaje;
  END IF;
END $$;

GRANT USAGE ON SCHEMA test TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA test TO anon, authenticated, service_role;
