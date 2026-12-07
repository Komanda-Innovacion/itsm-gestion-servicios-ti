-- Diagnóstico completo del bloqueo de tickets para owner:
-- 1) Todas las políticas de las tablas del dominio Help Desk.
-- 2) Simulación real de la sesión owner (SET ROLE authenticated + claims JWT
--    locales) para contar filas visibles por RLS.
-- 3) Políticas de cualquier tabla con listas de roles (ARRAY or IN) que aún
--    no incluyan owner (patrón ANY o IN).
NOTIFY pgrst, 'reload schema';

CREATE OR REPLACE FUNCTION public.diag_tickets_owner_temp()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner uuid;
  v_claims text;
  res jsonb;
  v_tickets integer;
  v_comments integer;
  v_visible integer;
  v_visible_technician integer;
  v_ctx text;
BEGIN
  -- 1. Políticas de las tablas del Help Desk
  res := jsonb_build_object(
    'politicas_tickets', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'tabla', tablename, 'politica', policyname, 'cmd', cmd,
        'expresion', left(COALESCE(qual, '') ||
          CASE WHEN COALESCE(qual, '') <> '' AND COALESCE(with_check, '') <> '' THEN ' ++ CHECK: ' ELSE '' END ||
          COALESCE(with_check, ''), 220)
      )), '[]'::jsonb)
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename IN ('tickets', 'ticket_comments', 'ticket_attachments')
    ),
    'rls_datasets', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('tabla', c.relname, 'rls', c.relrowsecurity)), '[]'::jsonb)
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname IN ('tickets', 'ticket_comments', 'ticket_attachments')
    )
  );

  -- 2. Simulación de la sesión owner
  SELECT id INTO v_owner FROM public.profiles WHERE username = 'eavalos@towerpizza.net';
  v_claims := '{"sub":"' || v_owner::text || '","role":"authenticated"}'::text;

  PERFORM set_config('request.jwt.claims', v_claims, true);
  PERFORM set_config('role', 'authenticated', true);

  SELECT count(*) INTO v_tickets FROM public.tickets;
  SELECT count(*) INTO v_comments FROM public.ticket_comments;
  SELECT count(*) INTO v_ctx FROM public.ticket_visibilities;

  -- 3. Listas ANY (ARRAY[...roles...]) sin owner (todas las tablas)
  res := res || jsonb_build_object(
    'owner_simulado', jsonb_build_object(
      'tickets', v_tickets, 'ticket_comments', v_comments, 'visibilidades', v_ctx
    ),
    'listas_sin_owner', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'tabla', tablename, 'politica', policyname, 'cmd', cmd,
        'expresion', left(exp, 160)
      )), '[]'::jsonb)
      FROM (
        SELECT tablename, policyname, cmd,
               COALESCE(qual, '') || COALESCE(with_check, '') AS exp
        FROM pg_policies
        WHERE schemaname = 'public'
          AND (COALESCE(qual, '') || COALESCE(with_check, ''))
              ~ 'ANY \(ARRAY\[''admin'''
      ) lists
    )
  );

  -- Reset (por higiene, aunque el set local muere con la transacción)
  PERFORM set_config('role', 'postgres', false);

  RETURN res;
END;
$$;

REVOKE ALL ON FUNCTION public.diag_tickets_owner_temp() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.diag_tickets_owner_temp() TO anon, authenticated;
