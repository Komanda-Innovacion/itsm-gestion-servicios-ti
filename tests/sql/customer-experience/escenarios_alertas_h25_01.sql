-- ============================================================================
-- H-25-01 — Idempotencia de alertas en reintentos del mismo análisis
-- ============================================================================
-- Ejecutar únicamente en PostgreSQL local efímero/aislado (o staging autorizado)
-- con las migraciones 20261229180000 y 20261229210000 aplicadas.
-- Datos 100 % sintéticos con UUID fijos. El script usa transacciones separadas
-- por paso para que `now()`/`updated_at` cambien entre reintentos y así poder
-- detectar UPDATE innecesarios; limpia sus fixtures sintéticos al inicio y al
-- final. No usar contra producción ni datos reales.
-- ============================================================================
\set ON_ERROR_STOP on

-- Limpieza idempotente de una ejecución previa interrumpida
DELETE FROM public.customer_experience_alerts
 WHERE ticket_id = 'a2501000-0000-4000-8000-000000000001';
DELETE FROM public.customer_sentiment_analyses
 WHERE ticket_id = 'a2501000-0000-4000-8000-000000000001';
DELETE FROM public.customer_interaction_jobs
 WHERE interaction_id IN (
   SELECT id FROM public.customer_interactions
   WHERE ticket_id = 'a2501000-0000-4000-8000-000000000001'
 );
DELETE FROM public.customer_interactions
 WHERE ticket_id = 'a2501000-0000-4000-8000-000000000001';
DELETE FROM public.tickets WHERE id = 'a2501000-0000-4000-8000-000000000001';
DELETE FROM public.profiles WHERE id = 'f2501000-0000-4000-8000-000000000001';
DELETE FROM public.helpdesk_clients WHERE id = 'f2501000-0000-4000-8000-000000000002';
DELETE FROM public.ticket_categories WHERE id = 'f2501000-0000-4000-8000-000000000003';

-- Fixtures sintéticos base
INSERT INTO public.profiles (id, role, full_name, username, email) VALUES
  ('f2501000-0000-4000-8000-000000000001', 'admin', 'Admin H2501 Sintetico',
   'admin-h2501@example.invalid', 'admin-h2501@example.invalid');
INSERT INTO public.helpdesk_clients (id, full_name, email) VALUES
  ('f2501000-0000-4000-8000-000000000002', 'Cliente H2501 Sintetico',
   'cliente-h2501@example.invalid');
INSERT INTO public.ticket_categories (id, name) VALUES
  ('f2501000-0000-4000-8000-000000000003', 'Categoria H2501 Sintetica');
INSERT INTO public.tickets (
  id, ticket_number, title, description, status, priority, client_id,
  created_by, channel, sender_email, created_at
) VALUES (
  'a2501000-0000-4000-8000-000000000001', 'TCK-H2501-SINT-0001',
  'Ticket H2501 sintetico', 'Descripcion sintetica H2501 sin datos reales',
  'abierto', 'media', 'f2501000-0000-4000-8000-000000000002',
  'f2501000-0000-4000-8000-000000000001', 'manual', NULL, now()
);

-- Interacciones/trabajos sintéticos:
--   001: ciclo v1 -> reintento -> v2 -> reintento -> cambio mismo análisis
--        -> v3 obsoleto -> reintento
--   002: resolución humana y reintentos
--   003: fallo transaccional simulado y reintento
INSERT INTO public.customer_interactions (
  id, ticket_id, channel, source_type, source_id, speaker_role,
  occurred_at, content_hash, content_length, processing_status
) VALUES
  ('b2501000-0000-4000-8000-000000000001', 'a2501000-0000-4000-8000-000000000001',
   'email', 'ticket_comment', 'b2501000-1111-4000-8000-000000000001', 'customer',
   now(), public.hash_contenido_interaccion('H25-01 ciclo sintetico'), 24, 'pending'),
  ('b2501000-0000-4000-8000-000000000002', 'a2501000-0000-4000-8000-000000000001',
   'email', 'ticket_comment', 'b2501000-1111-4000-8000-000000000002', 'customer',
   now(), public.hash_contenido_interaccion('H25-01 manual sintetica'), 26, 'pending'),
  ('b2501000-0000-4000-8000-000000000003', 'a2501000-0000-4000-8000-000000000001',
   'email', 'ticket_comment', 'b2501000-1111-4000-8000-000000000003', 'customer',
   now(), public.hash_contenido_interaccion('H25-01 rollback sintetico'), 27, 'pending');

INSERT INTO public.customer_interaction_jobs (
  id, interaction_id, content_hash, prompt_version, schema_version,
  sanitizer_version, status, attempts
) VALUES
  ('d2501000-0000-4000-8000-000000000001', 'b2501000-0000-4000-8000-000000000001',
   public.hash_contenido_interaccion('H25-01 ciclo sintetico'), '1.1', '1.0', '1.0', 'pending', 0),
  ('d2501000-0000-4000-8000-000000000002', 'b2501000-0000-4000-8000-000000000002',
   public.hash_contenido_interaccion('H25-01 manual sintetica'), '1.1', '1.0', '1.0', 'pending', 0),
  ('d2501000-0000-4000-8000-000000000003', 'b2501000-0000-4000-8000-000000000003',
   public.hash_contenido_interaccion('H25-01 rollback sintetico'), '1.1', '1.0', '1.0', 'pending', 0);

-- ----------------------------------------------------------------------------
-- 1) v1 crea análisis A1 y alerta activa
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  r jsonb;
  v_alert_id uuid;
  v_analysis_id uuid;
  v_events integer;
