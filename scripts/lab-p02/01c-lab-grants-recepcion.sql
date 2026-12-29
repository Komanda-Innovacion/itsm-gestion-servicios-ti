-- ============================================================================
-- LABORATORIO P0.2 — Grants de service_role para el flujo de recepción.
--
-- PIEZA DE LABORATORIO (no migración del proyecto). Reproduce TEXTUALMENTE
-- las tres concesiones de 20261214000001_resumen_itsm_service_role_grants.sql
-- que usa el canal de correo:
--     GRANT ... ON public.profiles / public.tickets / public.ticket_categories
--
-- El resto de esa migración real (grants sobre ticket_satisfaction_surveys,
-- toner_tracking, purchases, assets, weekly_summary_* y monthly_report_*)
-- pertenece a módulos ajenos al flujo de recepción y sus tablas no forman
-- parte del laboratorio, por lo que NO se aplican aquí. En producción la
-- migración completa sí debe aplicarse tal cual.
-- ============================================================================

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tickets TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticket_categories TO service_role;
