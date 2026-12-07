-- ============================================================================
-- Telemetría de peticiones lentas (OpenTelemetry)
--
-- Objetivo: persistir las peticiones que superan el umbral de latencia para
-- que el rol `owner` pueda revisarlas en el dashboard /monitoreo.
--
-- Reglas de diseño:
--   * La tabla sólo guarda peticiones YA clasificadas como lentas por el
--     cliente (el umbral se aplica en el navegador y en las Edge Functions),
--     de modo que el volumen es acotado.
--   * Inserción: cada usuario autenticado puede insertar únicamente sus propias
--     filas (user_id = auth.uid()). Sin sesión no se puede escribir (evita
--     spam desde clientes anónimos).
--   * Lectura: exclusiva del rol `owner` (helper public.is_owner_user).
--   * Retención: 30 días, suficiente para analizar tendencias y mantener la
--     base de datos pequeña.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Tabla
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.slow_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trace_id text,
  span_id text,
  operation text NOT NULL,
  source text NOT NULL DEFAULT 'frontend'
    CHECK (source IN ('frontend', 'edge_function')),
  http_method text,
  http_url text,
  http_status_code integer,
  duration_ms numeric(12, 2) NOT NULL CHECK (duration_ms >= 0),
  threshold_ms integer NOT NULL DEFAULT 2000,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  route text,
  user_agent text,
  attributes jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Índices para los filtros del dashboard (periodo, origen, duración).