BEGIN
  r := public.completar_customer_interaction_job(
    'd2501000-0000-4000-8000-000000000001',
    jsonb_build_object(
      'speaker_role', 'customer', 'sentiment', 'negative', 'sentiment_score', 20,
      'frustration_level', 'high', 'urgency_level', 'high', 'experience_risk', 'high',
      'confidence', 0.90, 'insufficient_evidence', false,
      'provider', 'proveedor-sintetico', 'model', 'modelo-sintetico',
      'prompt_version', '1.1', 'schema_version', '1.0', 'sanitizer_version', '1.0',
      'evidence', jsonb_build_array(jsonb_build_object(
        'excerpt', 'evidencia h25 v1', 'category', 'sintetico', 'explanation', 'explicacion v1')),
      'recommendation', 'recomendacion h25 v1'
    ),
    jsonb_build_array(jsonb_build_object(
      'alert_type', 'high_frustration', 'severity', 'high',
      'title', 'H25 Alerta v1', 'description', 'Descripcion h25 v1',
      'evidence', jsonb_build_array(jsonb_build_object(
        'excerpt', 'evidencia h25 v1', 'category', 'sintetico', 'explanation', 'explicacion v1')),
      'recommendation', 'recomendacion h25 v1',
      'dedupe_key', 'interaction:b2501000-0000-4000-8000-000000000001:high_frustration'
    ))
  );

  IF (r->>'alerts_inserted')::int <> 1
     OR (r->>'alerts_updated')::int <> 0
     OR (r->>'alerts_obsolete')::int <> 0 THEN
    RAISE EXCEPTION 'H25_01 v1 respuesta inesperada: %', r;
  END IF;

  SELECT id, analysis_id INTO v_alert_id, v_analysis_id
  FROM public.customer_experience_alerts
  WHERE interaction_id = 'b2501000-0000-4000-8000-000000000001'
    AND alert_type = 'high_frustration'
    AND status IN ('new', 'acknowledged', 'in_progress');

  IF v_alert_id IS NULL OR v_analysis_id IS NULL THEN
    RAISE EXCEPTION 'H25_01 v1 no creó alerta activa';
  END IF;

  SELECT count(*) INTO v_events
  FROM public.customer_experience_alert_events WHERE alert_id = v_alert_id;
  IF v_events <> 1 THEN
    RAISE EXCEPTION 'H25_01 v1 eventos inesperados: %', v_events;
  END IF;

  RAISE NOTICE 'H25_01_V1_OK alerta=% analisis=% eventos=%', v_alert_id, v_analysis_id, v_events;
END $$;

SELECT pg_sleep(0.02);

-- ----------------------------------------------------------------------------
-- 2) Reintento idéntico de v1: sin UPDATE, sin evento, sin contador
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  r jsonb;
  v_alert_id uuid;
  v_analysis_antes uuid;
  v_analysis_despues uuid;
  v_updated_antes timestamptz;
  v_updated_despues timestamptz;
  v_evidence jsonb;
  v_recommendation text;
  v_events_antes bigint;
  v_events_despues bigint;
  v_alertas integer;
BEGIN
  SELECT id, analysis_id, updated_at
  INTO v_alert_id, v_analysis_antes, v_updated_antes
  FROM public.customer_experience_alerts
  WHERE interaction_id = 'b2501000-0000-4000-8000-000000000001'
    AND alert_type = 'high_frustration';

  SELECT count(*) INTO v_events_antes
  FROM public.customer_experience_alert_events WHERE alert_id = v_alert_id;

  r := public.completar_customer_interaction_job(
    'd2501000-0000-4000-8000-000000000001',
    jsonb_build_object(
      'speaker_role', 'customer', 'sentiment', 'negative', 'sentiment_score', 20,
      'frustration_level', 'high', 'urgency_level', 'high', 'experience_risk', 'high',
      'confidence', 0.90, 'insufficient_evidence', false,
      'provider', 'proveedor-sintetico', 'model', 'modelo-sintetico',
      'prompt_version', '1.1', 'schema_version', '1.0', 'sanitizer_version', '1.0',
      'evidence', jsonb_build_array(jsonb_build_object(
        'excerpt', 'evidencia h25 v1', 'category', 'sintetico', 'explanation', 'explicacion v1')),
      'recommendation', 'recomendacion h25 v1'
    ),
    jsonb_build_array(jsonb_build_object(
      'alert_type', 'high_frustration', 'severity', 'high',
      'title', 'H25 Alerta v1', 'description', 'Descripcion h25 v1',
      'evidence', jsonb_build_array(jsonb_build_object(
        'excerpt', 'evidencia h25 v1', 'category', 'sintetico', 'explanation', 'explicacion v1')),
      'recommendation', 'recomendacion h25 v1',
      'dedupe_key', 'interaction:b2501000-0000-4000-8000-000000000001:high_frustration'
    ))
  );

  SELECT analysis_id, updated_at, evidence, recommendation
  INTO v_analysis_despues, v_updated_despues, v_evidence, v_recommendation
  FROM public.customer_experience_alerts WHERE id = v_alert_id;

  SELECT count(*) INTO v_events_despues
  FROM public.customer_experience_alert_events WHERE alert_id = v_alert_id;
  SELECT count(*) INTO v_alertas
  FROM public.customer_experience_alerts
  WHERE interaction_id = 'b2501000-0000-4000-8000-000000000001';

  IF (r->>'alerts_updated')::int <> 0
     OR (r->>'alerts_inserted')::int <> 0
     OR (r->>'alerts_obsolete')::int <> 0
     OR v_updated_despues IS DISTINCT FROM v_updated_antes
     OR v_analysis_despues IS DISTINCT FROM v_analysis_antes
     OR v_events_despues <> v_events_antes
     OR v_alertas <> 1
     OR v_evidence IS DISTINCT FROM
        '[{"excerpt":"evidencia h25 v1","category":"sintetico","explanation":"explicacion v1"}]'::jsonb
     OR v_recommendation IS DISTINCT FROM 'recomendacion h25 v1' THEN
    RAISE EXCEPTION 'H25_01 reintento v1 no idempotente: r=%, updated % -> %, events % -> %, alertas=%',
      r, v_updated_antes, v_updated_despues, v_events_antes, v_events_despues, v_alertas;
  END IF;

  RAISE NOTICE 'H25_01_RETRY_V1_OK updated_estable=% eventos=%', v_updated_despues, v_events_despues;
