-- ============================================================================
-- PARIDAD owner = admin, FASE 2 (2026-10-29)
--
-- Causa del bug "el owner no puede ver los tickets": las políticas RLS del
-- Help Desk no tienen literales de rol, sino que delegan en helpers
-- SECURITY DEFINER definidos con role = 'admin' o listas que omitían owner:
--   is_admin(), is_technician_or_admin(), portal_is_support_staff().
-- Además quedaban 19 políticas con listas ANY(ARRAY['admin','tecnico'…])
-- (actas de juntas, acuerdos, endpoint_alerts) fuera del primer re坡 de
-- reescritura, que solo cubría `role = 'admin'`.
--
-- 1. Helpers redefinidos (is_admininda también cubre quiz_admin_results y
--    cualquier función que delegue en él).
-- 2. Inserción de 'owner' en las listas de roles de las políticas restantes.
-- 3. Verificación: 0 políticas con 'admin' sin 'owner' + helpers validados.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Helpers con semántica de paridad
-- ----------------------------------------------------------------------------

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

CREATE OR REPLACE FUNCTION public.is_technician_or_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role IN ('admin', 'owner', 'tecnico')
  );
$$;

CREATE OR REPLACE FUNCTION public.portal_is_support_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('admin', 'owner', 'tecnico', 'auditor')
  );
$$;

-- ----------------------------------------------------------------------------
-- 2. Inserción de 'owner' en las listas de roles de políticas restantes
--    ('admin'::text dentro de ANY(ARRAY[…]) y 'admin' en cualquier otra
--    lista de roles), recreando cada política con su expresión ajustada.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  r record;
  expr text;
  nuevo text;
  stmt text;
  roles_list text;
  modificadas integer := 0;
  pendientes integer;
BEGIN
  FOR r IN
    SELECT p.schemaname, p.tablename, p.policyname, p.permissive,
           p.roles, p.cmd, COALESCE(p.qual, '') AS qual,
           COALESCE(p.with_check, '') AS wchk
    FROM pg_policies p
    WHERE p.schemaname = 'public'
      AND (COALESCE(p.qual, '') || COALESCE(p.with_check, '')) LIKE '%''admin''%'
      AND (COALESCE(p.qual, '') || COALESCE(p.with_check, '')) NOT LIKE '%owner%'
  LOOP
    expr := r.qual;
    nuevo := r.wchk;

    -- a) Token con cast dentro de ANY(ARRAY[…])
    expr := regexp_replace(expr, '''admin''::text', '''admin''::text, ''owner''::text', 'g');
    nuevo := regexp_replace(nuevo, '''admin''::text', '''admin''::text, ''owner''::text', 'g');

    -- b) Token sin cast (IN-list u otra forma)
    expr := regexp_replace(expr, '''admin''', '''admin'', ''owner''', 'g');
    nuevo := regexp_replace(nuevo, '''admin''', '''admin'', ''owner''', 'g');

    SELECT string_agg(quote_ident(rol), ', ') INTO roles_list
    FROM unnest(r.roles::text[]) AS rol;

    stmt := format(
      'CREATE POLICY %I ON %I.%I AS %s FOR %s TO %s',
      r.policyname, r.schemaname, r.tablename, r.permissive, r.cmd, roles_list
    );
    IF COALESCE(r.qual, '') <> '' THEN
      stmt := stmt || format(' USING (%s)', expr);
    END IF;
    IF COALESCE(r.wchk, '') <> '' THEN
      stmt := stmt || format(' WITH CHECK (%s)', nuevo);
    END IF;

    -- Idempotencia: en un segundo intento la expresión ya tendría owner y
    -- este bucle no la tocaría; recrear con drop previo es seguro.
    EXECUTE format('DROP POLICY %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
    EXECUTE stmt;
    modificadas := modificadas + 1;
    RAISE NOTICE 'Owner insertado en la lista de la política % de %.%', r.policyname, r.schemaname, r.tablename;
  END LOOP;

  RAISE NOTICE 'Políticas con owner-insertado: %', modificadas;

  -- Verificación final: nada con 'admin' puede quedar sin 'owner' y los
  -- helpers deben contener owner explícito.
  SELECT count(*) INTO pendientes
  FROM pg_policies
  WHERE schemaname = 'public'
    AND (COALESCE(qual, '') || COALESCE(with_check, '')) LIKE '%''admin''%'
    AND (COALESCE(qual, '') || COALESCE(with_check, '')) NOT LIKE '%owner%';

  IF pendientes > 0 THEN
    RAISE EXCEPTION 'Quedan % políticas con admin sin owner', pendientes;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'is_admin'
      AND p.prosrc LIKE '%''admin'', ''owner''%'
  ) THEN
    RAISE EXCEPTION 'is_admin() no incluye owner';
  END IF;
END $$;
