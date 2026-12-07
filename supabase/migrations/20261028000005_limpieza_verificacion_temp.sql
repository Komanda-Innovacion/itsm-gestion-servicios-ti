-- ============================================================================
-- Limpieza: se retira la función temporal de verificación creada en la
-- migración 20261028000004 (ya se leyó su resultado vía PostgREST).
-- ============================================================================

DROP FUNCTION IF EXISTS public.verificar_paridad_owner_temp();
