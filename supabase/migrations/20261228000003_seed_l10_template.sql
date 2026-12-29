-- ============================================================================
-- Módulo EOS/Traction — Fase 2: plantilla L10 (EOS)
--
-- Inserta la plantilla de reunión "L10 (EOS)" en meeting_templates con la
-- agenda estándar de Level 10 Meeting (7 bloques, 90 minutos en total).
-- La inserción es idempotente: si ya existe una plantilla con el mismo
-- nombre no se duplica.
-- ============================================================================

INSERT INTO public.meeting_templates (name, description, default_location, default_agenda)
SELECT
  'L10 (EOS)',
  'Plantilla Level 10 Meeting (EOS): agenda semanal de 7 bloques (90 minutos).',
  NULL,
  '[
    {"title":"Segue (buenas noticias)","duration_minutes":5},
    {"title":"Scorecard","duration_minutes":5},
    {"title":"Rocks","duration_minutes":5},
    {"title":"Headlines","duration_minutes":5},
    {"title":"Issues List + IDS","duration_minutes":60},
    {"title":"To-Dos","duration_minutes":5},
    {"title":"Concluir","duration_minutes":5}
  ]'::jsonb
WHERE NOT EXISTS (
  SELECT 1 FROM public.meeting_templates WHERE name = 'L10 (EOS)'
);