END $$;

SELECT pg_sleep(0.02);

-- ----------------------------------------------------------------------------
-- 3) v2 con cambio real: un solo UPDATE y exactamente un evento
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  r jsonb;
  v_alert_id uuid;
  v_analysis_v1 uuid;
  v_analysis_v2 uuid;
  v_events integer;
  v_severity text;
  v_evidence jsonb;
  v_recommendation text;
BEGIN
  SELECT analysis_id INTO v_analysis_v1
  FROM public.customer_experience_alerts
  WHERE interaction_id = 'b2501000-0000-4000-8000-000000000001';

  r := public.completar_customer_interaction_job(
    'd2501000-0000-4000-8000-000000000001',
    jsonb_build_object(
      'speaker_role', 'customer', 'sentiment', 'negative', 'sentiment_score', 25,
      'frustration_level', 'high', 'urgency_level', 'high', 'experience_risk', 'high',
      'confidence', 0.90, 'insufficient_evidence', false,
      'provider', 'proveedor-sintetico', 'model', 'modelo-sintetico',
      'prompt_version', '1.1', 'schema_version', '1.0', 'sanitizer_version', '2.0',
      'evidence', jsonb_build_array(jsonb_build_object(
        'excerpt', 'evidencia h25 v2', 'category', 'sintetico', 'explanation', 'explicacion v2')),
      'recommendation', 'recomendacion h25 v2'
    ),
    jsonb_build_array(jsonb_build_object(
      'alert_type', 'high_frustration', 'severity', 'critical',
      'title', 'H25 Alerta v2', 'description', 'Descripcion h25 v2',
      'evidence', jsonb_build_array(jsonb_build_object(
        'excerpt', 'evidencia h25 v2', 'category', 'sintetico', 'explanation', 'explicacion v2')),
      'recommendation', 'recomendacion h25 v2',
      'dedupe_key', 'interaction:b2501000-0000-4000-8000-000000000001:high_frustration'
    ))
  );

  SELECT id, analysis_id, severity, evidence, recommendation
  INTO v_alert_id, v_analysis_v2, v_severity, v_evidence, v_recommendation
  FROM public.customer_experience_alerts
  WHERE interaction_id = 'b2501000-0000-4000-8000-000000000001'
    AND alert_type = 'high_frustration';

  IF (r->>'alerts_updated')::int <> 1
     OR (r->>'alerts_inserted')::int <> 0
     OR (r->>'alerts_obsolete')::int <> 0
     OR v_analysis_v2 = v_analysis_v1
     OR v_severity <> 'critical'
     OR v_recommendation <> 'recomendacion h25 v2' THEN
    RAISE EXCEPTION 'H25_01 v2 actualización inesperada: r=%, analysis=% -> %', r, v_analysis_v1, v_analysis_v2;
  END IF;

  SELECT count(*) INTO v_events
  FROM public.customer_experience_alert_events
  WHERE alert_id = v_alert_id
    AND action = 'updated'
    AND metadata->>'motivo' = 'reprocesamiento_version'
    AND metadata->>'analysis_id_anterior' = v_analysis_v1::text
    AND metadata->>'analysis_id_nuevo' = v_analysis_v2::text;
  IF v_events <> 1 THEN
    RAISE EXCEPTION 'H25_01 v2 eventos reprocesamiento_version=%', v_events;
  END IF;

  RAISE NOTICE 'H25_01_V2_OK alerta=% analisis=% motivo=reprocesamiento_version eventos=%',
    v_alert_id, v_analysis_v2, v_events;
END $$;

SELECT pg_sleep(0.02);

-- ----------------------------------------------------------------------------
-- 4) Reintento idéntico de v2: sin evento adicional ni UPDATE
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  r jsonb;
  v_alert_id uuid;
  v_updated_antes timestamptz;
  v_updated_despues timestamptz;
  v_events_antes bigint;
  v_events_despues bigint;
  v_analysis_antes uuid;
  v_analysis_despues uuid;
BEGIN
  SELECT id, updated_at, analysis_id INTO v_alert_id, v_updated_antes, v_analysis_antes
  FROM public.customer_experience_alerts
  WHERE interaction_id = 'b2501000-0000-4000-8000-000000000001'
    AND alert_type = 'high_frustration';
  SELECT count(*) INTO v_events_antes
  FROM public.customer_experience_alert_events WHERE alert_id = v_alert_id;

  r := public.completar_customer_interaction_job(
    'd2501000-0000-4000-8000-000000000001',
    jsonb_build_object(
      'speaker_role', 'customer', 'sentiment', 'negative', 'sentiment_score', 25,
      'frustration_level', 'high', 'urgency_level', 'high', 'experience_risk', 'high',
      'confidence', 0.90, 'insufficient_evidence', false,
      'provider', 'proveedor-sintetico', 'model', 'modelo-sintetico',
      'prompt_version', '1.1', 'schema_version', '1.0', 'sanitizer_version', '2.0',
      'evidence', jsonb_build_array(jsonb_build_object(
        'excerpt', 'evidencia h25 v2', 'category', 'sintetico', 'explanation', 'explicacion v2')),
      'recommendation', 'recomendacion h25 v2'
    ),
    jsonb_build_array(jsonb_build_object(
      'alert_type', 'high_frustration', 'severity', 'critical',
      'title', 'H25 Alerta v2', 'description', 'Descripcion h25 v2',
      'evidence', jsonb_build_array(jsonb_build_object(
        'excerpt', 'evidencia h25 v2', 'category', 'sintetico', 'explanation', 'explicacion v2')),
      'recommendation', 'recomendacion h25 v2',
      'dedupe_key', 'interaction:b2501000-0000-4000-8000-000000000001:high_frustration'
    ))
  );

  SELECT updated_at, analysis_id INTO v_updated_despues, v_analysis_despues
  FROM public.customer_experience_alerts WHERE id = v_alert_id;
  SELECT count(*) INTO v_events_despues
  FROM public.customer_experience_alert_events WHERE alert_id = v_alert_id;

  IF (r->>'alerts_updated')::int <> 0
     OR v_updated_despues IS DISTINCT FROM v_updated_antes
     OR v_events_despues <> v_events_antes
     OR v_analysis_despues IS DISTINCT FROM v_analysis_antes THEN
    RAISE EXCEPTION 'H25_01 reintento v2 no idempotente: r=%, updated % -> %, events % -> %',
      r, v_updated_antes, v_updated_despues, v_events_antes, v_events_despues;
  END IF;

  RAISE NOTICE 'H25_01_RETRY_V2_OK updated_estable=% eventos=%', v_updated_despues, v_events_despues;
