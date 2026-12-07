-- Migración: retención 90 días + limpieza semanal automática
-- Objetivo: volver/bajar de 500MB del plan Free (actual ~927MB).
-- Tablas objetivo verificadas contra migraciones existentes:
--   audit_log("timestamp"), audit_log_archive("timestamp"),
--   login_history(login_time), security_events(created_at),
--   knowledge_queries(created_at), password_reset_codes(expires_at, used_at),
--   telegram_sessions(updated_at), ticket_notifications(created_at, read)

-- 1) Baja retención de auditoría 365 -> 90 días
UPDATE public.audit_config SET retention_days = 90 WHERE id = 1;

-- 2) Índices para que los DELETE por fecha no hagan seq scan
CREATE INDEX IF NOT EXISTS idx_login_history_created_at
  ON public.login_history (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_knowledge_queries_created_at_desc
  ON public.knowledge_queries (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ticket_notifications_created_at
  ON public.ticket_notifications (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_archive_timestamp
  ON public.audit_log_archive ("timestamp" DESC);

-- 3) Función única de limpieza. Retorna conteos en JSONB.
CREATE OR REPLACE FUNCTION public.run_retention_cleanup()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
    'cron_job_run_details', v_cron,
    'net_http_response', v_net,
    'ran_at', now()
  );
END;
$$;

-- Solo service_role / postgres pueden ejecutarla (defensa en profundidad;
-- además SECURITY DEFINER bypasea RLS, no exponer a anon/authenticated)
REVOKE ALL ON FUNCTION public.run_retention_cleanup() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_retention_cleanup() TO service_role;

-- 4) pg_cron semanal: domingos 03:00 America/Mexico_City (09:00 UTC)
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_cron;
EXCEPTION WHEN OTHERS THEN NULL;
END
$$;

DO $cron$
DECLARE
  job_rec RECORD;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
    -- evita duplicados si la migración se re-ejecuta (unschedule por jobid)
    FOR job_rec IN SELECT jobid FROM cron.job WHERE jobname = 'weekly-retention-cleanup' LOOP
      PERFORM cron.unschedule(job_rec.jobid);
    END LOOP;
    PERFORM cron.schedule(
      'weekly-retention-cleanup',
      '0 9 * * 0',
      $$SELECT public.run_retention_cleanup();$$
    );
  ELSE
    RAISE NOTICE 'pg_cron no disponible: ejecuta SELECT public.run_retention_cleanup() manualmente o por cron externo';
  END IF;
END
$cron$;

-- 5) El job process-scheduled-newsletters corría CADA MINUTO y generaba
-- 348k filas en cron.job_run_details + bloat en net._http_response.
-- Si existe con schedule por minuto, pasarlo a cada 15 min reutilizando su comando.
DO $news$
DECLARE
  job_rec RECORD;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
    FOR job_rec IN
      SELECT jobid, command FROM cron.job
      WHERE jobname = 'process-scheduled-newsletters' AND schedule = '* * * * *'
    LOOP
      PERFORM cron.unschedule(job_rec.jobid);
      PERFORM cron.schedule('process-scheduled-newsletters', '*/15 * * * *', job_rec.command);
    END LOOP;
  END IF;
END
$news$;

-- NOTA: VACUUM FULL no puede correr dentro de migración/función.
-- Tras aplicar y ejecutar la limpieza, correr MANUALMENTE en SQL Editor
-- (una vez, fuera de horario pico):
--   VACUUM (VERBOSE, ANALYZE) audit_log;
--   VACUUM (VERBOSE, ANALYZE) knowledge_chunks;
-- Solo si aún falta espacio: VACUUM FULL (bloquea la tabla).
