-- ============================================================================
-- H-25-02 — Contrato de permisos de public.registrar_customer_interaction
-- ============================================================================
-- Ejecutar en PostgreSQL local efímero/aislado (o staging autorizado) con las
-- migraciones 20261229180000 y 20261229210000 aplicadas. Datos 100 % sintéticos.
-- Verifica que EXECUTE queda restringido al owner (postgres) y que los flujos
-- legítimos vía trigger/SECURITY DEFINER siguen funcionando sin grant directo
-- a service_role, authenticated ni anon. Todo ocurre dentro de una transacción
-- con ROLLBACK.
-- ============================================================================
\set ON_ERROR_STOP on

BEGIN;

-- 1) Matriz de privilegios efectivos y metadatos de seguridad de la función
DO $$
DECLARE
  v_oid regprocedure := 'public.registrar_customer_interaction(uuid,text,uuid,text,text,text,uuid,timestamptz,text)'::regprocedure;
  v_secdef boolean;
  v_config text[];
  v_owner text;
  v_grants integer;
BEGIN
  SELECT p.prosecdef, p.proconfig, pg_get_userbyid(p.proowner)
  INTO v_secdef, v_config, v_owner
  FROM pg_proc p WHERE p.oid = v_oid;

  IF v_secdef IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'H25_02: registrar_customer_interaction debe ser SECURITY DEFINER';
  END IF;
  IF NOT (v_config @> ARRAY['search_path=pg_catalog, public']) THEN
    RAISE EXCEPTION 'H25_02: search_path inesperado: %', v_config;
  END IF;
  IF v_owner <> 'postgres' THEN
    RAISE EXCEPTION 'H25_02: owner inesperado: %', v_owner;
  END IF;

  IF NOT has_function_privilege('postgres', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'H25_02: owner postgres debe poder ejecutar';
  END IF;
  IF has_function_privilege('service_role', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'H25_02: service_role NO debe tener EXECUTE directo';
  END IF;
  IF has_function_privilege('authenticated', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'H25_02: authenticated NO debe tener EXECUTE';
  END IF;
  IF has_function_privilege('anon', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'H25_02: anon NO debe tener EXECUTE';
  END IF;

  SELECT count(*) INTO v_grants
  FROM information_schema.routine_privileges rp
  WHERE rp.specific_schema = 'public'
    AND rp.routine_name = 'registrar_customer_interaction'
    AND rp.privilege_type = 'EXECUTE'
    AND rp.grantee IN ('PUBLIC', 'anon', 'authenticated', 'service_role');
  IF v_grants <> 0 THEN
    RAISE EXCEPTION 'H25_02: existen grants EXECUTE indebidos: %', v_grants;
  END IF;

  -- Los privilegios explícitos solo deben corresponder al owner (si aparecen).
  SELECT count(*) INTO v_grants
  FROM information_schema.routine_privileges rp
  WHERE rp.specific_schema = 'public'
    AND rp.routine_name = 'registrar_customer_interaction'
    AND rp.privilege_type = 'EXECUTE'
    AND rp.grantee NOT IN ('postgres');
  IF v_grants <> 0 THEN
    RAISE EXCEPTION 'H25_02: grants EXECUTE a roles no owner: %', v_grants;
  END IF;

  RAISE NOTICE 'H25_02_MATRIZ_OK owner=% secdef=% search_path=%', v_owner, v_secdef, v_config;
END $$;

-- 2) postgres puede ejecutar (valida parámetros => 22023, no 42501)
DO $$
BEGIN
  BEGIN
    PERFORM public.registrar_customer_interaction(
      NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL
    );
    RAISE EXCEPTION 'H25_02: postgres debió recibir error de validación';
  EXCEPTION WHEN invalid_parameter_value THEN
    RAISE NOTICE 'H25_02_POSTGRES_EXECUTE_OK error_validacion=%', SQLSTATE;
  END;
END $$;

-- 3) anon, authenticated y service_role no pueden ejecutar directamente
SET LOCAL ROLE anon;
DO $$
BEGIN
  BEGIN
    PERFORM public.registrar_customer_interaction(
      NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL
    );
    RAISE EXCEPTION 'H25_02: anon pudo ejecutar registrar_customer_interaction';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'H25_02_ANON_DENEGADO_OK sqlstate=%', SQLSTATE;
  END;
END $$;
RESET ROLE;

SET LOCAL ROLE authenticated;
DO $$
BEGIN
  BEGIN
    PERFORM public.registrar_customer_interaction(
      NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL
    );
    RAISE EXCEPTION 'H25_02: authenticated pudo ejecutar registrar_customer_interaction';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'H25_02_AUTHENTICATED_DENEGADO_OK sqlstate=%', SQLSTATE;
  END;
END $$;
RESET ROLE;

SET LOCAL ROLE service_role;
DO $$
BEGIN
  BEGIN
    PERFORM public.registrar_customer_interaction(
      NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL
    );
    RAISE EXCEPTION 'H25_02: service_role pudo ejecutar registrar_customer_interaction';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'H25_02_SERVICE_ROLE_DENEGADO_OK sqlstate=%', SQLSTATE;
  END;
END $$;
RESET ROLE;

-- 4) Trigger SECURITY DEFINER (camino real de captura) sigue funcionando
INSERT INTO public.profiles (id, role, full_name, username, email) VALUES
  ('f2502000-0000-4000-8000-000000000001', 'admin', 'Admin H2502 Sintetico',
   'admin-h2502@example.invalid', 'admin-h2502@example.invalid');
INSERT INTO public.tickets (
  id, ticket_number, title, description, status, priority, created_by,
  channel, created_at
) VALUES (
  'a2502000-0000-4000-8000-000000000001', 'TCK-H2502-SINT-0001',
  'Ticket H2502 sintetico', 'Descripcion sintetica H2502',
  'abierto', 'media', 'f2502000-0000-4000-8000-000000000001', 'manual', now()
);
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.customer_interactions
    WHERE source_type = 'ticket_description'
      AND source_id = 'a2502000-0000-4000-8000-000000000001'
  ) THEN
    RAISE EXCEPTION 'H25_02: el trigger de captura no invocó registrar_customer_interaction';
  END IF;
  RAISE NOTICE 'H25_02_TRIGGER_SECURITY_DEFINER_OK';
END $$;

-- 5) Función interna dependiente (encolar_interacciones_historicas) ejecutada
--    por service_role invoca registrar_customer_interaction como owner
DELETE FROM public.customer_interactions
WHERE source_type = 'ticket_description'
  AND source_id = 'a2502000-0000-4000-8000-000000000001';

SET LOCAL ROLE service_role;
DO $$
DECLARE
  r jsonb;
BEGIN
  r := public.encolar_interacciones_historicas(50, 3650);
  IF COALESCE((r->>'tickets_encolados')::int, 0) < 1 THEN
    RAISE EXCEPTION 'H25_02: encolar no encoló el ticket sintético: %', r;
  END IF;
  RAISE NOTICE 'H25_02_DEPENDIENTE_SERVICE_ROLE_OK resultado=%', r;
END $$;
RESET ROLE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.customer_interactions
    WHERE source_type = 'ticket_description'
      AND source_id = 'a2502000-0000-4000-8000-000000000001'
  ) THEN
    RAISE EXCEPTION 'H25_02: encolar no recreó la interacción vía registrar';
  END IF;
  RAISE NOTICE 'H25_02_INTERACCION_INTERNA_RECREADA_OK';
END $$;

ROLLBACK;

\echo 'H25_02_PERMISOS_OK'
