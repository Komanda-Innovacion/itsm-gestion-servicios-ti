-- El job horario lee la service-role desde Vault (sin ALTER DATABASE ni secretos en el repo).
-- El secreto se crea una vez fuera de migraciones:
--   SELECT vault.create_secret('<service_role>', 'endpoint_service_role_key', '...');
-- La URL es pública y va hardcoded.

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
        base_url TEXT := 'https://oveqaxavcsskanbsrrzx.supabase.co';
        svc_key TEXT := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'endpoint_service_role_key' LIMIT 1);
      BEGIN
        IF svc_key IS NULL THEN
          RAISE NOTICE 'evaluate-endpoint-rules omitido: secreto endpoint_service_role_key no encontrado en vault';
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
