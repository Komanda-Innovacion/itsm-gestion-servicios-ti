-- Resumen ITSM por email en este proyecto: la service_role necesita CRUD
-- sobre las tablas que leen/escriben send-weekly-summary y send-monthly-report.
-- En esta base solo tenía REFERENCES/TRIGGER/TRUNCATE (heredado de la
-- restauración), así que PostgREST rechazaba sus consultas en silencio:
-- sin destinatarios (profiles) y sin log de envíos (weekly_summary_logs).
-- service_role omite RLS; el control sigue en las Edge Functions
-- (trigger manual exige rol admin/owner).

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tickets TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticket_categories TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticket_satisfaction_surveys TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.toner_tracking TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.purchases TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assets TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.weekly_summary_settings TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.weekly_summary_recipients TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.weekly_summary_logs TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.monthly_report_settings TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.monthly_report_logs TO service_role;