END $$;

SELECT pg_sleep(0.02);

-- ----------------------------------------------------------------------------
-- 5) Mismo analysis_id pero cambia un campo de alerta: SÍ debe actualizar
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  r jsonb;
  v_alert_id uuid;
  v_analysis uuid;
  v_events integer;
  v_title text;
BEGIN
  SELECT id, analysis_id INTO v_alert_id, v_analysis
  FROM public.customer_experience_alerts
  WHERE interaction_id = 'b2501000-0000-4000-8000-000000000001'
    AND alert_type = 'high_frustration';

  r := public.completar_customer_interaction_job(
    'd2501000-0000-4000-8000-000000000001',
    jsonb_build_object(
      'speaker_role', 'customer', 'sentiment', 'negative', 'sentiment_score', 25,
      'frustration_level', 'high', 'urgency_level', 'high', 'experience_risk', 'high',
      'confidence', 0.90, 'insufficient_evidence', false,
      'provider', 'proveedor-sintetico', 'model', 'modelo-sintetico',
      'prompt_version', '1.1', 'schema_version', '1.0', 'sanitizer_version', '2.0',
      'evidence', jsonb_build_array(jsonb_build_object(
        'excerpt', 'evidencia h25 v2', 'category', 'sintetico', 'explanation', 'explicacion v2')),
      'recommendation', 'recomendacion h25 v2'
    ),
    jsonb_build_array(jsonb_build_object(
      'alert_type', 'high_frustration', 'severity', 'critical',
      'title', 'H25 Alerta v2b', 'description', 'Descripcion h25 v2',
      'evidence', jsonb_build_array(jsonb_build_object(
        'excerpt', 'evidencia h25 v2', 'category', 'sintetico', 'explanation', 'explicacion v2')),
      'recommendation', 'recomendacion h25 v2',
      'dedupe_key', 'interaction:b2501000-0000-4000-8000-000000000001:high_frustration'
    ))
  );

  SELECT title INTO v_title FROM public.customer_experience_alerts WHERE id = v_alert_id;
  SELECT count(*) INTO v_events
  FROM public.customer_experience_alert_events
  WHERE alert_id = v_alert_id
    AND action = 'updated'
    AND metadata->>'motivo' = 'actualizacion_mismo_analisis'
    AND metadata->>'analysis_id_anterior' = v_analysis::text
    AND metadata->>'analysis_id_nuevo' = v_analysis::text;

  IF (r->>'alerts_updated')::int <> 1 OR v_title <> 'H25 Alerta v2b' OR v_events <> 1 THEN
    RAISE EXCEPTION 'H25_01 mismo análsis con cambio real falló: r=%, title=%, eventos=%', r, v_title, v_events;
  END IF;

  RAISE NOTICE 'H25_01_MISMO_ANALISIS_CAMBIO_OK alerta=% titulo=% eventos=%', v_alert_id, v_title, v_events;
END $$;

SELECT pg_sleep(0.02);

-- Reintento idéntico de v2b (sin cambio): no-op
DO $$
DECLARE
  r jsonb;
  v_alert_id uuid;
  v_updated_antes timestamptz;
  v_events_antes bigint;
  v_updated_despues timestamptz;
  v_events_despues bigint;
BEGIN
  SELECT id, updated_at INTO v_alert_id, v_updated_antes
  FROM public.customer_experience_alerts
  WHERE interaction_id = 'b2501000-0000-4000-8000-000000000001'
    AND alert_type = 'high_frustration';
  SELECT count(*) INTO v_events_antes
  FROM public.customer_experience_alert_events WHERE alert_id = v_alert_id;

  r := public.completar_customer_interaction_job(
    'd2501000-0000-4000-8000-000000000001',
    jsonb_build_object(
      'speaker_role', 'customer', 'sentiment', 'negative', 'sentiment_score', 25,
      'frustration_level', 'high', 'urgency_level', 'high', 'experience_risk', 'high',
      'confidence', 0.90, 'insufficient_evidence', false,
      'provider', 'proveedor-sintetico', 'model', 'modelo-sintetico',
      'prompt_version', '1.1', 'schema_version', '1.0', 'sanitizer_version', '2.0',
      'evidence', jsonb_build_array(jsonb_build_object(
        'excerpt', 'evidencia h25 v2', 'category', 'sintetico', 'explanation', 'explicacion v2')),
      'recommendation', 'recomendacion h25 v2'
    ),
    jsonb_build_array(jsonb_build_object(
      'alert_type', 'high_frustration', 'severity', 'critical',
      'title', 'H25 Alerta v2b', 'description', 'Descripcion h25 v2',
      'evidence', jsonb_build_array(jsonb_build_object(
        'excerpt', 'evidencia h25 v2', 'category', 'sintetico', 'explanation', 'explicacion v2')),
      'recommendation', 'recomendacion h25 v2',
      'dedupe_key', 'interaction:b2501000-0000-4000-8000-000000000001:high_frustration'
    ))
  );
  SELECT updated_at INTO v_updated_despues FROM public.customer_experience_alerts WHERE id = v_alert_id;
  SELECT count(*) INTO v_events_despues
  FROM public.customer_experience_alert_events WHERE alert_id = v_alert_id;

  IF (r->>'alerts_updated')::int <> 0
     OR v_updated_despues IS DISTINCT FROM v_updated_antes
     OR v_events_despues <> v_events_antes THEN
    RAISE EXCEPTION 'H25_01 retry v2b no idempotente: r=%, updated % -> %, events % -> %',
      r, v_updated_antes, v_updated_despues, v_events_antes, v_events_despues;
  END IF;
  RAISE NOTICE 'H25_01_RETRY_V2B_OK updated_estable=% eventos=%', v_updated_despues, v_events_despues;
