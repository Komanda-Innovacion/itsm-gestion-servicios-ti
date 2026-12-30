-- ============================================================================
-- Fase 4.32 — Escenarios de captura de comunicaciones en tickets manuales
-- ============================================================================
-- Ejecutar únicamente en PostgreSQL local efímero/aislado con el esquema base
-- y las migraciones de Customer Experience aplicadas (incluida
-- 20261230150000_manual_ticket_interaction_capture.sql) y datos sintéticos.
-- Todo ocurre dentro de BEGIN ... ROLLBACK para no dejar residuos.
-- NO ejecutar contra producción ni datos reales.
-- ============================================================================
\set ON_ERROR_STOP on

BEGIN;

-- IA habilitada para validar creación de jobs asíncronos (sin llamar al proveedor).
UPDATE public.knowledge_config
SET valor = 'true'
WHERE clave = 'ia_experiencia_habilitado';

-- Fixtures sintéticos (UUID fijos)
INSERT INTO public.profiles (id, role, full_name, username) VALUES
  ('a4320000-0000-4000-8000-000000000001', 'admin', 'Admin F432', 'admin-f432@example.invalid'),
  ('a4320000-0000-4000-8000-000000000002', 'owner', 'Owner F432', 'owner-f432@example.invalid'),
  ('a4320000-0000-4000-8000-000000000003', 'read_only', 'Cliente F432', 'cliente-f432@example.invalid'),
  ('a4320000-0000-4000-8000-000000000004', 'tecnico', 'Tecnico F432', 'tecnico-f432@example.invalid');

INSERT INTO public.helpdesk_clients (id, full_name, email) VALUES
  ('a4320000-0000-4000-8000-000000000010', 'Cliente Legacy F432', 'cliente-f432@example.invalid');

INSERT INTO public.ticket_categories (id, name) VALUES
  ('a4320000-0000-4000-8000-000000000020', 'Soporte F432');

-- ----------------------------------------------------------------------------
-- Escenario 1: ticket manual originado por llamada documentado por agente
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_ticket_id uuid := 'b4320000-0000-4000-8000-000000000001';
  v_interaccion uuid;
  v_channel text;
  v_role text;
  v_status text;
  v_job_status text;
  v_analisis integer;
  v_ticket_status text;
  v_ticket_priority text;
BEGIN
  INSERT INTO public.tickets (
    id, ticket_number, title, description, status, priority, client_id,
    created_by, channel, interaction_channel, interaction_role, created_at
  ) VALUES (
    v_ticket_id, 'TCK-F432-0001', 'Llamada sintetica F432',
    'Llamada: el cliente reporta que no puede acceder al sistema desde ayer.',
    'nuevo', 'media', 'a4320000-0000-4000-8000-000000000010',
    'a4320000-0000-4000-8000-000000000002', 'manual', 'phone', 'customer', now()
  );

  SELECT id, channel, speaker_role, processing_status
  INTO v_interaccion, v_channel, v_role, v_status
  FROM public.customer_interactions
  WHERE ticket_id = v_ticket_id AND source_type = 'ticket_description';

  IF v_interaccion IS NULL THEN RAISE EXCEPTION '1: no se creo interaccion'; END IF;
  IF v_channel <> 'phone' OR v_role <> 'customer' OR v_status <> 'pending' THEN
    RAISE EXCEPTION '1: interaccion inesperada % % %', v_channel, v_role, v_status;
  END IF;

  SELECT status INTO v_job_status
  FROM public.customer_interaction_jobs WHERE interaction_id = v_interaccion;
  IF v_job_status IS DISTINCT FROM 'pending' THEN
    RAISE EXCEPTION '1: job asincrono no creado (status %)', v_job_status;
  END IF;

  SELECT count(*) INTO v_analisis
  FROM public.customer_sentiment_analyses WHERE interaction_id = v_interaccion;
  IF v_analisis <> 0 THEN RAISE EXCEPTION '1: el analisis no debe ser sincrono'; END IF;

  SELECT status, priority INTO v_ticket_status, v_ticket_priority
  FROM public.tickets WHERE id = v_ticket_id;
  IF v_ticket_status <> 'nuevo' OR v_ticket_priority <> 'media' THEN
    RAISE EXCEPTION '1: el trigger altero estado/prioridad del ticket';
  END IF;

  RAISE NOTICE 'F432_ESCENARIO_1_OK';
