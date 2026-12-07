-- Verificación integral final + limpieza de funciones de diagnóstico.
NOTIFY pgrst, 'reload schema';

DROP FUNCTION IF EXISTS public.diag_politicas_owner_temp();
DROP FUNCTION IF EXISTS public.diag_tickets_owner_temp();
DROP FUNCTION IF EXISTS public.diag_funciones_rol_temp();

CREATE OR REPLACE FUNCTION public.verificar_paridad_final_temp()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN jsonb_build_object(
    'verificado_en', now(),
    'helpers', (
      SELECT jsonb_agg(jsonb_build_object('nombre', p.proname, 'con_owner', p.prosrc LIKE '%''owner''%'))
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.proname IN ('is_admin', 'is_admin_user', 'is_technician_or_admin', 'portal_is_support_staff')
    ),
    'politicas_admin_sin_owner', (
      SELECT count(*) FROM pg_policies
      WHERE schemaname = 'public'
        AND (COALESCE(qual, '') || COALESCE(with_check, '')) LIKE '%''admin''%'
        AND (COALESCE(qual, '') || COALESCE(with_check, '')) NOT LIKE '%owner%'
    ),
    'funciones_con_tecnico_sin_owner', (
      SELECT coalesce(jsonb_agg(proname), '[]'::jsonb)
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.prosrc LIKE '%''tecnico''%'
        AND p.prosrc NOT LIKE '%''owner''%'
        AND p.proname NOT LIKE 'diag_%'
        AND p.proname NOT LIKE 'verificar_%'
    ),
    'funciones_con_admin_sin_owner', (
      SELECT coalesce(jsonb_agg(proname), '[]'::jsonb)
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.prosrc LIKE '%''admin''%'
        AND p.prosrc NOT LIKE '%''owner''%'
        AND p.proname NOT IN ('handle_new_user', 'guard_profile_role_change', 'diag_%')
        AND p.proname NOT LIKE 'diag_%'
        AND p.proname NOT LIKE 'verificar_%'
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.verificar_paridad_final_temp() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verificar_paridad_final_temp() TO anon, authenticated;