END $$;

SELECT pg_sleep(0.02);

-- ----------------------------------------------------------------------------
-- 6) v3 sin alerta: resolución automática única y estable en reintentos
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  r jsonb;
  v_alert_id uuid;
  v_status text;
  v_resolved_at timestamptz;
  v_events integer;
BEGIN
  r := public.completar_customer_interaction_job(
    'd2501000-0000-4000-8000-000000000001',
    jsonb_build_object(
      'speaker_role', 'customer', 'sentiment', 'negative', 'sentiment_score', 28,
      'frustration_level', 'low', 'urgency_level', 'low', 'experience_risk', 'low',
      'confidence', 0.92, 'insufficient_evidence', false,
      'provider', 'proveedor-sintetico', 'model', 'modelo-sintetico',
      'prompt_version', '1.1', 'schema_version', '1.0', 'sanitizer_version', '3.0',
      'evidence', jsonb_build_array(jsonb_build_object(
        'excerpt', 'evidencia h25 v3', 'category', 'sintetico', 'explanation', 'explicacion v3')),
      'recommendation', 'recomendacion h25 v3'
    ),
    '[]'::jsonb
  );

  SELECT id, status, resolved_at INTO v_alert_id, v_status, v_resolved_at
  FROM public.customer_experience_alerts
  WHERE interaction_id = 'b2501000-0000-4000-8000-000000000001'
    AND alert_type = 'high_frustration';

  SELECT count(*) INTO v_events
  FROM public.customer_experience_alert_events
  WHERE alert_id = v_alert_id
    AND action = 'updated'
    AND metadata->>'motivo' = 'alerta_obsoleta_por_reprocesamiento'
    AND from_status = 'new'
    AND to_status = 'resolved';

  IF (r->>'alerts_obsolete')::int <> 1
     OR (r->>'alerts_updated')::int <> 0
     OR v_status <> 'resolved'
     OR v_resolved_at IS NULL
     OR v_events <> 1 THEN
    RAISE EXCEPTION 'H25_01 v3 resolución automática falló: r=%, status=%, resolved=% eventos=%',
      r, v_status, v_resolved_at, v_events;
  END IF;

  RAISE NOTICE 'H25_01_V3_OBSOLETA_OK alerta=% status=% eventos_resolucion=%',
    v_alert_id, v_status, v_events;
END $$;

SELECT pg_sleep(0.02);

DO $$
DECLARE
  r jsonb;
  v_alert_id uuid;
  v_resolved_antes timestamptz;
  v_updated_antes timestamptz;
  v_events_antes bigint;
  v_resolved_despues timestamptz;
  v_updated_despues timestamptz;
  v_events_despues bigint;
  v_status text;
BEGIN
  SELECT id, resolved_at, updated_at INTO v_alert_id, v_resolved_antes, v_updated_antes
  FROM public.customer_experience_alerts
  WHERE interaction_id = 'b2501000-0000-4000-8000-000000000001'
    AND alert_type = 'high_frustration';
  SELECT count(*) INTO v_events_antes
  FROM public.customer_experience_alert_events WHERE alert_id = v_alert_id;

  r := public.completar_customer_interaction_job(
    'd2501000-0000-4000-8000-000000000001',
    jsonb_build_object(
      'speaker_role', 'customer', 'sentiment', 'negative', 'sentiment_score', 28,
      'frustration_level', 'low', 'urgency_level', 'low', 'experience_risk', 'low',
      'confidence', 0.92, 'insufficient_evidence', false,
      'provider', 'proveedor-sintetico', 'model', 'modelo-sintetico',
      'prompt_version', '1.1', 'schema_version', '1.0', 'sanitizer_version', '3.0',
      'evidence', jsonb_build_array(jsonb_build_object(
        'excerpt', 'evidencia h25 v3', 'category', 'sintetico', 'explanation', 'explicacion v3')),
      'recommendation', 'recomendacion h25 v3'
    ),
    '[]'::jsonb
  );
  SELECT status, resolved_at, updated_at
  INTO v_status, v_resolved_despues, v_updated_despues
  FROM public.customer_experience_alerts WHERE id = v_alert_id;
  SELECT count(*) INTO v_events_despues
  FROM public.customer_experience_alert_events WHERE alert_id = v_alert_id;

  IF (r->>'alerts_obsolete')::int <> 0
     OR v_status <> 'resolved'
     OR v_resolved_despues IS DISTINCT FROM v_resolved_antes
     OR v_updated_despues IS DISTINCT FROM v_updated_antes
     OR v_events_despues <> v_events_antes THEN
    RAISE EXCEPTION 'H25_01 retry v3 duplicó resolución: r=%, resolved % -> %, updated % -> %, events % -> %',
      r, v_resolved_antes, v_resolved_despues, v_updated_antes, v_updated_despues,
      v_events_antes, v_events_despues;
  END IF;
  RAISE NOTICE 'H25_01_RETRY_V3_OK sin_duplicar_resolucion eventos=%', v_events_despues;
END $$;

-- ----------------------------------------------------------------------------
-- 7) Alerta resuelta manualmente: se respeta y el reintento no duplica/ reabre
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  r jsonb;
  v_alert_id uuid;
  v_analysis_v1 uuid;