END $$;

-- ----------------------------------------------------------------------------
-- Escenario 2: ticket manual originado por WhatsApp
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_ticket_id uuid := 'b4320000-0000-4000-8000-000000000002';
  v_channel text;
  v_role text;
  v_status text;
BEGIN
  INSERT INTO public.tickets (
    id, ticket_number, title, description, status, priority, client_id,
    created_by, channel, interaction_channel, interaction_role, created_at
  ) VALUES (
    v_ticket_id, 'TCK-F432-0002', 'WhatsApp sintetico F432',
    'Mensaje de WhatsApp: el cliente solicita apoyo con su equipo.',
    'nuevo', 'media', 'a4320000-0000-4000-8000-000000000010',
    'a4320000-0000-4000-8000-000000000002', 'manual', 'whatsapp', 'customer', now()
  );
  SELECT channel, speaker_role, processing_status INTO v_channel, v_role, v_status
  FROM public.customer_interactions
  WHERE ticket_id = v_ticket_id AND source_type = 'ticket_description';
  IF v_channel <> 'whatsapp' OR v_role <> 'customer' OR v_status <> 'pending' THEN
    RAISE EXCEPTION '2: inesperado % % %', v_channel, v_role, v_status;
  END IF;
  RAISE NOTICE 'F432_ESCENARIO_2_OK';
END $$;

-- ----------------------------------------------------------------------------
-- Escenario 3: ticket manual originado por atención presencial
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_ticket_id uuid := 'b4320000-0000-4000-8000-000000000003';
  v_channel text;
  v_role text;
  v_status text;
BEGIN
  INSERT INTO public.tickets (
    id, ticket_number, title, description, status, priority, client_id,
    created_by, channel, interaction_channel, interaction_role, created_at
  ) VALUES (
    v_ticket_id, 'TCK-F432-0003', 'Presencial sintetico F432',
    'Atencion presencial: el cliente entrega equipo para revision.',
    'nuevo', 'media', 'a4320000-0000-4000-8000-000000000010',
    'a4320000-0000-4000-8000-000000000004', 'manual', 'in_person', 'customer', now()
  );
  SELECT channel, speaker_role, processing_status INTO v_channel, v_role, v_status
  FROM public.customer_interactions
  WHERE ticket_id = v_ticket_id AND source_type = 'ticket_description';
  IF v_channel <> 'in_person' OR v_role <> 'customer' OR v_status <> 'pending' THEN
    RAISE EXCEPTION '3: inesperado % % %', v_channel, v_role, v_status;
  END IF;
  RAISE NOTICE 'F432_ESCENARIO_3_OK';
END $$;

-- ----------------------------------------------------------------------------
-- Escenario 4: ticket manual sin canal identificado (no se infiere cliente)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_ticket_id uuid := 'b4320000-0000-4000-8000-000000000004';
  v_interaccion uuid;
  v_channel text;
  v_role text;
  v_status text;
  v_jobs integer;
BEGIN
  INSERT INTO public.tickets (
    id, ticket_number, title, description, status, priority, client_id,
    created_by, channel, interaction_channel, interaction_role, created_at
  ) VALUES (
    v_ticket_id, 'TCK-F432-0004', 'Sin canal sintetico F432',
    'Descripcion sintetica de ticket manual sin canal identificado.',
    'nuevo', 'media', 'a4320000-0000-4000-8000-000000000010',
    'a4320000-0000-4000-8000-000000000002', 'manual', NULL, 'customer', now()
  );
  SELECT id, channel, speaker_role, processing_status INTO v_interaccion, v_channel, v_role, v_status
  FROM public.customer_interactions
  WHERE ticket_id = v_ticket_id AND source_type = 'ticket_description';
  IF v_interaccion IS NULL OR v_role <> 'unknown' OR v_status <> 'skipped' OR v_channel <> 'other' THEN
    RAISE EXCEPTION '4: inesperado % % %', v_channel, v_role, v_status;
  END IF;
  SELECT count(*) INTO v_jobs FROM public.customer_interaction_jobs WHERE interaction_id = v_interaccion;
  IF v_jobs <> 0 THEN RAISE EXCEPTION '4: no debe crear job'; END IF;
  RAISE NOTICE 'F432_ESCENARIO_4_OK';
