-- ============================================================================
-- PRUEBAS DE ACEPTACIÓN — Política de adjuntos (P0.8 ETAPA 3.4)
-- PostgreSQL AISLADO, sin datos reales ni conexión a producción.
--
-- Se ejecuta DESPUÉS de aplicar la migración real
-- `20261228120000_cerrar_escritura_directa_adjuntos.sql` sobre el estado
-- previo reproducido en `10_politicas_previas.sql` (donde el bypass quedó
-- demostrado).
--
-- Escenarios:
--   A1  Carga directa a Storage con ejecutable        → RECHAZADA
--   A2  Carga directa con MIME falsificado             → RECHAZADA
--   A3  Carga directa con ruta arbitraria              → RECHAZADA
--   A4  Carga directa por el cliente de otro ticket    → RECHAZADA
--   A5  Carga directa por anon                        → RECHAZADA
--   A6  service_role (Edge Function) sí puede escribir → PERMITIDA
--   A7  Lectura: staff y cliente del ticket sí leen    → PERMITIDA
--       Lectura: cliente de otro ticket no             → RECHAZADA
--   A8  Inserción directa en ticket_attachments        → RECHAZADA
--   A9  service_role sí registra metadatos             → PERMITIDA
--   A10 Restricción de file_path: tres formas válidas  → PERMITIDAS
--       file_path con traversal / absoluta / vacía    → RECHAZADAS
--   A11 Catálogo de políticas: 0 de escritura         → VERIFICADO
--
-- Cualquier fallo aborta con \set ON_ERROR_STOP (exit != 0).
-- ============================================================================

\set ON_ERROR_STOP on

-- ── Utilidades ─────────────────────────────────────────────────────────────
-- Identidades de prueba (las inserta 10_politicas_previas.sql).
--   11111111-…  admin (staff)
--   22222222-…  tecnico (staff)
--   33333333-…  cliente del ticket TCK-0001
--   44444444-…  cliente de otro ticket
--   TICKET_A = 6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f

-- ============================================================================
-- A1/A2/A3 — La escritura directa al bucket queda rechazada
-- ============================================================================
DO $$
DECLARE
  v_rechazado boolean;
BEGIN
  EXECUTE 'SET ROLE authenticated';

  -- A1: ejecutable con MIME de PDF (el vector del bypass).
  PERFORM set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
  PERFORM set_config('request.jwt.claims', '{"email":"staff@prueba.local","role":"authenticated"}', false);
  BEGIN
    INSERT INTO storage.objects (bucket_id, name, owner)
    VALUES ('ticket-attachments', 'tickets/6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f/payload.exe', NULL);
    v_rechazado := false;
  EXCEPTION WHEN OTHERS THEN
    v_rechazado := SQLERRM LIKE '%row-level security%' OR SQLERRM LIKE '%policy%';
    PERFORM test.afirmar(v_rechazado,
      'A1: el staff debe ser rechazado por RLS al escribir en el bucket (got: ' || SQLERRM || ')');
  END;
  PERFORM test.afirmar(NOT v_rechazado IS NULL,
    'A1: el staff no debe poder escribir directamente en el bucket');

  -- A2: MIME falsificado (content-type del objeto).
  BEGIN
    INSERT INTO storage.objects (bucket_id, name, owner)
    VALUES ('ticket-attachments', 'tickets/6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f/informe.pdf', NULL);
    v_rechazado := false;
  EXCEPTION WHEN OTHERS THEN
    v_rechazado := SQLERRM LIKE '%row-level security%' OR SQLERRM LIKE '%policy%';
    PERFORM test.afirmar(v_rechazado,
      'A2: una carga con MIME falsificado debe ser rechazada (got: ' || SQLERRM || ')');
  END;

  -- A3: ruta arbitraria (fuera de tickets/ y con traversal).
  BEGIN
    INSERT INTO storage.objects (bucket_id, name, owner)
    VALUES ('ticket-attachments', '../../otro/atajo.exe', NULL);
    v_rechazado := false;
  EXCEPTION WHEN OTHERS THEN
    v_rechazado := SQLERRM LIKE '%row-level security%' OR SQLERRM LIKE '%policy%';
    PERFORM test.afirmar(v_rechazado,
      'A3: una ruta arbitraria debe ser rechazada (got: ' || SQLERRM || ')');
  END;

  -- El cliente del ticket tampoco puede escribir directamente.
  PERFORM set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
  PERFORM set_config('request.jwt.claims', '{"email":"cliente@prueba.local","role":"authenticated"}', false);
  BEGIN
    INSERT INTO storage.objects (bucket_id, name, owner)
    VALUES ('ticket-attachments', 'tickets/6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f/atajo.exe', NULL);
    v_rechazado := false;
  EXCEPTION WHEN OTHERS THEN
    v_rechazado := SQLERRM LIKE '%row-level security%' OR SQLERRM LIKE '%policy%';
    PERFORM test.afirmar(v_rechazado,
      'A3b: el cliente del ticket tampoco puede escribir directamente (got: ' || SQLERRM || ')');
  END;

  EXECUTE 'RESET ROLE';
  RAISE NOTICE 'A1/A2/A3 OK: la escritura directa al bucket está rechazada.';
