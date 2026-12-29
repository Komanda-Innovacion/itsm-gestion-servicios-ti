-- ============================================================================
-- Stub del esquema de aplicación para PostgreSQL AISLADO (solo pruebas).
--
-- Crea lo mínimo para poder aplicar las migraciones IMAP REALES en una base
-- limpia: roles de Supabase, esquema auth con auth.uid(), y las tablas de
-- aplicación que las migraciones referencian en DDL (FK de
-- imap_processed_messages / inbound_message_claims hacia tickets y
-- ticket_comments) o en políticas (profiles para is_admin()).
--
-- NO se conecta a producción ni replica datos reales.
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

CREATE SCHEMA IF NOT EXISTS auth;

CREATE TABLE IF NOT EXISTS auth.users (
  id uuid PRIMARY KEY
);

-- Réplica del comportamiento de Supabase: auth.uid() lee el JWT de la petición.
CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY,
  role text NOT NULL DEFAULT 'tecnico',
  email text
);

-- is_admin() en su forma PRE-correctiva (la migración P0.1 debe poder
-- reemplazarla con search_path fijado).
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

-- Tablas de aplicación referenciadas por las migraciones IMAP.
CREATE TABLE IF NOT EXISTS public.tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number text UNIQUE,
  title text,
  description text,
  description_html text,
  status text,
  priority text,
  category_id uuid,
  client_id uuid,
  contact_id uuid,
  sender_email text,
  sender_name text,
  channel text DEFAULT 'manual',
  closed_at timestamptz,
  updated_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ticket_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid REFERENCES public.tickets(id),
  user_id uuid,
  comment text,
  is_internal boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ticket_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid,
  user_id uuid,
  actor_nombre text,
  actor_tipo text,
  accion text,
  detalle text,
  campo text,
  valor_anterior text,
  valor_nuevo text,
  comment_id uuid,
  metadata jsonb,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.contacts (
  id uuid PRIMARY KEY,
  email text,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.helpdesk_clients (
  id uuid PRIMARY KEY,
  email text
);

CREATE TABLE IF NOT EXISTS public.ticket_categories (
  id uuid PRIMARY KEY,
  name text,
  created_at timestamptz,
  keywords text[] DEFAULT '{}',
  requires_asset boolean DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.inbound_attachment_receipts (
  message_id text NOT NULL,
  attachment_key text NOT NULL,
  status text,
  attempts integer,
  last_error text,
  updated_at timestamptz,
  PRIMARY KEY (message_id, attachment_key)
);
