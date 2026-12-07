-- Enable pg_cron and pg_net extensions
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- Grant usage to postgres role
GRANT USAGE ON SCHEMA cron TO postgres;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA cron TO postgres;

-- Schedule the cron job to run every minute
SELECT cron.schedule(
  'process-scheduled-newsletters',
  '* * * * *',
  $$
  SELECT
    net.http_post(
      url := 'https://TU_PROYECTO.supabase.co/functions/v1/process-scheduled-newsletters',
      headers := '{"Content-Type": "application/json", "Authorization": "Bearer TU_ANON_KEY_PUBLICABLE"}'::jsonb,
      body := concat('{"time": "', now(), '"}')::jsonb
    ) AS request_id;
  $$
);