-- Add acuerdo_id to meeting_action_items to link action items to acuerdos
ALTER TABLE meeting_action_items
ADD COLUMN acuerdo_id UUID REFERENCES acuerdos(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_meeting_action_items_acuerdo ON meeting_action_items(acuerdo_id);
