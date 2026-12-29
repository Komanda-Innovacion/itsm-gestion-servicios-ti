-- Alertas automáticas de salud del poller IMAP.
--
-- Cada 2 minutos revisa el cursor y la última corrida del poller. Si detecta
-- errores consecutivos, ausencia de éxito por más de 5 minutos o una corrida
-- error/partial, registra un evento CRITICAL en audit_log y llama a la Edge
-- Function `send-audit-alert` (correo/Slack configurados en audit_config).
-- Se limita a una alerta cada 30 minutos para evitar spam.

UPDATE public.audit_config
SET alert_email = COALESCE(NULLIF(btrim(alert_email), ''), 'eavalos@komanda.mx'),
    updated_at = now(),
    updated_by = COALESCE(updated_by, 'sistema:alertas-imap')
WHERE id = 1;

CREATE OR REPLACE FUNCTION public.check_imap_health_alerts()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_job_active boolean;
  v_cursor public.imap_sync_cursor%ROWTYPE;
  v_last_run public.imap_run_log%ROWTYPE;
  v_problem text := NULL;
  v_base_url text;
  v_service_key text;
  v_entry jsonb;
  v_entry_id bigint;
BEGIN
  SELECT active INTO v_job_active
  FROM cron.job
  WHERE jobname = 'poll-imap-tickets-every-minute'
  LIMIT 1;

  -- Si el cron fue pausado deliberadamente no se alerta.
  IF COALESCE(v_job_active, false) IS NOT TRUE THEN
    RETURN jsonb_build_object('ok', true, 'skipped', 'cron_inactivo');
  END IF;

  SELECT * INTO v_cursor
  FROM public.imap_sync_cursor
  WHERE mailbox = 'INBOX';

  IF NOT FOUND OR v_cursor.is_initialized IS NOT TRUE THEN
    v_problem := 'cursor IMAP sin inicializar';
  ELSIF COALESCE(v_cursor.consecutive_errors, 0) > 0 THEN
    v_problem := format(
      'errores consecutivos=%s; último error=%s',
      v_cursor.consecutive_errors,
      COALESCE(v_cursor.last_error, 'sin detalle')
    );
  ELSIF v_cursor.last_success_at IS NULL
        OR v_cursor.last_success_at < now() - interval '5 minutes' THEN
    v_problem := format(
      'sin ejecución exitosa desde %s',
      COALESCE(v_cursor.last_success_at::text, 'nunca')
    );
  ELSE
    SELECT * INTO v_last_run
    FROM public.imap_run_log
    ORDER BY started_at DESC
    LIMIT 1;

    IF FOUND AND (
      v_last_run.status IN ('error', 'partial')
      OR COALESCE(v_last_run.errors, 0) > 0
    ) THEN
      v_problem := format(
        'última corrida status=%s errors=%s: %s',
        v_last_run.status,
        v_last_run.errors,
        COALESCE(v_last_run.error_message, 'sin detalle')
      );
    END IF;
  END IF;

  IF v_problem IS NULL THEN
    RETURN jsonb_build_object('ok', true, 'healthy', true);
  END IF;

  -- Ventana de silencio: máximo una alerta cada 30 minutos.
  IF EXISTS (
    SELECT 1
    FROM public.audit_log
    WHERE module = 'imap'
      AND entity_type = 'imap_health_alert'
      AND "timestamp" > now() - interval '30 minutes'
  ) THEN
    RETURN jsonb_build_object(
      'ok', true, 'healthy', false, 'throttled', true, 'problem', v_problem
    );
  END IF;

  SELECT decrypted_secret INTO v_base_url
  FROM vault.decrypted_secrets
  WHERE name = 'resumen_itsm_base_url'
  LIMIT 1;

  SELECT decrypted_secret INTO v_service_key
  FROM vault.decrypted_secrets
  WHERE name = 'imap_service_role_key'
  LIMIT 1;

  IF v_base_url IS NULL OR v_service_key IS NULL THEN
    RETURN jsonb_build_object(
      'ok', false, 'problem', v_problem, 'error', 'faltan secretos de Vault'
    );
  END IF;

  v_entry := public.log_audit_event(jsonb_build_object(
    'action', 'IMAP_SYNC_FAILED',
    'module', 'imap',
    'actor_username', 'Monitor IMAP',
    'actor_role', 'system',
    'entity_type', 'imap_health_alert',
    'entity_description', 'Alerta de salud IMAP: ' || v_problem,
    'change_reason', v_problem,
    'severity', 'CRITICAL',
    'additional_data', jsonb_build_object(
      'problema', v_problem,
      'last_processed_uid', v_cursor.last_processed_uid,
      'last_success_at', v_cursor.last_success_at,
      'consecutive_errors', v_cursor.consecutive_errors
    )
  ));

  v_entry_id := (v_entry->>'id')::bigint;

  PERFORM net.http_post(
    url := v_base_url || '/functions/v1/send-audit-alert',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_service_key,
      'apikey', v_service_key
    ),
    body := jsonb_build_object('entryId', v_entry_id)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'healthy', false,
    'alerted', true,
    'entry_id', v_entry_id,
    'problem', v_problem
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.check_imap_health_alerts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_imap_health_alerts() TO service_role;

DO $$
DECLARE
  v_job_id bigint;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    FOR v_job_id IN
      SELECT jobid FROM cron.job WHERE jobname = 'imap-health-alert-check'
    LOOP
      PERFORM cron.unschedule(v_job_id);
    END LOOP;

    PERFORM cron.schedule(
      'imap-health-alert-check',
      '*/2 * * * *',
      $cron$ SELECT public.check_imap_health_alerts(); $cron$
    );
  END IF;
END
$$;
