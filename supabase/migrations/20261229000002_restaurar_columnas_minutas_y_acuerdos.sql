-- ============================================================================
-- Restaurar columnas faltantes de minutas y acuerdos (deriva por restauración)
--
-- Las migraciones 20260625000000, 20260626213656, 20260630000001 y
-- 20260701000001 figuran como aplicadas en schema_migrations, pero el esquema
-- físico de producción no las refleja (base restaurada después de aplicarlas).
-- Esta migración es idempotente y restaura lo que el código ya espera:
--   * meeting_attendees: user_id nullable, guest_name, guest_email y CHECK
--     de identidad para invitados externos.
--   * meeting_action_items: guest_assigned_to y acuerdo_id (+ índice).
--   * acuerdos: guest_responsable (+ índice).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. meeting_attendees — invitados externos
-- ----------------------------------------------------------------------------
ALTER TABLE public.meeting_attendees
  ALTER COLUMN user_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS guest_name TEXT,
  ADD COLUMN IF NOT EXISTS guest_email TEXT;

ALTER TABLE public.meeting_attendees
  DROP CONSTRAINT IF EXISTS check_attendee_identity;

ALTER TABLE public.meeting_attendees
  ADD CONSTRAINT check_attendee_identity
  CHECK (user_id IS NOT NULL OR guest_name IS NOT NULL);

-- ----------------------------------------------------------------------------
-- 2. meeting_action_items — responsable invitado y enlace a acuerdos
-- ----------------------------------------------------------------------------
ALTER TABLE public.meeting_action_items
  ADD COLUMN IF NOT EXISTS guest_assigned_to TEXT;

ALTER TABLE public.meeting_action_items
  ADD COLUMN IF NOT EXISTS acuerdo_id UUID REFERENCES public.acuerdos(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_meeting_action_items_acuerdo
  ON public.meeting_action_items (acuerdo_id);

-- ----------------------------------------------------------------------------
-- 3. acuerdos — responsable invitado
-- ----------------------------------------------------------------------------
ALTER TABLE public.acuerdos
  ADD COLUMN IF NOT EXISTS guest_responsable TEXT;

CREATE INDEX IF NOT EXISTS idx_acuerdos_guest_responsable
  ON public.acuerdos (guest_responsable);

NOTIFY pgrst, 'reload schema';
