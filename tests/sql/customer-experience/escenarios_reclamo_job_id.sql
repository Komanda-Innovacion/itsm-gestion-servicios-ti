-- ============================================================================
-- Escenarios reproducibles Fase 4.7 — Reclamación determinista por job_id
-- ============================================================================
-- NO ejecutar contra producción ni datos reales. Usar PostgreSQL 16 efímero
-- con tablas mínimas:
--   customer_interactions(id uuid primary key, processing_status text,
--     content_hash text, updated_at timestamptz)
--   customer_interaction_jobs(id uuid primary key, interaction_id uuid,
--     content_hash text, status text, attempts int, max_attempts int,
--     available_at timestamptz, locked_at timestamptz, locked_by text,
--     last_error text, completed_at timestamptz, created_at timestamptz,
--     updated_at timestamptz, unique(interaction_id, content_hash))
-- y la migración 20261230050000_customer_experience_job_id_claim.sql aplicada.
--
-- Escenarios cubiertos en este archivo (transacciones con ROLLBACK):
--   1/8. UUID válido elegible reclama exclusivamente el solicitado.
--   2.   UUID inexistente devuelve NULL sin reclamar otro job.
--   4.   Job completed no elegible.
--   5.   Job dead_letter no elegible.
--   6.   Job pending con available_at futuro no elegible.
--   7.   Job con attempts>=max_attempts no elegible en modo UUID.
--   10.  Modo batch sin job_id conserva ORDER BY available_at, created_at.
--   Recuperación de processing con lock expirado (>15 min) en modo UUID.
--   Último intento permitido (attempts=3 -> 4) y hash/interacción elegibles.
--   Permisos: service_role sí; anon/authenticated no.
--
-- Concurrencia (dos sesiones psql independientes, fixture sintético):
--   SESION_A: BEGIN; SELECT public.reclamar_customer_interaction_job('worker-1', :job);
--             SELECT pg_sleep(2); COMMIT;
--   SESION_B (mientras A mantiene el lock):
--             BEGIN; SELECT public.reclamar_customer_interaction_job('worker-2', :job);
--             -- Esperado: NULL; attempts permanece en 1; locked_by='worker-1'.
--             COMMIT;
--
-- Errores de reclamación sin fallback: cubierto en
-- tests/customerInteractionJobSelection.test.ts (reclamarTrabajo no reintenta).
-- ============================================================================

\set ON_ERROR_STOP on

-- 1 + 8: UUID válido elegible reclama solo ese job (no el otro elegible)
BEGIN;
DO $$
DECLARE
  v_a uuid := '11111111-1111-4111-8111-111111111111';
  v_b uuid := '22222222-2222-4222-8222-222222222222';
  v_r jsonb;
BEGIN
  INSERT INTO public.customer_interactions(id, processing_status, content_hash) VALUES
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'pending', 'hash-a'),
    ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'pending', 'hash-b');
  INSERT INTO public.customer_interaction_jobs(id, interaction_id, content_hash, status, attempts, max_attempts, available_at, created_at) VALUES
    (v_a, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'hash-a', 'pending', 0, 4, now() - interval '5 min', now()),
    (v_b, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'hash-b', 'pending', 0, 4, now() - interval '5 min', now());
  v_r := public.reclamar_customer_interaction_job('worker-a', v_a);
  IF v_r IS NULL OR (v_r->>'job_id')::uuid <> v_a THEN RAISE EXCEPTION 'test1 fallo: %', v_r; END IF;
  IF (SELECT status FROM public.customer_interaction_jobs WHERE id = v_a) <> 'processing' THEN RAISE EXCEPTION 'test1 job A no processing'; END IF;
  IF (SELECT attempts FROM public.customer_interaction_jobs WHERE id = v_a) <> 1 THEN RAISE EXCEPTION 'test1 attempts A'; END IF;
  IF (SELECT status FROM public.customer_interaction_jobs WHERE id = v_b) <> 'pending' THEN RAISE EXCEPTION 'test8 reclamo job B'; END IF;
  IF (SELECT attempts FROM public.customer_interaction_jobs WHERE id = v_b) <> 0 THEN RAISE EXCEPTION 'test8 attempts B'; END IF;
  IF (SELECT processing_status FROM public.customer_interactions WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') <> 'processing' THEN RAISE EXCEPTION 'test1 interaccion A'; END IF;
  IF (SELECT processing_status FROM public.customer_interactions WHERE id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') <> 'pending' THEN RAISE EXCEPTION 'test8 interaccion B'; END IF;
END $$;
ROLLBACK;

-- 2: UUID inexistente devuelve NULL y no reclama ningún job pendiente
BEGIN;
DO $$
DECLARE
  v_a uuid := '11111111-1111-4111-8111-111111111111';
  v_r jsonb;
BEGIN
  INSERT INTO public.customer_interactions(id, processing_status, content_hash) VALUES
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'pending', 'hash-a');
  INSERT INTO public.customer_interaction_jobs(id, interaction_id, content_hash, status, attempts, max_attempts, available_at) VALUES
    (v_a, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'hash-a', 'pending', 0, 4, now() - interval '5 min');
  v_r := public.reclamar_customer_interaction_job('worker-a', '99999999-9999-4999-8999-999999999999');
  IF v_r IS NOT NULL THEN RAISE EXCEPTION 'test2 devolvio job inexistente: %', v_r; END IF;
  IF (SELECT status FROM public.customer_interaction_jobs WHERE id = v_a) <> 'pending' THEN RAISE EXCEPTION 'test2 modifico otro job'; END IF;
  IF (SELECT attempts FROM public.customer_interaction_jobs WHERE id = v_a) <> 0 THEN RAISE EXCEPTION 'test2 incremento attempts'; END IF;
END $$;
ROLLBACK;

-- 4: job completed no es elegible
BEGIN;
DO $$
DECLARE
  v_a uuid := '11111111-1111-4111-8111-111111111111';
  v_r jsonb;
BEGIN
  INSERT INTO public.customer_interactions(id, processing_status, content_hash) VALUES
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'pending', 'hash-a');
  INSERT INTO public.customer_interaction_jobs(id, interaction_id, content_hash, status, attempts, max_attempts, available_at) VALUES
    (v_a, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'hash-a', 'completed', 1, 4, now() - interval '5 min');
  v_r := public.reclamar_customer_interaction_job('worker-a', v_a);
  IF v_r IS NOT NULL THEN RAISE EXCEPTION 'test4 reclamo completed: %', v_r; END IF;
  IF (SELECT status FROM public.customer_interaction_jobs WHERE id = v_a) <> 'completed' OR (SELECT attempts FROM public.customer_interaction_jobs WHERE id = v_a) <> 1 THEN RAISE EXCEPTION 'test4 altero completed'; END IF;
