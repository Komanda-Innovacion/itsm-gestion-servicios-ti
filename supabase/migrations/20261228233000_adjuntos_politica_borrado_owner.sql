-- ============================================================================
-- H-07 / H-05: permitir que owner y admin borren objetos del bucket
-- `ticket-attachments` al eliminar un ticket (deleteTicket).
--
-- La política histórica "Admins can delete ticket attachments" exigía
-- role = 'admin' (sin owner). El proyecto solo tiene un owner; al eliminar
-- un ticket, `storage.remove()` fallaba en RLS y dejaba objetos huérfanos.
-- Se usa `public.is_admin()` que admite admin y owner.
-- ============================================================================

DROP POLICY IF EXISTS "Admins can delete ticket attachments" ON storage.objects;

CREATE POLICY "Admins can delete ticket attachments"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'ticket-attachments'
    AND public.is_admin()
  );