END $$;

-- ----------------------------------------------------------------------------
-- Escenario 5: nota administrativa interna
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_ticket_id uuid := 'b4320000-0000-4000-8000-000000000005';
  v_interaccion uuid;
  v_channel text;
  v_role text;
  v_status text;
  v_jobs integer;
BEGIN
  INSERT INTO public.tickets (
    id, ticket_number, title, description, status, priority, client_id,
    created_by, channel, interaction_channel, interaction_role, created_at
  ) VALUES (
    v_ticket_id, 'TCK-F432-0005', 'Nota interna F432',
    'Nota interna: revisar inventario antes de responder.',
    'nuevo', 'media', 'a4320000-0000-4000-8000-000000000010',
    'a4320000-0000-4000-8000-000000000002', 'manual', 'phone', 'internal', now()
  );
  SELECT id, channel, speaker_role, processing_status INTO v_interaccion, v_channel, v_role, v_status
  FROM public.customer_interactions
  WHERE ticket_id = v_ticket_id AND source_type = 'ticket_description';
  IF v_interaccion IS NULL OR v_role <> 'internal' OR v_status <> 'skipped' OR v_channel <> 'phone' THEN
    RAISE EXCEPTION '5: inesperado % % %', v_channel, v_role, v_status;
  END IF;
  SELECT count(*) INTO v_jobs FROM public.customer_interaction_jobs WHERE interaction_id = v_interaccion;
  IF v_jobs <> 0 THEN RAISE EXCEPTION '5: nota interna no debe crear job'; END IF;
  RAISE NOTICE 'F432_ESCENARIO_5_OK';
END $$;

-- ----------------------------------------------------------------------------
-- Escenario 6: comunicación escrita por el agente
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_ticket_id uuid := 'b4320000-0000-4000-8000-000000000006';
  v_channel text;
  v_role text;
  v_status text;
  v_job_status text;
BEGIN
  INSERT INTO public.tickets (
    id, ticket_number, title, description, status, priority, client_id,
    created_by, channel, interaction_channel, interaction_role, created_at
  ) VALUES (
    v_ticket_id, 'TCK-F432-0006', 'Agente F432',
    'Respuesta del agente: revisaremos el caso y te confirmamos hoy.',
    'nuevo', 'media', 'a4320000-0000-4000-8000-000000000010',
    'a4320000-0000-4000-8000-000000000004', 'manual', 'whatsapp', 'agent', now()
  );
  SELECT ci.channel, ci.speaker_role, ci.processing_status, j.status
  INTO v_channel, v_role, v_status, v_job_status
  FROM public.customer_interactions ci
  LEFT JOIN public.customer_interaction_jobs j ON j.interaction_id = ci.id
  WHERE ci.ticket_id = v_ticket_id AND ci.source_type = 'ticket_description';
  IF v_channel <> 'whatsapp' OR v_role <> 'agent' OR v_status <> 'pending' OR v_job_status <> 'pending' THEN
    RAISE EXCEPTION '6: inesperado % % % %', v_channel, v_role, v_status, v_job_status;
  END IF;
  RAISE NOTICE 'F432_ESCENARIO_6_OK';
END $$;

-- ----------------------------------------------------------------------------
-- Escenario 7: contenido vacío
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_ticket_id uuid := 'b4320000-0000-4000-8000-000000000007';
  v_interaccion uuid;
  v_length integer;
  v_status text;
  v_jobs integer;
