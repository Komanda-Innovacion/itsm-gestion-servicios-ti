-- Reescribe diag_politicas_owner_temp corregida + recarga de caché PostgREST.
NOTIFY pgrst, 'reload schema';

CREATE OR REPLACE FUNCTION public.diag_politicas_owner_temp()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN jsonb_build_object(
    'verificado_en', now(),
    'admin_sin_owner', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'tabla', tablename,
        'politica', policyname,
        'cmd', cmd,
        'expresion', left(
          COALESCE(qual, '') ||
          CASE
            WHEN COALESCE(qual, '') <> '' AND COALESCE(with_check, '') <> '' THEN ' | WITH CHECK: '
            ELSE ''
          END ||
          COALESCE(with_check, ''), 240)
      )), '[]'::jsonb)
      FROM pg_policies
      WHERE schemaname = 'public'
        AND (COALESCE(qual, '') || COALESCE(with_check, '')) LIKE '%''admin''%'
        AND (COALESCE(qual, '') || COALESCE(with_check, '')) NOT LIKE '%owner%'
    )
  );
END;
$$;
