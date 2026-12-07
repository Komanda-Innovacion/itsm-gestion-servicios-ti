-- Make client_id nullable for tickets created from unknown email senders
ALTER TABLE public.tickets ALTER COLUMN client_id DROP NOT NULL;