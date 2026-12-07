-- Reporte mensual ITSM por correo (día 1 de cada mes, 07:00 America/Mexico_City = 13:00 UTC)
-- Reutiliza weekly_summary_recipients como lista de destinatarios (misma audiencia
-- que el resumen semanal: admins automáticos + extras configurados).

-- 1) Config global (singleton id=1)
CREATE TABLE IF NOT EXISTS monthly_report_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO monthly_report_settings (id, enabled)
VALUES (1, true)
ON CONFLICT (id) DO NOTHING;

-- 2) Historial de envíos del mensual
CREATE TABLE IF NOT EXISTS monthly_report_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  month_start DATE NOT NULL,
  month_end DATE NOT NULL,
  recipients TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'sent',
  sent_count INT NOT NULL DEFAULT 0,
  failed_count INT NOT NULL DEFAULT 0,
  error TEXT,
  stats_snapshot JSONB,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_monthly_report_logs_sent_at
  ON monthly_report_logs (sent_at DESC);

-- 3) RLS: igual patrón que weekly (la app filtra por isAdmin)
ALTER TABLE monthly_report_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE monthly_report_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated can manage monthly report settings" ON monthly_report_settings;
CREATE POLICY "Authenticated can manage monthly report settings" ON monthly_report_settings
  FOR ALL USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Authenticated can view monthly report logs" ON monthly_report_logs;
CREATE POLICY "Authenticated can view monthly report logs" ON monthly_report_logs
  FOR ALL USING (auth.role() = 'authenticated');

-- 4) pg_cron mensual: día 1 de cada mes 07:00 America/Mexico_City (13:00 UTC).
-- Patrón idéntico al job semanal (anon key; la función valida el trigger).
DO $cron$
DECLARE
  job_rec RECORD;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
    FOR job_rec IN SELECT jobid FROM cron.job WHERE jobname = 'send-monthly-report-day1' LOOP
      PERFORM cron.unschedule(job_rec.jobid);
    END LOOP;
    PERFORM cron.schedule(
      'send-monthly-report-day1',
      '0 13 1 * *',
      $$
      SELECT
        net.http_post(
          url := 'https://oveqaxavcsskanbsrrzx.supabase.co/functions/v1/send-monthly-report',
          headers := '{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im92ZXFheGF2Y3Nza2FuYnNycnp4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDU2Nzc2NDAsImV4cCI6MjA2MTI1MzY0MH0.uIKpNYAHmhCtDRWQ0ind8dBcQmfbSVvnGgtxsbfP9Ow"}'::jsonb,
          body := concat('{"trigger": "cron", "time": "', now(), '"}')::jsonb
        ) AS request_id;
      $$
    );
  ELSE
    RAISE NOTICE 'pg_cron no disponible: invocar send-monthly-report manualmente o por cron externo';
  END IF;
END
$cron$;
