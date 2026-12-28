-- Permisos de lectura para las Edge Functions de reportes (service_role).
-- Estas tablas de catálogo / estructura B2B tenían GRANT para authenticated
-- y anon, pero no para service_role; los correos semanal y mensual las
-- consultan con service_role para calcular SLA y mostrar cuenta/sucursal.
GRANT SELECT ON TABLE public.policy_plans TO service_role;
GRANT SELECT ON TABLE public.service_policies TO service_role;
GRANT SELECT ON TABLE public.branches TO service_role;
GRANT SELECT ON TABLE public.accounts TO service_role;
