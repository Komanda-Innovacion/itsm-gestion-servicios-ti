-- ============================================================================
-- LABORATORIO P0.2 — Piezas base ausentes del repo (stub documentado).
--
-- El repositorio no incluye supabase/bootstrap.sql (el proyecto real fue
-- provisionado sin él; ver comentario de 20261209153052). Estas piezas existen
-- en producción por el bootstrap original y son requisito de las migraciones
-- reales que este laboratorio aplica:
--   * roles de Supabase + authenticator (para PostgREST)
--   * esquema auth (auth.users, auth.uid())
--   * public.profiles, public.business_units (FK de helpdesk_clients/tickets)
--   * public.update_updated_at_column() (trigger usado por la base helpdesk)
--   * public.is_admin() en su forma PRE-20261209153052 (esa migración real la
--     reemplaza; luego 20261224203005 le fija search_path)
--   * public.invoice_files (tabla mínima: R5 le hace ADD COLUMN)
--
-- Credenciales y datos 100% de laboratorio. Nada de producción.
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
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticator') THEN
    CREATE ROLE authenticator LOGIN PASSWORD 'lab-p02-authenticator';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_admin') THEN
    CREATE ROLE supabase_admin NOLOGIN BYPASSRLS;
  END IF;
END $$;

GRANT anon, authenticated, service_role TO authenticator;
GRANT anon, authenticated, service_role TO supabase_admin;

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE SCHEMA IF NOT EXISTS storage;
GRANT USAGE ON SCHEMA auth, extensions, public TO anon, authenticated, service_role;

-- Esquema storage mínimo (existe en producción por el bootstrap; migraciones
-- reales como 20261022000001 hacen UPDATE storage.buckets / policies).
CREATE TABLE IF NOT EXISTS storage.buckets (
  id text PRIMARY KEY,
  name text,
  public boolean DEFAULT false
);
CREATE TABLE IF NOT EXISTS storage.objects (
  id uuid PRIMARY KEY,
  bucket_id text,
  name text,
  owner uuid
);

-- Funciones auxiliares del esquema storage de Supabase (bootstrap).
CREATE OR REPLACE FUNCTION storage.foldername(name text)
RETURNS text[]
LANGUAGE sql
IMMUTABLE
AS $$ SELECT string_to_array(name, '/') $$;

CREATE OR REPLACE FUNCTION storage.filename(name text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$ SELECT parts[array_length(parts, 1)] FROM storage.foldername(name) AS parts $$;

CREATE TABLE IF NOT EXISTS auth.users (
  id uuid PRIMARY KEY,
  email text
);

CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    NULLIF(current_setting('request.jwt.claim.sub', true), ''),
    NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')
  )::uuid
$$;

-- auth.jwt() y auth.role(): existen en producción por el bootstrap de Supabase
-- y son usadas por migraciones reales (p. ej. 20261022000001_portal_de_soporte).
-- Al igual que las funciones actuales del bootstrap de Supabase, leen el
-- claims completo (request.jwt.claims) con fallback al claim individual.
CREATE OR REPLACE FUNCTION auth.jwt()
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(current_setting('request.jwt.claims', true)::jsonb, '{}'::jsonb)
$$;

CREATE OR REPLACE FUNCTION auth.role()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    NULLIF(current_setting('request.jwt.claim.role', true), ''),
    NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'role', ''),
    'anon'
  )
$$;

-- Tablas base del bootstrap original (ver cabecera).
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'tecnico',
  email text,
  full_name text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.business_units (
  id uuid PRIMARY KEY,
  name text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- knowledge_config (creada en producción por 20260720000002, migración del
-- módulo IA con dependencias ajenas al flujo de recepción; el portal
-- 20261022000001 solo hace INSERT de configuración en ella).
CREATE TABLE IF NOT EXISTS public.knowledge_config (
  clave text PRIMARY KEY,
  valor text NOT NULL,
  tipo text,
  descripcion text
);

-- assets: tabla del módulo de inventario (bootstrap/migraciones ajenas al
-- repo). 20261209153052 añade tickets.asset_id con FK a assets(id); el flujo
-- de recepción no la usa, pero la migración real exige que exista.
CREATE TABLE IF NOT EXISTS public.assets (
  id uuid PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS public.invoice_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid,
  purchase_id uuid,
  file_path text NOT NULL,
  file_name text NOT NULL,
  file_type text NOT NULL,
  file_size integer NOT NULL,
  created_at timestamptz DEFAULT now()
);

-- Helper de updated_at usado por los triggers de la base helpdesk.
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

-- is_admin() en su forma pre-20261209153052: las políticas RLS de la base
-- helpdesk (20251113192850) la resuelven en CREATE POLICY, así que debe
-- existir antes de aplicar esa migración real.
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

-- Copia textual de 20260701000002_add_technician_role_rls.sql. Esa migración
-- real NO se aplica en el laboratorio porque el resto de su contenido son
-- políticas RLS de módulos ajenos al flujo de recepción (assets, compras,
-- toner, mantenimiento); esta función sí es requisito de
-- 20261105000000_optimize_helpdesk_perf.
CREATE OR REPLACE FUNCTION public.is_technician_or_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role IN ('admin', 'tecnico')
  );
$$;

-- Identidades de laboratorio (nunca reales).
INSERT INTO auth.users (id, email) VALUES
  ('11111111-1111-1111-1111-111111111111', 'admin@lab.p02'),
  ('22222222-2222-2222-2222-222222222222', 'tecnico@lab.p02')
ON CONFLICT DO NOTHING;

INSERT INTO public.profiles (id, role, email, full_name) VALUES
  ('11111111-1111-1111-1111-111111111111', 'admin', 'admin@lab.p02', 'Admin Laboratorio'),
  ('22222222-2222-2222-2222-222222222222', 'tecnico', 'tecnico@lab.p02', 'Técnico Laboratorio')
ON CONFLICT DO NOTHING;
