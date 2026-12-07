-- ============================================================================
-- VERIFICACIÓN TEMPORAL de la migración 20261028000003 (paridad owner/admin).
--
-- Se crea una función RPC temporal y legible desde PostgREST con el anon key
-- (SECURITY DEFINER, de solo lectura del catálogo y del estado del owner) para
-- poder verificar el resultado real en producción sin acceso directo a la BD.
-- La función se elimina en la migración 20261028000005 tras su lectura.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.verificar_paridad_owner_temp()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN jsonb_build_object(
    'verificado_en', now(),
    'total_politicas_public', (
      SELECT count(*) FROM pg_policies WHERE schemaname = 'public'
    ),
    'politicas_admin_literal_restantes', (
      SELECT count(*) FROM pg_policies
      WHERE schemaname = 'public'
        AND (COALESCE(qual, '') || COALESCE(with_check, '')) ~ 'role[[:space:]]*=[[:space:]]*''admin'''
    ),
    'politicas_con_owner', (
      SELECT count(*) FROM pg_policies
      WHERE schemaname = 'public'
        AND (COALESCE(qual, '') || COALESCE(with_check, '')) LIKE '%owner%'
    ),
    'is_admin_user_incluye_owner', (
      EXISTS (
        SELECT 1 FROM pg_proc
        WHERE proname = 'is_admin_user'
          AND prosrc LIKE '%''admin'', ''owner''%'
      )
    ),
    'guard_role_guard_regs', (
      SELECT count(*) FROM pg_trigger
      WHERE tgname = 'profiles_role_guard' AND NOT tgisinternal
    ),
    'owner_actual', (
      SELECT jsonb_build_object(
        'username', p.username,
        'role', p.role,
        'is_active', p.is_active
      ) FROM public.profiles p
      WHERE p.username = 'eavalos@towerpizza.net'
    ),
    'conteo_roles', (
      SELECT coalesce(jsonb_object_agg(role, total), '{}'::jsonb)
      FROM (SELECT role, count(*) AS total FROM profiles GROUP BY role) c
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.verificar_paridad_owner_temp() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verificar_paridad_owner_temp() TO anon, authenticated;
