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

-- Evita consultar profiles directamente desde una policy (RLS recursiva).
CREATE OR REPLACE FUNCTION public.is_report_settings_admin(user_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = user_id AND p.role IN ('admin', 'owner')
  );
$;

-- Solo owner/admin pueden leer o modificar las preferencias de contenido.
DROP POLICY IF EXISTS "Authenticated can manage weekly summary settings" ON public.weekly_summary_settings;
CREATE POLICY "Admins can manage weekly summary settings"
  ON public.weekly_summary_settings
  FOR ALL
  USING (public.is_report_settings_admin(auth.uid()))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role IN ('admin', 'owner')
  ));

DROP POLICY IF EXISTS "Authenticated can manage monthly report settings" ON public.monthly_report_settings;
CREATE POLICY "Admins can manage monthly report settings"
  ON public.monthly_report_settings
  FOR ALL
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role IN ('admin', 'owner')
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role IN ('admin', 'owner')
  ));
