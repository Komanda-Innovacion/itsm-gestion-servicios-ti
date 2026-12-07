-- Recuperada del historial remoto de Supabase el 2026-11-07.
-- Esta migración se había aplicado manualmente (Dashboard/SQL Editor) sin
-- estar presente en el repositorio local. Se conserva el SQL original para
-- alinear el historial de migraciones y permitir `supabase db push`.

-- Módulo: Gestión de Servicios
-- Job pg_cron diario que invoca la Edge Function send-subscription-notifications.
-- La función evalúa suscripciones activas próximas a vencer o vencidas, envía
-- las notificaciones por Resend/Slack según las reglas configuradas y escribe
-- subscription_notification_logs + subscription_cron_runs.
--
-- Patrón idéntico al de process-scheduled-tickets: la clave de servicio vive
-- en vault.decrypted_secrets ('service_role_key'); si no existe, el job invoca
-- sin Authorization y la función debe estar desplegada con --no-verify-jwt.

DO $cron$
BEGIN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
EXCEPTION WHEN OTHERS THEN NULL;
END
$cron$;

DO $cron$
BEGIN
    CREATE EXTENSION IF NOT EXISTS pg_net;
EXCEPTION WHEN OTHERS THEN NULL;
END
$cron$;

DO $cron$
DECLARE
    job_rec RECORD;
    auth_header TEXT;
    headers_json TEXT;
    job_command TEXT;
BEGIN
    IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
        BEGIN
            SELECT 'Bearer ' || decrypted_secret INTO auth_header
            FROM vault.decrypted_secrets
            WHERE name = 'service_role_key'
            LIMIT 1;
        EXCEPTION WHEN OTHERS THEN
            auth_header := NULL;
            RAISE NOTICE 'vault.service_role_key no disponible: se invocara sin Authorization (verify_jwt = false)';
        END;

        headers_json := CASE
            WHEN auth_header IS NULL THEN '''Content-Type'': ''application/json'''
            ELSE '''Content-Type'': ''application/json'', ''Authorization'': ' || quote_literal(auth_header)
        END;

        job_command := format($job$
            SET search_path = public, extensions;
            SELECT net.http_post(
                url := 'https://oveqaxavcsskanbsrrzx.supabase.co/functions/v1/send-subscription-notifications',
                headers := jsonb_build_object(%s),
                body := jsonb_build_object('time', now())
            );
        $job$, headers_json);

        FOR job_rec IN SELECT jobid FROM cron.job WHERE jobname = 'daily-subscription-notifications' LOOP
            PERFORM cron.unschedule(job_rec.jobid);
        END LOOP;

        PERFORM cron.schedule('daily-subscription-notifications', '0 15 * * *', job_command);

        RAISE NOTICE 'Job pg_cron programado: daily-subscription-notifications (diario 15:00 UTC aprox 9:00 AM America/Mazatlan)';
    ELSE
        RAISE NOTICE 'pg_cron no disponible: invoca send-subscription-notifications manualmente o por cron externo';
    END IF;
END
$cron$;
