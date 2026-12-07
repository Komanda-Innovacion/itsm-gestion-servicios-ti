-- Add sender_email and sender_name to tickets to track unknown email senders
ALTER TABLE public.tickets
  ADD COLUMN IF NOT EXISTS sender_email TEXT,
  ADD COLUMN IF NOT EXISTS sender_name TEXT;

COMMENT ON COLUMN public.tickets.sender_email IS
  'Email address of an external (unregistered) sender when the ticket was created from an inbound email without a matching helpdesk_clients row. Null when the ticket was created internally or when a client was matched.';
COMMENT ON COLUMN public.tickets.sender_name IS
  'Display name parsed from the email From header (or derived from the local-part) for an unregistered sender. Null when a client was matched.';

CREATE INDEX IF NOT EXISTS idx_tickets_sender_email
  ON public.tickets (sender_email)
  WHERE sender_email IS NOT NULL;

-- Backfill sender_email/sender_name from the description prefix used by
-- receive-ticket-email edge function: "**Recibido por correo de:** <email>"
-- Only for tickets that have no client_id and were created from an inbound email.
UPDATE public.tickets
SET sender_email = substring(description from '\*\*Recibido por correo de:\*\*\s*([^\n]+)')
WHERE client_id IS NULL
  AND sender_email IS NULL
  AND description ILIKE '%**Recibido por correo de:**%';

-- Derive sender_name from the local-part of the backfilled sender_email
UPDATE public.tickets
SET sender_name = (
  SELECT initcap(
    replace(
      replace(
        split_part(sender_email, '@', 1),
        '_', ' '
      ),
      '.', ' '
    )
  )
)
WHERE client_id IS NULL
  AND sender_name IS NULL
  AND sender_email IS NOT NULL;

-- One-shot retroactive linking: when a registered client now matches a previously
-- unknown sender email, link the ticket and clear the sender fields (the canonical
-- client info is now tracked via client_id FK).
-- Run this manually after importing/migrating helpdesk_clients to bulk-link past tickets.
-- UPDATE public.tickets t
-- SET client_id = hc.id, sender_email = NULL, sender_name = NULL
-- FROM helpdesk_clients hc
-- WHERE t.sender_email IS NOT NULL
--   AND t.client_id IS NULL
--   AND LOWER(hc.email) = LOWER(t.sender_email);
