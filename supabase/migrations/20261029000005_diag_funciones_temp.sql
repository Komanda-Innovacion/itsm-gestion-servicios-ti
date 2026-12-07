-- Fuentes de los helpers de rol usados por las políticas del Help Desk
-- y de toda función del esquema public cuyo cuerpo mencione 'admin' o
-- 'tecnico' (resulta necesario para la paridad completa).
NOTIFY pgrst, 'reload schema';

CREATE OR REPLACE FUNCTION public.diag_funciones_rol_temp()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN jsonb_build_object(
    'helpers_helpdesk', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('nombre', p.proname, 'def', pg_get_functiondef(p.oid))), '[]'::jsonb)
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.proname IN ('is_admin', 'is_admin_user', 'is_technician_or_admin', 'portal_is_support_staff', 'portal_can_view_ticket', 'portal_client_id', 'portal_customer_id')
    ),
    'funciones_con_roles', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('nombre', proname, 'firm', pg_get_function_identity_arguments(oid), 'def', left(pg_get_functiondef(oid), 500))), '[]'::jsonb)
      FROM (
        SELECT p.oid, p.proname FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND (p.prosrc LIKE '%''admin''%' OR p.prosrc LIKE '%is_admin%')
          AND p.proname NOT LIKE 'diag_%'
          AND p.proname NOT LIKE 'verificar_%'
          AND p.proname NOT IN ('portal_analytics_summary')
      ) f
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.diag_funciones_rol_temp() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.diag_funciones_rol_temp() TO anon, authenticated;