BEGIN
  r := public.completar_customer_interaction_job(
    'd2501000-0000-4000-8000-000000000002',
    jsonb_build_object(
      'speaker_role', 'customer', 'sentiment', 'negative', 'sentiment_score', 20,
      'frustration_level', 'high', 'urgency_level', 'high', 'experience_risk', 'high',
      'confidence', 0.90, 'insufficient_evidence', false,
      'provider', 'proveedor-sintetico', 'model', 'modelo-sintetico',
      'prompt_version', '1.1', 'schema_version', '1.0', 'sanitizer_version', '1.0',
      'evidence', jsonb_build_array(jsonb_build_object(
        'excerpt', 'evidencia manual v1', 'category', 'sintetico', 'explanation', 'manual v1')),
      'recommendation', 'recomendacion manual v1'
    ),
    jsonb_build_array(jsonb_build_object(
      'alert_type', 'negative_sentiment', 'severity', 'high',
      'title', 'H25 Manual v1', 'description', 'Descripcion manual v1',
      'evidence', jsonb_build_array(jsonb_build_object(
        'excerpt', 'evidencia manual v1', 'category', 'sintetico', 'explanation', 'manual v1')),
      'recommendation', 'recomendacion manual v1',
      'dedupe_key', 'interaction:b2501000-0000-4000-8000-000000000002:negative_sentiment'
    ))
  );
  IF (r->>'alerts_inserted')::int <> 1 THEN
    RAISE EXCEPTION 'H25_01 manual v1 no insertó alerta: %', r;
  END IF;

  SELECT id, analysis_id INTO v_alert_id, v_analysis_v1
  FROM public.customer_experience_alerts
  WHERE interaction_id = 'b2501000-0000-4000-8000-000000000002'
    AND alert_type = 'negative_sentiment';

  UPDATE public.customer_experience_alerts
  SET status = 'resolved', resolved_at = now()
  WHERE id = v_alert_id;

  RAISE NOTICE 'H25_01_MANUAL_RESUELTA_SETUP_OK alerta=% analisis=%', v_alert_id, v_analysis_v1;
END $$;

SELECT pg_sleep(0.02);

DO $$
DECLARE
  r jsonb;
  v_alert_id uuid;
  v_analysis_antes uuid;
  v_status_antes text;
  v_resolved_antes timestamptz;
  v_updated_antes timestamptz;
  v_events_antes bigint;
  v_status_despues text;
  v_resolved_despues timestamptz;
  v_updated_despues timestamptz;
  v_events_despues bigint;
  v_alertas integer;
BEGIN
  SELECT id, analysis_id, status, resolved_at, updated_at
  INTO v_alert_id, v_analysis_antes, v_status_antes, v_resolved_antes, v_updated_antes
  FROM public.customer_experience_alerts
  WHERE interaction_id = 'b2501000-0000-4000-8000-000000000002'
    AND alert_type = 'negative_sentiment';
  SELECT count(*) INTO v_events_antes
  FROM public.customer_experience_alert_events WHERE alert_id = v_alert_id;

  r := public.completar_customer_interaction_job(
    'd2501000-0000-4000-8000-000000000002',
    jsonb_build_object(
      'speaker_role', 'customer', 'sentiment', 'negative', 'sentiment_score', 20,
      'frustration_level', 'high', 'urgency_level', 'high', 'experience_risk', 'high',
      'confidence', 0.90, 'insufficient_evidence', false,
      'provider', 'proveedor-sintetico', 'model', 'modelo-sintetico',
      'prompt_version', '1.1', 'schema_version', '1.0', 'sanitizer_version', '1.0',
      'evidence', jsonb_build_array(jsonb_build_object(
        'excerpt', 'evidencia manual v1', 'category', 'sintetico', 'explanation', 'manual v1')),
      'recommendation', 'recomendacion manual v1'
    ),
    jsonb_build_array(jsonb_build_object(
      'alert_type', 'negative_sentiment', 'severity', 'high',
      'title', 'H25 Manual v1', 'description', 'Descripcion manual v1',
      'evidence', jsonb_build_array(jsonb_build_object(
        'excerpt', 'evidencia manual v1', 'category', 'sintetico', 'explanation', 'manual v1')),
      'recommendation', 'recomendacion manual v1',
      'dedupe_key', 'interaction:b2501000-0000-4000-8000-000000000002:negative_sentiment'
    ))
  );

  SELECT status, resolved_at, updated_at INTO v_status_despues, v_resolved_despues, v_updated_despues
  FROM public.customer_experience_alerts WHERE id = v_alert_id;
  SELECT count(*) INTO v_events_despues
  FROM public.customer_experience_alert_events WHERE alert_id = v_alert_id;
  SELECT count(*) INTO v_alertas
  FROM public.customer_experience_alerts
  WHERE interaction_id = 'b2501000-0000-4000-8000-000000000002';

  IF (r->>'alerts_inserted')::int <> 0
     OR (r->>'alerts_updated')::int <> 0
     OR (r->>'alerts_obsolete')::int <> 0
     OR v_status_despues <> 'resolved'
     OR v_resolved_despues IS DISTINCT FROM v_resolved_antes
     OR v_updated_despues IS DISTINCT FROM v_updated_antes
     OR v_events_despues <> v_events_antes
     OR v_alertas <> 1 THEN
    RAISE EXCEPTION 'H25_01 reintento sobre resuelta manual falló: r=%, status=%->% events %->% alertas=%',
      r, v_status_antes, v_status_despues, v_events_antes, v_events_despues, v_alertas;
  END IF;

  RAISE NOTICE 'H25_01_RETRY_RESUELTA_MANUAL_OK alerta=% status=% updated_estable=% eventos=%',
    v_alert_id, v_status_despues, v_updated_despues, v_events_despues;
END $$;

SELECT pg_sleep(0.02);

-- v2 con la misma alerta tras resolución humana: nueva alerta activa versionada
DO $$
DECLARE
  r jsonb;
  v_old_id uuid;
  v_new_id uuid;
  v_old_status text;
  v_new_status text;
  v_new_analysis uuid;
  v_a2 uuid;
  v_dedupe text;
  v_alertas integer;