END $$;
ROLLBACK;

-- 5: job dead_letter no es elegible
BEGIN;
DO $$
DECLARE
  v_a uuid := '11111111-1111-4111-8111-111111111111';
  v_r jsonb;
BEGIN
  INSERT INTO public.customer_interactions(id, processing_status, content_hash) VALUES
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'dead_letter', 'hash-a');
  INSERT INTO public.customer_interaction_jobs(id, interaction_id, content_hash, status, attempts, max_attempts, available_at) VALUES
    (v_a, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'hash-a', 'dead_letter', 1, 4, now() - interval '5 min');
  v_r := public.reclamar_customer_interaction_job('worker-a', v_a);
  IF v_r IS NOT NULL THEN RAISE EXCEPTION 'test5 reclamo dead_letter: %', v_r; END IF;
  IF (SELECT status FROM public.customer_interaction_jobs WHERE id = v_a) <> 'dead_letter' THEN RAISE EXCEPTION 'test5 altero estado'; END IF;
END $$;
ROLLBACK;

-- 6: job pending pero no disponible (available_at futuro)
BEGIN;
DO $$
DECLARE
  v_a uuid := '11111111-1111-4111-8111-111111111111';
  v_r jsonb;
BEGIN
  INSERT INTO public.customer_interactions(id, processing_status, content_hash) VALUES
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'pending', 'hash-a');
  INSERT INTO public.customer_interaction_jobs(id, interaction_id, content_hash, status, attempts, max_attempts, available_at) VALUES
    (v_a, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'hash-a', 'pending', 0, 4, now() + interval '1 hour');
  v_r := public.reclamar_customer_interaction_job('worker-a', v_a);
  IF v_r IS NOT NULL THEN RAISE EXCEPTION 'test6 reclamo job no disponible: %', v_r; END IF;
  IF (SELECT status FROM public.customer_interaction_jobs WHERE id = v_a) <> 'pending' OR (SELECT attempts FROM public.customer_interaction_jobs WHERE id = v_a) <> 0 THEN RAISE EXCEPTION 'test6 altero job no disponible'; END IF;
END $$;
ROLLBACK;

-- 7: job con intentos agotados no se reclama en modo UUID
BEGIN;
DO $$
DECLARE
  v_a uuid := '11111111-1111-4111-8111-111111111111';
  v_r jsonb;
BEGIN
  INSERT INTO public.customer_interactions(id, processing_status, content_hash) VALUES
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'pending', 'hash-a');
  INSERT INTO public.customer_interaction_jobs(id, interaction_id, content_hash, status, attempts, max_attempts, available_at) VALUES
    (v_a, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'hash-a', 'pending', 4, 4, now() - interval '5 min');
  v_r := public.reclamar_customer_interaction_job('worker-a', v_a);
  IF v_r IS NOT NULL THEN RAISE EXCEPTION 'test7 reclamo intentos agotados: %', v_r; END IF;
  IF (SELECT attempts FROM public.customer_interaction_jobs WHERE id = v_a) <> 4 THEN RAISE EXCEPTION 'test7 cambio attempts'; END IF;
END $$;
ROLLBACK;