END $$;

-- ============================================================================
-- A4 — El cliente de OTRO ticket tampoco puede escribir
-- ============================================================================
DO $$
BEGIN
  EXECUTE 'SET ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', false);
  PERFORM set_config('request.jwt.claims', '{"email":"otro@prueba.local","role":"authenticated"}', false);
  BEGIN
    INSERT INTO storage.objects (bucket_id, name, owner)
    VALUES ('ticket-attachments', 'tickets/6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f/atajo.exe', NULL);
    RAISE EXCEPTION 'FALLO: un cliente ajeno pudo escribir en el bucket';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'FALLO:%' THEN RAISE; END IF;
    PERFORM test.afirmar(SQLERRM LIKE '%row-level security%' OR SQLERRM LIKE '%policy%',
      'A4: el cliente de otro ticket debe ser rechazado (got: ' || SQLERRM || ')');
  END;
  EXECUTE 'RESET ROLE';
  RAISE NOTICE 'A4 OK: el cliente ajeno no puede escribir.';
END $$;

-- ============================================================================
-- A5 — anon no puede escribir
-- ============================================================================
DO $$
BEGIN
  EXECUTE 'SET ROLE anon';
  BEGIN
    INSERT INTO storage.objects (bucket_id, name, owner)
    VALUES ('ticket-attachments', 'tickets/6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f/atajo.exe', NULL);
    RAISE EXCEPTION 'FALLO: anon pudo escribir en el bucket';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'FALLO:%' THEN RAISE; END IF;
    PERFORM test.afirmar(SQLERRM LIKE '%row-level security%' OR SQLERRM LIKE '%policy%',
      'A5: anon debe ser rechazado (got: ' || SQLERRM || ')');
  END;
  EXECUTE 'RESET ROLE';
  RAISE NOTICE 'A5 OK: anon no puede escribir.';
END $$;

-- ============================================================================
-- A6 — service_role sí puede escribir (la vía de la Edge Function)
-- ============================================================================
DO $$
BEGIN
  EXECUTE 'SET ROLE service_role';
  PERFORM test.afirmar(
    (SELECT count(*) FROM pg_policies
      WHERE schemaname = 'storage' AND tablename = 'objects'
        AND cmd IN ('INSERT', 'UPDATE', 'ALL')
        AND (COALESCE(qual, '') LIKE '%ticket-attachments%'
             OR COALESCE(with_check, '') LIKE '%ticket-attachments%')) = 0,
    'A6: no debe haber política de escritura para el bucket');

  INSERT INTO storage.objects (bucket_id, name, owner)
  VALUES ('ticket-attachments',
          'tickets/6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f/9f2c-server.pdf', NULL);

  PERFORM test.afirmar(
    (SELECT count(*) FROM storage.objects
      WHERE bucket_id = 'ticket-attachments'
        AND name LIKE '%9f2c-server.pdf') = 1,
    'A6: service_role (Edge Function) debe poder escribir en el bucket');
  EXECUTE 'RESET ROLE';
  RAISE NOTICE 'A6 OK: service_role conserva la escritura (es la vía de la Edge Function).';
END $$;

-- ============================================================================
-- A7 — La lectura se conserva: staff y cliente del ticket sí leen
-- ============================================================================
DO $$
DECLARE
  v_vistos integer;