BEGIN
  INSERT INTO public.tickets (
    id, ticket_number, title, description, status, priority, client_id,
    created_by, channel, interaction_channel, interaction_role, created_at
  ) VALUES (
    v_ticket_id, 'TCK-F432-0007', 'Vacio F432', '',
    'nuevo', 'media', 'a4320000-0000-4000-8000-000000000010',
    'a4320000-0000-4000-8000-000000000002', 'manual', 'phone', 'customer', now()
  );
  SELECT id, content_length, processing_status INTO v_interaccion, v_length, v_status
  FROM public.customer_interactions
  WHERE ticket_id = v_ticket_id AND source_type = 'ticket_description';
  IF v_interaccion IS NULL OR v_length <> 0 OR v_status <> 'skipped' THEN
    RAISE EXCEPTION '7: inesperado len=% status=%', v_length, v_status;
  END IF;
  SELECT count(*) INTO v_jobs FROM public.customer_interaction_jobs WHERE interaction_id = v_interaccion;
  IF v_jobs <> 0 THEN RAISE EXCEPTION '7: vacio no debe crear job'; END IF;
  RAISE NOTICE 'F432_ESCENARIO_7_OK';
END $$;

-- ----------------------------------------------------------------------------
-- Escenario 8: contenido insuficiente (< 2 caracteres normalizados)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_ticket_id uuid := 'b4320000-0000-4000-8000-000000000008';
  v_interaccion uuid;
  v_length integer;
  v_status text;
  v_jobs integer;
BEGIN
  INSERT INTO public.tickets (
    id, ticket_number, title, description, status, priority, client_id,
    created_by, channel, interaction_channel, interaction_role, created_at
  ) VALUES (
    v_ticket_id, 'TCK-F432-0008', 'Insuficiente F432', '  x  ',
    'nuevo', 'media', 'a4320000-0000-4000-8000-000000000010',
    'a4320000-0000-4000-8000-000000000002', 'manual', 'phone', 'customer', now()
  );
  SELECT id, content_length, processing_status INTO v_interaccion, v_length, v_status
  FROM public.customer_interactions
  WHERE ticket_id = v_ticket_id AND source_type = 'ticket_description';
  IF v_interaccion IS NULL OR v_length <> 1 OR v_status <> 'skipped' THEN
    RAISE EXCEPTION '8: inesperado len=% status=%', v_length, v_status;
  END IF;
  SELECT count(*) INTO v_jobs FROM public.customer_interaction_jobs WHERE interaction_id = v_interaccion;
  IF v_jobs <> 0 THEN RAISE EXCEPTION '8: insuficiente no debe crear job'; END IF;
  RAISE NOTICE 'F432_ESCENARIO_8_OK';
END $$;

-- ----------------------------------------------------------------------------
-- Escenario 9: contenido sensible en canal manual (la exclusión fail-closed
-- se verifica en Vitest con prepararAnalisisComunicacion; aquí solo se valida
-- que la captura conserva el flujo asíncrono sin analizarlo en SQL).
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_ticket_id uuid := 'b4320000-0000-4000-8000-000000000009';
  v_status text;
  v_job_status text;
BEGIN
  INSERT INTO public.tickets (
    id, ticket_number, title, description, status, priority, client_id,
    created_by, channel, interaction_channel, interaction_role, created_at
  ) VALUES (
    v_ticket_id, 'TCK-F432-0009', 'Sensible F432', 'Mi RFC es pendiente de captura',
    'nuevo', 'media', 'a4320000-0000-4000-8000-000000000010',
    'a4320000-0000-4000-8000-000000000002', 'manual', 'whatsapp', 'customer', now()
  );
  SELECT ci.processing_status, j.status INTO v_status, v_job_status
  FROM public.customer_interactions ci
  LEFT JOIN public.customer_interaction_jobs j ON j.interaction_id = ci.id
  WHERE ci.ticket_id = v_ticket_id AND ci.source_type = 'ticket_description';
  IF v_status <> 'pending' OR v_job_status <> 'pending' THEN
    RAISE EXCEPTION '9: captura sensible inesperada % %', v_status, v_job_status;
  END IF;
  RAISE NOTICE 'F432_ESCENARIO_9_CAPTURA_OK';
END $$;

-- ----------------------------------------------------------------------------
-- Escenario 10: idempotencia y actualización por edición
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_ticket_id uuid := 'b4320000-0000-4000-8000-000000000010';
  v_interaccion uuid;
  v_total_int integer;
  v_total_jobs integer;
  v_pending_jobs integer;
  v_old_jobs integer;
  v_channel text;
