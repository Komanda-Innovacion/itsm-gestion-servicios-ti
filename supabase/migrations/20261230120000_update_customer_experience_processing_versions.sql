-- ============================================================================
-- Komanda Intelligence Dashboard — Versiones objetivo Customer Experience 2.1
-- ============================================================================
--
-- Propósito (Fase 4.21-A, preparación local; no ejecutar sin autorización):
--   Actualizar coordinadamente las versiones objetivo almacenadas en
--   public.knowledge_config y los fallbacks de la función de lectura:
--     * prompt_version    : 1.2
--     * schema_version    : 1.1
--     * sanitizer_version : 2.1
--
-- Alcance y guardas:
--   * Solo actualiza las tres claves de versionado de experiencia.
--   * No elimina configuraciones ajenas ni otras claves de knowledge_config.
--   * No modifica análisis históricos, jobs, alertas, tablas operativas ni RLS.
--   * No activa IA, no programa cron y no reprocesa interacciones.
--   * Idempotente: puede reaplicarse sin duplicar filas ni alterar privilegios.
--   * Conserva SECURITY DEFINER, search_path seguro y los privilegios mínimos
--     de ejecución de customer_experience_processing_versions().
-- ============================================================================

INSERT INTO public.knowledge_config AS kc (clave, valor, tipo, descripcion) VALUES
  (
    'ia_experiencia_prompt_version',
    '1.2',
    'texto',
    'Versión de prompt objetivo para análisis de experiencia'
  ),
  (
    'ia_experiencia_schema_version',
    '1.1',
    'texto',
    'Versión de esquema JSON objetivo para análisis de experiencia'
  ),
  (
    'ia_experiencia_sanitizer_version',
    '2.1',
    'texto',
    'Versión del sanitizador objetivo para análisis de experiencia'
  )
ON CONFLICT (clave) DO UPDATE SET
  valor = EXCLUDED.valor,
  tipo = COALESCE(kc.tipo, EXCLUDED.tipo),
  descripcion = COALESCE(kc.descripcion, EXCLUDED.descripcion),
  updated_at = now();

CREATE OR REPLACE FUNCTION public.customer_experience_processing_versions()
RETURNS TABLE (prompt_version text, schema_version text, sanitizer_version text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT
    COALESCE(
      (SELECT NULLIF(btrim(kc.valor), '') FROM public.knowledge_config kc
        WHERE kc.clave = 'ia_experiencia_prompt_version'),
      '1.2'
    ),
    COALESCE(
      (SELECT NULLIF(btrim(kc.valor), '') FROM public.knowledge_config kc
        WHERE kc.clave = 'ia_experiencia_schema_version'),
      '1.1'
    ),
    COALESCE(
      (SELECT NULLIF(btrim(kc.valor), '') FROM public.knowledge_config kc
        WHERE kc.clave = 'ia_experiencia_sanitizer_version'),
      '2.1'
    );
$$;

REVOKE ALL ON FUNCTION public.customer_experience_processing_versions()
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.customer_experience_processing_versions()
  TO service_role;

NOTIFY pgrst, 'reload schema';