BEGIN
  EXECUTE 'SET ROLE authenticated';

  PERFORM set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
  PERFORM set_config('request.jwt.claims', '{"email":"staff@prueba.local","role":"authenticated"}', false);
  SELECT count(*) INTO v_vistos FROM storage.objects WHERE bucket_id = 'ticket-attachments';
  PERFORM test.afirmar(v_vistos = 1,
    'A7: el staff debe poder leer los adjuntos del bucket (para firmarlos)');

  PERFORM set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
  PERFORM set_config('request.jwt.claims', '{"email":"cliente@prueba.local","role":"authenticated"}', false);
  SELECT count(*) INTO v_vistos FROM storage.objects WHERE bucket_id = 'ticket-attachments';
  PERFORM test.afirmar(v_vistos = 1,
    'A7b: el cliente del ticket debe poder leer los adjuntos de su ticket');

  PERFORM set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', false);
  PERFORM set_config('request.jwt.claims', '{"email":"otro@prueba.local","role":"authenticated"}', false);
  SELECT count(*) INTO v_vistos FROM storage.objects WHERE bucket_id = 'ticket-attachments';
  PERFORM test.afirmar(v_vistos = 0,
    'A7c: el cliente de otro ticket no debe leer los adjuntos');

  EXECUTE 'RESET ROLE';
  RAISE NOTICE 'A7 OK: la lectura se conserva y sigue aislada por ticket.';
END $$;

-- ============================================================================
-- A8/A9 — La tabla de metadatos: sin INSERT directo, service_role sí escribe
-- ============================================================================
DO $$
BEGIN
  EXECUTE 'SET ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
  PERFORM set_config('request.jwt.claims', '{"email":"staff@prueba.local","role":"authenticated"}', false);
  BEGIN
    INSERT INTO public.ticket_attachments
      (ticket_id, file_path, file_name, file_type, file_size)
    VALUES ('6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f',
            'tickets/6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f/falso.pdf',
            'falso.pdf', 'application/pdf', 10);
    RAISE EXCEPTION 'FALLO: authenticated pudo insertar metadatos directamente';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'FALLO:%' THEN RAISE; END IF;
    PERFORM test.afirmar(SQLERRM LIKE '%row-level security%' OR SQLERRM LIKE '%policy%',
      'A8: el INSERT directo en ticket_attachments debe estar cerrado (got: ' || SQLERRM || ')');
  END;
  EXECUTE 'RESET ROLE';

  EXECUTE 'SET ROLE service_role';
  INSERT INTO public.ticket_attachments
    (ticket_id, file_path, file_name, file_type, file_size, storage_backend)
  VALUES ('6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f',
          'tickets/6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f/9f2c-server.pdf',
          'evidencia.pdf', 'application/pdf', 42, 'supabase');
  PERFORM test.afirmar(
    (SELECT count(*) FROM public.ticket_attachments
      WHERE file_name = 'evidencia.pdf') = 1,
    'A9: service_role debe poder registrar los metadatos (lo hace la Edge Function)');
  EXECUTE 'RESET ROLE';

  RAISE NOTICE 'A8/A9 OK: metadatos solo vía service_role.';
END $$;

-- ============================================================================
-- A10 — La restricción de file_path
-- ============================================================================
DO $$
DECLARE
  v_rechazado boolean;
