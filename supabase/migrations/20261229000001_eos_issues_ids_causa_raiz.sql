-- ============================================================================
-- Módulo EOS/Traction — Fase 2: flujo IDS completo en eos_issues
--
-- Por qué se agrega una migración nueva en lugar de reescribir la Fase 1:
--   * La tabla eos_issues creada en 20261229000000_eos_fase_1.sql no tiene
--     la columna causa_raiz que exige el cierre de IDS.
--   * Su CHECK de estado permitía 'en_discusion' pero no 'en_resolucion',
--     paso explícito del flujo abierto -> en_analisis -> en_resolucion ->
--     resuelto.
-- Se conserva 'en_discusion' como valor heredado válido para no romper datos
-- existentes. No se modifica ninguna otra tabla.
-- ============================================================================

ALTER TABLE public.eos_issues
  ADD COLUMN IF NOT EXISTS causa_raiz text;

ALTER TABLE public.eos_issues
  DROP CONSTRAINT IF EXISTS eos_issues_estado_check;

ALTER TABLE public.eos_issues
  ADD CONSTRAINT eos_issues_estado_check
  CHECK (estado IN (
    'abierto', 'en_analisis', 'en_discusion', 'en_resolucion',
    'resuelto', 'descartado'
  ));

NOTIFY pgrst, 'reload schema';