CREATE INDEX IF NOT EXISTS idx_slow_requests_created_at
  ON public.slow_requests (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_slow_requests_duration
  ON public.slow_requests (duration_ms DESC);

CREATE INDEX IF NOT EXISTS idx_slow_requests_operation
  ON public.slow_requests (operation);

CREATE INDEX IF NOT EXISTS idx_slow_requests_source_created
  ON public.slow_requests (source, created_at DESC);

-- ----------------------------------------------------------------------------
-- 2. RLS
-- ----------------------------------------------------------------------------
ALTER TABLE public.slow_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "slow_requests_insert_own" ON public.slow_requests;
CREATE POLICY "slow_requests_insert_own"
  ON public.slow_requests
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "slow_requests_select_owner" ON public.slow_requests;
CREATE POLICY "slow_requests_select_owner"
  ON public.slow_requests
  FOR SELECT
  TO authenticated
  USING (public.is_owner_user(auth.uid()));

-- Sin UPDATE ni DELETE desde el cliente: la limpieza la hace el job de
-- retención y las Edge Functions escriben con service_role (bypassa RLS).

-- ----------------------------------------------------------------------------
-- 3. Agregados para el dashboard
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.slow_requests_stats(
  p_since timestamptz DEFAULT (now() - INTERVAL '24 hours'),
  p_source text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $function$
  SELECT jsonb_build_object(
    'total', count(*),
    'avg_ms', COALESCE(round(avg(s.duration_ms)), 0),
    'p50_ms', COALESCE(round(percentile_cont(0.5) WITHIN GROUP (ORDER BY s.duration_ms)::numeric), 0),
    'p95_ms', COALESCE(round(percentile_cont(0.95) WITHIN GROUP (ORDER BY s.duration_ms)::numeric), 0),
    'max_ms', COALESCE(round(max(s.duration_ms)), 0),
    'errores', count(*) FILTER (WHERE s.http_status_code >= 400),
    'por_operacion', COALESCE(
      (
        SELECT jsonb_agg(item)
        FROM (
          SELECT
            s.operation AS operation,
            count(*)::int AS total,
            round(avg(s.duration_ms))::int AS avg_ms,
            round(percentile_cont(0.5) WITHIN GROUP (ORDER BY s.duration_ms)::numeric)::int AS p50_ms,
            round(max(s.duration_ms))::int AS max_ms
          FROM public.slow_requests s
          WHERE s.created_at >= p_since
            AND (p_source IS NULL OR s.source = p_source)
          GROUP BY s.operation
          ORDER BY count(*) DESC, max(s.duration_ms) DESC
          LIMIT 10
        ) AS item
      ),
      '[]'::jsonb
    ),
    'por_hora', COALESCE(
      (
        SELECT jsonb_agg(item)
        FROM (
          SELECT
            date_trunc('hour', s.created_at) AS hora,
            count(*)::int AS total,
            round(avg(s.duration_ms))::int AS avg_ms,
            round(max(s.duration_ms))::int AS max_ms
          FROM public.slow_requests s
          WHERE s.created_at >= p_since
            AND (p_source IS NULL OR s.source = p_source)
          GROUP BY 1
          ORDER BY 1
        ) AS item
      ),
      '[]'::jsonb
    )
  )
  FROM public.slow_requests s
  WHERE s.created_at >= p_since
    AND (p_source IS NULL OR s.source = p_source);
$function$;

-- La función es de sólo lectura y respeta RLS (SECURITY INVOKER): cualquier
-- rol que no sea owner no ve filas, así que el aggregate devuelve ceros.
REVOKE ALL ON FUNCTION public.slow_requests_stats(timestamptz, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.slow_requests_stats(timestamptz, text) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 4. Retención: 30 días dentro del job semanal existente
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.run_retention_cleanup()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_audit INT := 0;
  v_archive INT := 0;
  v_login INT := 0;
  v_security INT := 0;
  v_queries INT := 0;
  v_codes INT := 0;
  v_sessions INT := 0;
  v_notifs INT := 0;
  v_cron INT := 0;
  v_net INT := 0;
  v_ep_updates INT := 0;
  v_ep_attempts INT := 0;
  v_ep_exec INT := 0;
  v_ep_meas INT := 0;
  v_slow INT := 0;
BEGIN
  -- audit_log usa su función existente (deshabilita trigger inmutable internamente)
  SELECT public.purge_old_audit_logs(90) INTO v_audit;

  -- archive no tiene trigger inmutable: borrado directo >180 días
  DELETE FROM public.audit_log_archive
  WHERE "timestamp" < (now() - INTERVAL '180 days');
  GET DIAGNOSTICS v_archive = ROW_COUNT;

  DELETE FROM public.login_history
  WHERE login_time < (now() - INTERVAL '90 days');
  GET DIAGNOSTICS v_login = ROW_COUNT;

  DELETE FROM public.security_events
  WHERE created_at < (now() - INTERVAL '90 days');
  GET DIAGNOSTICS v_security = ROW_COUNT;

  DELETE FROM public.knowledge_queries
  WHERE created_at < (now() - INTERVAL '60 days');
  GET DIAGNOSTICS v_queries = ROW_COUNT;

  DELETE FROM public.password_reset_codes
  WHERE expires_at < now()
     OR (used = true AND used_at < (now() - INTERVAL '7 days'));
  GET DIAGNOSTICS v_codes = ROW_COUNT;

  DELETE FROM public.telegram_sessions
  WHERE updated_at < (now() - INTERVAL '30 days');
  GET DIAGNOSTICS v_sessions = ROW_COUNT;

  DELETE FROM public.ticket_notifications
  WHERE read = true AND created_at < (now() - INTERVAL '60 days');
  GET DIAGNOSTICS v_notifs = ROW_COUNT;

  -- Telemetría de endpoints: 90 días
  DELETE FROM public.endpoint_updates
  WHERE detected_at < (now() - INTERVAL '90 days');
  GET DIAGNOSTICS v_ep_updates = ROW_COUNT;

  DELETE FROM public.endpoint_update_attempts
  WHERE attempted_at < (now() - INTERVAL '90 days');
  GET DIAGNOSTICS v_ep_attempts = ROW_COUNT;

  DELETE FROM public.endpoint_rule_executions
  WHERE executed_at < (now() - INTERVAL '90 days');
  GET DIAGNOSTICS v_ep_exec = ROW_COUNT;

  DELETE FROM public.endpoint_measurements
  WHERE measured_at < (now() - INTERVAL '90 days');
  GET DIAGNOSTICS v_ep_meas = ROW_COUNT;

  -- Telemetría de peticiones lentas: 30 días
  DELETE FROM public.slow_requests
  WHERE created_at < (now() - INTERVAL '30 days');
  GET DIAGNOSTICS v_slow = ROW_COUNT;

  -- historial de pg_cron (el job de newsletters corre cada 15 min)
  DELETE FROM cron.job_run_details
  WHERE end_time < (now() - INTERVAL '30 days');
  GET DIAGNOSTICS v_cron = ROW_COUNT;

  -- respuestas de pg_net (solo depuración reciente)
  DELETE FROM net._http_response
  WHERE created < (now() - INTERVAL '7 days');
  GET DIAGNOSTICS v_net = ROW_COUNT;

  RETURN jsonb_build_object(
    'audit_log', v_audit,
    'audit_log_archive', v_archive,
    'login_history', v_login,
    'security_events', v_security,
    'knowledge_queries', v_queries,
    'password_reset_codes', v_codes,
    'telegram_sessions', v_sessions,
    'ticket_notifications', v_notifs,
    'endpoint_updates', v_ep_updates,
    'endpoint_update_attempts', v_ep_attempts,
    'endpoint_rule_executions', v_ep_exec,
    'endpoint_measurements', v_ep_meas,
    'slow_requests', v_slow,
    'cron_job_run_details', v_cron,
    'net_http_response', v_net,
    'ran_at', now()
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.run_retention_cleanup() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_retention_cleanup() TO service_role;
