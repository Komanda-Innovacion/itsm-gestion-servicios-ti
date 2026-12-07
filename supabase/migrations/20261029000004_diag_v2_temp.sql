-- Diagnóstico v2 (SET ROLE no es posible dentro de definer):
-- devuelve las expresiones exactas de las políticas para decidir la paridad.
NOTIFY pgrst, 'reload schema';

CREATE OR REPLACE FUNCTION public.diag_tickets_owner_temp()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN jsonb_build_object(
    'politicas_helpdesk', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'tabla', tablename, 'politica', policyname, 'cmd', cmd,
        'expresion', left(COALESCE(qual, '') ||
          CASE WHEN COALESCE(qual, '') <> '' AND COALESCE(with_check, '') <> '' THEN ' ++CHECK: ' ELSE '' END ||
          COALESCE(with_check, ''), 260)
      )), '[]'::jsonb)
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename IN ('tickets', 'ticket_comments', 'ticket_attachments', 'ticket_events', 'ticket_visibilities', 'ticket_state_visibility')
    ),
    'rls_helpdesk', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('tabla', c.relname, 'rls', c.relrowsecurity)), '[]'::jsonb)
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname IN ('tickets', 'ticket_comments', 'ticket_attachments', 'ticket_events', 'ticket_visibilities', 'ticket_state_visibility')
    ),
    'listas_roles_sin_owner', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'tabla', tablename, 'cmd', cmd, 'politica', policyname,
        'expresion', left(COALESCE(qual, '') || COALESCE(with_check, ''), 130)
      )), '[]'::jsonb)
      FROM pg_policies
      WHERE schemaname = 'public'
        AND (COALESCE(qual, '') || COALESCE(with_check, ''))
            ~ 'role[[:space:]]*(= ANY ?\(|IN ?\()'
        AND (COALESCE(qual, '') || COALESCE(with_check, '')) NOT LIKE '%owner%'
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.diag_tickets_owner_temp() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.diag_tickets_owner_temp() TO anon, authenticated;