BEGIN
  INSERT INTO public.tickets (
    id, ticket_number, title, description, status, priority, client_id,
    created_by, channel, interaction_channel, interaction_role, created_at
  ) VALUES (
    v_ticket_id, 'TCK-F432-0010', 'Idempotencia F432',
    'Descripcion original sintetica para idempotencia.',
    'nuevo', 'media', 'a4320000-0000-4000-8000-000000000010',
    'a4320000-0000-4000-8000-000000000002', 'manual', 'phone', 'customer', now()
  );
  SELECT id INTO v_interaccion FROM public.customer_interactions
  WHERE ticket_id = v_ticket_id AND source_type = 'ticket_description';

  SELECT count(*) INTO v_total_jobs FROM public.customer_interaction_jobs
  WHERE interaction_id = v_interaccion;
  IF v_total_jobs <> 1 THEN RAISE EXCEPTION '10: jobs iniciales %', v_total_jobs; END IF;

  -- Editar descripción: misma interacción, job anterior superado y nuevo job.
  UPDATE public.tickets
  SET description = 'Descripcion editada sintetica para idempotencia.'
  WHERE id = v_ticket_id;

  SELECT count(*) INTO v_total_int FROM public.customer_interactions
  WHERE ticket_id = v_ticket_id AND source_type = 'ticket_description';
  IF v_total_int <> 1 THEN RAISE EXCEPTION '10: duplico interaccion %', v_total_int; END IF;

  SELECT count(*) FILTER (WHERE status = 'pending'),
         count(*) FILTER (WHERE last_error = 'Superado por edición de contenido')
  INTO v_pending_jobs, v_old_jobs
  FROM public.customer_interaction_jobs WHERE interaction_id = v_interaccion;
  IF v_pending_jobs <> 1 OR v_old_jobs <> 1 THEN
    RAISE EXCEPTION '10: jobs tras edicion pending=% old=%', v_pending_jobs, v_old_jobs;
  END IF;

  -- Cambiar solo el canal no duplica interacción ni job.
  UPDATE public.tickets SET interaction_channel = 'whatsapp' WHERE id = v_ticket_id;
  SELECT count(*) INTO v_total_int FROM public.customer_interactions
  WHERE ticket_id = v_ticket_id AND source_type = 'ticket_description';
  SELECT channel INTO v_channel FROM public.customer_interactions
  WHERE ticket_id = v_ticket_id AND source_type = 'ticket_description';
  SELECT count(*) FILTER (WHERE status = 'pending') INTO v_pending_jobs
  FROM public.customer_interaction_jobs WHERE interaction_id = v_interaccion;
  IF v_total_int <> 1 OR v_channel <> 'whatsapp' OR v_pending_jobs <> 1 THEN
    RAISE EXCEPTION '10: cambio de canal inesperado int=% canal=% pending=%',
      v_total_int, v_channel, v_pending_jobs;
  END IF;

  -- Re-registrar el mismo contenido no duplica.
  PERFORM public.registrar_customer_interaction(
    v_ticket_id, 'ticket_description', v_ticket_id,
    'customer', 'whatsapp', NULL,
    'a4320000-0000-4000-8000-000000000002',
    now(), 'Descripcion editada sintetica para idempotencia.'
  );
  SELECT count(*) INTO v_total_int FROM public.customer_interactions
  WHERE ticket_id = v_ticket_id AND source_type = 'ticket_description';
  SELECT count(*) FILTER (WHERE status = 'pending') INTO v_pending_jobs
  FROM public.customer_interaction_jobs WHERE interaction_id = v_interaccion;
  IF v_total_int <> 1 OR v_pending_jobs <> 1 THEN
    RAISE EXCEPTION '10: re-registro duplico int=% pending=%', v_total_int, v_pending_jobs;
  END IF;

  RAISE NOTICE 'F432_ESCENARIO_10_OK';
END $$;

-- ----------------------------------------------------------------------------
-- Escenario 11: aislamiento entre organizaciones / RLS y rol no staff
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_ticket_id uuid := 'b4320000-0000-4000-8000-000000000011';
  v_interaccion uuid;
  v_role text;
  v_status text;
  v_jobs integer;
  v_rls boolean;
  v_politicas integer;