BEGIN
  SELECT id INTO v_old_id
  FROM public.customer_experience_alerts
  WHERE interaction_id = 'b2501000-0000-4000-8000-000000000002'
    AND alert_type = 'negative_sentiment'
    AND status = 'resolved';

  r := public.completar_customer_interaction_job(
    'd2501000-0000-4000-8000-000000000002',
    jsonb_build_object(
      'speaker_role', 'customer', 'sentiment', 'negative', 'sentiment_score', 15,
      'frustration_level', 'high', 'urgency_level', 'high', 'experience_risk', 'high',
      'confidence', 0.95, 'insufficient_evidence', false,
      'provider', 'proveedor-sintetico', 'model', 'modelo-sintetico',
      'prompt_version', '1.1', 'schema_version', '1.0', 'sanitizer_version', '2.0',
      'evidence', jsonb_build_array(jsonb_build_object(
        'excerpt', 'evidencia manual v2', 'category', 'sintetico', 'explanation', 'manual v2')),
      'recommendation', 'recomendacion manual v2'
    ),
    jsonb_build_array(jsonb_build_object(
      'alert_type', 'negative_sentiment', 'severity', 'high',
      'title', 'H25 Manual v2', 'description', 'Descripcion manual v2',
      'evidence', jsonb_build_array(jsonb_build_object(
        'excerpt', 'evidencia manual v2', 'category', 'sintetico', 'explanation', 'manual v2')),
      'recommendation', 'recomendacion manual v2',
      'dedupe_key', 'interaction:b2501000-0000-4000-8000-000000000002:negative_sentiment'
    ))
  );

  SELECT id INTO v_a2 FROM public.customer_sentiment_analyses
  WHERE interaction_id = 'b2501000-0000-4000-8000-000000000002'
    AND sanitizer_version = '2.0';
  SELECT status INTO v_old_status FROM public.customer_experience_alerts WHERE id = v_old_id;
  SELECT id, status, analysis_id, dedupe_key
  INTO v_new_id, v_new_status, v_new_analysis, v_dedupe
  FROM public.customer_experience_alerts
  WHERE interaction_id = 'b2501000-0000-4000-8000-000000000002'
    AND status IN ('new', 'acknowledged', 'in_progress');
  SELECT count(*) INTO v_alertas
  FROM public.customer_experience_alerts
  WHERE interaction_id = 'b2501000-0000-4000-8000-000000000002';

  IF (r->>'alerts_inserted')::int <> 1
     OR v_old_status <> 'resolved'
     OR v_new_id IS NULL
     OR v_new_id = v_old_id
     OR v_new_analysis IS DISTINCT FROM v_a2
     OR v_dedupe NOT LIKE '%:analysis:' || v_a2::text
     OR v_alertas <> 2 THEN
    RAISE EXCEPTION 'H25_01 nueva alerta tras resuelta manual falló: r=%, old=%, new=%, analysis=% dedupe=% alertas=%',
      r, v_old_status, v_new_id, v_new_analysis, v_dedupe, v_alertas;
  END IF;
  RAISE NOTICE 'H25_01_NUEVA_ALERTA_V2_OK old=% resuelta new=% analysis=% dedupe=%',
    v_old_id, v_new_id, v_new_analysis, v_dedupe;
END $$;

SELECT pg_sleep(0.02);

-- Reintento idéntico de v2: no duplica la nueva alerta ni eventos
DO $$
DECLARE
  r jsonb;
  v_new_id uuid;
  v_events_antes bigint;
  v_events_despues bigint;
  v_alertas integer;
BEGIN
  SELECT id INTO v_new_id
  FROM public.customer_experience_alerts
  WHERE interaction_id = 'b2501000-0000-4000-8000-000000000002'
    AND status IN ('new', 'acknowledged', 'in_progress');
  SELECT count(*) INTO v_events_antes
  FROM public.customer_experience_alert_events
  WHERE alert_id IN (
    SELECT id FROM public.customer_experience_alerts
    WHERE interaction_id = 'b2501000-0000-4000-8000-000000000002'
  );

  r := public.completar_customer_interaction_job(
    'd2501000-0000-4000-8000-000000000002',
    jsonb_build_object(
      'speaker_role', 'customer', 'sentiment', 'negative', 'sentiment_score', 15,
      'frustration_level', 'high', 'urgency_level', 'high', 'experience_risk', 'high',
      'confidence', 0.95, 'insufficient_evidence', false,
      'provider', 'proveedor-sintetico', 'model', 'modelo-sintetico',
      'prompt_version', '1.1', 'schema_version', '1.0', 'sanitizer_version', '2.0',
      'evidence', jsonb_build_array(jsonb_build_object(
        'excerpt', 'evidencia manual v2', 'category', 'sintetico', 'explanation', 'manual v2')),
      'recommendation', 'recomendacion manual v2'
    ),
    jsonb_build_array(jsonb_build_object(
      'alert_type', 'negative_sentiment', 'severity', 'high',
      'title', 'H25 Manual v2', 'description', 'Descripcion manual v2',
      'evidence', jsonb_build_array(jsonb_build_object(
        'excerpt', 'evidencia manual v2', 'category', 'sintetico', 'explanation', 'manual v2')),
      'recommendation', 'recomendacion manual v2',
      'dedupe_key', 'interaction:b2501000-0000-4000-8000-000000000002:negative_sentiment'
    ))
  );
  SELECT count(*) INTO v_events_despues
  FROM public.customer_experience_alert_events
  WHERE alert_id IN (
    SELECT id FROM public.customer_experience_alerts
    WHERE interaction_id = 'b2501000-0000-4000-8000-000000000002'
  );
  SELECT count(*) INTO v_alertas
  FROM public.customer_experience_alerts
  WHERE interaction_id = 'b2501000-0000-4000-8000-000000000002';

  IF (r->>'alerts_updated')::int <> 0
     OR (r->>'alerts_inserted')::int <> 0
     OR v_events_despues <> v_events_antes
     OR v_alertas <> 2 THEN
    RAISE EXCEPTION 'H25_01 retry v2 tras manual no idempotente: r=%, events %->% alertas=%',
      r, v_events_antes, v_events_despues, v_alertas;
  END IF;
  RAISE NOTICE 'H25_01_RETRY_V2_TRAS_MANUAL_OK alerta_activa=% eventos=% alertas=%',
    v_new_id, v_events_despues, v_alertas;
