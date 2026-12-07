-- pg_cron: evaluar reglas de endpoints cada 60 min.
-- Requiere pg_cron + pg_net y los settings app.settings.supabase_url /
-- app.settings.service_role_key (configurar con ALTER DATABASE ... SET ...).
-- Si pg_cron no está disponible, invocar manualmente:
--   curl -X POST $SUPABASE_URL/functions/v1/evaluate-endpoint-rules \
--     -H "Authorization: Bearer $SERVICE_ROLE_KEY"

DO $outer$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'evaluate-endpoint-rules-hourly',
      '0 * * * *',
      $job$
      SELECT net.http_post(
        url := current_setting('app.settings.supabase_url', true) || '/functions/v1/evaluate-endpoint-rules',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || current_setting('app.settings.service_role_key', true)
        ),
        body := '{}'::jsonb
      );
      $job$
    );
  ELSE
    RAISE NOTICE 'pg_cron no disponible: invocar evaluate-endpoint-rules manualmente o por cron externo';
  END IF;
END $outer$;
