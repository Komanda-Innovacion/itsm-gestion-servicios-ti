-- ============================================================================
-- DIAGNÓSTICO TEMPORAL: políticas del esquema public que restringen por
-- perfil/rol ('admin' en la expresión) pero aún NO incluyen 'owner', más
-- todas las políticas en tablas del dominio Help Desk (para el contexto).
-- Legible vía PostgREST (anon). Se retira tras su lectura.
-- ============================================================================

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
        'expresion', left(COALESCE(qual, '') || CASE
          WHEN COALESCE(qual, '') <> '' AND COALESCE(with_check, '') <> '' THEN ' | WITH CHECK: '
          ELSE ''
        END || COALESCE(with_check, ''), 240)
      )), '[]'::jsonb)
      FROM pg_policies
      WHERE schemaname = 'public'
        AND (COALESCE(qual, '') || COALESCE(with_check, '')) LIKE '%''admin''%'
        AND (COALESCE(qual, '') || COALESCE(with_check, '')) NOT LIKE '%owner%'
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.diag_politicas_owner_temp() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.diag_politicas_owner_temp() TO anon, authenticated;
