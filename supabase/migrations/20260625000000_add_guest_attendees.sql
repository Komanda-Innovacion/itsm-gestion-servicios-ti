-- Allow external guests in meeting attendees
ALTER TABLE meeting_attendees
  ALTER COLUMN user_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS guest_name TEXT,
  ADD COLUMN IF NOT EXISTS guest_email TEXT,
  ADD CONSTRAINT check_attendee_identity
    CHECK (user_id IS NOT NULL OR guest_name IS NOT NULL);

-- Drop old unique constraint and create one that handles NULL user_id
ALTER TABLE meeting_attendees
  DROP CONSTRAINT IF EXISTS meeting_attendees_meeting_id_user_id_key,
  ADD CONSTRAINT meeting_attendees_meeting_id_user_id_key UNIQUE (meeting_id, user_id);
