-- Migración: extender la retención semanal a la telemetría de endpoints
--
-- Contexto: el 2026-11-07 se depuró `tickets.description_html` (imágenes inline
-- en base64) pasando la BD de 491 MB a 105 MB. El siguiente vector de
-- crecimiento medido es la telemetría de endpoints:
--   endpoint_updates           ~17.000 filas/mes
--   endpoint_rule_executions    ~4.000 filas/mes
--   endpoint_measurements       ~3.000 filas/mes
--   endpoint_update_attempts    ~10.000 filas/mes
--
-- Política: 90 días, consistente con la retención ya aplicada a
-- audit_log / login_history / security_events en 20260922025022.
-- El job `weekly-retention-cleanup` (pg_cron, domingos 09:00) ejecuta
-- public.run_retention_cleanup(), por lo que basta con recrear la función.

-- 1) Índice para que el DELETE por fecha de endpoint_updates no haga seq scan
CREATE INDEX IF NOT EXISTS idx_endpoint_updates_detected_at
  ON public.endpoint_updates (detected_at DESC);

-- 2) Función única de limpieza (se agregan 4 bloques de telemetría)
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
    'cron_job_run_details', v_cron,
    'net_http_response', v_net,
    'ran_at', now()
  );
END;
$function$;