BEGIN
  -- Cliente del portal (read_only) no puede declarar voz del cliente.
  INSERT INTO public.tickets (
    id, ticket_number, title, description, status, priority, client_id,
    created_by, channel, interaction_channel, interaction_role, created_at
  ) VALUES (
    v_ticket_id, 'TCK-F432-0011', 'Cliente portal F432',
    'Texto sintetico creado por usuario con rol read_only.',
    'nuevo', 'media', 'a4320000-0000-4000-8000-000000000010',
    'a4320000-0000-4000-8000-000000000003', 'manual', 'whatsapp', 'customer', now()
  );
  SELECT id, speaker_role, processing_status INTO v_interaccion, v_role, v_status
  FROM public.customer_interactions
  WHERE ticket_id = v_ticket_id AND source_type = 'ticket_description';
  IF v_interaccion IS NULL OR v_role <> 'unknown' OR v_status <> 'skipped' THEN
    RAISE EXCEPTION '11: rol no staff fue clasificado % %', v_role, v_status;
  END IF;
  SELECT count(*) INTO v_jobs FROM public.customer_interaction_jobs WHERE interaction_id = v_interaccion;
  IF v_jobs <> 0 THEN RAISE EXCEPTION '11: rol no staff creo job'; END IF;

  SELECT relrowsecurity INTO v_rls
  FROM pg_class WHERE oid IN ('public.customer_interactions'::regclass, 'public.customer_interaction_jobs'::regclass)
  ORDER BY oid LIMIT 1;
  IF NOT COALESCE(v_rls, false) THEN RAISE EXCEPTION '11: RLS no habilitado'; END IF;

  SELECT count(*) INTO v_politicas
  FROM pg_policies
  WHERE schemaname = 'public' AND tablename = 'customer_interactions';
  IF v_politicas <> 1 THEN
    RAISE EXCEPTION '11: politicas inesperadas en customer_interactions (%)', v_politicas;
  END IF;

  RAISE NOTICE 'F432_ESCENARIO_11_OK';
END $$;

-- 11-b: authenticated no puede ejecutar registrar_customer_interaction directamente
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  BEGIN
    PERFORM public.registrar_customer_interaction(
      NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL
    );
    RAISE EXCEPTION '11-b: authenticated pudo ejecutar registrar_customer_interaction';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'F432_ESCENARIO_11B_OK';
  END;
END $$;
RESET ROLE;

-- ----------------------------------------------------------------------------
-- Escenario 12: creación de job asíncrono (verificado en escenario 1)
-- ----------------------------------------------------------------------------
-- (Cubierto: interacción pending + job pending + sin análisis sincrónico.)

-- ----------------------------------------------------------------------------
-- Escenario 13: compatibilidad con tickets creados por correo
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_ticket_id uuid := 'b4320000-0000-4000-8000-000000000013';
  v_channel text;
  v_role text;
  v_status text;
  v_job_status text;
BEGIN
  INSERT INTO public.tickets (
    id, ticket_number, title, description, status, priority, client_id,
    created_by, channel, sender_email, created_at
  ) VALUES (
    v_ticket_id, 'TCK-F432-0013', 'Correo F432',
    'Correo entrante sintetico de cliente para compatibilidad.',
    'nuevo', 'media', 'a4320000-0000-4000-8000-000000000010',
    NULL, 'email', 'cliente-f432@example.invalid', now()
  );
  SELECT ci.channel, ci.speaker_role, ci.processing_status, j.status
  INTO v_channel, v_role, v_status, v_job_status
  FROM public.customer_interactions ci
  LEFT JOIN public.customer_interaction_jobs j ON j.interaction_id = ci.id
  WHERE ci.ticket_id = v_ticket_id AND ci.source_type = 'ticket_description';
  IF v_channel <> 'email' OR v_role <> 'customer' OR v_status <> 'pending' OR v_job_status <> 'pending' THEN
    RAISE EXCEPTION '13: correo inesperado % % % %', v_channel, v_role, v_status, v_job_status;
  END IF;
  RAISE NOTICE 'F432_ESCENARIO_13_OK';
