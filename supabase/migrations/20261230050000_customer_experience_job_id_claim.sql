-- ============================================================================
-- Komanda Intelligence Dashboard — Selección determinista de job por UUID
-- ============================================================================
--
-- Extiende `reclamar_customer_interaction_job` con el parámetro opcional
-- `p_job_id uuid DEFAULT NULL`:
--   * Sin `p_job_id`: conserva exactamente el comportamiento batch anterior
--     (mismo filtro, mismo `ORDER BY available_at, created_at`, mismo LIMIT 1).
--   * Con `p_job_id`: reclama exclusivamente ese UUID si está pendiente,
--     disponible, con hash vigente, interacción elegible y intentos restantes.
--     Si no es elegible devuelve NULL; nunca reclama otro job como alternativa.
--
-- Atomicidad/concurrencia: se mantiene `FOR UPDATE OF j SKIP LOCKED` en la
-- operación atómica de reclamación, tanto en modo batch como por UUID. La
-- recuperación de trabajos en `processing` con lock expirado (>15 min) se
-- conserva antes de seleccionar el candidato.
--
-- La función anterior `(text)` se elimina para evitar ambigüedad en PostgREST
-- cuando se invoca solo con `p_worker_id`; la nueva firma acepta el mismo
-- llamado de un argumento mediante el parámetro DEFAULT.
-- ============================================================================

DROP FUNCTION IF EXISTS public.reclamar_customer_interaction_job(text);

CREATE OR REPLACE FUNCTION public.reclamar_customer_interaction_job(
  p_worker_id text,
  p_job_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_job public.customer_interaction_jobs%ROWTYPE;
BEGIN
  -- Recupera trabajos colgados (instancia caída/timeout) y los devuelve a
  -- la cola o a dead-letter si ya agotaron intentos. También devuelve la
  -- interacción a `pending` para que pueda volver a reclamarse. La ventana
  -- de 15 minutos cubre el peor caso de un trabajo individual (dos
  -- proveedores con timeout máximo de 120 s cada uno) sin solaparse con el cron.
  WITH expirados AS (
    UPDATE public.customer_interaction_jobs
    SET status = CASE WHEN attempts >= max_attempts THEN 'dead_letter' ELSE 'pending' END,
        available_at = CASE WHEN attempts >= max_attempts THEN available_at ELSE now() END,
        locked_at = NULL,
        locked_by = NULL,
        last_error = left(COALESCE(last_error, '') || ' [bloqueo expirado]', 500),
        updated_at = now()
    WHERE status = 'processing'
      AND locked_at < now() - interval '15 minutes'
    RETURNING interaction_id, status
  )
  UPDATE public.customer_interactions ci
  SET processing_status = CASE WHEN ex.status = 'dead_letter' THEN 'dead_letter' ELSE 'pending' END,
      updated_at = now()
  FROM expirados ex
  WHERE ci.id = ex.interaction_id;

  IF p_job_id IS NOT NULL THEN
    -- Selección determinista por UUID: nunca cae a otro job si el solicitado
    -- no existe o no es elegible. Exige intentos restantes (< max_attempts).
    WITH candidate AS (
      SELECT j.id
      FROM public.customer_interaction_jobs j
      JOIN public.customer_interactions i ON i.id = j.interaction_id
      WHERE j.id = p_job_id
        AND j.status = 'pending'
        AND j.available_at <= now()
        AND j.content_hash = i.content_hash
        AND i.processing_status IN ('pending', 'error')
        AND j.attempts < j.max_attempts
      FOR UPDATE OF j SKIP LOCKED
      LIMIT 1
    )
    UPDATE public.customer_interaction_jobs j
    SET status = 'processing',
        attempts = j.attempts + 1,
        locked_at = now(),
        locked_by = left(COALESCE(NULLIF(btrim(p_worker_id), ''), 'worker'), 100),
        updated_at = now()
    FROM candidate c
    WHERE j.id = c.id
    RETURNING j.* INTO v_job;
  ELSE
    -- Comportamiento batch original sin cambios: mismo orden y criterios.
    WITH candidate AS (
      SELECT j.id
      FROM public.customer_interaction_jobs j
      JOIN public.customer_interactions i ON i.id = j.interaction_id
      WHERE j.status = 'pending'
        AND j.available_at <= now()
        AND j.content_hash = i.content_hash
        AND i.processing_status IN ('pending', 'error')
      ORDER BY j.available_at, j.created_at
      FOR UPDATE OF j SKIP LOCKED
      LIMIT 1
    )
    UPDATE public.customer_interaction_jobs j
    SET status = 'processing',
        attempts = j.attempts + 1,
        locked_at = now(),
        locked_by = left(COALESCE(NULLIF(btrim(p_worker_id), ''), 'worker'), 100),
        updated_at = now()
    FROM candidate c
    WHERE j.id = c.id
    RETURNING j.* INTO v_job;
  END IF;

  IF v_job.id IS NULL THEN
    RETURN NULL;
  END IF;

  UPDATE public.customer_interactions
  SET processing_status = 'processing',
      updated_at = now()
  WHERE id = v_job.interaction_id
    AND content_hash = v_job.content_hash;

  RETURN jsonb_build_object(
    'job_id', v_job.id,
    'interaction_id', v_job.interaction_id,
    'content_hash', v_job.content_hash,
    'attempts', v_job.attempts,
    'max_attempts', v_job.max_attempts
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reclamar_customer_interaction_job(text, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reclamar_customer_interaction_job(text, uuid)
  TO service_role;

NOTIFY pgrst, 'reload schema';
