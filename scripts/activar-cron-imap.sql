-- Activación deliberada del Cron IMAP.
--
-- NO ejecutar como parte de una migración automática. Requiere:
-- 1) desplegar poll-imap-tickets;
-- 2) ejecutar primero el dry-run;
-- 3) aprobar expresamente la fecha/UID de corte;
-- 4) guardar en Vault el service_role JWT con nombre
--    `imap_service_role_key`.
--
-- Este archivo no contiene credenciales.

DO $$
DECLARE
  v_base_url text;
  v_service_role_key text;
  v_job_id bigint;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')
     OR NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
    RAISE EXCEPTION 'pg_cron y pg_net son necesarios para activar IMAP';
  END IF;

  SELECT decrypted_secret INTO v_base_url
  FROM vault.decrypted_secrets
  WHERE name = 'resumen_itsm_base_url'
  LIMIT 1;

  SELECT decrypted_secret INTO v_service_role_key
  FROM vault.decrypted_secrets
  WHERE name = 'imap_service_role_key'
  LIMIT 1;

  IF v_base_url IS NULL OR v_service_role_key IS NULL THEN
    RAISE EXCEPTION
      'Falta el secreto Vault resumen_itsm_base_url o imap_service_role_key';
  END IF;

  FOR v_job_id IN
    SELECT jobid FROM cron.job WHERE jobname = 'poll-imap-tickets-every-minute'
  LOOP
    PERFORM cron.unschedule(v_job_id);
  END LOOP;

  PERFORM cron.schedule(
    'poll-imap-tickets-every-minute',
    '* * * * *',
    $job$
    DO $inner$
    DECLARE
      base_url text := (
        SELECT decrypted_secret
        FROM vault.decrypted_secrets
        WHERE name = 'resumen_itsm_base_url'
        LIMIT 1
      );
      service_role_key text := (
        SELECT decrypted_secret
        FROM vault.decrypted_secrets
        WHERE name = 'imap_service_role_key'
        LIMIT 1
      );
    BEGIN
      IF base_url IS NULL OR service_role_key IS NULL THEN
        RAISE NOTICE 'Cron IMAP omitido: faltan secretos de Vault';
        RETURN;
      END IF;
      PERFORM net.http_post(
        url := base_url || '/functions/v1/poll-imap-tickets',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || service_role_key,
          'apikey', service_role_key
        ),
        body := jsonb_build_object('mode', 'incremental', 'trigger', 'cron')
      );
    END $inner$;
    $job$
  );
END
$$;