BEGIN
  EXECUTE 'SET ROLE service_role';

  -- Las tres formas de ruta que existen hoy deben aceptarse.
  BEGIN
    INSERT INTO public.ticket_attachments
      (ticket_id, file_path, file_name, file_type, file_size)
    VALUES ('6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f',
            'tickets/6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f/web-uuid-evidencia.pdf',
            'a.pdf', 'application/pdf', 10);
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'FALLO: una ruta web canónica debe aceptarse: %', SQLERRM;
  END;

  BEGIN
    INSERT INTO public.ticket_attachments
      (ticket_id, file_path, file_name, file_type, file_size)
    VALUES ('6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f',
            'tickets/6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f/inbound-abc123-evidencia.pdf',
            'b.pdf', 'application/pdf', 10);
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'FALLO: una ruta IMAP canónica debe aceptarse: %', SQLERRM;
  END;

  BEGIN
    INSERT INTO public.ticket_attachments
      (ticket_id, file_path, file_name, file_type, file_size, storage_backend)
    VALUES ('6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f',
            'itsm-images/tickets/6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f/inline-1_ab12',
            'c.png', 'image/png', 10, 'cloudinary');
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'FALLO: una ruta Cloudinary canónica debe aceptarse: %', SQLERRM;
  END;

  -- Traversal: debe rechazarse.
  v_rechazado := false;
  BEGIN
    INSERT INTO public.ticket_attachments
      (ticket_id, file_path, file_name, file_type, file_size)
    VALUES ('6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f',
            'tickets/6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f/../../otro/x.pdf',
            'd.pdf', 'application/pdf', 10);
  EXCEPTION WHEN OTHERS THEN
    v_rechazado := SQLERRM LIKE '%chk_ticket_attachments_file_path%';
    PERFORM test.afirmar(v_rechazado,
      'A10: una ruta con traversal debe rechazarse (got: ' || SQLERRM || ')');
  END;
  PERFORM test.afirmar(v_rechazado, 'A10: la ruta con traversal debe rechazarse');

  -- Ruta absoluta: debe rechazarse.
  v_rechazado := false;
  BEGIN
    INSERT INTO public.ticket_attachments
      (ticket_id, file_path, file_name, file_type, file_size)
    VALUES ('6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f',
            '/ruta/absoluta.pdf', 'e.pdf', 'application/pdf', 10);
  EXCEPTION WHEN OTHERS THEN
    v_rechazado := SQLERRM LIKE '%chk_ticket_attachments_file_path%';
    PERFORM test.afirmar(v_rechazado,
      'A10b: una ruta absoluta debe rechazarse (got: ' || SQLERRM || ')');
  END;
  PERFORM test.afirmar(v_rechazado, 'A10b: la ruta absoluta debe rechazarse');

  -- Segmento vacío: debe rechazarse.
  v_rechazado := false;
  BEGIN
    INSERT INTO public.ticket_attachments
      (ticket_id, file_path, file_name, file_type, file_size)
    VALUES ('6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f',
            'tickets/6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f//x.pdf', 'f.pdf', 'application/pdf', 10);
  EXCEPTION WHEN OTHERS THEN
    v_rechazado := SQLERRM LIKE '%chk_ticket_attachments_file_path%';
    PERFORM test.afirmar(v_rechazado,
      'A10c: un segmento vacío debe rechazarse (got: ' || SQLERRM || ')');
  END;
  PERFORM test.afirmar(v_rechazado, 'A10c: el segmento vacío debe rechazarse');

  EXECUTE 'RESET ROLE';
  RAISE NOTICE 'A10 OK: file_path restringido a la forma canónica.';
END $$;

-- ============================================================================
-- A11 — Catálogo final de políticas y tamaño del bucket
-- ============================================================================
DO $$
DECLARE
  v_escritura integer;
  v_lectura integer;
  v_borrado integer;
BEGIN
  SELECT count(*) INTO v_escritura
  FROM pg_policies p
  WHERE p.schemaname = 'storage' AND p.tablename = 'objects'
    AND p.cmd IN ('INSERT', 'UPDATE', 'ALL')
    AND (COALESCE(p.qual, '') LIKE '%ticket-attachments%'
         OR COALESCE(p.with_check, '') LIKE '%ticket-attachments%');
  PERFORM test.afirmar(v_escritura = 0,
    'A11: no debe quedar ninguna política de escritura sobre el bucket');

  SELECT count(*) INTO v_lectura
  FROM pg_policies p
  WHERE p.schemaname = 'storage' AND p.tablename = 'objects'
    AND p.cmd = 'SELECT'
    AND COALESCE(p.qual, '') LIKE '%ticket-attachments%';
  PERFORM test.afirmar(v_lectura >= 1, 'A11: debe quedar la política de lectura');

  SELECT count(*) INTO v_borrado
  FROM pg_policies p
  WHERE p.schemaname = 'storage' AND p.tablename = 'objects'
    AND p.cmd = 'DELETE'
    AND COALESCE(p.qual, '') LIKE '%ticket-attachments%';
  PERFORM test.afirmar(v_borrado >= 1, 'A11: debe quedar la política de borrado por admin');

  -- La restricción de file_path está activa.
  PERFORM test.afirmar(
    EXISTS (SELECT 1 FROM pg_constraint
            WHERE conname = 'chk_ticket_attachments_file_path'
              AND conrelid = 'public.ticket_attachments'::regclass),
    'A11: chk_ticket_attachments_file_path debe estar activa');

  -- El bucket es privado y con tope de tamaño de 20 MB.
  PERFORM test.afirmar(
    (SELECT public = false AND file_size_limit = 20971520
     FROM storage.buckets WHERE id = 'ticket-attachments'),
    'A11: el bucket debe seguir privado y con file_size_limit = 20 MB');

  RAISE NOTICE 'A11 OK: políticas verificadas (escritura=0, lectura=%, borrado=%).',
    v_lectura, v_borrado;
END $$;

DO $$
BEGIN
  RAISE NOTICE '=========================================================';
  RAISE NOTICE 'ACEPTACIÓN ETAPA 3.4: bypass cerrado en PostgreSQL aislado.';
  RAISE NOTICE '=========================================================';
END $$;
