-- ============================================================================
-- Fase 4.33 — Validaciones adicionales de auditoría (tickets manuales)
-- ============================================================================
-- Ejecutar únicamente en PostgreSQL local efímero/aislado con el esquema base
-- y las migraciones de Customer Experience aplicadas, incluida la versión
-- endurecida de 20261230150000_manual_ticket_interaction_capture.sql.
-- Datos 100% sintéticos. Todo ocurre dentro de BEGIN ... ROLLBACK.
-- ============================================================================
\set ON_ERROR_STOP on

BEGIN;

UPDATE public.knowledge_config SET valor = 'true' WHERE clave = 'ia_experiencia_habilitado';

INSERT INTO public.profiles (id, role, full_name, username) VALUES
  ('a4330000-0000-4000-8000-000000000001', 'owner', 'Owner F433', 'owner-f433@example.invalid'),
  ('a4330000-0000-4000-8000-000000000002', 'admin', 'Admin F433', 'admin-f433@example.invalid'),
  ('a4330000-0000-4000-8000-000000000003', 'tecnico', 'Tecnico F433', 'tecnico-f433@example.invalid'),
  ('a4330000-0000-4000-8000-000000000004', 'read_only', 'Cliente Portal F433', 'cliente-f433@example.invalid');

INSERT INTO auth.users (id, email) VALUES
  ('a4330000-0000-4000-8000-000000000004', 'cliente-f433@example.invalid');

INSERT INTO public.helpdesk_clients (id, full_name, email) VALUES
  ('a4330000-0000-4000-8000-000000000010', 'Cliente Legacy F433', 'cliente-f433@example.invalid');

INSERT INTO public.ticket_categories (id, name) VALUES
  ('a4330000-0000-4000-8000-000000000020', 'Soporte F433');

-- A. Ticket manual con canal other y rol customer -> interacción customer/other
DO $$
DECLARE
  v_ticket uuid := 'b4330000-0000-4000-8000-000000000001';
  v_channel text;
  v_role text;
  v_status text;
BEGIN
  INSERT INTO public.tickets (
    id, ticket_number, title, description, status, priority, client_id,
    created_by, channel, interaction_channel, interaction_role, created_at
  ) VALUES (
    v_ticket, 'TCK-F433-0001', 'Otro canal F433',
    'Comunicacion sintetica del cliente por otro canal documentado por el agente.',
    'nuevo', 'media', 'a4330000-0000-4000-8000-000000000010',
    'a4330000-0000-4000-8000-000000000001', 'manual', 'other', 'customer', now()
  );
  SELECT channel, speaker_role, processing_status INTO v_channel, v_role, v_status
  FROM public.customer_interactions
  WHERE ticket_id = v_ticket AND source_type = 'ticket_description';
  IF v_channel <> 'other' OR v_role <> 'customer' OR v_status <> 'pending' THEN
    RAISE EXCEPTION 'F433_A: inesperado % % %', v_channel, v_role, v_status;
  END IF;
  RAISE NOTICE 'F433_ESCENARIO_A_OTHER_OK';
END $$;

-- B. Ticket manual con canal válido pero sin interaction_role -> unknown/skipped
DO $$
DECLARE
  v_ticket uuid := 'b4330000-0000-4000-8000-000000000002';
  v_interaccion uuid;
  v_role text;
  v_status text;
  v_jobs integer;
BEGIN
  INSERT INTO public.tickets (
    id, ticket_number, title, description, status, priority, client_id,
    created_by, channel, interaction_channel, interaction_role, created_at
  ) VALUES (
    v_ticket, 'TCK-F433-0002', 'Sin rol F433',
    'Descripcion sintetica de ticket manual sin rol declarado.',
    'nuevo', 'media', 'a4330000-0000-4000-8000-000000000010',
    'a4330000-0000-4000-8000-000000000001', 'manual', 'whatsapp', NULL, now()
  );
  SELECT id, speaker_role, processing_status INTO v_interaccion, v_role, v_status
  FROM public.customer_interactions
  WHERE ticket_id = v_ticket AND source_type = 'ticket_description';
  IF v_interaccion IS NULL OR v_role <> 'unknown' OR v_status <> 'skipped' THEN
    RAISE EXCEPTION 'F433_B: inesperado % %', v_role, v_status;
  END IF;
  SELECT count(*) INTO v_jobs FROM public.customer_interaction_jobs WHERE interaction_id = v_interaccion;
  IF v_jobs <> 0 THEN RAISE EXCEPTION 'F433_B: no debe crear job'; END IF;
  RAISE NOTICE 'F433_ESCENARIO_B_SIN_ROL_OK';
