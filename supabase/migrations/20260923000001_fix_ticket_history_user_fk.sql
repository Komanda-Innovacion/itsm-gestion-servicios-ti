-- Fix: ticket_history.user_id debe referenciar profiles(id) como ticket_comments.user_id,
-- para que el embed PostgREST `profiles:user_id(...)` del timeline funcione.
-- (Los valores son los mismos UUIDs de auth.users; profiles.id = auth uid en este proyecto.)

ALTER TABLE ticket_history DROP CONSTRAINT IF EXISTS ticket_history_user_id_fkey;

ALTER TABLE ticket_history
    ADD CONSTRAINT ticket_history_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE SET NULL;

COMMENT ON CONSTRAINT ticket_history_user_id_fkey ON ticket_history
    IS 'FK a profiles para permitir embed PostgREST del actor en el timeline';