-- 10: sin job_id, batch conserva ORDER BY available_at, created_at
BEGIN;
DO $$
DECLARE
  v_b uuid := '22222222-2222-4222-8222-222222222222';
  v_a uuid := '11111111-1111-4111-8111-111111111111';
  v_r jsonb;
BEGIN
  INSERT INTO public.customer_interactions(id, processing_status, content_hash) VALUES
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'pending', 'hash-a'),
    ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'pending', 'hash-b');
  INSERT INTO public.customer_interaction_jobs(id, interaction_id, content_hash, status, attempts, max_attempts, available_at, created_at) VALUES
    (v_a, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'hash-a', 'pending', 0, 4, now() - interval '1 min', now()),
    (v_b, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'hash-b', 'pending', 0, 4, now() - interval '2 min', now());
  v_r := public.reclamar_customer_interaction_job('worker-batch');
  IF v_r IS NULL OR (v_r->>'job_id')::uuid <> v_b THEN RAISE EXCEPTION 'test10 batch no respeto orden: %', v_r; END IF;
  IF (SELECT status FROM public.customer_interaction_jobs WHERE id = v_a) <> 'pending' THEN RAISE EXCEPTION 'test10 batch reclamo otro job'; END IF;
END $$;
ROLLBACK;

-- Recuperación de job processing expirado (>15 min) en modo UUID
BEGIN;
DO $$
DECLARE
  v_a uuid := '11111111-1111-4111-8111-111111111111';
  v_r jsonb;
BEGIN
  INSERT INTO public.customer_interactions(id, processing_status, content_hash) VALUES
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'processing', 'hash-a');
  INSERT INTO public.customer_interaction_jobs(id, interaction_id, content_hash, status, attempts, max_attempts, available_at, locked_at, locked_by) VALUES
    (v_a, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'hash-a', 'processing', 1, 4, now() - interval '30 min', now() - interval '16 min', 'worker-viejo');
  v_r := public.reclamar_customer_interaction_job('worker-nuevo', v_a);
  IF v_r IS NULL OR (v_r->>'job_id')::uuid <> v_a OR (v_r->>'attempts')::int <> 2 THEN RAISE EXCEPTION 'recuperacion expirados fallo: %', v_r; END IF;
  IF (SELECT locked_by FROM public.customer_interaction_jobs WHERE id = v_a) <> 'worker-nuevo' THEN RAISE EXCEPTION 'recuperacion locked_by'; END IF;
END $$;
ROLLBACK;

-- Último intento permitido (attempts=3, max=4) se reclama y pasa a 4
BEGIN;
DO $$
DECLARE
  v_a uuid := '11111111-1111-4111-8111-111111111111';
  v_r jsonb;
BEGIN
  INSERT INTO public.customer_interactions(id, processing_status, content_hash) VALUES
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'pending', 'hash-a');
  INSERT INTO public.customer_interaction_jobs(id, interaction_id, content_hash, status, attempts, max_attempts, available_at) VALUES
    (v_a, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'hash-a', 'pending', 3, 4, now() - interval '5 min');
  v_r := public.reclamar_customer_interaction_job('worker-a', v_a);
  IF v_r IS NULL OR (v_r->>'attempts')::int <> 4 THEN RAISE EXCEPTION 'ultimo intento fallo: %', v_r; END IF;
END $$;
ROLLBACK;

-- Hash distinto o interacción no elegible no se reclama
BEGIN;
DO $$
DECLARE
  v_a uuid := '11111111-1111-4111-8111-111111111111';
  v_r jsonb;
BEGIN
  INSERT INTO public.customer_interactions(id, processing_status, content_hash) VALUES
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'pending', 'hash-interaccion');
  INSERT INTO public.customer_interaction_jobs(id, interaction_id, content_hash, status, attempts, max_attempts, available_at) VALUES
    (v_a, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'hash-job-distinto', 'pending', 0, 4, now() - interval '5 min');
  v_r := public.reclamar_customer_interaction_job('worker-a', v_a);
  IF v_r IS NOT NULL THEN RAISE EXCEPTION 'hash distinto reclamado'; END IF;

  UPDATE public.customer_interaction_jobs SET content_hash = 'hash-interaccion' WHERE id = v_a;
  UPDATE public.customer_interactions SET processing_status = 'completed' WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  v_r := public.reclamar_customer_interaction_job('worker-a', v_a);
  IF v_r IS NOT NULL THEN RAISE EXCEPTION 'interaccion no elegible reclamada'; END IF;
END $$;
ROLLBACK;

-- Permisos: service_role puede ejecutar; anon/authenticated no
DO $$
BEGIN
  IF NOT has_function_privilege('service_role', 'public.reclamar_customer_interaction_job(text, uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'service_role sin EXECUTE';
  END IF;
  IF has_function_privilege('anon', 'public.reclamar_customer_interaction_job(text, uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon con EXECUTE';
  END IF;
  IF has_function_privilege('authenticated', 'public.reclamar_customer_interaction_job(text, uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated con EXECUTE';
  END IF;
END $$;

SELECT 'SEQ_TESTS_OK' AS resultado;