END $$;

-- C. Compatibilidad legada: ticket manual creado por cliente read_only
--    coincidente con el cliente del ticket y sin declaración staff -> customer
DO $$
DECLARE
  v_ticket uuid := 'b4330000-0000-4000-8000-000000000003';
  v_channel text;
  v_role text;
  v_status text;
  v_jobs integer;
BEGIN
  -- Contexto de servicio/backend (auth.uid() nulo) como en el alta del portal.
  PERFORM set_config('request.jwt.claim.sub', '', true);
  INSERT INTO public.tickets (
    id, ticket_number, title, description, status, priority, client_id,
    created_by, channel, interaction_channel, interaction_role, created_at
  ) VALUES (
    v_ticket, 'TCK-F433-0003', 'Portal legacy F433',
    'Solicitud sintetica escrita por el cliente desde el portal de soporte.',
    'nuevo', 'media', 'a4330000-0000-4000-8000-000000000010',
    'a4330000-0000-4000-8000-000000000004', 'manual', NULL, NULL, now()
  );
  SELECT ci.channel, ci.speaker_role, ci.processing_status
  INTO v_channel, v_role, v_status
  FROM public.customer_interactions ci
  WHERE ci.ticket_id = v_ticket AND ci.source_type = 'ticket_description';
  IF v_channel <> 'other' OR v_role <> 'customer' OR v_status <> 'pending' THEN
    RAISE EXCEPTION 'F433_C: read_only legado inesperado % % %', v_channel, v_role, v_status;
  END IF;
  SELECT count(*) INTO v_jobs
  FROM public.customer_interaction_jobs j
  JOIN public.customer_interactions ci ON ci.id = j.interaction_id
  WHERE ci.ticket_id = v_ticket AND j.status = 'pending';
  IF v_jobs <> 1 THEN RAISE EXCEPTION 'F433_C: job esperado 1, obtenido %', v_jobs; END IF;
  RAISE NOTICE 'F433_ESCENARIO_C_READONLY_LEGACY_OK';
END $$;

