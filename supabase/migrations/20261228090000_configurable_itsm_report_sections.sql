-- Preferencias de contenido para los resúmenes ITSM semanal y mensual.
-- Se mantienen los defaults actuales: todas las secciones activas hasta que owner/admin configure.
ALTER TABLE public.weekly_summary_settings
  ADD COLUMN IF NOT EXISTS sections jsonb NOT NULL DEFAULT '{
    "executive_summary": true,
    "kpis": true,
    "tickets": true,
    "backlog": true,
    "sla": true,
    "response_times": true,
    "priority_distribution": true,
    "client_activity": true,
    "aging": true,
    "recurring_incidents": true,
    "maintenance": true,
    "toner": true,
    "purchases": true,
    "csat": true,
    "agreements": true
  }'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_by uuid;

ALTER TABLE public.monthly_report_settings
  ADD COLUMN IF NOT EXISTS sections jsonb NOT NULL DEFAULT '{
    "executive_summary": true,
    "kpis": true,
    "tickets": true,
    "backlog": true,
    "sla": true,
    "response_times": true,
    "priority_distribution": true,
    "client_activity": true,
    "aging": true,
    "recurring_incidents": true,
    "maintenance": true,
    "toner": true,
    "purchases": true,
    "csat": true,
    "agreements": true
  }'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_by uuid;

COMMENT ON COLUMN public.weekly_summary_settings.sections IS
  'Preferencias de secciones incluidas en el resumen semanal ITSM.';
COMMENT ON COLUMN public.monthly_report_settings.sections IS
  'Preferencias de secciones incluidas en el reporte mensual ITSM.';
