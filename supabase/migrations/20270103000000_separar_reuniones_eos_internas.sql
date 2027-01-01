-- ============================================================================
-- Separación estricta de dominio: EOS interno vs. Minutas externas
--
-- Agrega tipo y ámbito a meeting_minutes:
--   * external / external: reuniones con clientes y proveedores (Minutas/Acuerdos).
--   * l10 / internal: reuniones internas de Komanda (EOS / L10).
--
-- Solo se reclasifican como L10 interno los registros históricos que
-- claramente fueron creados por EOS (plantilla "L10 (EOS)" y título con el
-- prefijo "L10 (EOS)"). Cualquier minuta externa mezclada, como las de
-- clientes, permanece como external/external.
-- ============================================================================

ALTER TABLE public.meeting_minutes
  ADD COLUMN IF NOT EXISTS meeting_type TEXT NOT NULL DEFAULT 'external',
  ADD COLUMN IF NOT EXISTS meeting_scope TEXT NOT NULL DEFAULT 'external';

ALTER TABLE public.meeting_minutes
  DROP CONSTRAINT IF EXISTS meeting_minutes_meeting_type_check,
  DROP CONSTRAINT IF EXISTS meeting_minutes_meeting_scope_check,
  DROP CONSTRAINT IF EXISTS meeting_minutes_dominio_check;

ALTER TABLE public.meeting_minutes
  ADD CONSTRAINT meeting_minutes_meeting_type_check
    CHECK (meeting_type IN ('external', 'l10')),
  ADD CONSTRAINT meeting_minutes_meeting_scope_check
    CHECK (meeting_scope IN ('external', 'internal')),
  ADD CONSTRAINT meeting_minutes_dominio_check
    CHECK (
      (meeting_type = 'l10' AND meeting_scope = 'internal')
      OR (meeting_type = 'external' AND meeting_scope = 'external')
    );

UPDATE public.meeting_minutes m
SET meeting_type = 'l10',
    meeting_scope = 'internal'
FROM public.meeting_templates t
WHERE m.template_id = t.id
  AND t.name = 'L10 (EOS)'
  AND m.title ILIKE 'L10 (EOS)%'
  AND (m.meeting_type <> 'l10' OR m.meeting_scope <> 'internal');

CREATE INDEX IF NOT EXISTS idx_meeting_minutes_eos_internal
  ON public.meeting_minutes (date DESC)
  WHERE meeting_type = 'l10' AND meeting_scope = 'internal';

CREATE INDEX IF NOT EXISTS idx_meeting_minutes_external
  ON public.meeting_minutes (date DESC)
  WHERE meeting_type = 'external' AND meeting_scope = 'external';

NOTIFY pgrst, 'reload schema';
