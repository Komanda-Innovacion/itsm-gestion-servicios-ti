-- Fase 7b: cerrar process-scheduled-newsletters
-- Antes se invocaba con la anon key (pública) y sin validación, así que cualquiera
-- con la URL podía disparar el envío masivo. Ahora requiere un secreto compartido
-- generado en Vault o rol service_role.

-- 1) Secreto en Vault (generado una sola vez, nunca en el repositorio)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'cron_newsletters_secret') THEN
    PERFORM vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'cron_newsletters_secret',
      'Secreto compartido del cron process-scheduled-newsletters'
    );
  END IF;
END $$;

-- 2) Verificación solo accesible al backend
CREATE OR REPLACE FUNCTION public.verify_cron_newsletter_secret(candidate text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT candidate IS NOT NULL
     AND length(trim(candidate)) > 0
     AND candidate = (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_newsletters_secret');
$$;

REVOKE ALL ON FUNCTION public.verify_cron_newsletter_secret(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.verify_cron_newsletter_secret(text) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_cron_newsletter_secret(text) TO service_role;

-- 3) Reprogramar el cron para enviar el secreto desde Vault
DO $$
DECLARE job_rec RECORD;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
    FOR job_rec IN SELECT jobid FROM cron.job WHERE jobname = 'process-scheduled-newsletters' LOOP
      PERFORM cron.unschedule(job_rec.jobid);
    END LOOP;

    PERFORM cron.schedule(
      'process-scheduled-newsletters',
      '*/15 * * * *',
      $job$
      SELECT net.http_post(
        url := 'https://oveqaxavcsskanbsrrzx.supabase.co/functions/v1/process-scheduled-newsletters',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_newsletters_secret')
        ),
        body := jsonb_build_object('time', now())
      ) AS request_id;
      $job$
    );
  END IF;
END $$;
