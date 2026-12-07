-- ============================================================================
-- Fase E: cron diario del módulo de suscripciones (08:00 CDMX = 14:00 UTC).
-- Patrón idéntico a 20261023062000_cerrar_process_scheduled_newsletters_cron.sql:
-- secreto en Vault, verificación por RPC solo para service_role, reprogramado
-- idempotente y fallback con RAISE NOTICE si pg_cron no está disponible.
-- ============================================================================

-- 1) Secreto compartido en Vault (una sola vez)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'cron_subscriptions_secret') THEN
    PERFORM vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'cron_subscriptions_secret',
      'Secreto compartido del cron daily de notificaciones de suscripciones'
    );
  END IF;
END $$;

-- 2) Verificación del secreto (sin exponer la comparación a anon/authenticated)
CREATE OR REPLACE FUNCTION public.verify_cron_subscriptions_secret(candidate text)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN candidate IS NOT NULL
    AND candidate = (
      SELECT decrypted_secret FROM vault.decrypted_secrets
      WHERE name = 'cron_subscriptions_secret' LIMIT 1
    );
END;
$$;
REVOKE ALL ON FUNCTION public.verify_cron_subscriptions_secret(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.verify_cron_subscriptions_secret(text) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_cron_subscriptions_secret(text) TO service_role;

-- 3) Programación del job diario: 08:00 America/Mexico_City (14:00 UTC).
--    El header x-cron-secret se resuelve en runtime desde Vault.
DO $cron$
DECLARE
  job_rec RECORD;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
    FOR job_rec IN SELECT jobid FROM cron.job WHERE jobname = 'subscription-notifications-daily' LOOP
      PERFORM cron.unschedule(job_rec.jobid);
    END LOOP;
    PERFORM cron.schedule(
      'subscription-notifications-daily',
      '0 14 * * *',
      $$
      SELECT
        net.http_post(
          url := 'https://oveqaxavcsskanbsrrzx.supabase.co/functions/v1/subscription-notifications',
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'x-cron-secret',
            (SELECT decrypted_secret FROM vault.decrypted_secrets
             WHERE name = 'cron_subscriptions_secret' LIMIT 1)
          ),
          body := concat('{"trigger": "cron", "time": "', now(), '"}')::jsonb
        ) AS request_id;
      $$
    );
    RAISE NOTICE 'cron subscription-notifications-daily programado (0 14 * * *)';
  ELSE
    RAISE NOTICE 'pg_cron no disponible: invocar subscription-notifications manualmente o por cron externo';
  END IF;
END
$cron$;
