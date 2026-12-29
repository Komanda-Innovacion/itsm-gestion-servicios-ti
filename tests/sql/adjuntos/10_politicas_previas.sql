-- ============================================================================
-- Estado PREVIO real de las políticas de adjuntos (P0.8 ETAPA 3.4).
--
-- Reproduce, literalmente, las políticas que estaban vigentes antes de la
-- ETAPA 3.4, y **demuestra el bypass** con las mismas consultas que la
-- Storage API haría:
--
--   · 20251211181402_e1b95bce-….sql  (bucket y políticas iniciales)
--   · 20261022000001_portal_de_soporte.sql:291-324 (bucket privado y
--     políticas del Portal de Soporte; el DROP de "Authenticated users can
--     upload ticket attachments" ocurre en la línea 299)
--   · 20261105000000_optimize_helpdesk_perf.sql:200-223 (RLS de
--     public.ticket_attachments)
--
-- El bypass se demuestra aquí: un usuario staff y el cliente de un ticket
-- pueden insertar objetos ARBITRARIOS (un .exe, una rutaTraversal) en el
-- bucket. La aceptación comprueba que, tras aplicar la migración de la
-- ETAPA 3.4, esas mismas operaciones se rechazan.
-- ============================================================================

\set ON_ERROR_STOP on

-- ── Bucket (20251211181402) ────────────────────────────────────────────────
INSERT INTO storage.buckets (id, name, public)
VALUES ('ticket-attachments', 'ticket-attachments', true)
ON CONFLICT (id) DO NOTHING;

-- ── Políticas de storage.objects (20261022000001:291-324) ──────────────────
UPDATE storage.buckets
SET public = false
WHERE id = 'ticket-attachments';

DROP POLICY IF EXISTS "Authenticated users can upload ticket attachments" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can view ticket attachments" ON storage.objects;

CREATE POLICY "Portal: staff y cliente suben adjuntos a sus tickets"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'ticket-attachments'
  AND (
    public.portal_is_support_staff()
    OR (
      (storage.foldername(name))[1] = 'tickets'
      AND public.portal_can_view_attachment_path(name)
    )
  )
);

CREATE POLICY "Portal: staff y cliente leen adjuntos de sus tickets"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'ticket-attachments'
  AND public.portal_can_view_attachment_path(name)
);

-- Política heredada de 20251211181402 (sin cláusula TO → aplica a PUBLIC).
CREATE POLICY "Admins can delete ticket attachments"
ON storage.objects
FOR DELETE
USING (
  bucket_id = 'ticket-attachments'
  AND EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  )
);

-- ── RLS de public.ticket_attachments (20261105000000:200-223) ───────────────
DROP POLICY IF EXISTS "Admins can update ticket attachments" ON public.ticket_attachments;
CREATE POLICY "Admins can update ticket attachments"
  ON public.ticket_attachments FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can delete ticket attachments" ON public.ticket_attachments;
CREATE POLICY "Admins can delete ticket attachments"
  ON public.ticket_attachments FOR DELETE
  TO authenticated
  USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Portal: staff y cliente ven adjuntos de sus tickets" ON public.ticket_attachments;
CREATE POLICY "Portal: staff y cliente ven adjuntos de sus tickets"
  ON public.ticket_attachments FOR SELECT
  TO authenticated
  USING ((SELECT public.portal_can_view_ticket(ticket_id)));

DROP POLICY IF EXISTS "Portal: staff y cliente suben adjuntos a sus tickets" ON public.ticket_attachments;
CREATE POLICY "Portal: staff y cliente suben adjuntos a sus tickets"
  ON public.ticket_attachments FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.portal_can_view_ticket(ticket_id)));

-- ── Datos de prueba ────────────────────────────────────────────────────────
INSERT INTO storage.buckets (id, name, public) VALUES ('otro-bucket', 'otro-bucket', false)
  ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, role, email) VALUES
  ('11111111-1111-1111-1111-111111111111', 'admin',    'staff@prueba.local'),
  ('22222222-2222-2222-2222-222222222222', 'tecnico',  'tecnico@prueba.local'),
  ('33333333-3333-3333-3333-333333333333', 'cliente',  'cliente@prueba.local'),
  ('44444444-4444-4444-4444-444444444444', 'cliente',  'otro@prueba.local')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.helpdesk_clients (id, email) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001', 'cliente@prueba.local')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.tickets (id, ticket_number, title, client_id, sender_email) VALUES
  ('6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f', 'TCK-0001', 'Ticket del cliente', 'aaaaaaaa-0000-0000-0000-000000000001', NULL),
  ('7a2b3c4d-5e6f-4a7b-8c9d-1b2c3d4e5f60', 'TCK-0002', 'Ticket ajeno',        NULL, 'ajeno@prueba.local')
ON CONFLICT (id) DO NOTHING;

-- ── DEMOSTRACIÓN DEL BYPASS (estado previo) ────────────────────────────────
-- Un staff inserta un ejecutable con ruta arbitraria: la política lo permite.
DO $$
BEGIN
  EXECUTE 'SET ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
  PERFORM set_config('request.jwt.claims', '{"email":"staff@prueba.local","role":"authenticated"}', false);

  BEGIN
    INSERT INTO storage.objects (bucket_id, name, owner)
    VALUES ('ticket-attachments', 'tickets/6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f/payload.exe', NULL);
    PERFORM test.afirmar(true, 'BYPASS: el staff pudo insertar un .exe en el bucket (estado previo)');
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'FALLO:%' THEN RAISE; END IF;
    RAISE EXCEPTION 'FALLO: se esperaba el bypass en el estado previo, pero se rejections: %', SQLERRM;
  END;

  -- El cliente del ticket también: la política le abre la puerta.
  PERFORM set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
  PERFORM set_config('request.jwt.claims', '{"email":"cliente@prueba.local","role":"authenticated"}', false);
  BEGIN
    INSERT INTO storage.objects (bucket_id, name, owner)
    VALUES ('ticket-attachments', 'tickets/6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f/../../otro/atajo.exe', NULL);
    PERFORM test.afirmar(true, 'BYPASS: el cliente pudo insertar una ruta arbitraria (estado previo)');
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'FALLO:%' THEN RAISE; END IF;
    RAISE EXCEPTION 'FALLO: se esperaba el bypass en el estado previo, pero se rejections: %', SQLERRM;
  END;

  EXECUTE 'RESET ROLE';
  RAISE NOTICE 'BYPASS reproducido en el estado previo: staff y cliente escriben libremente en el bucket.';
END $$;

-- Limpia los objetos del bypass para que la aceptación parta de cero.
DELETE FROM storage.objects WHERE bucket_id = 'ticket-attachments';
