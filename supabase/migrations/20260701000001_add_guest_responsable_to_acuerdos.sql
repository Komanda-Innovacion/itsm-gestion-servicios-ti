-- Add guest_responsable to acuerdos (mirrors guest_assigned_to on meeting_action_items)
-- Allows assigning acuerdos to external/guest users who don't have a profile
ALTER TABLE acuerdos
ADD COLUMN guest_responsable TEXT;

CREATE INDEX IF NOT EXISTS idx_acuerdos_guest_responsable ON acuerdos(guest_responsable);
