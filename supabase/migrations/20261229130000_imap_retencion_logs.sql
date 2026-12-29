-- Retención operativa del poller IMAP.
--
-- `imap_run_log` crece una fila por minuto (1,440/día) porque el cron corre
-- cada minuto. Se purgan las corridas antiguas (30 días por defecto) y los
-- registros de mensajes omitidos/duplicados antiguos (90 días). Las filas
-- `processed` recientes se conservan para threading y deduplicación.

CREATE OR REPLACE FUNCTION public.purge_imap_operational_logs(p_run_log_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_runs integer := 0;
  v_processed integer := 0;
BEGIN
  IF p_run_log_days < 7 THEN
    RAISE EXCEPTION 'p_run_log_days debe ser al menos 7';
  END IF;

  DELETE FROM public.imap_run_log
  WHERE started_at < now() - make_interval(days => p_run_log_days);
  GET DIAGNOSTICS v_runs = ROW_COUNT;

  DELETE FROM public.imap_processed_messages
  WHERE status IN ('skipped', 'duplicate')
    AND processed_at < now() - interval '90 days';
  GET DIAGNOSTICS v_processed = ROW_COUNT;

  RETURN jsonb_build_object(
    'imap_run_log_eliminados', v_runs,
    'imap_processed_eliminados', v_processed,
    'ejecutado_en', now()
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.purge_imap_operational_logs(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_imap_operational_logs(integer) TO service_role;

DO $$
DECLARE
  v_job_id bigint;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    FOR v_job_id IN
      SELECT jobid FROM cron.job WHERE jobname = 'purge-imap-operational-logs-daily'
    LOOP
      PERFORM cron.unschedule(v_job_id);
    END LOOP;

    PERFORM cron.schedule(
      'purge-imap-operational-logs-daily',
      '25 3 * * *',
      $cron$ SELECT public.purge_imap_operational_logs(30); $cron$
    );
  END IF;
END
$$;