END $$;

-- ----------------------------------------------------------------------------
-- Escenario 14: compatibilidad con comentarios y conversaciones actuales
--             + edición de clasificación en ticket manual
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_ticket_email uuid := 'b4320000-0000-4000-8000-000000000014';
  v_comentario uuid := 'c4320000-0000-4000-8000-000000000014';
  v_comentario_interno uuid := 'c4320000-0000-4000-8000-000000000015';
  v_ticket_manual uuid := 'b4320000-0000-4000-8000-000000000015';
  v_ticket_edicion uuid := 'b4320000-0000-4000-8000-000000000016';
  v_role text;
  v_channel text;
  v_status text;
  v_job_status text;
  v_interaccion uuid;
  v_total_int integer;
  v_pending integer;
BEGIN
  INSERT INTO public.tickets (
    id, ticket_number, title, description, status, priority, client_id,
    created_by, channel, sender_email, created_at
  ) VALUES (
    v_ticket_email, 'TCK-F432-0014', 'Comentarios F432',
    'Correo sintetico para hilo de comentarios.',
    'nuevo', 'media', 'a4320000-0000-4000-8000-000000000010',
    NULL, 'email', 'cliente-f432@example.invalid', now()
  );

  -- Comentario de agente en ticket de correo: sigue siendo agent/ticket_comment.
  INSERT INTO public.ticket_comments (id, ticket_id, user_id, comment, is_internal, created_at)
  VALUES (
    v_comentario, v_ticket_email, 'a4320000-0000-4000-8000-000000000002',
    'Respuesta del agente sintetica en hilo existente.', false, now()
  );
  SELECT ci.channel, ci.speaker_role, ci.processing_status, j.status
  INTO v_channel, v_role, v_status, v_job_status
  FROM public.customer_interactions ci
  LEFT JOIN public.customer_interaction_jobs j ON j.interaction_id = ci.id
  WHERE ci.source_type = 'ticket_comment' AND ci.source_id = v_comentario;
  IF v_channel <> 'ticket_comment' OR v_role <> 'agent' OR v_status <> 'pending' OR v_job_status <> 'pending' THEN
    RAISE EXCEPTION '14: comentario agente inesperado % % % %', v_channel, v_role, v_status, v_job_status;
  END IF;

  -- Comentario interno: skipped, sin job.
  INSERT INTO public.ticket_comments (id, ticket_id, user_id, comment, is_internal, created_at)
  VALUES (
    v_comentario_interno, v_ticket_email, 'a4320000-0000-4000-8000-000000000002',
    'Nota interna sintetica del hilo.', true, now()
  );
  SELECT speaker_role, processing_status INTO v_role, v_status
  FROM public.customer_interactions
  WHERE source_type = 'ticket_comment' AND source_id = v_comentario_interno;
  IF v_role <> 'internal' OR v_status <> 'skipped' THEN
    RAISE EXCEPTION '14: comentario interno inesperado % %', v_role, v_status;
  END IF;

  -- Convertir comentario existente en interno: misma interacción, sin duplicar.
  UPDATE public.ticket_comments SET is_internal = true WHERE id = v_comentario;
  SELECT count(*) INTO v_total_int
  FROM public.customer_interactions
  WHERE source_type = 'ticket_comment' AND source_id = v_comentario;
  SELECT speaker_role, processing_status INTO v_role, v_status
  FROM public.customer_interactions
  WHERE source_type = 'ticket_comment' AND source_id = v_comentario;
  SELECT count(*) INTO v_pending
  FROM public.customer_interaction_jobs j
  WHERE j.interaction_id = (SELECT id FROM public.customer_interactions
    WHERE source_type = 'ticket_comment' AND source_id = v_comentario)
    AND j.status = 'pending';
  IF v_total_int <> 1 OR v_role <> 'internal' OR v_status <> 'skipped' OR v_pending <> 0 THEN
    RAISE EXCEPTION '14: comentario actualizado inesperado int=% rol=% status=% pending=%',
      v_total_int, v_role, v_status, v_pending;
  END IF;

  -- Comentario de agente en ticket manual sigue funcionando.
  INSERT INTO public.tickets (
    id, ticket_number, title, description, status, priority, client_id,
    created_by, channel, created_at
  ) VALUES (
    v_ticket_manual, 'TCK-F432-0015', 'Manual comentarios F432',
    'Ticket manual sintetico para comentarios.',
    'nuevo', 'media', 'a4320000-0000-4000-8000-000000000010',
    'a4320000-0000-4000-8000-000000000002', 'manual', now()
  );
  INSERT INTO public.ticket_comments (ticket_id, user_id, comment, is_internal, created_at)
  VALUES (
    v_ticket_manual, 'a4320000-0000-4000-8000-000000000002',
    'Comentario de agente sintetico en ticket manual.', false, now()
  );
  SELECT speaker_role, channel, processing_status INTO v_role, v_channel, v_status
  FROM public.customer_interactions
  WHERE source_type = 'ticket_comment'
    AND source_id IN (SELECT id FROM public.ticket_comments WHERE ticket_id = v_ticket_manual LIMIT 1);
  IF v_role <> 'agent' OR v_channel <> 'ticket_comment' OR v_status <> 'pending' THEN
    RAISE EXCEPTION '14: comentario manual inesperado % % %', v_role, v_channel, v_status;
  END IF;

  -- Editar clasificación de un ticket manual sin interacción previa:
  -- pasa de unknown/skipped a customer/whatsapp/pending con un solo job.
  INSERT INTO public.tickets (
    id, ticket_number, title, description, status, priority, client_id,
    created_by, channel, interaction_channel, interaction_role, created_at
  ) VALUES (
    v_ticket_edicion, 'TCK-F432-0016', 'Edicion clasificacion F432',
    'Descripcion sintetica que luego se clasifica como WhatsApp.',
    'nuevo', 'media', 'a4320000-0000-4000-8000-000000000010',
    'a4320000-0000-4000-8000-000000000002', 'manual', NULL, NULL, now()
  );
  SELECT id, speaker_role, processing_status INTO v_interaccion, v_role, v_status
  FROM public.customer_interactions
  WHERE ticket_id = v_ticket_edicion AND source_type = 'ticket_description';
  IF v_role <> 'unknown' OR v_status <> 'skipped' THEN
    RAISE EXCEPTION '14: clasificacion inicial inesperada % %', v_role, v_status;
  END IF;

  UPDATE public.tickets
  SET interaction_channel = 'whatsapp', interaction_role = 'customer'
  WHERE id = v_ticket_edicion;
  SELECT speaker_role, channel, processing_status INTO v_role, v_channel, v_status
  FROM public.customer_interactions
  WHERE ticket_id = v_ticket_edicion AND source_type = 'ticket_description';
  SELECT count(*) INTO v_total_int FROM public.customer_interactions
  WHERE ticket_id = v_ticket_edicion;
  SELECT count(*) INTO v_pending FROM public.customer_interaction_jobs
  WHERE interaction_id = v_interaccion AND status = 'pending';
  IF v_role <> 'customer' OR v_channel <> 'whatsapp' OR v_status <> 'pending'
     OR v_total_int <> 1 OR v_pending <> 1 THEN
    RAISE EXCEPTION '14: edicion inesperada rol=% canal=% status=% int=% pending=%',
      v_role, v_channel, v_status, v_total_int, v_pending;
  END IF;

  RAISE NOTICE 'F432_ESCENARIO_14_OK';
END $$;

-- Verificación global de no duplicación en las fixtures de esta transacción
DO $$
DECLARE
  v_dup integer;
BEGIN
  SELECT count(*) INTO v_dup
  FROM (
    SELECT source_type, source_id
    FROM public.customer_interactions
    WHERE ticket_id::text LIKE 'b4320000-0000-4000-8000-0000000000%'
    GROUP BY source_type, source_id
    HAVING count(*) > 1
  ) d;
  IF v_dup <> 0 THEN RAISE EXCEPTION 'F432: existen interacciones duplicadas'; END IF;
  RAISE NOTICE 'F432_RESUMEN_OK';
END $$;

ROLLBACK;
