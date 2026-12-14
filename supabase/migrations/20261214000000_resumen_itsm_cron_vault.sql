-- Resumen ITSM por email: los crons semanal y mensual apuntan a ESTE proyecto.
-- Reemplaza el marcador TU_PROYECTO de 20261013000000_weekly_summary.sql y
-- 20261023000000_monthly_report.sql en la base donde se aplique: la URL base
-- y la anon key se leen de Vault, sin hosts ni secretos del proyecto en el repo.
-- Secretos a crear una vez fuera de migraciones (valores de este proyecto):
--   SELECT vault.create_secret('https://<ref>.supabase.co', 'resumen_itsm_base_url', 'URL base para los crons del resumen ITSM');
--   SELECT vault.create_secret('<anon-key>', 'resumen_itsm_anon_key', 'Anon key para los crons del resumen ITSM');
-- Si falta alguno, el job no envía nada y deja aviso (RAISE NOTICE).

DO $outer$
DECLARE
  job_rec RECORD;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    -- Resumen semanal: lunes 07:00 America/Mexico_City (13:00 UTC)
    FOR job_rec IN SELECT jobid FROM cron.job WHERE jobname = 'send-weekly-summary-monday' LOOP
      PERFORM cron.unschedule(job_rec.jobid);
    END LOOP;
    PERFORM cron.schedule(
      'send-weekly-summary-monday',
      '0 13 * * 1',
      $job$
      DO $inner$
      DECLARE
        base_url TEXT := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'resumen_itsm_base_url' LIMIT 1);
        anon_key TEXT := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'resumen_itsm_anon_key' LIMIT 1);
      BEGIN
        IF base_url IS NULL OR anon_key IS NULL THEN
          RAISE NOTICE 'send-weekly-summary omitido: secretos resumen_itsm_base_url/resumen_itsm_anon_key no encontrados en vault';
          RETURN;
        END IF;
        PERFORM net.http_post(
          url := base_url || '/functions/v1/send-weekly-summary',
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || anon_key
          ),
          body := jsonb_build_object('trigger', 'cron', 'time', now())
        );
      END $inner$;
      $job$
    );

    -- Reporte mensual: día 1 de cada mes, 07:00 America/Mexico_City (13:00 UTC)
    FOR job_rec IN SELECT jobid FROM cron.job WHERE jobname = 'send-monthly-report-day1' LOOP
      PERFORM cron.unschedule(job_rec.jobid);
    END LOOP;
    PERFORM cron.schedule(
      'send-monthly-report-day1',
      '0 13 1 * *',
      $job$
      DO $inner$
      DECLARE
        base_url TEXT := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'resumen_itsm_base_url' LIMIT 1);
        anon_key TEXT := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'resumen_itsm_anon_key' LIMIT 1);
      BEGIN
        IF base_url IS NULL OR anon_key IS NULL THEN
          RAISE NOTICE 'send-monthly-report omitido: secretos resumen_itsm_base_url/resumen_itsm_anon_key no encontrados en vault';
          RETURN;
        END IF;
        PERFORM net.http_post(
          url := base_url || '/functions/v1/send-monthly-report',
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || anon_key
          ),
          body := jsonb_build_object('trigger', 'cron', 'time', now())
        );
      END $inner$;
      $job$
    );
  ELSE
    RAISE NOTICE 'pg_cron no disponible: invocar send-weekly-summary/send-monthly-report manualmente o por cron externo';
  END IF;
END $outer$;
