-- ============================================================================
-- FASE 0 (continuación) — Fuente única de folios de ticket
-- ============================================================================
-- Problema detectado al desplegar 20261105000000_optimize_helpdesk_perf.sql:
-- la SECQUENCE quedó por detrás del folio máximo real porque la Edge Function
-- `receive-ticket-email` genera su propio folio (MAX+1 sobre el último ticket
-- creado) y lo inserta explícitamente, por lo que el trigger no intervenía.
--
--   - Secuencia: last_value = 7764
--   - Folio máximo real en tickets: TCK-007766
--   => el siguiente nextval() devolvía 7765, un folio YA EXISTENTE:
--      el siguiente ticket creado desde el Portal o el frontend habría
--      fallado con violación de la clave única `tickets_ticket_number_key`.
--
-- Además había DOS fuentes de folios (trigger y Edge Function), cada una con
-- su propio MAX+1: dos altas simultáneas podían calcular el mismo número y
-- una de ellas se perdía con un error de unicidad.
--
-- Solución: la SEQUENCE pasa a ser la ÚNICA fuente de folios. El trigger
-- asigna siempre el folio (ya no sólo cuando el INSERT no lo trae), de modo
-- que ninguna ruta puede reintroducir una condición de carrera. El folio
-- explícito que envía la Edge Function queda sustituido por el de la
-- secuencia, y el valor real es el que devuelve la fila insertada.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) RPC para pedir un folio a la base de datos (fuente única, sin MAX+1)
-- ---------------------------------------------------------------------------
-- La Edge Function `receive-ticket-email` debe pasar a usar esta RPC en vez
-- de calcular el folio por su cuenta. Se deja restringida a service_role
-- para que ningún usuario autenticado pueda "quemar" folios.
CREATE OR REPLACE FUNCTION public.next_ticket_number()
RETURNS varchar
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT 'TCK-' || LPAD(nextval('public.ticket_number_seq')::TEXT, 6, '0');
$$;

-- Ojo: el schema `public` tiene un DEFAULT ACL que concede EXECUTE a
-- `anon` y `authenticated` en toda función nueva creada por `postgres`, así
-- que no basta con revocar a PUBLIC: hay que revocar explícitamente a esos
-- dos roles o cualquier usuario autenticado podría "quemar" folios.
REVOKE ALL ON FUNCTION public.next_ticket_number() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.next_ticket_number() TO service_role;

-- ---------------------------------------------------------------------------
-- 2) Re-sincronizar la secuencia por encima del folio máximo existente
-- ---------------------------------------------------------------------------
-- Idempotente: sólo avanza, nunca retrocede (así el folio 7765 que quedó
-- "perdido" por el desfase no vuelve a reutilizarse).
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
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3) Trigger: la secuencia asigna SIEMPRE el folio
-- ---------------------------------------------------------------------------
-- Se retira la cláusula WHEN (new.ticket_number IS NULL): cualquier INSERT
-- pasa por la secuencia, así que la Edge Function de email, el Portal y el
-- frontend comparten un único contador sin carreras.
CREATE OR REPLACE FUNCTION public.generate_ticket_number()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  NEW.ticket_number := 'TCK-' || LPAD(nextval('public.ticket_number_seq')::TEXT, 6, '0');
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS generate_ticket_number_trigger ON public.tickets;
CREATE TRIGGER generate_ticket_number_trigger
  BEFORE INSERT ON public.tickets
  FOR EACH ROW
  EXECUTE FUNCTION public.generate_ticket_number();

-- ---------------------------------------------------------------------------
-- 4) Índice de apoyo para ORDER BY created_at DESC LIMIT 1
-- ---------------------------------------------------------------------------
-- Lo usa la Edge Function de email para localizar el último ticket. Con el
-- índice la consulta deja de ordenar 7.390 filas.
CREATE INDEX IF NOT EXISTS idx_tickets_created_at
  ON public.tickets (created_at DESC);

ANALYZE public.tickets;
