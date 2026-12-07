-- Resumen semanal ITSM por correo (lunes 07:00 America/Mexico_City = 13:00 UTC)
-- Destinatarios: todos los profiles con role='admin' + extras configurables aquí.

-- 1) Config global (singleton id=1)
CREATE TABLE IF NOT EXISTS weekly_summary_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO weekly_summary_settings (id, enabled)
VALUES (1, true)
ON CONFLICT (id) DO NOTHING;

-- 2) Destinatarios extra (además de los admins automáticos)
CREATE TABLE IF NOT EXISTS weekly_summary_recipients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL UNIQUE,
  nombre VARCHAR(255) NOT NULL DEFAULT '',
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_weekly_summary_recipients_activo
  ON weekly_summary_recipients(activo) WHERE activo = true;

-- 3) Historial de envíos
CREATE TABLE IF NOT EXISTS weekly_summary_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  week_start DATE NOT NULL,
  week_end DATE NOT NULL,
  recipients TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'sent',
  sent_count INT NOT NULL DEFAULT 0,
  failed_count INT NOT NULL DEFAULT 0,
  error TEXT,
  stats_snapshot JSONB,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_weekly_summary_logs_sent_at
  ON weekly_summary_logs (sent_at DESC);

-- 4) RLS: solo usuarios autenticados (la app filtra por isAdmin, igual que factura_email_destinatarios)
ALTER TABLE weekly_summary_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE weekly_summary_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE weekly_summary_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated can manage weekly summary settings" ON weekly_summary_settings;
CREATE POLICY "Authenticated can manage weekly summary settings" ON weekly_summary_settings
  FOR ALL USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Authenticated can manage weekly summary recipients" ON weekly_summary_recipients;
CREATE POLICY "Authenticated can manage weekly summary recipients" ON weekly_summary_recipients
  FOR ALL USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Authenticated can view weekly summary logs" ON weekly_summary_logs;
CREATE POLICY "Authenticated can view weekly summary logs" ON weekly_summary_logs
  FOR ALL USING (auth.role() = 'authenticated');

-- 5) pg_cron semanal: lunes 07:00 America/Mexico_City (13:00 UTC).
-- Patrón idéntico al job process-scheduled-newsletters (usa anon key; la función valida el trigger).
DO $cron$
DECLARE
  job_rec RECORD;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
    FOR job_rec IN SELECT jobid FROM cron.job WHERE jobname = 'send-weekly-summary-monday' LOOP
      PERFORM cron.unschedule(job_rec.jobid);
    END LOOP;
    PERFORM cron.schedule(
      'send-weekly-summary-monday',
      '0 13 * * 1',
      $$
      SELECT
        net.http_post(
          url := 'https://oveqaxavcsskanbsrrzx.supabase.co/functions/v1/send-weekly-summary',
          headers := '{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im92ZXFheGF2Y3Nza2FuYnNycnp4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDU2Nzc2NDAsImV4cCI6MjA2MTI1MzY0MH0.uIKpNYAHmhCtDRWQ0ind8dBcQmfbSVvnGgtxsbfP9Ow"}'::jsonb,
          body := concat('{"trigger": "cron", "time": "', now(), '"}')::jsonb
        ) AS request_id;
      $$
    );
  ELSE
    RAISE NOTICE 'pg_cron no disponible: invocar send-weekly-summary manualmente o por cron externo';
  END IF;
END
$cron$;
