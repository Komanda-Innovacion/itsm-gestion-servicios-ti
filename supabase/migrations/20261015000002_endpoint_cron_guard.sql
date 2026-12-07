-- Hace el job horario resiliente: si los settings app.settings.* no están
-- configurados (requieren ALTER DATABASE desde el SQL Editor del dashboard),
-- el job registra un NOTICE en lugar de fallar cada hora con URL nula.

DO $outer$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('evaluate-endpoint-rules-hourly');
    PERFORM cron.schedule(
      'evaluate-endpoint-rules-hourly',
      '0 * * * *',
      $job$
      DO $inner$
      DECLARE
        base_url TEXT := current_setting('app.settings.supabase_url', true);
        svc_key TEXT := current_setting('app.settings.service_role_key', true);
      BEGIN
        IF base_url IS NULL OR svc_key IS NULL THEN
          RAISE NOTICE 'evaluate-endpoint-rules omitido: configurar app.settings.supabase_url y app.settings.service_role_key (ALTER DATABASE desde el SQL Editor)';
          RETURN;
        END IF;
        PERFORM net.http_post(
          url := base_url || '/functions/v1/evaluate-endpoint-rules',
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || svc_key
          ),
          body := '{}'::jsonb
        );
      END $inner$;
      $job$
    );
  ELSE
    RAISE NOTICE 'pg_cron no disponible: invocar evaluate-endpoint-rules manualmente o por cron externo';
  END IF;
END $outer$;