END $$;

-- ----------------------------------------------------------------------------
-- 8) Fallo transaccional simulado y reintento posterior (subtransacción)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  r jsonb;
  v_alert_id uuid;
  v_events integer;
  v_job_status text;
BEGIN
  BEGIN
    PERFORM public.completar_customer_interaction_job(
      'd2501000-0000-4000-8000-000000000003',
      jsonb_build_object(
        'speaker_role', 'customer', 'sentiment', 'negative', 'sentiment_score', 30,
        'frustration_level', 'high', 'urgency_level', 'high', 'experience_risk', 'high',
        'confidence', 0.88, 'insufficient_evidence', false,
        'provider', 'proveedor-sintetico', 'model', 'modelo-sintetico',
        'prompt_version', '1.1', 'schema_version', '1.0', 'sanitizer_version', '1.0',
        'evidence', jsonb_build_array(jsonb_build_object(
          'excerpt', 'evidencia rollback', 'category', 'sintetico', 'explanation', 'rollback')),
        'recommendation', 'recomendacion rollback'
      ),
      jsonb_build_array(jsonb_build_object(
        'alert_type', 'experience_risk', 'severity', 'high',
        'title', 'H25 Rollback', 'description', 'Descripcion rollback',
        'evidence', jsonb_build_array(jsonb_build_object(
          'excerpt', 'evidencia rollback', 'category', 'sintetico', 'explanation', 'rollback')),
        'recommendation', 'recomendacion rollback',
        'dedupe_key', 'interaction:b2501000-0000-4000-8000-000000000003:experience_risk'
      ))
    );
    RAISE EXCEPTION 'FALLO_SIMULADO_H2501';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'FALLO_SIMULADO_H2501' THEN
      RAISE;
    END IF;
  END;

  SELECT status INTO v_job_status
  FROM public.customer_interaction_jobs
  WHERE id = 'd2501000-0000-4000-8000-000000000003';
  IF EXISTS (
       SELECT 1 FROM public.customer_sentiment_analyses
       WHERE interaction_id = 'b2501000-0000-4000-8000-000000000003'
     )
     OR EXISTS (
       SELECT 1 FROM public.customer_experience_alerts
       WHERE interaction_id = 'b2501000-0000-4000-8000-000000000003'
     )
     OR v_job_status <> 'pending' THEN
    RAISE EXCEPTION 'H25_01 rollback dejó estado parcial: job=%', v_job_status;
  END IF;

  r := public.completar_customer_interaction_job(
    'd2501000-0000-4000-8000-000000000003',
    jsonb_build_object(
      'speaker_role', 'customer', 'sentiment', 'negative', 'sentiment_score', 30,
      'frustration_level', 'high', 'urgency_level', 'high', 'experience_risk', 'high',
      'confidence', 0.88, 'insufficient_evidence', false,
      'provider', 'proveedor-sintetico', 'model', 'modelo-sintetico',
      'prompt_version', '1.1', 'schema_version', '1.0', 'sanitizer_version', '1.0',
      'evidence', jsonb_build_array(jsonb_build_object(
        'excerpt', 'evidencia rollback', 'category', 'sintetico', 'explanation', 'rollback')),
      'recommendation', 'recomendacion rollback'
    ),
    jsonb_build_array(jsonb_build_object(
      'alert_type', 'experience_risk', 'severity', 'high',
      'title', 'H25 Rollback', 'description', 'Descripcion rollback',
      'evidence', jsonb_build_array(jsonb_build_object(
        'excerpt', 'evidencia rollback', 'category', 'sintetico', 'explanation', 'rollback')),
      'recommendation', 'recomendacion rollback',
      'dedupe_key', 'interaction:b2501000-0000-4000-8000-000000000003:experience_risk'
    ))
  );

  SELECT id INTO v_alert_id
  FROM public.customer_experience_alerts
  WHERE interaction_id = 'b2501000-0000-4000-8000-000000000003';
  SELECT count(*) INTO v_events
  FROM public.customer_experience_alert_events
  WHERE alert_id = v_alert_id AND action = 'created';

  IF (r->>'alerts_inserted')::int <> 1
     OR (r->>'alerts_updated')::int <> 0
     OR v_alert_id IS NULL
     OR v_events <> 1 THEN
    RAISE EXCEPTION 'H25_01 reintento tras rollback falló: r=%, alerta=%, eventos=%',
      r, v_alert_id, v_events;
  END IF;

  RAISE NOTICE 'H25_01_ROLLBACK_RETRY_OK alerta=% eventos_creado=%', v_alert_id, v_events;
END $$;

-- Limpieza final de fixtures sintéticos
DELETE FROM public.customer_experience_alerts
 WHERE ticket_id = 'a2501000-0000-4000-8000-000000000001';
DELETE FROM public.customer_sentiment_analyses
 WHERE ticket_id = 'a2501000-0000-4000-8000-000000000001';
DELETE FROM public.customer_interaction_jobs
 WHERE interaction_id IN (
   SELECT id FROM public.customer_interactions
   WHERE ticket_id = 'a2501000-0000-4000-8000-000000000001'
 );
DELETE FROM public.customer_interactions
 WHERE ticket_id = 'a2501000-0000-4000-8000-000000000001';
DELETE FROM public.tickets WHERE id = 'a2501000-0000-4000-8000-000000000001';
DELETE FROM public.profiles WHERE id = 'f2501000-0000-4000-8000-000000000001';
DELETE FROM public.helpdesk_clients WHERE id = 'f2501000-0000-4000-8000-000000000002';
DELETE FROM public.ticket_categories WHERE id = 'f2501000-0000-4000-8000-000000000003';

\echo 'H25_01_TODOS_ESCENARIOS_SECUENCIALES_OK'