-- D. Actor autenticado no staff no puede reclasificar ni sobrescribir una
--    interacción existente al actualizar un ticket (defensa en profundidad)
DO $$
DECLARE
  v_ticket uuid := 'b4330000-0000-4000-8000-000000000004';
  v_interaccion uuid;
  v_channel text;
  v_role text;
  v_status text;
  v_hash text;
  v_jobs integer;
  v_pending integer;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', 'a4330000-0000-4000-8000-000000000001', true);
  INSERT INTO public.tickets (
    id, ticket_number, title, description, status, priority, client_id,
    created_by, channel, interaction_channel, interaction_role, created_at
  ) VALUES (
    v_ticket, 'TCK-F433-0004', 'Proteccion actor F433',
    'Descripcion sintetica original del agente para ticket manual.',
    'nuevo', 'media', 'a4330000-0000-4000-8000-000000000010',
    'a4330000-0000-4000-8000-000000000001', 'manual', 'phone', 'customer', now()
  );
  SELECT id, channel, speaker_role, processing_status, content_hash
  INTO v_interaccion, v_channel, v_role, v_status, v_hash
  FROM public.customer_interactions
  WHERE ticket_id = v_ticket AND source_type = 'ticket_description';

  -- Simulara actualización de un cliente del portal (perfil read_only).
  PERFORM set_config('request.jwt.claim.sub', 'a4330000-0000-4000-8000-000000000004', true);
  UPDATE public.tickets
  SET interaction_channel = 'whatsapp',
      interaction_role = 'agent',
      description = 'Descripcion manipulada por actor no staff.'
  WHERE id = v_ticket;

  SELECT ci.channel, ci.speaker_role, ci.processing_status, ci.content_hash
  INTO v_channel, v_role, v_status, v_hash
  FROM public.customer_interactions ci
  WHERE ci.ticket_id = v_ticket AND ci.source_type = 'ticket_description';

  IF v_channel <> 'phone' OR v_role <> 'customer' OR v_status <> 'pending' THEN
    RAISE EXCEPTION 'F433_D: actor no staff altero la interaccion % % %', v_channel, v_role, v_status;
  END IF;
  IF v_hash <> public.hash_contenido_interaccion('Descripcion sintetica original del agente para ticket manual.') THEN
    RAISE EXCEPTION 'F433_D: actor no staff altero el hash capturado';
  END IF;
  SELECT count(*) INTO v_jobs FROM public.customer_interaction_jobs WHERE interaction_id = v_interaccion;
  SELECT count(*) FILTER (WHERE status = 'pending') INTO v_pending
  FROM public.customer_interaction_jobs WHERE interaction_id = v_interaccion;
  IF v_jobs <> 1 OR v_pending <> 1 THEN
    RAISE EXCEPTION 'F433_D: jobs inesperados total=% pending=%', v_jobs, v_pending;
  END IF;
  RAISE NOTICE 'F433_ESCENARIO_D_ACTOR_NO_STAFF_OK';
END $$;

-- E. Actor staff autenticado sí puede clasificar un ticket manual existente
DO $$
DECLARE
  v_ticket uuid := 'b4330000-0000-4000-8000-000000000005';
  v_role text;
  v_channel text;
  v_status text;
  v_jobs integer;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '', true);
  INSERT INTO public.tickets (
    id, ticket_number, title, description, status, priority, client_id,
    created_by, channel, interaction_channel, interaction_role, created_at
  ) VALUES (
    v_ticket, 'TCK-F433-0005', 'Staff edita F433',
    'Descripcion sintetica que un tecnico clasificara como comunicacion del cliente.',
    'nuevo', 'media', 'a4330000-0000-4000-8000-000000000010',
    'a4330000-0000-4000-8000-000000000001', 'manual', NULL, NULL, now()
  );
  SELECT speaker_role, processing_status INTO v_role, v_status
  FROM public.customer_interactions
  WHERE ticket_id = v_ticket AND source_type = 'ticket_description';
  IF v_role <> 'unknown' OR v_status <> 'skipped' THEN
    RAISE EXCEPTION 'F433_E: estado inicial inesperado % %', v_role, v_status;
  END IF;

  PERFORM set_config('request.jwt.claim.sub', 'a4330000-0000-4000-8000-000000000003', true);
  UPDATE public.tickets
  SET interaction_channel = 'in_person', interaction_role = 'customer'
  WHERE id = v_ticket;

  SELECT speaker_role, channel, processing_status INTO v_role, v_channel, v_status
  FROM public.customer_interactions
  WHERE ticket_id = v_ticket AND source_type = 'ticket_description';
  SELECT count(*) INTO v_jobs
  FROM public.customer_interaction_jobs j
  JOIN public.customer_interactions ci ON ci.id = j.interaction_id
  WHERE ci.ticket_id = v_ticket AND j.status = 'pending';
  IF v_role <> 'customer' OR v_channel <> 'in_person' OR v_status <> 'pending' OR v_jobs <> 1 THEN
    RAISE EXCEPTION 'F433_E: staff no pudo clasificar rol=% canal=% status=% jobs=%',
      v_role, v_channel, v_status, v_jobs;
  END IF;
  RAISE NOTICE 'F433_ESCENARIO_E_STAFF_ACTUALIZA_OK';
END $$;

DO $$
BEGIN
  RAISE NOTICE 'F433_AUDITORIA_RESUMEN_OK';
END $$;

ROLLBACK;
