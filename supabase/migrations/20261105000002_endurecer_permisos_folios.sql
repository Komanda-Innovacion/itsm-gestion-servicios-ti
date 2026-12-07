-- ============================================================================
-- FASE 0 (cierre) — Permisos EXECUTE de las funciones de Fase 0
-- ============================================================================
-- Contexto: el schema `public` de este proyecto tiene un DEFAULT ACL que
-- concede EXECUTE a `anon`, `authenticated` y `service_role` sobre TODA
-- función nueva creada por `postgres`/`supabase_admin`:
--
--   postgres=X/postgres, anon=X/postgres, authenticated=X/postgres,
--   service_role=X/postgres
--
-- Por eso la migración 20261105000001 tuvo que revocar explícitamente
-- `next_ticket_number()` a PUBLIC, anon y authenticated: revocar sólo a
-- PUBLIC no basta, porque el DEFAULT ACL vuelve a conceder el privilegio.
--
-- Esta migración deja explícito el ACL de las funciones tocadas en Fase 0:
--   - `ticket_stats()`           → sólo `authenticated` (y service_role).
--                                   Es SECURITY INVOKER: las políticas de RLS
--                                   se siguen aplicando, así que el cliente
--                                   del Portal sólo obtiene sus propios
--                                   conteos (verificado en producción).
--   - `generate_ticket_number()` → función trigger: no se invoca nunca de
--                                   forma directa (PostgreSQL rechaza
--                                   `SELECT generate_ticket_number()` con
--                                   "trigger functions can only be called as
--                                   triggers"), por lo que se cierra a
--                                   anon/authenticated. El permiso EXECUTE
--                                   de una función trigger sólo se comprueba
--                                   al crear el trigger, no al ejecutarlo.
--   - `next_ticket_number()`     → se mantiene restringida a service_role:
--                                   es la reserva explícita de folio para
--                                   integraciones; ningún usuario puede
--                                   "quemar" folios.
--   - `portal_*`                 → NO se tocan: las políticas de RLS las
--                                   ejecutan con los privilegios del rol
--                                   invocante (anon/authenticated) y sin
--                                   EXECUTE sobre ellas las políticas
--                                   fallarían con "permission denied".
--
-- Además se re-verifica el invariante de la fuente única de folios:
-- `ticket_number_seq` debe estar SIEMPRE por encima del folio máximo
-- existente, para que el trigger no pueda generar un folio ya usado
-- (violación de la clave única `tickets_ticket_number_key`).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) ticket_stats(): sólo usuarios autenticados
-- ---------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.ticket_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ticket_stats() TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2) generate_ticket_number(): función trigger, no se invoca directamente
-- ---------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.generate_ticket_number() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.generate_ticket_number() TO service_role;

-- ---------------------------------------------------------------------------
-- 3) next_ticket_number(): reserva de folios sólo para integraciones
-- ---------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.next_ticket_number() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.next_ticket_number() TO service_role;

-- ---------------------------------------------------------------------------
-- 4) Invariante de la secuencia: nunca por debajo del folio máximo
-- ---------------------------------------------------------------------------
-- Idempotente: sólo avanza, nunca retrocede (para no reutilizar folios).
DO $$
DECLARE
  v_max_folio BIGINT;
  v_seq_last  BIGINT;
BEGIN
  SELECT COALESCE(MAX(CAST(SUBSTRING(ticket_number FROM 5) AS BIGINT)), 0)
    INTO v_max_folio
    FROM public.tickets
   WHERE ticket_number ~ '^TCK-[0-9]+$';

  SELECT last_value INTO v_seq_last FROM public.ticket_number_seq;

  IF v_max_folio > v_seq_last THEN
    PERFORM setval('public.ticket_number_seq', v_max_folio, true);
    RAISE NOTICE 'ticket_number_seq adelantada de % a %', v_seq_last, v_max_folio;
  END IF;
END;
$$;
