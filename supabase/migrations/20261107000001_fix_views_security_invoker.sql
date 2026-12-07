-- ============================================================================
-- Fix: vistas marcadas como SECURITY DEFINER por el linter de Supabase
--
-- Contexto:
--   En PostgreSQL una vista se ejecuta, por defecto, con los privilegios de su
--   dueño (normalmente `postgres`). Eso equivale a SECURITY DEFINER: la RLS y
--   los GRANT de las tablas base NO se evalúan con el usuario que consulta,
--   sino con el dueño. El linter de Supabase lo reporta porque una vista así
--   puede filtrar filas que el usuario no debería ver.
--
-- Solución:
--   `security_invoker = true` (PostgreSQL 15+) hace que la vista se ejecute
--   con los privilegios y la RLS del usuario que consulta. No cambia la
--   definición de la vista ni los datos que devuelve para el personal
--   autenticado: las tablas base (`endpoints`, `endpoint_updates`,
--   `endpoint_alerts`, `assets`, `business_units`, `tickets`, `toner_tracking`,
--   etc.) ya tienen políticas de lectura para `authenticated`.
--
--   En PostgreSQL < 15 no existe `security_invoker`; el fallback es revocar el
--   acceso a `anon` (se aplica siempre, también en 15+).
--
-- Vistas afectadas:
--   - public.v_endpoint_bu_coverage
--   - public.v_endpoint_compliance
--   - public.v_endpoint_updates_age
--   - public.v_endpoint_ticket_stats
--   - public.toner_tracking_with_details
-- ============================================================================

DO $$
BEGIN
  IF current_setting('server_version_num')::int >= 150000 THEN
    EXECUTE 'ALTER VIEW IF EXISTS public.v_endpoint_bu_coverage      SET (security_invoker = true)';
    EXECUTE 'ALTER VIEW IF EXISTS public.v_endpoint_compliance       SET (security_invoker = true)';
    EXECUTE 'ALTER VIEW IF EXISTS public.v_endpoint_updates_age      SET (security_invoker = true)';
    EXECUTE 'ALTER VIEW IF EXISTS public.v_endpoint_ticket_stats     SET (security_invoker = true)';
    EXECUTE 'ALTER VIEW IF EXISTS public.toner_tracking_with_details SET (security_invoker = true)';
  ELSE
    RAISE NOTICE 'PostgreSQL < 15: no existe security_invoker. Se revoca acceso a anon como mitigación.';
  END IF;
END;
$$;

-- Defensa en profundidad: estas vistas son de uso interno del dashboard.
-- El rol `anon` no necesita leerlas; `authenticated` conserva el acceso y la
-- RLS de las tablas base se aplica por usuario.
REVOKE ALL ON TABLE public.v_endpoint_bu_coverage      FROM anon;
REVOKE ALL ON TABLE public.v_endpoint_compliance       FROM anon;
REVOKE ALL ON TABLE public.v_endpoint_updates_age      FROM anon;
REVOKE ALL ON TABLE public.v_endpoint_ticket_stats     FROM anon;

DO $$
BEGIN
  IF to_regclass('public.toner_tracking_with_details') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON TABLE public.toner_tracking_with_details FROM anon';
  END IF;
END;
$$;

GRANT SELECT ON public.v_endpoint_bu_coverage  TO authenticated;
GRANT SELECT ON public.v_endpoint_compliance   TO authenticated;
GRANT SELECT ON public.v_endpoint_updates_age  TO authenticated;
GRANT SELECT ON public.v_endpoint_ticket_stats TO authenticated;

DO $$
BEGIN
  IF to_regclass('public.toner_tracking_with_details') IS NOT NULL THEN
    EXECUTE 'GRANT SELECT ON public.toner_tracking_with_details TO authenticated';
  END IF;
END;
$$;

-- Verificación posterior (ejecutar en el SQL Editor):
--   SELECT c.relname, c.reloptions
--   FROM pg_class c
--   JOIN pg_namespace n ON n.oid = c.relnamespace
--   WHERE n.nspname = 'public'
--     AND c.relname IN (
--       'v_endpoint_bu_coverage', 'v_endpoint_compliance',
--       'v_endpoint_updates_age', 'v_endpoint_ticket_stats',
--       'toner_tracking_with_details'
--     );
-- Esperado: reloptions contiene {security_invoker=true}
