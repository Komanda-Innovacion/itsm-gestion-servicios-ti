ALTER TABLE meeting_action_items 
ADD COLUMN IF NOT EXISTS guest_assigned_to TEXT;
